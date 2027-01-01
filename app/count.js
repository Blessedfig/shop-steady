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
    if (CAT) return CAT;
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
      c.sec = {};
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
      sec: JSON.parse(JSON.stringify(c.sec || {})),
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

  // fixp17 (p38): each scan also lands under the section being scanned (c.sec = {section: {code: n}}), so a saved
  // count can be compared section by section two weeks later.
  function secAdd(c, code, n, area) {
    const a = String(area != null ? area : c.area || '').trim();
    c.sec = c.sec || {};
    const m = (c.sec[a] = c.sec[a] || {});
    m[code] = (m[code] || 0) + n;
    if (m[code] <= 0) delete m[code];
    if (!Object.keys(m).length) delete c.sec[a];
  }
  // {section: {code: n}} for one device's tally; scans from before sections were kept go under its section name
  function secsOf(d, out) {
    out = out || {};
    const left = Object.assign({}, d.raw || {}),
      bump = (a, code, n) => {
        a = Object.keys(out).find(x => x.toLowerCase() === a.toLowerCase()) || a; // "Manga" and "manga" are one section
        const m = (out[a] = out[a] || {});
        m[code] = (m[code] || 0) + n;
      };
    Object.entries(d.sec || {}).forEach(([a, m]) =>
      Object.entries(m || {}).forEach(([code, n]) => {
        const k = Math.min(+n || 0, left[code] || 0);
        if (k <= 0) return;
        bump(a, code, k);
        left[code] -= k;
      }),
    );
    Object.entries(left).forEach(([code, n]) => n > 0 && bump(String(d.area || '').trim(), code, n));
    return out;
  }
  // every device's scans in this count, by section
  const allSecs = () => (shared() ? Object.values(SC().devices).reduce((o, d) => secsOf(d, o), {}) : secsOf(C()));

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
    secAdd(c, code, 1);
    c.last = { code, at: Date.now(), area: c.area || '' };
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
    secAdd(c, code, 1);
    c.last = { code, at: Date.now(), area: c.area || '' };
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
    if (!shared() || Object.keys(CAT.items).length) return false;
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
        secAdd(c, code, v, (m[2] || '').split(' · ')[1] || '');
        n += v;
      }
    });
    c.merged.push({ id: m[1], who: m[2] || name, n, at: new Date().toISOString() });
    publish();
    A.save();
    return null;
  }

  // fixp16 (p35): books scanned into boxes for a fair (a section called "Book fair boxes going out") were one tick away
  // from setting the rest of the store to 0. A count that looks partial says why, at the tick and at the download.
  function partialSay() {
    if (!CAT) return '';
    const { counts } = resolve(),
      stocked = Object.entries(CAT.items || {}).filter(([, it]) => (it.onhand || 0) > 0),
      seen = stocked.filter(([k]) => counts[k] > 0).length,
      secs = ((SC().plan || {}).sections || []).map(x => x.n),
      areas = [
        ...new Set(
          (shared() ? Object.values(SC().devices).map(d => d.area) : [C().area]).filter(a => a && String(a).trim()),
        ),
      ],
      odd = areas.filter(a => secs.length && !secs.includes(a)),
      done = Object.keys(doneMap()).length;
    const why = [];
    if (stocked.length >= 10 && seen < stocked.length / 2)
      why.push(
        'Only ' +
          seen.toLocaleString() +
          ' of the ' +
          stocked.length.toLocaleString() +
          ' products in stock were scanned.',
      );
    if (odd.length) why.push('Scans were saved under "' + odd.slice(0, 2).join('", "') + '", not a store section.');
    else if (secs.length && areas.length && done < secs.length)
      why.push('Only ' + done + ' of ' + secs.length + ' sections are marked done.');
    return why.length ? why.join(' ') + ' This looks like part of the store.' : '';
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
      const part = partialSay();
      if (
        n &&
        !confirm(
          (part ? part + '\n\n' : '') +
            n.toLocaleString() +
            ' items nobody scanned will be set to 0 in Shopify. ' +
            (part ? 'Only go on if the WHOLE store was counted. ' : '') +
            'Is the whole store counted?',
        )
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

  // ---------- saved counts (fixp17, p38) ----------
  // "Start a new count" used to wipe the scans, so a recount two weeks later had nothing to compare with. Each count is
  // kept first in the shared count area (S().scans.hist, the last 12): when, who, and per section the copies of each
  // code and title. Only what people scanned here: not a stock system, and no costs.
  // fixp18 (p38 #2): with no Shopify files a code still gets a title: one a person named once (S().scans.names, kept
  // with the count), one typed on another screen, or the store's own lists (A.scanner.lookup, looked up below)
  const looked = {};
  const titleOf = code => {
    const k = code.startsWith('KEY:') ? code.slice(4) : CAT && CAT.codes[code],
      it = k && CAT && CAT.items[k];
    if (it) return it.t;
    if (code.startsWith('KEY:')) return '';
    const sc = S().scans || {},
      typed = A.scanner && A.scanner.typedTitle ? A.scanner.typedTitle(code) : '';
    return (sc.names || {})[code] || typed || looked[code] || '';
  };
  const NAMES_MAX = 300;
  function nameCode(code, t) {
    t = String(t || '')
      .trim()
      .slice(0, 60);
    if (!t) return;
    const sc = SC();
    sc.names = sc.names || {};
    delete sc.names[code];
    sc.names[code] = t;
    const ks = Object.keys(sc.names);
    ks.slice(0, Math.max(0, ks.length - NAMES_MAX)).forEach(k => delete sc.names[k]);
    hist().forEach(x => (x.secs || []).forEach(y => y.rows.forEach(r => r[0] === code && !r[1] && (r[1] = t))));
    capHist();
    A.save();
  }
  const secName = a => String(a || '').trim() || 'No section';
  const secKey = a => secName(a).toLowerCase();
  const hist = () => (Array.isArray(SC().hist) ? SC().hist : (SC().hist = []));
  const sigOf = secs => {
    let x = 5381;
    const t = JSON.stringify(
      Object.keys(secs)
        .sort()
        .map(a => [a, Object.entries(secs[a]).sort()]),
    );
    for (let i = 0; i < t.length; i++) x = ((x * 33) ^ t.charCodeAt(i)) >>> 0;
    return x.toString(36);
  };
  function snapshot() {
    const secs = allSecs(),
      names = shared() ? Object.values(SC().devices) : [{ who: A.me(), area: C().area }],
      big = Object.values(secs).reduce((a, m) => a + Object.keys(m).length, 0) > 2000;
    const out = Object.entries(secs)
      .filter(([, m]) => Object.keys(m).length)
      .map(([a, m]) => ({
        n: secName(a),
        who: [
          ...new Set(
            names
              .filter(d => !shared() || Object.keys(secsOf(d)).some(x => secKey(x) === secKey(a)))
              .map(d => d.who || ''),
          ),
        ]
          .filter(Boolean)
          .join(', '),
        rows: Object.entries(m)
          .filter(([, q]) => q > 0)
          .map(([code, q]) => [code, titleOf(code).slice(0, big ? 40 : 90), q]),
      }));
    if (!out.length) return null;
    return {
      id: Math.random().toString(36).slice(2, 10),
      at: new Date().toISOString(),
      by: A.me(),
      sig: sigOf(secs),
      n: out.reduce((a, x) => a + x.rows.reduce((b, r) => b + r[2], 0), 0),
      secs: out,
    };
  }
  // fixp18 (security): every scanning device saves to this area, so the saved counts stay under about 300,000
  // characters: the oldest go first (the page says so), and a single count that is still too big loses its titles.
  const HIST_MAX = 300000;
  function capHist() {
    const L = hist();
    while (L.length > 12) L.shift();
    let gone = 0;
    while (L.length > 1 && JSON.stringify(L).length > HIST_MAX) {
      const x = L.shift();
      gone++;
      SC().histDrop = { at: new Date().toISOString(), of: x.at };
    }
    if (JSON.stringify(L).length > HIST_MAX)
      L.forEach(x => (x.secs || []).forEach(y => y.rows.forEach(r => (r[1] = ''))));
    return gone;
  }
  // saves the count now (nothing cleared); the same scans twice are kept once
  function saveCount() {
    const x = snapshot();
    if (!x) return null;
    const L = hist();
    if (L.length && L[L.length - 1].sig === x.sig) return L[L.length - 1];
    L.push(x);
    if (capHist()) toast('Oldest saved count dropped to keep the count light');
    A.save();
    return x;
  }
  const snapSec = (x, a) => (x.secs || []).find(y => secKey(y.n) === secKey(a));
  const rowsMap = sec => Object.fromEntries((sec ? sec.rows : []).map(r => [r[0], r]));
  // a section now against the newest saved count that has it (or the newest saved count against the one before)
  function compareSec(nowRows, thenSec) {
    const now = rowsMap({ rows: nowRows }),
      then = rowsMap(thenSec),
      out = [];
    new Set(Object.keys(now).concat(Object.keys(then))).forEach(code => {
      const a = then[code] ? then[code][2] : 0,
        b = now[code] ? now[code][2] : 0;
      if (a !== b) out.push({ code, t: (now[code] || then[code])[1] || titleOf(code), then: a, now: b, d: b - a });
    });
    return out.sort((x, y) => x.d - y.d || String(x.t).localeCompare(String(y.t)));
  }
  const codeSay = code => (code.startsWith('KEY:') ? '' : code);
  function scansCsv(secs) {
    const rows = [['Section', 'Barcode or code', 'Title', 'Copies']];
    secs.forEach(x => x.rows.forEach(r => rows.push([x.n, codeSay(r[0]), r[1] || '', r[2]])));
    return toCsv(rows);
  }
  const nowSecs = () =>
    Object.entries(allSecs())
      .filter(([, m]) => Object.keys(m).length)
      .map(([a, m]) => ({
        n: secName(a),
        rows: Object.entries(m)
          .filter(([, q]) => q > 0)
          .map(([code, q]) => [code, titleOf(code), q]),
      }));
  // compare: every section scanned now against its last saved count; with nothing scanned now, the last two counts
  function pairsOf(L, cur) {
    const pairs = [];
    if (cur.length)
      cur.forEach(sec => {
        const then = L.find(x => snapSec(x, sec.n));
        if (then) pairs.push({ n: sec.n, rows: sec.rows, then, thenSec: snapSec(then, sec.n), nowSay: 'now' });
      });
    else if (L.length > 1)
      L[0].secs.forEach(sec => {
        const then = L.slice(1).find(x => snapSec(x, sec.n));
        if (then)
          pairs.push({ n: sec.n, rows: sec.rows, then, thenSec: snapSec(then, sec.n), nowSay: A.fmtDate(L[0].at) });
      });
    return pairs;
  }
  const itemsSay = n => n.toLocaleString() + (n === 1 ? ' item' : ' items');
  // fixp18 (p38 #5): the theft calculator (security.js) offers the shrink from the newest compare:
  // copies fewer / copies counted then. Fewer includes anything sold in between, so it is the most it could be.
  A.countShrink = () => {
    const sc = S().scans;
    if (!sc || !Array.isArray(sc.hist) || !sc.hist.length) return null; // never makes the areas on a device that has none
    const L = hist().slice().reverse(),
      pairs = pairsOf(L, S().count ? nowSecs() : []);
    let was = 0,
      fewer = 0;
    pairs.forEach(p => {
      was += p.thenSec.rows.reduce((a, r) => a + r[2], 0);
      fewer += compareSec(p.rows, p.thenSec)
        .filter(x => x.d < 0)
        .reduce((a, x) => a - x.d, 0);
    });
    if (!pairs.length || !was) return null;
    const last = pairs[0];
    return {
      pct: Math.round((fewer / was) * 1000) / 10,
      fewer,
      was,
      secs: pairs.map(p => p.n),
      from: last.then.at,
      to: last.nowSay === 'now' ? '' : L[0].at,
    };
  };
  function savedCard(isMgr) {
    const L = hist().slice().reverse(),
      cur = nowSecs(),
      nd = shared() ? Object.keys(SC().devices).length : 1;
    const card = h(
      'div',
      { class: 'card cnthist' },
      h('h2', null, 'Saved counts'),
      h(
        'p',
        { class: 'small muted' },
        'Each count is kept here before a new one starts (the last 12), with who counted and each section. Count the same section again later and compare.',
      ),
      SC().histDrop
        ? h(
            'p',
            { class: 'small muted' },
            'Oldest saved count dropped to keep the count light (the one from ' + A.fmtDate(SC().histDrop.of) + ').',
          )
        : null,
    );
    const dl = h(
      'button',
      {
        class: 'btn ghost sm',
        type: 'button',
        disabled: !cur.length,
        onclick: () => download('my-scans-' + isoDay(new Date()) + '.csv', 'text/csv', scansCsv(cur)),
      },
      shared() && nd > 1 ? "Download everyone's scans (CSV)" : 'Download my scans (CSV)',
    );
    card.append(
      h(
        'div',
        { class: 'row' },
        dl,
        isMgr && cur.length
          ? h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => {
                  const x = saveCount();
                  toast(
                    x ? 'Count saved: ' + x.n.toLocaleString() + ' copies ✓ The scans stay.' : 'Nothing scanned yet',
                  );
                  A.route();
                },
              },
              'Save this count now',
            )
          : null,
        !cur.length ? h('span', { class: 'small muted' }, 'No scans in this count yet.') : null,
      ),
    );
    const pairs = pairsOf(L, cur);
    if (L.length)
      card.append(
        h('h3', null, 'Compare with last count'),
        pairs.length
          ? h(
              'div',
              null,
              pairs.map(p => {
                const diff = compareSec(p.rows, p.thenSec),
                  down = diff.filter(x => x.d < 0).reduce((a, x) => a - x.d, 0),
                  up = diff.filter(x => x.d > 0).reduce((a, x) => a + x.d, 0),
                  was = p.thenSec.rows.reduce((a, r) => a + r[2], 0),
                  is = p.rows.reduce((a, r) => a + r[2], 0);
                return h(
                  'details',
                  { class: 'cntcmp', 'data-k': 'cmp:' + p.n },
                  h(
                    'summary',
                    null,
                    h('b', null, p.n),
                    ': ' +
                      was.toLocaleString() +
                      ' on ' +
                      A.fmtDate(p.then.at) +
                      ', ' +
                      is.toLocaleString() +
                      ' ' +
                      p.nowSay +
                      (diff.length
                        ? ' · ' + [down ? down + ' fewer' : '', up ? up + ' more' : ''].filter(Boolean).join(', ')
                        : ' · no change'),
                  ),
                  diff.length
                    ? h(
                        'div',
                        { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Changes in ' + p.n },
                        h(
                          'table',
                          { class: 't' },
                          h(
                            'thead',
                            null,
                            h(
                              'tr',
                              null,
                              h('th', null, 'Title or code'),
                              h('th', null, 'Then'),
                              h('th', null, p.nowSay === 'now' ? 'Now' : 'Later'),
                              h('th', null, '±'),
                            ),
                          ),
                          h(
                            'tbody',
                            null,
                            diff
                              .slice(0, 100)
                              .map(x =>
                                h(
                                  'tr',
                                  null,
                                  h('td', null, rowTitle(x)),
                                  h('td', null, String(x.then)),
                                  h('td', null, String(x.now)),
                                  h(
                                    'td',
                                    null,
                                    h(
                                      'span',
                                      { class: 'chip ' + (x.d > 0 ? 'calm' : 'amber') },
                                      (x.d > 0 ? '↑ +' : '↓ ') + x.d,
                                    ),
                                  ),
                                ),
                              ),
                          ),
                        ),
                      )
                    : null,
                  h(
                    'p',
                    { class: 'small muted' },
                    'Fewer can mean sold, moved, miscounted or missing. Check what sold in between before you decide anything went missing.',
                  ),
                );
              }),
            )
          : h(
              'p',
              { class: 'small muted' },
              cur.length
                ? 'None of the sections scanned now were in a saved count. Use the same section name as last time.'
                : 'Scan a section again to compare it with the saved count.',
            ),
      );
    if (L.length)
      card.append(
        h(
          'details',
          { 'data-k': 'all' },
          h('summary', null, 'All saved counts (' + L.length + ')'),
          h(
            'ul',
            { class: 'small' },
            L.map(x =>
              h(
                'li',
                null,
                A.fmtDate(x.at) +
                  ' · ' +
                  (x.by || 'Someone') +
                  ' · ' +
                  x.secs.map(y => y.n).join(', ') +
                  ' · ' +
                  (x.n || 0).toLocaleString() +
                  ' copies ',
                h(
                  'button',
                  {
                    class: 'btn quiet sm',
                    type: 'button',
                    onclick: () =>
                      download('count-' + String(x.at).slice(0, 10) + '.csv', 'text/csv', scansCsv(x.secs)),
                  },
                  'Download (CSV)',
                ),
              ),
            ),
          ),
        ),
      );
    lookFor(pairs);
    return card;
  }
  // a row with no title: its code, and "Name it" to give it one (kept with the count and the next ones)
  function rowTitle(x) {
    const t = x.t || titleOf(x.code);
    if (t || x.code.startsWith('KEY:')) return t || 'No title';
    const box = h('span', null, x.code + ' '),
      btn = h(
        'button',
        {
          class: 'btn quiet sm',
          type: 'button',
          onclick: () => {
            const inp = h('input', {
                type: 'text',
                maxlength: '60',
                'aria-label': 'Title for ' + x.code,
                placeholder: 'e.g. Manga vol 4',
              }),
              save = () => {
                if (!inp.value.trim()) return;
                nameCode(x.code, inp.value);
                toast('Named: ' + inp.value.trim().slice(0, 60) + ' ✓');
                if (liveNow) liveNow(true);
              };
            inp.addEventListener('keydown', e => e.key === 'Enter' && (e.preventDefault(), save()));
            box.replaceChildren(
              x.code + ' ',
              inp,
              h('button', { class: 'btn sm', type: 'button', onclick: save }, 'Save name'),
            );
            inp.focus();
          },
        },
        'Name it',
      );
    box.append(btn);
    return box;
  }
  // codes in a compare with no title: ask the store's own lists once each (A.scanner.lookup), then redraw
  function lookFor(pairs) {
    if (!A.scanner || !A.scanner.lookup) return;
    const want = [];
    pairs.forEach(p =>
      compareSec(p.rows, p.thenSec).forEach(
        x => !x.t && !x.code.startsWith('KEY:') && looked[x.code] == null && want.push(x.code),
      ),
    );
    if (!want.length) return;
    want.slice(0, 30).forEach(code => (looked[code] = ''));
    Promise.all(
      want.slice(0, 30).map(code =>
        A.scanner
          .lookup(code)
          .then(r => r && r.title && (looked[code] = String(r.title).slice(0, 90)))
          .catch(() => null),
      ),
    ).then(got => got.some(Boolean) && liveNow && liveNow());
  }
  let liveNow = null, // redraws the live parts of the count screen (set by render)
    liveTimer = null,
    liveWait = null;
  const liveSoon = () => {
    clearTimeout(liveWait);
    liveWait = setTimeout(() => liveNow && liveNow(), 400); // a fast scanner doesn't redraw on every beep
  };
  const liveSig = () => {
    const sc = S().scans || {},
      L = sc.hist || [];
    return JSON.stringify([
      sc.round || '',
      Object.entries(sc.devices || {}).map(([k, d]) => [k, d.at, d.area]),
      shared() ? '' : (S().count || {}).n,
      L.length,
      (L[L.length - 1] || {}).id,
      Object.keys(sc.names || {}).length,
      sc.histDrop,
    ]);
  };

  // Without Shopify's files the app can't tell missing from miscounted: say what would, and who has it (p38).
  A.stockNeedCard = () => {
    const owner = S().tier === 'owner',
      shop = !A.usesShopify || A.usesShopify(),
      ask =
        !owner && A.needOwnerDraft && A.viewOn('needowner')
          ? h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () =>
                  A.needOwnerDraft(
                    'Can you send me ' +
                      (shop
                        ? "Shopify's inventory export (Products > Inventory > Export)"
                        : "the register's stock list") +
                      ' and a sales-by-item report for the last month? I want to check if stock is missing or just miscounted.',
                  ),
              },
              'Ask the owner for these',
            )
          : null;
    return h(
      'div',
      { class: 'card stockneed' },
      h('h2', null, 'What you need to answer "is stock missing?"'),
      h(
        'ol',
        { class: 'small' },
        h(
          'li',
          null,
          shop
            ? "The owner's Shopify inventory file (what the register thinks is on the shelf), or Shopify connected."
            : "The register's stock list: what it thinks is on the shelf.",
        ),
        h('li', null, 'A sales-by-item report from the register for the same days: what sold.'),
        h('li', null, 'Your own count of the section (scan it here). Count it again later and compare.'),
      ),
      h('p', { class: 'small muted' }, 'Shelf count + what sold − what the register expects = what is really missing.'),
      h(
        'div',
        { class: 'row' },
        ask,
        owner && shop && A.viewOn('shopify')
          ? h('a', { class: 'btn ghost sm', href: '#/shopify' }, 'Connect Shopify')
          : null,
        A.VIEWS.lesson ? h('a', { class: 'btn quiet sm', href: '#/lesson/shrink' }, 'Shrink: the lesson') : null,
        !/^#\/count/.test(location.hash) && A.viewOn('count')
          ? h('a', { class: 'btn quiet sm', href: '#/count/compare' }, 'Count and compare')
          : null,
      ),
    );
  };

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
    // fixp18 (p38 #3): from Ask, the Shrink lesson or the stock-missing card (#/count/compare): the compare and
    // the "is stock missing?" card first, the Shopify files folded away
    v.append(
      A.param() === 'compare'
        ? head(
            'Stock · ' + A.site().name,
            'Count a section and compare',
            'Scan a section, save the count, and scan it again later. The app shows what changed. The Shopify steps are further down.',
          )
        : head(
            'Stock · ' + A.site().name,
            'Count and sync with Shopify',
            "Scan what you actually have, on as many phones as you like, then send Shopify the real numbers. Anything you don't find can be set to 0.",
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
      nItems = Object.keys(CAT.items).length,
      cmp = A.param() === 'compare',
      saved = savedCard(isMgr),
      need = CAT.inv ? null : A.stockNeedCard();
    if (cmp) v.append(saved, ...(need ? [need] : []));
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
    if (isMgr)
      v.append(
        h(
          'details',
          { class: 'card', open: !cmp && (!nItems || !CAT.inv) },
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
        placeholder: 'Scan or type a barcode, ISBN or SKU, then Enter',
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
        ? '⚠ ' + l.code + ' is not in Shopify. Set it aside to add later.'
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
            itemsSay(all) +
            ' scanned on ' +
            nd +
            ' device' +
            (nd === 1 ? '' : 's')
        : itemsSay(mine) +
            ' scanned · ' +
            Object.keys(c.raw).length.toLocaleString() +
            (Object.keys(c.raw).length === 1 ? ' code' : ' different codes') +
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
      liveSoon();
    };
    const area = h('input', {
      type: 'text',
      maxlength: '40',
      value: c.area || '',
      placeholder: 'e.g. Manga wall, back room shelf 3',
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
          'Fastest: a Bluetooth or USB barcode scanner (about $30 to $60) types into this box by itself. Scan every copy once. The count saves as you go.',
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
                secAdd(c, l.code, -1, l.area);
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
      placeholder: nItems ? 'Type part of the name, e.g. mug, fig jam, pen' : 'Load the Shopify files first',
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
                        liveSoon();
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
                        secAdd(c, kk, -1);
                        publish();
                        A.save();
                        lab.textContent = n() ? n() + ' counted here' : '';
                        totals.textContent = summaryText();
                        liveSoon();
                      },
                    },
                    '−1',
                  ),
                ),
              );
            })
          : [h('p', { class: 'small muted' }, 'Nothing matches. Set it aside and add it in Shopify later.')]),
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
          "For food, pens, statues, cards and anything else without a code. Tap +1 for each one you count. Tip: Shopify's Multi Barcode Labels app can print labels so next time they scan.",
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
    const everyone = () => {
      const devs = Object.entries(SC().devices).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at)));
      return h(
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
                    itemsSay(Object.values(d.raw || {}).reduce((a, b) => a + b, 0)) +
                    ' · ' +
                    A.fmtTime(d.at) +
                    (id === DEV ? ' (this device)' : ''),
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'No scans yet.'),
      );
    };
    let evEl = shared() ? everyone() : null;
    if (evEl) v.append(evEl);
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
            'Each person opens this page on their phone, types their section, and scans. No Shopify files needed on the phones.',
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
              c.merged.map(x => h('li', null, x.who + ' · ' + x.n.toLocaleString() + ' copies · ' + A.fmtTime(x.at))),
            )
          : null,
      ),
    );
    // fixp17 (p38): counts kept and compared, and the scans as a file, with or without Shopify's files
    if (!cmp) v.append(saved, ...(need ? [need] : []));
    // fixp18 (p38 #1): after each scan here, and when a sync brings in another phone's scans, the Everyone list,
    // the totals, Saved counts and Compare redraw in place (the scan box keeps its focus, so a full redraw waited)
    let savedEl = saved,
      sig = liveSig();
    const live = force => {
      if (!savedEl.isConnected) return;
      if (shared() && (c.round || '') !== (SC().round || '')) return A.route(); // someone started a new count
      sig = liveSig();
      totals.textContent = summaryText();
      if (evEl) {
        const e = everyone();
        evEl.replaceWith(e);
        evEl = e;
      }
      if (force !== true && savedEl.contains(document.activeElement)) return; // naming a code: wait
      const open = [...savedEl.querySelectorAll('details[data-k]')].filter(d => d.open).map(d => d.dataset.k),
        nx = savedCard(isMgr);
      nx.querySelectorAll('details[data-k]').forEach(d => open.includes(d.dataset.k) && (d.open = true));
      savedEl.replaceWith(nx);
      savedEl = nx;
    };
    liveNow = live;
    clearInterval(liveTimer);
    liveTimer = setInterval(() => {
      if (!savedEl.isConnected) return clearInterval(liveTimer);
      if (liveSig() !== sig) live();
    }, 2000);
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
    if (isMgr)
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
                const part = e.target.checked && partialSay();
                if (
                  part &&
                  !confirm(part + '\n\nSet everything nobody scanned to 0 anyway? Only if the whole store was counted.')
                )
                  return (e.target.checked = false);
                c.zeroMissing = e.target.checked;
                A.save();
                A.route();
              },
            }),
            'Set anything nobody scanned to 0 at this location',
          ),
          c.zeroMissing && partialSay()
            ? h(
                'p',
                { class: 'msg warn small zeropart' },
                partialSay() + ' Untick this unless the whole store was counted.',
              )
            : null,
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
              onclick: () => {
                const has = nowSecs().length;
                if (
                  !confirm(
                    (shared()
                      ? "Start a new count for everyone? All phones' scans for this count are cleared."
                      : 'Clear all scans on this device, including added phones?') +
                      (has ? ' This count is saved first, under Saved counts.' : ''),
                  )
                )
                  return;
                const kept = has ? saveCount() : null;
                c.raw = {};
                c.sec = {};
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
                toast(kept ? 'Count saved (' + kept.n.toLocaleString() + ' copies) and cleared' : 'Count cleared');
                A.route();
              },
            },
            'Start a new count (saves this one)',
          ),
        ),
      );
    // step 4: where each product comes from
    const vendors = [...new Set(items.map(([, it]) => it.vendor).filter(Boolean))].sort();
    if (vendors.length && isMgr) {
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
  function plan() {
    const sc = SC();
    if (!sc.plan || !Array.isArray(sc.plan.sections))
      sc.plan = { sections: DEFAULT_SECTIONS.map(([n, tip]) => ({ n, tip })) };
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
        'New on the team? Counting the store is how you learn it. Take the next section, read the note, scan every copy shelf by shelf, then tell us one thing you noticed. By the end you will know where everything lives.',
      ),
    );
    if (cur && !done[cur.n]) {
      const note = h('textarea', {
        rows: '2',
        maxlength: '300',
        placeholder: 'e.g. Volume 3 of Spy x Family is missing; three cookbooks were in fiction',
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
            h('li', null, 'A beep means it counted. A low buzz means it is not in Shopify: set it aside.'),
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
          'Every section is counted. A manager can now check the differences below and update Shopify.',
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
    if (!Object.keys(CAT.items).length) await fetchCat().catch(() => {});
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
