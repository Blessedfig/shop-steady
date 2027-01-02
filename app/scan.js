// Barcode scanners and the camera, for every screen.
//   Scanners: almost every Bluetooth or USB barcode scanner pairs as a keyboard ("HID" mode) and types the code
//     very fast, then Enter. This file tells those bursts apart from a person typing, anywhere in the app:
//       - in a box made for scanning (data-scan), the box takes it as before;
//       - on a screen that listens for scans (A.scanner.listen), that screen gets the code, wherever the focus is;
//       - anywhere else, a small panel says what the item is (inventory, Shopify list, Title search) and offers next steps.
//     A scan typed into some other box (a note, a search) is taken back out of that box, so nothing gets garbled.
//   Camera: Chrome on Android has a built-in barcode reader (BarcodeDetector). iPhones, iPads and others load the
//     open-source reader in vendor/ (barcode-detector 3.2.5 + zxing-wasm 3.1.8, served from this site, about 1 MB, only when needed).
//   Photos: A.scanner.photo() opens the camera (the photo picker on a computer) and returns a small JPEG data URL, or null.
// Receipt printers and the cash drawer stay with Shopify POS, which already drives them.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, toast } = A;
  const S = () => A.state();
  const norm = c =>
    A.normCode
      ? A.normCode(c)
      : String(c || '')
          .trim()
          .replace(/^'/, '')
          .replace(/[\s-]/g, '')
          .toUpperCase();
  // Book barcodes can carry a 5-digit price add-on (EAN-13 + 5); the ISBN is the first 13 digits.
  const clean = c => {
    c = norm(c);
    return /^97[89]\d{10}(\d{2}|\d{5})$/.test(c) ? c.slice(0, 13) : c;
  };
  const isbnOf = c => {
    c = clean(c);
    if (window.SSCatalog && SSCatalog.isbn13) return SSCatalog.isbn13(c) || '';
    return /^97[89]\d{10}$/.test(c) ? c : '';
  };

  // ---------- this device's settings ----------
  const PREF = 'shop-steady-scan',
    DEF = { beep: true, gap: 50 };
  const pref = () => {
    try {
      return Object.assign({}, DEF, JSON.parse(localStorage.getItem(PREF)) || {});
    } catch (e) {
      return Object.assign({}, DEF);
    }
  };
  const setPref = p => {
    try {
      localStorage.setItem(PREF, JSON.stringify(Object.assign(pref(), p)));
    } catch (e) {}
  };

  // ---------- a beep and a buzz for camera reads (hardware scanners beep by themselves) ----------
  let ac = null;
  function beep(ok) {
    if (pref().beep)
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        const o = ac.createOscillator(),
          g = ac.createGain();
        o.frequency.value = ok === false ? 330 : 1320;
        g.gain.value = 0.08;
        o.connect(g);
        g.connect(ac.destination);
        o.start();
        o.stop(ac.currentTime + (ok === false ? 0.25 : 0.09));
      } catch (e) {}
    try {
      if (navigator.vibrate) navigator.vibrate(ok === false ? [80, 60, 80] : 40);
    } catch (e) {}
  }

  // ---------- who gets a scan ----------
  const listeners = []; // {el, fn}: the newest one still on screen wins
  function listen(el, fn) {
    listeners.push({ el, fn });
  }
  function current() {
    for (let i = listeners.length - 1; i >= 0; i--) {
      if (document.body.contains(listeners[i].el)) return listeners[i];
      listeners.splice(i, 1);
    }
    return null;
  }
  let pending = null; // a code carried to the next screen ("Customer wants it", "Count it"...)
  const send = (view, code) => {
    pending = { code, at: Date.now() };
    closePanel();
    A.go(view);
  };
  function take() {
    const p = pending;
    pending = null;
    return p && Date.now() - p.at < 60000 ? p.code : '';
  }
  function deliver(raw, how) {
    const app = document.getElementById('app');
    if (app && app.hidden) return false; // sign-in screen
    const code = clean(raw);
    if (!code) return false;
    const l = current();
    if (l) {
      try {
        l.fn(code, how, norm(raw));
      } catch (e) {
        console.error(e);
      }
      return true;
    }
    panel(code);
    return true;
  }

  // ---------- telling a scanner from a person ----------
  // A scanner sends every character within a few milliseconds (Bluetooth: usually under 30 ms), then Enter or Tab.
  // Nobody types 6+ characters that evenly that fast, so: at least 6 characters, every gap under 2x the limit,
  // the average under the limit (50 ms, or 90 ms for slow scanners, set on the Scanners screen).
  let buf = '',
    times = [],
    target = null,
    before = null,
    last = null;
  const reset = () => {
    buf = '';
    times = [];
    target = null;
    before = null;
  };
  const editable = el =>
    el &&
    ((el.tagName === 'INPUT' && /^(text|search|tel|number|email|url)$/i.test(el.type || 'text')) ||
      el.tagName === 'TEXTAREA');
  function burst(now) {
    const gap = pref().gap,
      n = times.length;
    if (n < 6) return null;
    const gaps = times
      .slice(1)
      .map((t, i) => t - times[i])
      .concat(now - times[n - 1]);
    const avg = (times[n - 1] - times[0]) / (n - 1),
      max = Math.max(...gaps);
    return { avg: Math.round(avg), max: Math.round(max), n, fast: avg <= gap && max <= gap * 2 };
  }
  // w31 (a02): a scan goes into one box. Keys typed fast into one box, then the next, were read as one barcode, and the
  // first box (already saved) was wiped back to empty. Moving to another box or a tap starts over.
  document.addEventListener('focusin', reset, true);
  document.addEventListener('pointerdown', reset, true);
  document.addEventListener(
    'keydown',
    e => {
      const now = performance.now();
      if (e.ctrlKey || e.metaKey || e.altKey) {
        reset();
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        const b = burst(now),
          code = buf,
          el = target,
          was = before;
        reset();
        if (!b) return;
        last = Object.assign({ code, at: Date.now() }, b);
        // w28 (a11): a burst with a space is fast typing (a title), not a barcode
        // w31 (a02): so is money ("$31,200.50"): a barcode has no $ or comma, so a typed amount is never wiped
        if (!b.fast || /[\s$,]/.test(code) || /\.\d{1,2}$/.test(code)) return;
        // and in a money box, an amount up to 7 digits ($1,550,000) is typing: barcodes there are 8 digits or more
        const money = editable(el) && (el.type === 'number' || /^(decimal|numeric)$/.test(el.inputMode || ''));
        if (money && code.length < 8) return;
        // w35 (a03): a question typed fast into Ask the app ("commission", Enter) is never a barcode
        if (el && el.closest && el.closest('[data-noscan]')) return;
        const box =
          document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-scan]');
        if (box) return; // a scan box: its own Enter handler takes it
        const app = document.getElementById('app');
        if (app && app.hidden) return;
        e.preventDefault();
        e.stopPropagation();
        if (editable(el) && was != null && el.value !== was) {
          el.value = was;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
        deliver(code, 'scanner');
        return;
      }
      if (e.key.length !== 1) {
        if (e.key !== 'Shift') reset();
        return;
      }
      if (buf && now - times[times.length - 1] > pref().gap * 2) reset();
      if (!buf) {
        target = document.activeElement;
        before = editable(target) ? target.value : null;
      }
      buf += e.key;
      times.push(now);
    },
    true,
  );

  // ---------- camera ----------
  let poly = null;
  function loadPoly() {
    return (
      poly ||
      (poly = new Promise((ok, no) => {
        const sc = document.createElement('script');
        sc.src = 'vendor/barcode-detector.js';
        sc.onload = () => {
          const m = window.BarcodeDetectionAPI;
          if (!m) return no(new Error('reader missing'));
          m.setZXingModuleOverrides({
            locateFile: (path, prefix) =>
              /\.wasm$/.test(path) ? new URL('vendor/zxing_reader.wasm', location.href).href : prefix + path,
          });
          ok(m);
        };
        sc.onerror = () => {
          poly = null;
          no(new Error('reader did not load'));
        };
        document.head.append(sc);
      }))
    );
  }
  const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'];
  let det = null;
  async function detector() {
    if (det) return det;
    if ('BarcodeDetector' in window) {
      try {
        const ok = await window.BarcodeDetector.getSupportedFormats();
        if (ok.includes('ean_13'))
          return (det = new window.BarcodeDetector({ formats: FORMATS.filter(f => ok.includes(f)) }));
      } catch (e) {}
    }
    try {
      const m = await loadPoly();
      return (det = new m.BarcodeDetector({ formats: FORMATS }));
    } catch (e) {
      return null;
    }
  }
  let stopCam = null; // one camera at a time
  // onCode(code, 'camera') for each barcode read. o.once: stop after the first one.
  async function camera(onCode, box, o) {
    o = o || {};
    if (stopCam) stopCam();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('This browser cannot use the camera here. Use a barcode scanner or type the code.');
      return;
    }
    box.replaceChildren(h('p', { class: 'small muted' }, 'Starting the camera…'));
    const d = await detector();
    if (!d) {
      box.textContent = '';
      return toast('The camera scanner could not load. Use a barcode scanner or type the code.');
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 } },
        audio: false,
      });
    } catch (e) {
      box.textContent = '';
      return toast(
        /NotAllowed|Permission/i.test(e.name + e.message)
          ? 'Camera permission was not given. Allow the camera for this site in the browser settings.'
          : 'No camera found on this device',
      );
    }
    const vid = h('video', { playsinline: true, muted: true, class: 'camview', 'aria-label': 'Camera view' });
    vid.setAttribute('playsinline', '');
    vid.muted = true;
    vid.srcObject = stream;
    try {
      await vid.play();
    } catch (e) {}
    let on = true,
      lastCode = '',
      lastAt = 0;
    const stop = () => {
      on = false;
      stream.getTracks().forEach(t => t.stop());
      if (stopCam === stop) stopCam = null;
      box.textContent = '';
    };
    stopCam = stop;
    box.replaceChildren(
      h('div', { class: 'camframe' }, vid, h('div', { class: 'camaim', 'aria-hidden': 'true' })),
      h(
        'p',
        { class: 'small muted' },
        o.once
          ? 'Hold the barcode inside the box.'
          : 'Hold each barcode inside the box. It beeps once per copy; wait for the beep before the next copy of the same item.',
      ),
      h('button', { class: 'btn ghost sm', type: 'button', onclick: stop }, 'Stop camera'),
    );
    (async function loop() {
      while (on && document.body.contains(vid)) {
        try {
          const found = await d.detect(vid);
          if (found[0]) {
            const v = found[0].rawValue;
            if (v !== lastCode || Date.now() - lastAt > 2000) {
              lastCode = v;
              lastAt = Date.now();
              beep(true);
              if (o.once) stop();
              onCode(clean(v), 'camera');
            }
          }
        } catch (e) {}
        await new Promise(r => setTimeout(r, 150));
      }
      stream.getTracks().forEach(t => t.stop());
    })();
  }

  // ---------- photos ----------
  function shrink(file, max, q) {
    return new Promise(res => {
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, max / Math.max(img.width, img.height)),
          cv = document.createElement('canvas');
        cv.width = Math.round(img.width * sc);
        cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(img.src);
        res(cv.toDataURL('image/jpeg', q));
      };
      img.onerror = () => {
        URL.revokeObjectURL(img.src);
        res(null);
      };
      img.src = URL.createObjectURL(file);
    });
  }
  // o.max: longest side in pixels (default 1200). o.quality: JPEG quality (default 0.75). o.file: also return the original File.
  function photo(o) {
    o = o || {};
    return new Promise(res => {
      const inp = h('input', {
        type: 'file',
        accept: 'image/*',
        capture: 'environment',
        style: 'display:none',
        'aria-hidden': 'true',
        tabindex: '-1',
      });
      document.body.append(inp);
      let done = false;
      const fin = v => {
        if (done) return;
        done = true;
        inp.remove();
        window.removeEventListener('focus', back);
        res(v);
      };
      // Some browsers never say "cancelled": when the page gets focus back with no photo, treat it as cancelled.
      const back = () =>
        setTimeout(() => {
          if (!inp.files || !inp.files.length) fin(null);
        }, 1500);
      inp.addEventListener('change', () => {
        const f = inp.files[0];
        if (!f) return fin(null);
        shrink(f, o.max || 1200, o.quality || 0.75).then(
          d => fin(d && o.file ? { data: d, file: f } : d),
          () => fin(null),
        );
      });
      inp.addEventListener('cancel', () => fin(null));
      inp.click();
      setTimeout(() => window.addEventListener('focus', back), 300);
    });
  }

  // ---------- a scan box for a screen ----------
  // Typing + Enter, a paired scanner (even when the box doesn't have focus), and the camera, all into onCode(code, how).
  function field(onCode, o) {
    o = o || {};
    const input = h('input', {
      type: 'text',
      inputmode: o.inputmode || 'numeric',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      enterkeyhint: 'done',
      'data-scan': '',
      placeholder: o.placeholder || 'Scan or type the barcode, then Enter',
      'aria-label': o.label || 'Barcode',
      style: o.style || null,
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' || (e.key === 'Tab' && input.value.trim())) {
        e.preventDefault();
        const v = input.value.trim();
        input.value = '';
        if (v) onCode(clean(v), 'typed');
      }
    });
    const box = h('div', { class: 'camwrap' });
    const cam = camButton(onCode, box, o);
    listen(input, onCode);
    return { input, cam, box };
  }
  function camButton(onCode, box, o) {
    o = o || {};
    return h(
      'button',
      { class: 'btn ghost sm', type: 'button', onclick: () => camera(onCode, box, { once: o.once }) },
      o.camText || '📷 Scan with camera',
    );
  }

  // ---------- looking a code up ----------
  const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
  // fixp2 (b04): a title typed (or found) on any of this store's shipment lines is its own answer for that code, so a
  // book typed once shows by name everywhere after (receiving, claims, the next delivery). Read only: nothing is saved.
  function typedTitle(raw) {
    const c = clean(raw),
      i = isbnOf(c);
    if (!c) return '';
    for (const x of S().receiving || []) {
      if (x.site !== S().site) continue;
      const l = (x.lines || []).find(l => l.t && l.code && (norm(l.code) === c || (i && norm(l.code) === i)));
      if (l) return l.t;
    }
    return '';
  }
  // the store's lists first, then the book lists (booklookup.js: Google Books, Open Library) when they answer
  async function bookTitle(raw) {
    const r = await lookup(raw).catch(() => null);
    if (r && r.title) return r;
    const BL = window.SSBookLookup,
      i = isbnOf(raw);
    const b =
      i && BL && BL.byIsbn
        ? await within(
            BL.byIsbn(i).catch(() => null),
            8000,
          )
        : null;
    if (b && b.title) return { code: clean(raw), isbn: i, title: b.title, author: b.author || '', from: 'books' };
    // fixp3 (p07): down = the book lists gave no answer (no internet to them), not "they don't know it"
    return Object.assign({}, r, { down: !!(i && BL && BL.isbnDown && BL.isbnDown(i)) });
  }
  async function lookup(raw) {
    const code = clean(raw),
      isbn = isbnOf(code),
      out = { code, isbn };
    const same = x => {
      const c = norm(x);
      return c && (c === code || (isbn && c === isbn));
    };
    const inv = (S().inv && S().inv[S().site]) || [];
    const it = Array.isArray(inv) ? inv.find(x => same(x.isbn) || same(x.sku)) : null;
    if (it)
      Object.assign(out, {
        title: it.t,
        author: it.a || '',
        onhand: it.have,
        price: it.price,
        vendor: it.vendor,
        from: 'inventory',
      });
    if (!out.title && A.countCatalog) {
      try {
        const c = await within(A.countCatalog(), 4000);
        const k = c && (c.codes[code] || (isbn && c.codes[isbn])),
          ci = k && c.items[k];
        if (ci) Object.assign(out, { title: ci.t, vendor: ci.vendor || '', onhand: ci.onhand, from: 'shopify' });
      } catch (e) {}
    }
    if (!out.title && typedTitle(code)) Object.assign(out, { title: typedTitle(code), from: 'typed' });
    if (!out.title && (isbn || code.length >= 6) && !A.demo && A.sb) {
      try {
        const r = await within(A.sb.rpc('search_titles', { p_q: isbn || code, p_limit: 1, p_qty: 1 }), 5000);
        const t = r && r.data && r.data[0];
        if (t && (!isbn || t.item_key === isbn))
          Object.assign(out, {
            title: t.title,
            author: t.contributors || '',
            onhand: t.store ? t.store.available : null,
            price: t.store ? t.store.price : t.list_price,
            inStore: !!t.store,
            from: 'titles',
          });
      } catch (e) {}
    }
    return out;
  }
  const label = r => (r.title ? r.title + (r.author ? ', ' + r.author : '') : r.code);

  // ---------- the panel for a scan on a screen that doesn't take scans ----------
  let pane = null;
  function closePanel() {
    if (pane) {
      pane.remove();
      pane = null;
    }
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && pane) closePanel();
  });
  window.addEventListener('hashchange', closePanel); // it belongs to the screen it was scanned on
  async function panel(code) {
    closePanel();
    const body = h('div', { class: 'scanbody' }, h('p', { class: 'muted' }, 'Looking up ' + code + '…'));
    pane = h(
      'div',
      { class: 'scanpanel', role: 'dialog', 'aria-label': 'Scanned item', 'aria-live': 'polite' },
      h(
        'div',
        { class: 'row', style: 'justify-content:space-between' },
        h('b', null, 'Scanned'),
        h('button', { class: 'linkbtn', type: 'button', onclick: closePanel, 'aria-label': 'Close' }, 'Close ✕'),
      ),
      body,
    );
    const mine = pane;
    document.body.append(pane);
    const r = await lookup(code);
    if (pane !== mine) return;
    const can = v => A.VIEWS[v] && A.viewOn(v);
    const open = (S().receiving || []).filter(
      x =>
        x.site === S().site &&
        x.status !== 'done' &&
        (x.lines || []).some(l => norm(l.code) === code || (r.isbn && norm(l.code) === r.isbn)),
    );
    const btn = (t, f, cls) => h('button', { class: 'btn sm ' + (cls || 'ghost'), type: 'button', onclick: f }, t);
    const acts = [
      open.length && can('checkin')
        ? btn('📦 Check in (' + open[0].ven + ')', () => send('checkin/' + open[0].id, code), 'primary')
        : null,
      can('jot') ? btn('✍️ Customer wants it', () => send('jot', code)) : null,
      can('out') ? btn("📝 We're out or low", () => send('out', code)) : null,
      can('customers') ? btn('🛍️ Special order', () => send('customers', code)) : null,
      can('count') ? btn('🔎 Count it', () => send('count', code)) : null,
      can('titles') ? btn('📚 Who has it', () => send('titles', code)) : null,
    ];
    body.replaceChildren(
      h('p', { class: 'big', style: 'margin:.2rem 0' }, r.title ? h('b', null, label(r)) : 'Not found in your lists'),
      h(
        'p',
        { class: 'small muted' },
        [
          r.isbn ? 'ISBN ' + r.isbn : 'Code ' + code,
          r.onhand != null ? r.onhand + ' on hand' : '',
          r.price != null && r.price !== '' ? A.money(+r.price) : '',
          r.from === 'titles' && !r.inStore ? 'not in your Shopify store' : '',
        ]
          .filter(Boolean)
          .join(' · '),
      ),
      h('div', { class: 'row' }, acts.filter(Boolean)),
    );
  }

  // ---------- Scanners screen: test, pairing guide, models that work ----------
  const SCANNERS = [
    [
      'Socket Mobile S700 or S740',
      'Sold by Shopify for POS. Bluetooth. Put it in Basic (HID) mode with the barcode in its quick-start guide. S740 also reads QR codes.',
    ],
    [
      'Zebra DS2278 or CS6080',
      'Bluetooth, with a cradle. Very durable. Pairs as a keyboard out of the box (scan the "HID Bluetooth Classic" barcode in its guide if it doesn\'t).',
    ],
    [
      'Honeywell Voyager 1472g or 1602g',
      'Bluetooth. The 1602g is pocket-sized for shelf counts. Keyboard (HID) mode is the default.',
    ],
    [
      'Inateck BCST-70 or BCST-73, Tera HW0002, NETUM C750',
      'Budget Bluetooth scanners ($30 to $60). Pair as a keyboard. Fine for counts and check-in.',
    ],
    [
      'Any USB scanner (for example Zebra DS2208, Honeywell Voyager 1250g)',
      'Plug into a computer, or into a tablet with a USB-C adapter. Works with no setup.',
    ],
  ];
  function view(v) {
    v.append(
      A.head(
        'Settings · ' + A.site().name,
        'Scanners and camera',
        "Use a Bluetooth or USB barcode scanner, or this device's camera, on any screen. Pair the scanner once in the device's Bluetooth settings; nothing to set up in the app.",
      ),
    );
    // test
    const res = h(
      'div',
      { class: 'msg big', 'aria-live': 'polite' },
      "Scan any barcode now. You don't need to tap anything first.",
    );
    const show = async (code, how) => {
      res.className = 'msg big';
      res.replaceChildren(
        h('b', null, how === 'scanner' ? '✓ Scanner works' : how === 'camera' ? '✓ Camera read it' : 'Read: ' + code),
        h(
          'div',
          { class: 'small' },
          'Code ' + code + (last && how === 'scanner' ? ' · ' + last.n + ' characters, ' + last.avg + ' ms apart' : ''),
        ),
      );
      const r = await lookup(code);
      res.append(
        h(
          'div',
          { class: 'small' },
          r.title
            ? 'That is ' + label(r) + (r.onhand != null ? ' (' + r.onhand + ' on hand)' : '')
            : 'Not in your lists yet. That is fine for a test.',
        ),
      );
    };
    const tf = h('input', {
      type: 'text',
      autocomplete: 'off',
      'aria-label': 'Test box',
      placeholder: 'Or type a code here and press Enter',
    });
    tf.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const val = tf.value.trim();
      tf.value = '';
      if (!val) return;
      if (last && Date.now() - last.at < 1000 && !last.fast && last.n >= 6) {
        res.className = 'msg big err';
        res.replaceChildren(
          h('b', null, 'That came in like typing (' + last.avg + ' ms between characters).'),
          h('div', { class: 'small' }, 'If that was your scanner, turn on "Slow scanner" below and scan again.'),
        );
        return;
      }
      show(clean(val), 'typed');
    });
    const camBox = h('div', { class: 'camwrap' });
    listen(res, show);
    const p = pref();
    const slow = h('input', {
      type: 'checkbox',
      checked: p.gap > 50,
      onchange: e => {
        setPref({ gap: e.target.checked ? 90 : 50 });
        toast(e.target.checked ? 'Slow scanners allowed' : 'Back to normal speed');
      },
    });
    const bp = h('input', {
      type: 'checkbox',
      checked: p.beep,
      onchange: e => {
        setPref({ beep: e.target.checked });
        if (e.target.checked) beep(true);
      },
    });
    const ph = h('div');
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, '1. Test it'),
        res,
        tf,
        h(
          'div',
          { class: 'row' },
          camButton(show, camBox, { once: true, camText: '📷 Test the camera scanner' }),
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: async () => {
                const d = await photo({ max: 800 });
                ph.replaceChildren(
                  d
                    ? h('img', { src: d, alt: 'Test photo', class: 'proof' })
                    : h('p', { class: 'small muted' }, 'No photo taken.'),
                );
              },
            },
            '📸 Test a photo',
          ),
        ),
        camBox,
        ph,
        h('label', { class: 'checkrow' }, bp, 'Beep when the camera reads a code (on this device)'),
        h('label', { class: 'checkrow' }, slow, 'Slow scanner: allow up to 90 ms between characters (on this device)'),
      ),
    );
    // where scans go
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, '2. Where a scan goes'),
        h(
          'ul',
          { class: 'small' },
          h('li', null, h('b', null, 'Stock count: '), 'each scan counts one copy.'),
          h(
            'li',
            null,
            h('b', null, 'Check in a delivery and Receiving: '),
            'each scan checks in one copy. A special order says so, so it goes on the hold shelf.',
          ),
          h(
            'li',
            null,
            h('b', null, "Customer wants…, Special order, We're out of…: "),
            A.words().isBook ? 'the scan fills in the title and ISBN.' : 'the scan fills in what it is and its code.',
          ),
          A.words().isBook
            ? h('li', null, h('b', null, 'Title search: '), 'searches every vendor for that ISBN.')
            : null,
          h(
            'li',
            null,
            h('b', null, 'Anywhere else: '),
            'a panel shows what it is and how many you have, with buttons for the next step.',
          ),
        ),
        h(
          'p',
          { class: 'small muted' },
          'Photos: checklist proof, "not done" reports, receipts, damaged items at check-in and packing slips all open the camera on a phone or tablet.',
        ),
      ),
    );
    // pairing guide
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, '3. Pair a Bluetooth scanner'),
        h(
          'p',
          { class: 'small' },
          'The scanner acts like a keyboard, so it works in this app, Shopify POS and any other app, whichever is on screen. Pair it once per device.',
        ),
        h(
          'details',
          { open: true },
          h('summary', null, h('b', null, 'iPad or iPhone')),
          h(
            'ol',
            { class: 'small' },
            h(
              'li',
              null,
              'Put the scanner in pairing mode (usually hold the trigger or scan the "Bluetooth HID" barcode in its quick-start guide).',
            ),
            h('li', null, 'Settings > Bluetooth > tap the scanner under Other Devices.'),
            h(
              'li',
              null,
              'Open Downtown Stube and scan. The on-screen keyboard hides while a scanner is connected; most scanners show it again with a double press of the trigger or a "toggle keyboard" barcode.',
            ),
          ),
        ),
        h(
          'details',
          null,
          h('summary', null, h('b', null, 'Android tablet or phone')),
          h(
            'ol',
            { class: 'small' },
            h('li', null, 'Put the scanner in pairing mode (HID or keyboard mode).'),
            h('li', null, 'Settings > Connected devices > Pair new device > the scanner.'),
            h(
              'li',
              null,
              'If the on-screen keyboard disappears: Settings > System > Languages & input > Physical keyboard > turn on "Use on-screen keyboard".',
            ),
          ),
        ),
        h(
          'details',
          null,
          h('summary', null, h('b', null, 'Windows or Mac computer')),
          h(
            'ol',
            { class: 'small' },
            h(
              'li',
              null,
              'Windows: Settings > Bluetooth & devices > Add device > Bluetooth. Mac: System Settings > Bluetooth > Connect.',
            ),
            h('li', null, 'A USB scanner needs no pairing: plug it in.'),
          ),
        ),
        h(
          'details',
          null,
          h('summary', null, h('b', null, "If a scan doesn't work")),
          h(
            'ul',
            { class: 'small' },
            h(
              'li',
              null,
              "Scan into the test box above. Wrong or extra characters: set the scanner's keyboard language to US English and its suffix to Enter (both are barcodes in its guide).",
            ),
            h('li', null, 'Came in like typing: turn on "Slow scanner" above.'),
            h(
              'li',
              null,
              'Scanner paired to Shopify POS on another device? A scanner pairs with one device at a time. Unpair it there first.',
            ),
            h(
              'li',
              null,
              'Shopify POS can be told the scanner is a "Socket Mobile" in its hardware settings; leave it in Basic (HID) mode so this app can read it too.',
            ),
          ),
        ),
      ),
    );
    // models
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Scanners that work'),
        h(
          'p',
          { class: 'small muted' },
          'Any scanner with Bluetooth HID (keyboard) or USB keyboard mode works. ' +
            (A.words().isBook ? 'Books need' : 'Product barcodes need') +
            ' a 1D (linear) scanner at minimum; a 2D one also reads QR codes. These are known good:',
        ),
        h(
          'div',
          { class: 'list' },
          SCANNERS.map(([n, w]) => h('div', { class: 'item' }, h('b', null, n), h('div', { class: 'small' }, w))),
        ),
        h(
          'p',
          { class: 'small muted' },
          'Not supported: scanners that only work in their maker\'s own app ("SPP" or "SDK" mode only). Switch those to HID mode.',
        ),
      ),
    );
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Receipt printer and cash drawer'),
        h(
          'p',
          { class: 'small' },
          'These stay with Shopify POS, which prints receipts on supported Star Micronics and Epson printers and opens a cash drawer plugged into the printer. Nothing to set up here. The Cash drawer screen in this app is for counting the drawer.',
        ),
      ),
    );
  }

  A.scanner = {
    listen,
    field,
    open: send,
    camButton,
    camera,
    photo,
    lookup,
    bookTitle,
    typedTitle,
    take,
    beep,
    clean,
    isbnOf,
    label,
    deliver,
    last: () => last,
  };
  A.register({
    id: 'scanner',
    name: 'Scanners and camera',
    what: 'Bluetooth or USB barcode scanners and the camera on every screen: counts, check-in, special orders, notes.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: { scanner: { t: 'Scanners and camera', ic: '📷', render: view, area: 'settings' } },
  });
})();
