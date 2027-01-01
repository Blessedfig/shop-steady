// Receiving: track what you ordered and check it in when it arrives (Penguin Random House, Faire, Amazon, anyone).
//   1. Start a shipment: who it is from and the order or invoice number.
//   2. Get the lines in, whichever is easiest:
//      - a PDF or Word invoice or packing slip, or a photo of one: the AI reads the lines (Edge Function doc-import),
//      - a CSV order export (Faire, Amazon Business and most portals have one): columns are matched by name,
//      - or just scan the boxes' contents as you unpack.
//   3. Check in: scan or tap what actually arrived. Short, extra and damaged items stand out.
//   4. Finish: cost and vendor are remembered for reordering, the invoice can go to Expenses, and you get a file
//      for Shopify that adds the received copies to your counts (uses the inventory export loaded in Stock count).
// The AI only reads documents; a person checks every line before anything counts.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, download, toCsv, isoDay, uid } = A;
  const S = () => A.state();
  const LEAD = ['lead', 'manager', 'owner'],
    MGR = ['manager', 'owner'];
  const can = list => list.includes(S().tier);
  const norm = c =>
    A.normCode
      ? A.normCode(c)
      : String(c || '')
          .replace(/[\s-]/g, '')
          .toUpperCase();
  function R() {
    const s = S();
    s.receiving = s.receiving || [];
    return s.receiving;
  }
  const here = () => R().filter(x => x.site === S().site);
  const NOT_ON = 'Not on the order';
  const reading = {}; // shipment id -> what the document reader is doing (fixw42)
  // fixw42 (b04): a scanned ISBN with no title in the store's catalog asks the app's book lookup (booklookup.js: the
  // store's server, Google Books, Open Library). Never waits on it: the line is there at once, the title comes after.
  const looking = new Set(),
    missed = new Set(), // asked once this session and not found
    seen = new Map(); // code -> title found for a shipment already checked in: shown only, never saved (security read)
  function lookTitle(shipId, code, after) {
    const BL = window.SSBookLookup;
    if (!/^(97[89]\d{10}|\d{9}[\dX])$/.test(code) || looking.has(code) || missed.has(code)) return;
    looking.add(code);
    // the store's own lists first (stock, Shopify catalog, the titles list: scan.js), then the book lists
    const mine = A.scanner && A.scanner.lookup ? A.scanner.lookup(code).catch(() => null) : Promise.resolve(null);
    mine
      .then(r => (r && r.title ? r : BL && BL.byIsbn ? BL.byIsbn(code).catch(() => null) : null))
      .then(b => {
        looking.delete(code);
        if (!b || !b.title) missed.add(code);
        const x = R().find(s => s.id === shipId);
        if (b && b.title && x && x.status === 'done') seen.set(code, b.title);
        else if (b && b.title && x) {
          x.lines.forEach(l => {
            if (norm(l.code) !== code || l.t) return;
            l.t = b.title;
            if (!l.a && b.author) l.a = b.author;
          });
          A.save();
        }
        if (after) after(b && b.title ? b : null);
      });
  }

  // fixp2 (b04): one name for a line everywhere: its title, a title the store typed or found for that code (scan.js
  // typedTitle), or "ISBN … (no title yet)". Never a bare "Unknown item".
  const isbnLike = c => /^(97[89]\d{10}|\d{9}[\dX])$/.test(norm(c));
  const typedT = code =>
    (code && A.scanner && A.scanner.typedTitle ? A.scanner.typedTitle(code) : '') || seen.get(norm(code)) || '';
  const noTitle = code => (isbnLike(code) ? 'ISBN ' : 'Item ') + code + ' (no title yet)';
  // fixp3 (p07): why a looked-up ISBN has no title: the book lists couldn't be reached, or they don't know it
  const noTitleWhy = code => {
    const c = norm(code),
      BL = window.SSBookLookup;
    if (!missed.has(c)) return 'no title yet: type it';
    return BL && BL.isbnDown && BL.isbnDown(c)
      ? "couldn't look it up: no internet to the book list. Type it."
      : 'not found in the book lists: type it';
  };
  const nameOf = (t, code) => (t && t !== code ? t : '') || typedT(code) || (code ? noTitle(code) : t || 'this item');
  // fixp12 (p26): a title key that ignores commas, "Vol." and case, to match a box's line to a line of the order
  const wkey = t =>
    String(t || '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter(w => w && !/^(the|a|an|of|and|vol|volume)$/.test(w))
      .join(' ');
  const nref = r =>
    String(r || '')
      .replace(/[^0-9a-z]/gi, '')
      .toLowerCase();
  // a code typed at check-in, then the title of a line from the order (no ISBN on it): one line, counted on the order
  function joinOrdered(x, l) {
    const y = R().find(s => s.id === x.id) || x,
      ln = y.lines.find(z => z === l || z.id === l.id);
    if (!ln || ln.qty || !ln.t || y.status === 'done') return false;
    const o = y.lines.find(z => z !== ln && z.qty > 0 && /^t:/i.test(String(z.code || '')) && wkey(z.t) === wkey(ln.t));
    if (!o) return false;
    o.got = (o.got || 0) + (ln.got || 0);
    o.bad = (o.bad || 0) + (ln.bad || 0);
    o.code = ln.code;
    y.lines = y.lines.filter(z => z !== ln);
    A.save();
    return true;
  }
  // a title typed for a line: kept on it, and on every open line with that code once the box is left
  function titleIn(x, l, after) {
    const save = (el, all) => {
      const y = R().find(s => s.id === x.id) || x,
        ln = y.lines.find(z => z === l || z.id === l.id) || l,
        t = el.value.trim().slice(0, 200);
      ln.t = t;
      if (all && t)
        here().forEach(s => {
          if (s.status !== 'done')
            s.lines.forEach(z => {
              if (!z.t && z.code && norm(z.code) === norm(ln.code)) z.t = t;
            });
        });
      A.save();
    };
    return h('input', {
      type: 'text',
      class: 'rcvtitle',
      maxlength: '200',
      autocomplete: 'off',
      placeholder: 'Type the title',
      'aria-label': 'Title for ' + l.code,
      style: 'width:100%;max-width:16rem',
      oninput: e => save(e.target, false),
      onchange: e => {
        save(e.target, true);
        const joined = joinOrdered(x, l);
        if (after) after();
        else if (joined) A.route();
      },
    });
  }

  const STATUS = { ordered: 'Ordered', arrived: 'Arrived, not checked in', done: 'Checked in' };
  // fixw40 (r10): Today's "Check in a delivery" and Stock > Receiving said different things about one box ("2 items
  // checked in · done by Max" and "Arrived, not checked in · 3 of 0 received"). One line for both screens.
  const cnt = n => n + ' item' + (n === 1 ? '' : 's');
  A.shipSay = x => {
    const L = x.lines || [],
      exp = L.reduce((a, l) => a + (l.qty || 0), 0),
      got = L.reduce((a, l) => a + (l.got || 0), 0);
    const what = exp ? got + ' of ' + exp + ' counted' : cnt(got) + ' counted';
    const st =
      x.status === 'done'
        ? 'Checked in'
        : x.desk
          ? 'Counted at the front desk by ' +
            String(x.desk.by || '').replace(' (sample)', '') +
            // fixp2 (p07): a manager reading it is the one who finishes it
            (can(LEAD) ? ', ready to finish' : ', a manager finishes it')
          : STATUS[x.status];
    return st + ' · ' + what;
  };

  // ---------- reading documents ----------
  let pdfReady = null;
  const loadScript = src =>
    new Promise((ok, no) => {
      const sc = document.createElement('script');
      sc.src = src;
      sc.onload = ok;
      sc.onerror = () => no(new Error('Could not load ' + src));
      document.head.append(sc);
    });
  async function pdfText(buf) {
    pdfReady =
      pdfReady ||
      loadScript('vendor/pdf.min.js').then(() => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
      });
    await pdfReady;
    const doc = await window.pdfjsLib.getDocument({ data: buf }).promise;
    let out = '';
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i),
        tc = await pg.getTextContent();
      out += tc.items.map(t => t.str).join(' ') + '\n';
    }
    return out;
  }
  async function docxText(buf) {
    if (!window.mammoth) await loadScript('vendor/mammoth.browser.min.js');
    return (await window.mammoth.extractRawText({ arrayBuffer: buf })).value;
  }
  const scrub = t =>
    t
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
      .replace(/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[phone]')
      .replace(/\b(?:\d[ -]?){13,19}\b(?!\d)/g, m =>
        /^(97[89])/.test(m.replace(/\D/g, '')) && m.replace(/\D/g, '').length === 13 ? m : '[number]',
      );
  function shrink(file) {
    return new Promise(res => {
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, 2000 / Math.max(img.width, img.height)),
          cv = document.createElement('canvas');
        cv.width = Math.round(img.width * sc);
        cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(img.src);
        res(cv.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => res(null);
      img.src = URL.createObjectURL(file);
    });
  }
  async function aiRead(file, vendor) {
    if (A.demo || !A.sb)
      throw new Error('Reading invoices needs you signed in (not the demo). CSV files and scanning work here.');
    if (A.ai && !A.ai.ready())
      throw new Error(A.ai.offLine('Reading an invoice') + ' CSV files and scanning work here.'); // fact ai.help
    let body;
    if (/^image\//.test(file.type)) {
      const image = await shrink(file);
      if (!image) throw new Error('That photo could not be opened.');
      body = { image, source: vendor };
    } else {
      const buf = await file.arrayBuffer();
      const text =
        /pdf$/i.test(file.name) || file.type === 'application/pdf'
          ? await pdfText(buf)
          : /docx$/i.test(file.name)
            ? await docxText(buf)
            : new TextDecoder().decode(buf);
      if (!text.trim()) throw new Error('No text found in that file. If it is a scan, take a photo of it instead.');
      body = { text: scrub(text), source: vendor };
    }
    const { data, error } = await A.sb.functions.invoke('doc-import', { body });
    if (error) await A.fnThrow('doc-import', error, null, { busy: 'The reader is busy. Try again in a minute.' });
    return {
      lines: (data.items || []).map(it => ({
        id: uid(),
        code: it.isbn || '',
        t: it.title || '',
        a: it.author || '',
        qty: it.quantity || 0,
        cost: it.unit_cost,
        price: it.list_price,
        got: 0,
        bad: 0,
        quote: it.quote || '',
        check: it.isbn ? (it.isbn_valid ? '' : 'Check the ISBN') : '',
      })),
      charges: data.other_charges || [],
      date: data.document_date || '',
    };
  }

  // CSV order exports: match columns by common names.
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
    return rows.filter(r => r.some(x => x.trim()));
  }
  function csvLines(text) {
    const rows = parseCsv(text);
    if (rows.length < 2) return null;
    const hdr = rows[0].map(x => x.trim().toLowerCase());
    const find = (...pats) => hdr.findIndex(x => pats.some(p => p.test(x)));
    const iT = find(/^title$/, /product name/, /^item$/, /item name/, /^product$/, /description/, /^name$/);
    const iC = find(/isbn/, /upc/, /barcode/, /gtin/, /ean/, /^sku$/, /variant sku/, /asin/, /item number/);
    const iQ = find(/^qty/, /quantity/, /units/, /ordered/);
    const iP = find(/wholesale/, /unit cost/, /unit price/, /item price/, /^price$/, /cost/);
    const iR = find(/retail|msrp|list price/);
    if (iT < 0 && iC < 0) return null;
    const num = v => {
      const n = parseFloat(String(v || '').replace(/[$,]/g, ''));
      return isNaN(n) ? null : n;
    };
    return rows
      .slice(1)
      .map(r => ({
        id: uid(),
        code: iC >= 0 ? norm(r[iC]) : '',
        t: iT >= 0 ? r[iT].trim() : '',
        a: '',
        qty: iQ >= 0 ? num(r[iQ]) || 0 : 0,
        cost: iP >= 0 ? num(r[iP]) : null,
        price: iR >= 0 ? num(r[iR]) : null,
        got: 0,
        bad: 0,
        quote: '',
        check: '',
      }))
      .filter(l => l.t || l.code);
  }

  // ---------- screens ----------
  function list(v) {
    v.append(
      head(
        'Stock · ' + A.site().name,
        'Receiving',
        'What you ordered and what actually came in. Check shipments in as you unpack so counts, costs and reorders stay right.',
      ),
    );
    v.lastChild.querySelector('p').classList.add('teach'); // p2: Expert opens it with the title's "?" (expert.js)
    if (!can(LEAD)) {
      v.append(h('div', { class: 'card' }, 'A shift lead, manager or owner checks shipments in.'));
      return;
    }
    const vendors = ((S().people && S().people.vendors && S().people.vendors[S().site]) || []).map(x => x.name);
    // fixp12 (p26): orders placed in the app (running order list, vendor emails) with nothing checked in yet. Starting
    // from one fills in its lines, so the box checks in against the order instead of "Not on the order".
    const AI = window.SSAllIn,
      open = AI && AI.openOrders ? AI.openOrders() : [],
      books = o => o.lines.reduce((a, l) => a + (l.qty || 0), 0);
    if (open.length)
      v.append(
        h(
          'div',
          { class: 'card rcvorders' },
          h('h2', null, 'A box from an order you placed?'),
          h(
            'p',
            { class: 'small muted' },
            'Start from the order: its books fill in, so each one checks in against it.',
          ),
          h(
            'div',
            { class: 'list' },
            open.slice(0, 6).map(o =>
              h(
                'div',
                { class: 'item' },
                h('b', null, o.ven.replace(/ \(.*\)$/, '') + (o.ref ? ' · #' + o.ref : '')),
                h(
                  'span',
                  { class: 'small muted' },
                  (o.date ? 'Placed ' + A.fmtDate(o.date) + ' · ' : '') +
                    books(o) +
                    (books(o) === 1 ? ' book: ' : ' books: ') +
                    o.lines
                      .slice(0, 2)
                      .map(l => l.t || l.code)
                      .join(', ') +
                    (o.lines.length > 2 ? '…' : ''),
                ),
                h(
                  'button',
                  { class: 'btn ghost sm', type: 'button', onclick: () => AI.startOrder(o) },
                  'Check in this order',
                ),
              ),
            ),
          ),
        ),
      );
    const f = h(
      'form',
      { class: 'card grid' },
      h('h2', null, 'New shipment'),
      h(
        'label',
        { class: 'f' },
        'From',
        h('input', {
          type: 'text',
          name: 'ven',
          list: 'rcvVen',
          required: true,
          maxlength: '80',
          placeholder: 'Penguin Random House, Faire: maker name, Amazon…',
        }),
      ),
      h(
        'datalist',
        { id: 'rcvVen' },
        vendors.map(n => h('option', { value: n })),
      ),
      h('label', { class: 'f' }, 'Order or invoice number', h('input', { type: 'text', name: 'ref', maxlength: '60' })),
      h('label', { class: 'f' }, 'Expected by (optional)', h('input', { type: 'date', name: 'eta' })),
      h('button', { class: 'btn', type: 'submit' }, 'Start'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        id = uid();
      const same = open.find(o => o.ref && nref(o.ref) === nref(d.get('ref')));
      if (same) {
        toast('That is order ' + same.ref + ': filled in ' + cnt(same.lines.length).replace('item', 'line') + '.');
        return AI.startOrder(same);
      }
      R().unshift({
        id,
        site: S().site,
        ven: String(d.get('ven')).trim(),
        ref: String(d.get('ref') || '').trim(),
        eta: String(d.get('eta') || ''),
        at: isoDay(new Date()),
        status: 'ordered',
        lines: [],
        charges: [],
        by: A.me(),
      });
      A.save();
      A.go('shipment/' + id);
    });
    v.append(
      f,
      h(
        'div',
        { class: 'row' },
        h('a', { class: 'btn ghost sm', href: '#/damage' }, '🩹 Books came in damaged or missing? Report it'),
      ),
    );
    const rows = here().slice(0, 60);
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Shipments'),
        rows.length
          ? h(
              'div',
              { class: 'list' },
              rows.map(x => {
                return h(
                  'a',
                  { class: 'item', href: '#/shipment/' + x.id },
                  h('b', null, x.ven + (x.ref ? ' · ' + x.ref : '')),
                  h(
                    'span',
                    { class: 'small muted' },
                    A.shipSay(x) +
                      ' · ' +
                      x.lines.filter(l => l.got || l.qty || l.bad).length + // fixp3: a 0-copy mistyped line isn't one
                      ' lines · ' +
                      A.fmtDate(x.at) +
                      (x.eta && x.status === 'ordered' ? ' · expected ' + A.fmtDate(x.eta) : '') +
                      (x.claimBy && !x.claimed ? ' · claim by ' + A.fmtDate(x.claimBy) : '') +
                      (can(MGR) && creditOf(x) ? ' · Credit pending ' + money(creditOf(x)) : ''),
                  ),
                );
              }),
            )
          : h('p', { class: 'muted' }, 'No shipments yet.'),
      ),
    );
    v.append(
      h(
        'div',
        { class: 'card soft' },
        h('h2', null, 'Getting orders in'),
        h(
          'ul',
          { class: 'small teach' }, // p2: Expert tucks the how-to behind a "?" (expert.js)
          h(
            'li',
            null,
            'Penguin Random House and other publishers: save the invoice or packing slip PDF from the email or portal and add it to the shipment. A phone photo of the paper slip works too.',
          ),
          h(
            'li',
            null,
            'Faire: open the order and download its invoice or packing slip, or export orders as CSV, then add the file.',
          ),
          h('li', null, 'Amazon Business: download the order report (CSV) or the invoice PDF and add it.'),
          h('li', null, 'No paperwork? Start the shipment and scan the items as you unpack.'),
        ),
      ),
    );
  }

  async function shipment(v) {
    let x = R().find(s => s.id === A.param());
    // fixw40 (r10): typed Received, Damaged and Cost were gone after Check in. Every edit goes to the copy in the app's
    // state now (a sync can swap in a fresh copy of this shipment), each key saves it, and Check in reads the boxes too.
    const fresh = () => (x = R().find(s => s.id === x.id) || x);
    const lineOf = l => x.lines.find(y => y === l) || x.lines.find(y => y.id === l.id) || l;
    if (!x) {
      v.append(head('Receiving', 'Shipment not found'), h('a', { href: '#/receiving' }, 'Back to Receiving'));
      return;
    }
    const showCost = can(MGR);
    v.append(
      h('a', { href: '#/receiving', class: 'small' }, '← All shipments'),
      head(
        'Receiving · ' + x.ven,
        (x.ref ? x.ref + ' · ' : '') + STATUS[x.status],
        'Started ' + A.fmtDate(x.at) + ' by ' + x.by + '.',
      ),
    );
    // fixp18 (p42): a box started with no number read just "Checked in": type the order, invoice or replacement number
    if (!x.ref && can(LEAD)) {
      const rf = h(
        'form',
        { class: 'row rcvref' },
        h('input', {
          type: 'text',
          name: 'ref',
          maxlength: '60',
          'aria-label': 'Order or invoice number',
          placeholder: 'Order or invoice number',
        }),
        h('button', { class: 'btn ghost sm', type: 'submit' }, 'Save number'),
      );
      rf.addEventListener('submit', e => {
        e.preventDefault();
        const r = String(new FormData(rf).get('ref') || '').trim();
        if (!r) return;
        fresh();
        x.ref = r;
        A.save();
        toast('Saved: ' + r);
        A.route();
      });
      v.append(rf);
    }
    // add lines
    const fi = h('input', {
      type: 'file',
      accept: '.pdf,.docx,.txt,.csv,image/*',
      'aria-label': 'Invoice, packing slip, order CSV or photo',
    });
    // fixw42 (b04): "Reading…", then what it found or "Couldn't read this". Held per shipment outside the screen, so
    // a redraw while the reader works (a sync) can't wipe it, and the lines go to the current copy of the shipment.
    const msg = h('div', { class: 'small rcvread', 'aria-live': 'polite' });
    const sayRead = () => {
      const r = reading[x.id];
      if (!r || Date.now() - r.at > 6e5) return msg.replaceChildren();
      if (r.st === 'busy') return msg.replaceChildren(h('p', { class: 'msg' }, 'Reading ' + r.name + '…'));
      if (r.st === 'ok')
        return msg.replaceChildren(
          h(
            'p',
            { class: 'msg' },
            'Found ' +
              cnt(r.n).replace('item', 'line') +
              ': ' +
              r.titles.slice(0, 3).join(', ') +
              (r.n > 3 ? ' and ' + (r.n - 3) + ' more' : '') +
              '. Check them below.',
          ),
        );
      msg.replaceChildren(h('p', { class: 'msg err' }, "Couldn't read this. Scan the items or type them."));
      if (r.why) msg.append(h('p', { class: 'small muted' }, r.why));
    };
    sayRead();
    const readFile = async file => {
      if (!file) return;
      const id = x.id;
      reading[id] = { st: 'busy', name: file.name || 'the photo', at: Date.now() };
      sayRead();
      let got = null,
        why = '';
      try {
        if (/csv$/i.test(file.name) || file.type === 'text/csv') {
          const lines = csvLines(await file.text());
          if (!lines) throw new Error('No product columns found in that CSV.');
          got = { lines, charges: [] };
        } else got = await aiRead(file, x.ven);
      } catch (e) {
        why = (e && e.message) || '';
      }
      const y = R().find(s => s.id === id);
      if (got && got.lines.length && y) {
        y.lines.push(...got.lines);
        y.charges.push(...got.charges);
        if (got.date && !y.docDate) y.docDate = got.date;
        y.file = file.name;
        A.save();
        reading[id] = { st: 'ok', n: got.lines.length, titles: got.lines.map(l => l.t || l.code), at: Date.now() };
      } else reading[id] = { st: 'fail', why, at: Date.now() };
      fi.value = '';
      const onIt = String(location.hash).split('?')[0] === '#/shipment/' + id;
      if (onIt && ((got && got.lines.length) || !msg.isConnected)) A.route();
      else if (msg.isConnected) sayRead();
    };
    fi.addEventListener('change', () => readFile(fi.files[0]));
    // the paper packing slip: straight from the camera on a phone or tablet
    const slipPhoto = async () => {
      const p = await A.scanner.photo({ max: 2000, quality: 0.85, file: true });
      if (p) readFile(p.file);
    };
    // fixp12 (p26): every check-in ends on a Done step: who these books are for
    if (x.status === 'done') v.append(...doneBits(x));
    // fixp12 (p26): typed by hand with the number of an order placed in the app: fill in what was ordered
    const ord =
      x.status !== 'done' && !x.lines.some(l => l.qty) && window.SSAllIn && SSAllIn.orderFor
        ? SSAllIn.orderFor(x.ref)
        : null;
    const fillIn = () => {
      fresh();
      ord.lines.forEach(o => {
        const l = x.lines.find(z => (z.code && norm(z.code) === norm(o.code)) || (z.t && wkey(z.t) === wkey(o.t)));
        if (l) {
          l.qty = o.qty;
          if (!l.t) l.t = o.t;
          if (l.check === NOT_ON) delete l.check;
        } else
          x.lines.push({
            id: uid(),
            code: o.code,
            t: o.t,
            a: '',
            qty: o.qty,
            cost: null,
            price: null,
            got: 0,
            bad: 0,
            quote: '',
            check: '',
          });
      });
      x.fromArrival = x.fromArrival || ord.g.orders[0].id;
      A.save();
      toast('Filled in ' + cnt(ord.lines.length).replace('item', 'line') + ' from order ' + ord.ref);
      A.route();
    };
    if (ord && ord.lines.length)
      v.append(
        h(
          'div',
          { class: 'card soft rcvfill' },
          h(
            'p',
            null,
            h('b', null, 'This is order ' + ord.ref + ' from ' + ord.ven.replace(/ \(.*\)$/, '') + '.'),
            ' Placed ' +
              (ord.date ? A.fmtDate(ord.date) : 'in the app') +
              ', ' +
              cnt(ord.lines.length).replace('item', 'line') +
              '.',
          ),
          h('button', { class: 'btn sm', type: 'button', onclick: fillIn }, 'Fill in what was ordered'),
        ),
      );
    if (x.status !== 'done')
      v.append(
        h(
          'div',
          { class: 'card grid' },
          h('h2', null, '1. What was ordered'),
          h('label', { class: 'f' }, 'Add the invoice, packing slip or order file (PDF, Word, CSV or a photo)', fi),
          h(
            'div',
            { class: 'row' },
            h('button', { class: 'btn ghost sm', type: 'button', onclick: slipPhoto }, '📸 Photo of the packing slip'),
          ),
          msg,
          h(
            'p',
            { class: 'small muted' },
            'The reader lists each line with a short quote so you can check it. Nothing is final until you check it in.',
          ),
        ),
      );
    // check in by scanning
    const cat = await (A.countCatalog ? A.countCatalog().catch(() => null) : null);
    const titleOf = code => {
      if (!cat) return '';
      const k = cat.codes[code];
      return k && cat.items[k] ? cat.items[k].t : '';
    };
    const sf = A.scanner.field(raw => checkIn(raw), {
        placeholder: 'Scan or type each item as you unpack, then Enter',
      }),
      inp = sf.input;
    const last = h('p', { class: 'msg big', 'aria-live': 'polite' }, 'Ready.');
    function checkIn(raw) {
      fresh();
      if (x.status === 'done') return toast('This shipment is already checked in');
      const code = norm(raw);
      if (!code) return;
      let l = x.lines.find(l => norm(l.code) === code);
      const t0 = titleOf(code) || typedT(code);
      // fixp12 (p26): a line from the order with no ISBN, and this code's title is the same book
      if (!l && t0) {
        l = x.lines.find(z => z.qty > 0 && /^t:/i.test(String(z.code || '')) && wkey(z.t) === wkey(t0));
        if (l) l.code = code;
      }
      if (!l) {
        l = {
          id: uid(),
          code,
          t: titleOf(code) || '',
          a: '',
          qty: 0,
          cost: null,
          price: null,
          got: 0,
          bad: 0,
          quote: '',
          check: NOT_ON,
        };
        x.lines.push(l);
        if (!l.t)
          lookTitle(x.id, code, b => {
            if (b && last.isConnected && last.textContent.includes(code))
              last.textContent = last.textContent.replace(code, b.title);
            if (box.isConnected) redraw();
          });
      }
      l.got = (l.got || 0) + 1;
      if (x.status === 'ordered') {
        x.status = 'arrived';
        x.arrivedAt = x.arrivedAt || isoDay(new Date());
      }
      A.save();
      last.textContent =
        (!l.qty ? '⚠ Not on the order: ' : l.got > l.qty ? '⚠ Extra: ' : '✓ ') +
        (l.t || code) +
        ' · ' +
        l.got +
        (l.qty ? ' of ' + l.qty : '');
      last.className = 'msg big' + ((l.qty && l.got > l.qty) || !l.qty ? ' err' : '');
      draw();
    }
    if (x.status !== 'done')
      v.append(
        h(
          'div',
          { class: 'card grid' },
          h('h2', null, '2. Check in what arrived'),
          inp,
          last,
          h('div', { class: 'row' }, sf.cam),
          sf.box,
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => {
                  fresh();
                  x.lines.forEach(l => (l.got = Math.max(l.got || 0, l.qty || 0)));
                  if (x.status === 'ordered') x.status = 'arrived';
                  A.save();
                  draw();
                },
              },
              'Everything on the list arrived',
            ),
          ),
          x.file ? null : addOrdered(),
        ),
      );
    // fixp18 (p42): no packing list: a book that was ordered but isn't in the box goes on as Ordered N, Received 0
    function addOrdered() {
      const tIn = h('input', {
          type: 'text',
          maxlength: '200',
          autocomplete: 'off',
          'aria-label': 'Title or ISBN ordered',
        }),
        nIn = h('input', {
          type: 'number',
          min: '1',
          value: '1',
          'aria-label': 'How many ordered',
          style: 'width:5em',
        });
      const f = h(
        'form',
        { class: 'grid rcvaddord', hidden: true },
        h('label', { class: 'f' }, 'Title or ISBN', tIn),
        h('label', { class: 'f' }, 'How many ordered', nIn),
        h('button', { class: 'btn sm', type: 'submit' }, 'Add the line'),
      );
      f.addEventListener('submit', e => {
        e.preventDefault();
        fresh();
        const v0 = tIn.value.trim(),
          n = Math.max(1, Math.round(+nIn.value || 1)),
          code = isbnLike(v0) ? norm(v0) : 't:' + v0.toLowerCase();
        if (!v0) return tIn.focus();
        let l = x.lines.find(y => norm(y.code) === norm(code) || (!isbnLike(v0) && y.t && wkey(y.t) === wkey(v0)));
        if (l) {
          l.qty = n;
          if (l.check === NOT_ON) delete l.check;
        } else {
          l = {
            id: uid(),
            code,
            t: isbnLike(v0) ? '' : v0,
            a: '',
            qty: n,
            cost: null,
            price: null,
            got: 0,
            bad: 0,
            quote: '',
            check: '',
          };
          x.lines.push(l);
          if (isbnLike(v0)) lookTitle(x.id, code, () => box.isConnected && redraw());
        }
        A.save();
        tIn.value = '';
        nIn.value = '1';
        toast('Added: ' + nameOf(l.t, l.code) + ', ' + n + ' ordered');
        draw();
        tIn.focus();
      });
      const open = h(
        'button',
        {
          class: 'btn ghost sm',
          type: 'button',
          'aria-expanded': 'false',
          onclick: e => {
            f.hidden = !f.hidden;
            e.currentTarget.setAttribute('aria-expanded', String(!f.hidden));
            if (!f.hidden) tIn.focus();
          },
        },
        '+ Add a line you ordered (not in the box)',
      );
      return h('div', null, h('div', { class: 'row' }, open), f);
    }
    // lines table
    const box = h('div', { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Shipment lines' });
    // Typing Received then tapping Damaged: redrawing the table at once would replace the box just tapped and lose
    // what's typed next (playtest Dec 9). Redraw only once the focus has left the table.
    const redraw = () =>
      setTimeout(() => {
        if (box.contains(document.activeElement) && document.activeElement !== box) tot.textContent = summary();
        else draw();
      }, 0);
    box.addEventListener('focusout', () =>
      setTimeout(() => {
        if (box.contains(document.activeElement)) return;
        if (x.status === 'done' && box.dataset.fixed)
          A.route(); // a fixed count: the claim card follows
        else draw();
      }, 0),
    );
    // fixw41: one record per round of typing in a box (each key saves the count, so the record follows it), closed
    // when the box is left; then "Saved. The owner sees this change." with Undo. Kept outside draw() so a redraw
    // that swaps the box keeps adding to the same record.
    const typing = {};
    const fixOf = id => (x.fixLog || []).find(e => e.id === id);
    function track(ln, k, was, v, cf) {
      const key = shipKey(ln) + '|' + k,
        m = (typing[key] = typing[key] || { from: was, cf });
      let e = m.id && fixOf(m.id);
      if (!e) {
        e = A.shipFix.add(x, ln, k, m.from, v, m.cf);
        if (m.id) e.id = m.id;
        m.id = e.id;
      }
      e.to = v;
      A.shipFix.claim(x, e, m.cf);
    }
    function closeFix(l, k) {
      const key = shipKey(lineOf(l)) + '|' + k,
        m = typing[key];
      if (!m) return;
      delete typing[key];
      fresh();
      const e = fixOf(m.id);
      if (!e) return;
      // typed back to what it was: nothing changed, so no record
      if (e.to === e.from && !('claimFrom' in e)) {
        x.fixLog = x.fixLog.filter(y => y !== e);
        return A.save();
      }
      A.shipFix.toast(x, [e], () => A.route());
    }
    function draw() {
      fresh();
      const tb = h('tbody');
      x.lines.forEach(l => {
        // fixp2 (b04): the labels follow every key typed ("Not on the order" stayed until a reload)
        const chk = h('span', { class: 'rcvchk' }),
          st = h('td', { class: 'rcvst', 'data-l': '' });
        const paint = () => {
          const ln = lineOf(l),
            short = (ln.qty || 0) - (ln.got || 0);
          chk.replaceChildren(
            ln.check && !(ln.check === NOT_ON && ln.qty) ? h('span', { class: 'chip amber' }, ln.check) : '',
          );
          st.replaceChildren(
            ...[
              // fixw42 (b04): "3 damaged" and "4 short" say what is wrong; OK only when nothing is
              short > 0 ? h('span', { class: 'chip amber' }, short + ' short') : null,
              short < 0 && ln.qty ? h('span', { class: 'chip amber' }, -short + ' extra') : null,
              ln.bad > 0 ? h('span', { class: 'chip amber' }, ln.bad + ' damaged') : null,
              ln.qty && !short && !(ln.bad > 0) ? h('span', { class: 'chip calm' }, 'OK') : null,
              x.status !== 'done'
                ? h(
                    'button',
                    {
                      class: 'linkbtn small',
                      type: 'button',
                      onclick: () => {
                        fresh();
                        x.lines = x.lines.filter(y => y !== lineOf(l));
                        A.save();
                        draw();
                      },
                    },
                    'Remove',
                  )
                : null,
            ].filter(Boolean),
          );
        };
        const keep = (k, el) => {
          fresh();
          const ln = lineOf(l),
            v = el.value === '' ? null : +el.value;
          if (el.validity && el.validity.badInput) return;
          if (ln[k] === v || (v != null && isNaN(v))) return;
          const was = ln[k],
            cf = x.claimBy || null;
          ln[k] = v;
          // fixw42 (b04): a typed Ordered means the line is on the order after all
          if (k === 'qty' && v > 0 && ln.check === NOT_ON) delete ln.check;
          if (x.status === 'done') {
            reclaim(x);
            box.dataset.fixed = '1';
            if (k === 'got' || k === 'bad') track(ln, k, was, v, cf);
          }
          A.save();
          paint();
          tot.textContent = summary();
        };
        // after check-in a manager can still fix Received and Damaged (the claim date follows); the rest stays as it was
        const fixable = k => x.status !== 'done' || (can(MGR) && (k === 'got' || k === 'bad'));
        const numIn = (k, w) =>
          h('input', {
            type: 'number',
            min: '0',
            step: k === 'cost' ? '0.01' : '1',
            value: l[k] == null ? '' : String(l[k]),
            style: 'width:' + w,
            'aria-label':
              ({ qty: 'Ordered', got: 'Received', bad: 'Damaged', cost: 'Cost each' }[k] || k) +
              ' for ' +
              (l.t || l.code),
            'data-k': k,
            'data-lid': l.id || '',
            disabled: !fixable(k),
            oninput: e => keep(k, e.target),
            onchange: e => {
              keep(k, e.target);
              redraw();
            },
            // the app also saves after a typing pause (a change event), so the record closes only when the box is left
            onblur: () => closeFix(l, k),
          });
        paint();
        const named = l.t || typedT(l.code);
        tb.append(
          h(
            'tr',
            null,
            h(
              'td',
              null,
              h(
                'div',
                null,
                named ||
                  (l.code
                    ? [
                        h('b', null, (isbnLike(l.code) ? 'ISBN ' : 'Item ') + l.code),
                        looking.has(norm(l.code)) ? ' (looking up the title…)' : ' (' + noTitleWhy(l.code) + ')',
                      ]
                    : h('i', null, 'No title or code yet')),
              ),
              !named && l.code && (x.status !== 'done' || can(MGR)) ? titleIn(x, l) : null,
              h('div', { class: 'small muted' }, [named ? l.code : '', l.a].filter(Boolean).join(' · ')),
              chk,
              l.quote ? h('div', { class: 'small muted' }, '“' + l.quote + '”') : null,
            ),
            h('td', { 'data-l': 'Ordered' }, numIn('qty', '4.5em')),
            h('td', { 'data-l': 'Received' }, numIn('got', '4.5em')),
            h('td', { 'data-l': 'Damaged' }, numIn('bad', '4em')),
            showCost ? h('td', { 'data-l': 'Cost each' }, numIn('cost', '6em')) : null,
            st,
          ),
        );
      });
      box.replaceChildren(
        x.lines.length
          ? h(
              'table',
              // fixp2 (b04): on a phone each line is a card, so Damaged and Cost are never off the screen
              { class: 't daystack rcvtable' },
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  h('th', null, 'Item'),
                  h('th', null, 'Ordered'),
                  h('th', null, 'Received'),
                  h('th', null, 'Damaged'),
                  showCost ? h('th', null, 'Cost each') : null,
                  h('th', null, ''),
                ),
              ),
              tb,
            )
          : h('p', { class: 'muted' }, 'No lines yet.'),
      );
      tot.textContent = summary();
    }
    const summary = () => {
      const exp = x.lines.reduce((a, l) => a + (l.qty || 0), 0),
        got = x.lines.reduce((a, l) => a + (l.got || 0), 0),
        bad = x.lines.reduce((a, l) => a + (l.bad || 0), 0),
        cost = x.lines.reduce((a, l) => a + (l.qty || l.got || 0) * (l.cost || 0), 0),
        extra = x.charges.reduce((a, c) => a + (c.amount || 0), 0);
      // fixp2 (p07): "7 of 0 received" when nothing was ordered
      return (
        (exp ? got + ' of ' + exp + ' received' : got ? got + ' received (not on an order)' : 'Nothing received yet') +
        (bad ? ' · ' + bad + ' damaged' : '') +
        (showCost && cost ? ' · goods ' + money(cost) + (extra ? ' + ' + money(extra) + ' shipping and fees' : '') : '')
      );
    };
    const tot = h('p', { class: 'small' }, '');
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Lines'),
        tot,
        x.status === 'done' && can(MGR)
          ? h('p', { class: 'small muted rcvfix' }, 'Count wrong? Fix Received or Damaged below. It saves as you type.')
          : null,
        box,
        // fixw41: the owner sees every count changed after check-in (who, when, old and new)
        S().tier === 'owner' && (x.fixLog || []).length
          ? h(
              'div',
              { class: 'rcvlog' },
              h('p', { class: 'small' }, h('b', null, 'Changed after check-in:')),
              h(
                'ul',
                { class: 'small' },
                x.fixLog.map(e =>
                  h(
                    'li',
                    null,
                    A.shipFix.say(e) +
                      ' by ' +
                      String(e.by || 'someone').replace(' (sample)', '') +
                      ', ' +
                      A.fmtTime(e.at),
                  ),
                ),
              ),
            )
          : null,
      ),
    );
    draw();
    // lines scanned before the lookup could answer (or read off a slip without a title) get theirs now
    x.lines
      .filter(l => !l.t && l.code)
      .slice(0, 20)
      .forEach(l =>
        lookTitle(x.id, norm(l.code), b => {
          // the screen may have been drawn again while the lookup ran: draw the one on show
          if (box.isConnected) redraw();
          else if (b && String(location.hash).split('?')[0] === '#/shipment/' + x.id) A.route();
        }),
      );
    // finish
    if (x.status !== 'done' && can(LEAD)) {
      const toExp = h('input', { type: 'checkbox', checked: showCost });
      // fixp18 (p42): an invoice on terms is a bill to pay by its due day (Bills and accounts), not spent on arrival
      const tm = termsOf(x.ven),
        dueIn = h('input', {
          type: 'date',
          name: 'rcvdue',
          'aria-label': 'Due on',
          value: A.addDays(isoDay(new Date()), tm.days),
        }),
        paidR = h('input', { type: 'radio', name: 'rcvwhen', value: 'paid', checked: tm.now }),
        dueR = h('input', { type: 'radio', name: 'rcvwhen', value: 'due', checked: !tm.now }),
        payBox =
          showCost && A.billAdd
            ? h(
                'div',
                { class: 'row paidwhen rcvpaid', role: 'radiogroup', 'aria-label': 'Paid yet?' },
                h('label', { class: 'small' }, paidR, ' Paid already'),
                h('label', { class: 'small' }, dueR, ' Not paid yet, due on '),
                dueIn,
              )
            : null;
      if (payBox) toExp.addEventListener('change', () => (payBox.hidden = !toExp.checked));
      v.append(
        h(
          'div',
          { class: 'card grid' },
          h('h2', null, '3. Finish'),
          showCost
            ? h('label', { class: 'checkrow' }, toExp, 'Add this invoice to Expenses (Inventory purchases)')
            : null,
          payBox,
          h(
            'p',
            { class: 'small muted' },
            'Short or damaged items: ' +
              ruleFor(x.ven).name +
              ' gives you ' +
              ruleFor(x.ven).days +
              " days from delivery to report them, so the app sets a claim date. Keep the box and take photos. Damaged stock you can't get credit for can be logged under Tax records as a write-off.",
          ),
          h('a', { class: 'btn ghost sm', href: '#/damage/' + x.id }, 'Report damage now'),
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => {
                fresh();
                box.querySelectorAll('input[data-k]').forEach(el => {
                  const ln = x.lines.find(y => y.id && y.id === el.dataset.lid),
                    v = el.value === '' ? null : +el.value;
                  if (ln && !isNaN(v)) ln[el.dataset.k] = v;
                });
                if (!x.lines.some(l => l.got)) return toast('Nothing has been checked in yet');
                const due = payBox && toExp.checked && dueR.checked ? dueIn.value : '';
                if (payBox && toExp.checked && dueR.checked && !due) return toast('Pick the day the invoice is due.');
                finish(x, showCost && toExp.checked, due);
                A.timing && A.timing.unit(x.lines.reduce((a, l) => a + (l.got || 0), 0));
                // fixp12 (p26): series holds and "tell me when it's in", the same as Done checking in on the front desk
                const n = heldNow(x);
                A.save();
                toast(
                  'Checked in' +
                    (due ? '. Bill due ' + sd(due) + ' is in Bills and accounts' : '') +
                    (n
                      ? '. ' +
                        (can(MGR) ? n + ' for customers: see the top.' : heldSay(n) + ': a manager will text them.')
                      : ''),
                );
                A.route();
              },
            },
            'Check in shipment',
          ),
        ),
      );
    }
    if (x.status === 'done' && x.claimBy) v.append(claimCard(x));
    if (x.status === 'done' && can(MGR)) {
      const pc = billLater(x);
      if (pc) v.append(pc);
    }
    if (x.status === 'done')
      v.append(
        h(
          'div',
          { class: 'card grid' },
          h('h2', null, 'Update Shopify'),
          h(
            'p',
            { class: 'small muted teach' }, // fixp3: Expert tucks the how-to behind its ?
            'Download a file that adds the good copies to your Shopify counts. It uses the inventory export loaded under Stock count, so load a fresh one first if it is old.',
          ),
          h(
            'div',
            { class: 'row' },
            h('button', { class: 'btn', type: 'button', onclick: () => shopifyFile(x, cat) }, 'Download Shopify file'),
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () =>
                  download(
                    'received-' + (x.ven + '-' + (x.ref || x.at)).replace(/\W+/g, '-').toLowerCase() + '.csv',
                    'text/csv',
                    toCsv([
                      ['Code', 'Title', 'Ordered', 'Received', 'Damaged', 'Cost each'],
                      ...x.lines.map(l => [
                        l.code,
                        l.t,
                        l.qty || 0,
                        l.got || 0,
                        l.bad || 0,
                        l.cost == null ? '' : l.cost,
                      ]),
                    ]),
                  ),
              },
              'Download received list',
            ),
          ),
        ),
      );
  }

  // Damage and shortage claims: each vendor's own window, steps and remedies. Checked against the vendor's pages
  // on the date shown; re-check when a vendor changes its site (the monthly guides re-check covers these too).
  // Anything else falls back to the freight rule of thumb (ABA/PartnerShip): hidden damage or shortage within 5 days of delivery.
  const CLAIM_RULES = [
    {
      id: 'faire',
      match: /faire/i,
      name: 'Faire',
      days: 14,
      where: 'Faire',
      how: [
        'Open Faire > Orders (account menu, top right) and find the order.',
        'Tap Report issue > Issues with items, then pick the damaged product.',
        'Pick Damaged in transit and type how many copies.',
        'Add a photo and a description (15 characters or more), then pick Replace items or Get a refund.',
        'Check the summary and tap Submit.',
      ],
      wants: {
        replace:
          "Replace items: the maker sends new copies and Faire pays the shipping. You're charged when the new ones ship; the damaged ones come off.",
        refund:
          'Get a refund: paid orders go back to your card or bank in 7 to 10 business days. On net-60 terms the damaged copies just come off the invoice.',
      },
      need: 'At least one photo per product and a short description.',
      keep: 'Keep the copies and the box for 14 days after you report, in case the maker asks.',
      note: "Ordered a publisher's books on Faire (HarperCollins, Macmillan and others)? Report it on Faire, not with the publisher.",
      url: 'https://www.faire.com/support/articles/57206540169371',
      checked: '2026-12-04',
    },
    {
      id: 'prh',
      match: /penguin|random house|\bprh\b/i,
      name: 'Penguin Random House',
      days: 10,
      where: 'PRH Self-Service',
      how: [
        'Sign in to PRH Self-Service and open the invoice the books came on.',
        'Click Place Claim at the top of the invoice: for each ISBN, type how many copies were damaged or missing and tick replacement if you want new copies (no tick means a refund).',
        'You get one claim per invoice, so put every bad line in it. To change it, add to it, or report extra books, call PRH Customer Service.',
      ],
      wants: {
        replace: 'Tick replacement on each line.',
        refund: 'Leave replacement unticked: you get a refund (a credit against your account).',
      },
      need: 'The invoice, ISBNs, quantities. Keep photos in case they ask.',
      keep: 'Keep the books and the box until the claim is settled. Extra or unordered books need no claim: you may donate or destroy them.',
      unsure:
        "PRH order confirmations (Dec 2026) say claims are due within 30 days of receipt; PRH's earlier retail terms said 10. The app reminds you at 10 to be safe.",
      url: 'https://selfservice-help.penguinrandomhouse.biz/invoices-credits-and-claims/',
      checked: '2026-12-04',
    },
    {
      id: 'amazon',
      match: /amazon/i,
      name: 'Amazon',
      days: 30,
      where: 'Amazon',
      how: [
        'Open Your Orders on Amazon and find the order.',
        'Tap Return or replace items, pick the item, and choose the reason that says it arrived damaged.',
        'Pick a replacement or a refund and follow the return label steps.',
      ],
      wants: { replace: 'Pick Replace item.', refund: 'Pick a refund to the original payment.' },
      need: 'The order number. Photos help if a seller disputes it.',
      keep: 'Keep the item and box until the return is done.',
      unsure: "30 days is Amazon's usual return window; some items and sellers differ, so do it as soon as you can.",
      checked: '2026-12-04',
    },
  ];
  const FALLBACK = {
    id: 'other',
    name: 'the vendor',
    days: 5,
    where: 'the vendor',
    how: [
      "Email or call the vendor's customer service with the order or invoice number.",
      'List each damaged or missing item: ISBN, title, how many, what is wrong.',
      'Attach photos of each damaged copy and of the box and label.',
      'Say what you want: replacement copies or a credit.',
    ],
    wants: { replace: 'Ask for replacement copies.', refund: 'Ask for a credit on your account.' },
    need: 'Order or invoice number, ISBNs, quantities, photos.',
    keep: 'Keep the books and the box until the claim is settled.',
    unsure:
      "Every vendor has its own window. Five days is the safe rule for freight damage; publishers often allow more, but don't count on it.",
    checked: '2026-12-04',
  };
  const baseRule = ven => CLAIM_RULES.find(r => r.match.test(ven || '')) || FALLBACK;
  A.claimRule = baseRule;
  // allin.js may wrap A.claimRule so the vendor's own claim window (vendors.claim_days) wins; always read through it.
  const ruleFor = ven => (A.claimRule || baseRule)(ven);
  const deliveredOn = x => (x.arrivedAt || x.doneAt || x.at || isoDay(new Date())).slice(0, 10);
  const claimDue = x => A.addDays(deliveredOn(x), ruleFor(x.ven).days);
  const daysLeft = day =>
    Math.round((new Date(day + 'T12:00:00') - new Date(isoDay(new Date()) + 'T12:00:00')) / 864e5);
  // With no packing list or order on file (every Ordered is 0) nothing is "extra": the box is simply what came.
  const problems = x => {
    const listed = x.lines.some(l => l.qty);
    return x.lines.reduce(
      (a, l) => ({
        short: a.short + Math.max(0, (l.qty || 0) - (l.got || 0)),
        bad: a.bad + (l.bad || 0),
        extra: a.extra + (listed ? Math.max(0, (l.got || 0) - (l.qty || 0)) : 0),
      }),
      { short: 0, bad: 0, extra: 0 },
    );
  };
  function claimCard(x) {
    const p = problems(x),
      left = Math.round((new Date(x.claimBy + 'T12:00:00') - new Date(isoDay(new Date()) + 'T12:00:00')) / 864e5);
    const card = h(
      'div',
      { class: 'card grid' },
      h('h2', null, x.claimed ? 'Claim sent' : 'Claim with the vendor'),
      h(
        'p',
        null,
        [
          p.short ? p.short + ' short' : '',
          p.bad ? p.bad + ' damaged' : '',
          p.extra ? p.extra + " extra (tell them, so you aren't billed twice)" : '',
        ]
          .filter(Boolean)
          .join(' · '),
      ),
      x.claimed
        ? h(
            'p',
            { class: 'small muted' },
            'Sent ' +
              A.fmtDate(x.claimed.at.slice(0, 10)) +
              ' by ' +
              x.claimed.by +
              (x.claimed.note ? ' · ' + x.claimed.note : ''),
          )
        : h(
            'p',
            null,
            h(
              'span',
              { class: 'chip ' + (left < 0 ? 'red' : left <= 2 ? 'amber' : '') },
              left < 0
                ? 'Claim date passed ' + A.fmtDate(x.claimBy)
                : 'Claim by ' + A.fmtDate(x.claimBy) + ' (' + left + ' day' + (left === 1 ? '' : 's') + ' left)',
            ),
          ),
    );
    // fixw42 (b04): the invoice is billed in full, so say what should come back
    const cr = can(MGR) ? creditOf(x) : 0;
    if (cr)
      card.append(
        h(
          'p',
          null,
          h('span', { class: 'chip amber crpend' }, 'Credit pending ' + money(cr)),
          ' ',
          h('span', { class: 'small muted' }, 'Expenses has the full invoice until it comes.'),
        ),
      );
    // fixp18 (p42): "Credit came" asks how much, then it is in Money (creditAsk)
    const askSlot = h('div', { class: 'crslot' });
    if (cr && x.claimed)
      card.append(
        h(
          'div',
          { class: 'row' },
          [
            ['credited', 'Credit came'],
            ['replaced', 'New copies came'],
            ['denied', 'Vendor said no'],
          ].map(([k, t]) =>
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => {
                  if (k === 'credited')
                    return askSlot.replaceChildren(
                      creditAsk(
                        x,
                        (x.claims || []).filter(c => !c.outcome),
                        true,
                        () => askSlot.replaceChildren(),
                      ),
                    );
                  x.settled = { k, at: new Date().toISOString(), by: A.me() };
                  A.save();
                  toast(OUTCOME[k]);
                  A.route();
                },
              },
              t,
            ),
          ),
        ),
        askSlot,
      );
    if (x.settled && x.claimed)
      card.append(
        h('p', { class: 'small muted' }, OUTCOME[x.settled.k] + ' · ' + A.fmtDate(x.settled.at.slice(0, 10))),
      );
    if (can(MGR)) card.append(...creditLines(x));
    // fixp18 (p42): the invoice on terms: what to pay once the credit is off
    const bl = can(MGR) ? billFor(x) : null;
    if (bl && +bl.balance > 0)
      card.append(
        h(
          'p',
          { class: 'small rcvbill' },
          'Bill ' +
            money(+bl.balance) +
            ' due ' +
            sd(bl.due) +
            (cr
              ? ': pay ' + money(Math.max(0, +bl.balance - cr)) + ' if the ' + money(cr) + ' credit comes first.'
              : '.'),
        ),
      );
    // fixp18 (p42): the shipment links to its claim page
    if (x.claimed || (x.claims || []).length)
      card.append(h('a', { class: 'small', href: '#/damage/' + x.id }, 'Open the claim ›'));
    if (!x.claimed && can(LEAD)) {
      const f = h(
        'form',
        { class: 'row' },
        h('input', {
          type: 'text',
          name: 'n',
          maxlength: '140',
          'aria-label': 'Claim note',
          placeholder: 'Who you contacted, claim number',
        }),
        h('button', { class: 'btn sm', type: 'submit' }, 'Mark claim sent'),
      );
      f.addEventListener('submit', e => {
        e.preventDefault();
        x.claimed = { at: new Date().toISOString(), by: A.me(), note: String(new FormData(f).get('n') || '').trim() };
        A.save();
        toast('Claim marked as sent');
        A.route();
      });
      card.append(
        h('a', { class: 'btn', href: '#/damage/' + x.id }, 'Write the claim step by step'),
        f,
        h(
          'p',
          { class: 'small muted' },
          'Include the order number, the lines, and your photos. Credit usually comes on a later invoice.',
        ),
      );
    }
    // damage photos taken at check-in (kept on the device that took them, like receipt photos)
    const ids = x.lines.flatMap(l => l.badPhotos || []);
    if (ids.length && A.photos) {
      const strip = h('div', { class: 'damagephotos' });
      card.append(h('p', { class: 'small' }, ids.length + ' damage photo' + (ids.length > 1 ? 's' : '') + ':'), strip);
      ids.forEach(async id => {
        const d = await A.photos.get(id).catch(() => null);
        strip.append(
          d
            ? h(
                'a',
                { href: d, download: 'damage-' + (x.ref || x.ven).replace(/\W+/g, '-') + '-' + id + '.jpg' },
                h('img', { src: d, alt: 'Damage photo, tap to save' }),
              )
            : h('span', { class: 'small muted' }, '(on another device)'),
        );
      });
    }
    return card;
  }

  // a count fixed after check-in: the claim date comes or goes with the short, damaged and extra copies
  function reclaim(x) {
    const p = problems(x);
    if (p.short || p.bad || p.extra) x.claimBy = x.claimBy || claimDue(x);
    else if (!x.claimed) delete x.claimBy;
  }
  // fixw41 (security read v428): Received or Damaged changed after check-in keeps a record on the shipment (x.fixLog):
  // who (person id + name), when, which line, the old and new count, and the claim date it moved. Add-only: no screen
  // changes or removes a record, and Undo adds one more. The owner sees them on the shipment and in Changes.
  const FIX_K = { got: 'Received', bad: 'Damaged' };
  const shipKey = l => l.id || l.code || '';
  const shipFix = {
    add(x, l, k, from, to, claimFrom) {
      const e = {
        id: uid(),
        at: new Date().toISOString(),
        by: A.me(),
        byId: ((A.whoNow && A.whoNow()) || {}).id || (A.myPay || {}).id || null,
        line: shipKey(l),
        t: l.t || l.code || 'an item',
        k,
        from: from == null ? null : from,
        to: to == null ? null : to,
      };
      shipFix.claim(x, e, claimFrom);
      (x.fixLog = Array.isArray(x.fixLog) ? x.fixLog : []).push(e);
      return e;
    },
    // the claim date this change moved (only when it moved)
    claim(x, e, claimFrom) {
      const a = claimFrom || null,
        b = x.claimBy || null;
      if (a !== b) Object.assign(e, { claimFrom: a, claimTo: b });
      else {
        delete e.claimFrom;
        delete e.claimTo;
      }
    },
    say(e) {
      const n = v => (v == null ? 'empty' : String(v));
      return (
        (e.undo ? 'Undo: ' : '') +
        FIX_K[e.k] +
        ' ' +
        n(e.from) +
        ' → ' +
        n(e.to) +
        ' for ' +
        e.t +
        ('claimFrom' in e
          ? e.claimTo
            ? ' (claim date now ' + A.fmtDate(e.claimTo) + ')'
            : ' (no claim date now)'
          : '')
      );
    },
    // put the counts back (newest first); the claim date goes back only where the change moved it
    undo(id, recs) {
      const x = R().find(s => s.id === id);
      if (!x) return;
      recs
        .slice()
        .reverse()
        .forEach(e => {
          const ln = x.lines.find(l => shipKey(l) === e.line);
          if (!ln) return;
          const was = ln[e.k],
            cf = x.claimBy || null;
          ln[e.k] = e.from;
          if ('claimFrom' in e) {
            if (e.claimFrom) x.claimBy = e.claimFrom;
            else if (!x.claimed) delete x.claimBy;
          }
          shipFix.add(x, ln, e.k, was, e.from, cf).undo = e.id;
        });
      A.save();
    },
    toast(x, recs, after) {
      const id = x.id;
      A.undoToast(
        S().tier === 'owner'
          ? 'Saved. It shows on the shipment as changed after check-in.'
          : 'Saved. The owner sees this change.',
        () => {
          shipFix.undo(id, recs);
          toast('Taken back. The owner sees that too.');
          if (after) after();
        },
        12000,
        'Undo',
        { item: 'shipfix:' + id },
      );
    },
  };
  A.shipFix = shipFix;
  // fixp2 (p07): a manager finishes a front-desk count on the delivery screen too (frontdesk.js), the same way
  A.shipFinish = (x, toExp, due) => {
    finish(x, toExp, due);
    if (A.timing) A.timing.unit(x.lines.reduce((a, l) => a + (l.got || 0), 0));
    A.save();
  };
  // fixp12 (p26): who the books in a finished box are for. A manager or the owner: names (customer memory), and watch
  // items are marked In; anyone else: a count only, and the managers get one note (the same as the front desk's Done).
  const heldSay = n => (n === 1 ? '1 is held for a customer' : n + ' are held for customers');
  function heldNow(x) {
    if (can(MGR)) return (A.custArrivedIn ? A.custArrivedIn(x.lines, x.ven) : 0) + ordersIn(x);
    const n = A.custHeldIn ? A.custHeldIn(x.lines) : 0;
    if (n && !x.heldNote && A.ownerAsk) {
      x.heldNote = n;
      A.ownerAsk(
        'FYI: ' +
          n +
          ' of the books checked in' +
          (x.ven ? ' from ' + x.ven : '') +
          ' are held for customers (series holds). A manager: put them on the hold shelf and text them. Open the shipment under Receiving to see who.',
        false,
        false,
        { fyi: true, quiet: true },
      );
    }
    return n;
  }
  // fixp18 (p42): good copies in this box that match open customer orders (ISBN or title), and short or damaged ones
  // a customer waits on
  const goodRows = x =>
    x.lines.filter(l => (l.got || 0) > (l.bad || 0)).map(l => ({ code: l.code, t: l.t || typedT(l.code), why: 'in' }));
  const ordersIn = x => {
    const ids = new Set();
    goodRows(x).forEach(r => ordersFor(r.code, r.t).forEach(m => ids.add(m.o.id)));
    return ids.size;
  };
  // fixp18 (p42): a replacement box links back to the claim it answers (same vendor, same book, asked for new copies)
  function replFor(x) {
    const codes = new Set(x.lines.filter(l => l.got > 0 && l.code).map(l => norm(l.code)));
    return here().filter(
      y =>
        y.id !== x.id &&
        ruleFor(y.ven).name === ruleFor(x.ven).name &&
        (ruleFor(x.ven).id !== 'other' || y.ven === x.ven) &&
        (y.claims || []).some(
          c => c.want !== 'refund' && c.sent && (!c.outcome || c.outcome.k === 'replaced') && codes.has(norm(c.code)),
        ),
    );
  }
  function doneBits(x) {
    const c = x.lines.reduce((a, l) => a + Math.max(0, (l.got || 0) - (l.bad || 0)), 0),
      mgr = can(MGR),
      card = mgr && A.custArrivalCard ? A.custArrivalCard(x.lines) : null,
      ords = custCard(x, goodRows(x), false),
      late = custCard(x, lateRows(x), true),
      n = !mgr && A.custHeldIn ? A.custHeldIn(x.lines) : 0,
      today = x.doneAt && isoDay(new Date(x.doneAt)) === isoDay(new Date()),
      codes = new Set(x.lines.filter(l => l.got > 0).map(l => norm(l.code))),
      repl = replFor(x).map(y => {
        const cs = y.claims.filter(k => k.want !== 'refund' && k.sent && !k.outcome && codes.has(norm(k.code)));
        return h(
          'p',
          { class: 'small rcvrepl' },
          'Replacement for the claim on ' + y.ven + (y.ref ? ' ' + y.ref : '') + '. ',
          h('a', { href: '#/damage/' + y.id }, 'Open the claim ›'),
          cs.length && can(LEAD)
            ? [
                ' ',
                h(
                  'button',
                  { class: 'btn ghost sm', type: 'button', onclick: () => setOutcome(cs, 'replaced') },
                  'Mark: replacement arrived',
                ),
              ]
            : null,
        );
      });
    return [
      h(
        'div',
        { class: 'card rcvdone' },
        h('p', null, h('b', null, '✓ Done: ' + c + (c === 1 ? ' good copy' : ' good copies') + ' checked in.')),
        n
          ? h(
              'p',
              { class: 'msg small cihold', role: 'status' },
              heldSay(n) +
                ': a manager will text them. Set ' +
                (n === 1 ? 'it' : 'them') +
                ' aside for the hold shelf.',
            )
          : !card && !ords && today
            ? h(
                'p',
                { class: 'small muted' },
                'No customer order, series hold or "tell me when it\'s in" matches these.',
              )
            : null,
        ...repl,
      ),
      card,
      ords,
      late,
    ].filter(Boolean);
  }
  // fixp18 (p42): the invoice went in Expenses as paid on arrival, but the vendor bills on terms: make it a bill
  function billLater(x) {
    const e = (S().exp || []).find(y => y.ship === x.id && !y.credit && +y.amt > 0);
    if (!e || !A.billAdd || billFor(x)) return null;
    const dIn = h('input', {
      type: 'date',
      'aria-label': 'Due on',
      value: A.addDays(String(e.date).slice(0, 10) || isoDay(new Date()), termsOf(x.ven).days),
    });
    const go = () => {
      if (!dIn.value) return toast('Pick the day it is due.');
      const ex = S().exp || [],
        i = ex.indexOf(e);
      if (i < 0) return;
      ex.splice(i, 1);
      if (A.closedChange) A.closedChange(e.date, -(+e.amt || 0), 'expense made a bill');
      const b = A.billAdd({
        name: e.payee || x.ven,
        amt: +e.amt,
        due: dIn.value,
        got: e.date,
        cat: e.cat,
        note: e.note,
      });
      b.ship = x.id;
      A.save();
      A.route();
      A.undoToast('Now a bill due ' + sd(dIn.value) + ', not spent until you pay it.', () => {
        const acc = ((S().cashflow || {})[S().site] || {}).accounts || [],
          j = acc.indexOf(b);
        if (j >= 0) acc.splice(j, 1);
        (S().exp = S().exp || []).splice(Math.min(i, S().exp.length), 0, e);
        if (A.closedChange) A.closedChange(e.date, +e.amt || 0, 'bill made an expense again');
        if (window.SSBills && SSBills.syncForecast) SSBills.syncForecast();
        A.save();
        A.route();
      });
    };
    return h(
      'details',
      { class: 'card rcvlater' },
      h('summary', null, 'Invoice not paid yet? Make it a bill'),
      h(
        'p',
        { class: 'small' },
        'Expenses has ' +
          money(+e.amt) +
          ' as paid on ' +
          sd(e.date) +
          '. If ' +
          x.ven +
          ' bills you later, make it a bill: it counts as spent the day you pay it.',
      ),
      h('label', { class: 'f' }, 'Due on', dIn),
      h('button', { class: 'btn sm', type: 'button', onclick: go }, 'Make it a bill'),
    );
  }
  // the vendor's terms (Vendors: "net 30"): days to pay. No "net N" on file: "Paid already" stays the first pick.
  function termsOf(ven) {
    const v = ((S().people && S().people.vendors && S().people.vendors[S().site]) || []).find(
        y => y.name && (y.name === ven || wkey(y.name).split(' ')[0] === wkey(ven).split(' ')[0]),
      ),
      t = (v && v.terms) || '',
      m = /net\s*(\d{1,3})/i.exec(t);
    return { days: m ? +m[1] : 30, now: !m };
  }
  function finish(x, toExp, due) {
    x.lines = x.lines.filter(l => l.got || l.qty || l.bad || l.cost > 0); // fixp3 (p07): 0-copy lines not on the order go
    x.status = 'done';
    x.doneAt = new Date().toISOString();
    x.doneBy = A.me();
    {
      const p = problems(x);
      if (p.short || p.bad || p.extra) x.claimBy = claimDue(x);
    }
    // Purchase history by ISBN (supabase/catalog.sql): shipments ordered outside the app (Faire, Amazon, the PRH portal)
    // are recorded with vendor, date, quantity, cost and price. Orders made in the app are already recorded.
    if (!x.po && !A.demo && A.sb)
      A.sb
        .rpc('record_outside_order', {
          p_vendor_name: x.ven,
          p_ref: x.ref || null,
          p_day: /^\d{4}-\d{2}-\d{2}$/.test(x.docDate || '') ? x.docDate : null,
          p_rows: x.lines.map(l => ({
            code: l.code,
            title: l.t,
            qty: l.got || l.qty || 0,
            cost: l.cost == null ? '' : String(l.cost),
            price: l.price == null ? '' : String(l.price),
          })),
        })
        .then(r => {
          if (r.error && !/record_outside_order|schema cache/.test(r.error.message))
            console.warn('purchase history', r.error.message);
        });
    // remember cost and vendor per code for reorders and special-order quotes
    const s = S();
    s.costs = s.costs || {};
    x.lines.forEach(l => {
      if (l.code && l.cost != null) s.costs[norm(l.code)] = { cost: l.cost, ven: x.ven, at: isoDay(new Date()) };
    });
    if (toExp) {
      const amt =
        x.lines.reduce((a, l) => a + (l.qty || l.got || 0) * (l.cost || 0), 0) +
        x.charges.reduce((a, c) => a + (c.amount || 0), 0);
      const date = x.docDate && /^\d{4}-\d{2}-\d{2}$/.test(x.docDate) ? x.docDate : isoDay(new Date());
      if (amt > 0 && due && A.billAdd) {
        const b = A.billAdd({
          name: x.ven,
          amt: Math.round(amt * 100) / 100,
          due,
          got: date,
          cat: 'Inventory purchases',
          note: 'Shipment' + (x.ref ? ' ' + x.ref : '') + ' (' + x.lines.length + ' lines)',
        });
        b.ship = x.id;
      } else if (amt > 0)
        (s.exp = s.exp || []).push({
          id: uid(),
          site: x.site,
          date,
          cat: 'Inventory purchases',
          amt: Math.round(amt * 100) / 100,
          payee: x.ven,
          note: 'Shipment' + (x.ref ? ' ' + x.ref : '') + ' (' + x.lines.length + ' lines)',
          ship: x.id, // fixw42: "Credit pending" shows next to it while a claim is open
          by: A.me(),
          status: 'ok',
        });
    }
  }
  function shopifyFile(x, cat) {
    if (!cat || !cat.inv) return toast('Load the Shopify inventory export under Stock count first');
    const { hdr, rows } = cat.inv,
      col = n => hdr.findIndex(c => c.toLowerCase() === n.toLowerCase()),
      iH = col('Handle'),
      iS = col('SKU'),
      iL = col('Location'),
      iOn = col('On hand (current)'),
      iNew = col('On hand (new)');
    const add = {},
      missing = [];
    x.lines.forEach(l => {
      const good = (l.got || 0) - (l.bad || 0);
      if (good <= 0) return;
      const k = cat.codes[norm(l.code)];
      if (k) add[k] = (add[k] || 0) + good;
      else missing.push(l);
    });
    let n = 0;
    const out = rows
      .map(r => {
        r = r.slice();
        while (r.length < hdr.length) r.push('');
        const k = r[iH] + '|' + (iS >= 0 ? r[iS] : '');
        if (r[iL] === cat.location && add[k]) {
          r[iNew] = String((parseInt(r[iOn], 10) || 0) + add[k]);
          n++;
        } else r[iNew] = '';
        return r;
      })
      .filter(r => r[iNew] !== '');
    if (!n) return toast('None of these items matched Shopify products. Add new ones in Shopify first.');
    const esc = s => {
      s = String(s == null ? '' : s);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    download(
      'shopify-received-' + isoDay(new Date()) + '.csv',
      'text/csv',
      [hdr, ...out].map(r => r.map(esc).join(',')).join('\r\n') + '\r\n',
    );
    toast(
      n +
        ' products updated in the file' +
        (missing.length
          ? '. ' + missing.length + ' items are not in Shopify yet; add them there.'
          : '. Import it under Products > Inventory > Import.'),
    );
  }

  // Order and delivery emails, pasted (or later read from the store mailbox): Faire order emails and UPS/FedEx/USPS
  // delivery notices. Faire's emails carry the order number, the maker, product names ("Title : Author" picture labels)
  // and a brandOrderToken; the carrier's "delivered" email carries the same token as its Reference/PO number.
  // Read in code, no AI. Exported for tests as A.readOrderEmail.
  function readOrderEmail(raw) {
    const src = String(raw || ''),
      txt = src
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&#x27;|&#39;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ');
    const out = { ven: '', ref: '', token: '', tracking: '', delivered: '', items: [] };
    const tok =
      src.match(/brandOrderToken=bo_([a-z0-9]{8,12})/i) ||
      txt.match(/(?:Reference Number|PO)\s*[:#]?\s*([A-Z0-9]{10})\b/);
    if (tok) out.token = tok[1].toUpperCase();
    const ord = src.match(/\/orders\/o_([a-z0-9]{8,12})/i) || txt.match(/Order\s*#\s*([A-Z0-9]{10})\b/);
    if (ord) out.ref = ord[1].toUpperCase();
    const maker =
      txt.match(
        /(?:Your order (?:from|with)|Message)\s+([A-Z][\w&' .-]{1,40}?)(?:\s+(?:is on its way|will ship|shipped|scheduled|$)|[.!])/,
      ) ||
      txt.match(/\b([A-Z][\w&' .-]{1,40}?) (?:is working on your order|shipped your order|scheduled your ship date)/);
    if (/faire/i.test(src)) out.ven = 'Faire' + (maker ? ': ' + maker[1].trim() : '');
    else {
      const from = txt.match(/\bFrom ([A-Z][A-Z&' .-]{2,40}?)\s+(?:Delivered|Estimated|Reference)/);
      if (from) out.ven = from[1].trim().replace(/\b\w+/g, w => w[0] + w.slice(1).toLowerCase());
    }
    const tr = txt.match(/\b(1Z[0-9A-Z]{16})\b/) || txt.match(/\b(\d{12}|\d{20,22}|9\d{21})\b(?=.*(?:FedEx|USPS))/i);
    if (tr) out.tracking = tr[1];
    const del = txt.match(/Delivered\s+(?:\w+day\s+)?(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
    if (del) out.delivered = del[3] + '-' + del[1].padStart(2, '0') + '-' + del[2].padStart(2, '0');
    const seen = new Set();
    for (const m of src.matchAll(/alt="([^"]{3,140}?)\s?:\s([^":]{2,80})"/g)) {
      const t = m[1]
        .replace(/&#x27;|&#39;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/^(.+), The$/, 'The $1')
        .trim();
      if (!seen.has(t.toLowerCase())) {
        seen.add(t.toLowerCase());
        out.items.push({ t, a: m[2].trim() });
      }
    }
    return out;
  }
  A.readOrderEmail = readOrderEmail;
  // Put what an email says onto the matching shipment (by order number or token), or start one.
  function applyOrderEmail(e) {
    const all = here();
    let x = all.find(
      y =>
        (e.ref && (y.ref || '').toUpperCase() === e.ref) ||
        (e.token && ((y.token || '') === e.token || (y.ref || '').toUpperCase() === e.token)),
    );
    if (!x) {
      if (!e.ref && !e.token) return null;
      x = {
        id: uid(),
        site: S().site,
        ven: e.ven || 'Unknown vendor',
        ref: e.ref || e.token,
        at: isoDay(new Date()),
        status: 'ordered',
        lines: [],
        charges: [],
        by: A.me(),
      };
      R().unshift(x);
    }
    if (e.token) x.token = e.token;
    if (e.ref && (!x.ref || x.ref === e.token)) x.ref = e.ref;
    if (e.ven && (/^Unknown|^Faire$/.test(x.ven) || (x.ven.length < e.ven.length && e.ven.startsWith(x.ven))))
      x.ven = e.ven;
    if (e.tracking) x.tracking = e.tracking;
    if (e.delivered) {
      x.arrivedAt = e.delivered;
      if (x.status === 'ordered') x.status = 'arrived';
    }
    e.items.forEach(it => {
      if (!x.lines.some(l => (l.t || '').toLowerCase() === it.t.toLowerCase()))
        x.lines.push({
          id: uid(),
          code: '',
          t: it.t,
          a: it.a,
          qty: 0,
          cost: null,
          price: null,
          got: 0,
          bad: 0,
          quote: '',
          check: 'From the order email: add the ISBN and quantity',
        });
    });
    A.save();
    return x;
  }

  // ---------- Report a damaged or short shipment ----------
  // #/damage finds where a title came from (scan or type it), #/damage/<shipment> walks one claim:
  // what is wrong, photos, replace or refund, that vendor's window and steps, ready-to-paste text, then tracks the outcome.
  // Worked example: 2 dirty copies from HarperCollins via Faire, carton 1 of 2.
  const WHY = {
    dirty: 'dirty or stained',
    crushed: 'crushed or bent',
    wet: 'wet or water damaged',
    torn: 'torn or ripped',
    wrong: 'the wrong item',
    missing: 'missing from the box',
  };
  const OUTCOME = {
    replaced: 'Replacement arrived',
    credited: 'Credit or refund received',
    denied: 'Vendor said no',
    dropped: 'Dropped it',
  };
  function damageFind(v) {
    v.append(
      head(
        'Stock · Receiving',
        'Report a damaged shipment',
        "Books came in dirty, bent, wet or missing? Find the order, take photos, and send the claim before the vendor's window closes.",
      ),
    );
    v.lastChild.querySelector('p').classList.add('teach'); // p2: Expert opens it with the title's "?" (expert.js)
    if (!can(LEAD)) {
      v.append(
        h(
          'div',
          { class: 'card' },
          'Set the copies aside with the box and tell a shift lead or the owner. They report it from here.',
        ),
      );
      return;
    }
    const out = h('div', { class: 'list' });
    const search = q => {
      q = String(q || '').trim();
      const code = norm(q),
        t = q.toLowerCase();
      if (!q) return out.replaceChildren();
      const hits = here()
        .filter(
          x =>
            x.lines.some(
              l =>
                (code.length >= 8 && norm(l.code) === code) || (t.length > 2 && (l.t || '').toLowerCase().includes(t)),
            ) ||
            (t.length > 2 && ((x.ref || '').toLowerCase() === t || x.ven.toLowerCase().includes(t))),
        )
        .sort((a, b) => deliveredOn(b).localeCompare(deliveredOn(a)));
      const cost = (S().costs || {})[code];
      out.replaceChildren(
        ...(hits.length
          ? hits.slice(0, 10).map(x => {
              const due = claimDue(x),
                left = daysLeft(due);
              return h(
                'a',
                { class: 'item', href: '#/damage/' + x.id },
                h('b', null, x.ven + (x.ref ? ' · ' + x.ref : '')),
                h(
                  'span',
                  { class: 'small muted' },
                  'Arrived ' +
                    A.fmtDate(deliveredOn(x)) +
                    ' · ' +
                    ruleFor(x.ven).name +
                    ' window: report by ' +
                    A.fmtDate(due) +
                    (left < 0 ? ' (passed)' : ' (' + left + ' day' + (left === 1 ? '' : 's') + ' left)'),
                ),
              );
            })
          : [
              h(
                'p',
                { class: 'muted' },
                'No shipment here has that item.' +
                  (cost ? ' Last bought from ' + cost.ven + ' (' + A.fmtDate(cost.at) + ').' : '') +
                  " Look at the packing slip or the vendor's emails for the order number, then start the shipment in Receiving.",
              ),
            ]),
      );
    };
    const sf = A.scanner.field(
      raw => {
        sf.input.value = raw;
        search(raw);
      },
      { placeholder: 'Scan the book, or type its title or the order number' },
    );
    sf.input.addEventListener('input', () => search(sf.input.value));
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, '1. Which order was it?'),
        sf.input,
        h('div', { class: 'row' }, sf.cam),
        sf.box,
        out,
        h(
          'p',
          { class: 'small muted teach' },
          'Tip: the shipping label often names the real sender and the order number (PO). A box "From HarperCollins" can still be a Faire order: the PO matches the Faire order.',
        ),
      ),
    );
    const em = h('textarea', {
      rows: '3',
      'aria-label': 'Order or delivery email',
      placeholder: 'Paste the Faire order email, the "delivered" email from UPS, or both',
    });
    const emMsg = h('p', { class: 'small', 'aria-live': 'polite' });
    v.append(
      h(
        'details',
        { class: 'card' },
        h('summary', null, h('b', null, '📧 Not sure which order? Paste the order or delivery email')),
        h(
          'p',
          { class: 'small muted' },
          'In your mailbox, open the vendor\'s order email (Faire: "will ship" or "shipped your order") or the carrier\'s "Your package was delivered" email, select all, copy, and paste it here. Paste a second one to add to the first.',
        ),
        em,
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              const e = readOrderEmail(em.value);
              if (!e.ref && !e.token) return (emMsg.textContent = 'No order or reference number found in that email.');
              const x = applyOrderEmail(e);
              em.value = '';
              emMsg.replaceChildren(
                document.createTextNode(
                  x.ven +
                    ' · ' +
                    x.ref +
                    (e.delivered ? ' · delivered ' + A.fmtDate(e.delivered) : '') +
                    (e.items.length ? ' · ' + e.items.length + ' items found' : '') +
                    '. ',
                ),
                h('a', { href: '#/damage/' + x.id }, 'Report damage on this order'),
              );
            },
          },
          'Read it',
        ),
        emMsg,
      ),
    );
    const open = here().filter(x => (x.claims || []).some(c => !c.outcome));
    if (open.length)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Claims still open'),
          h(
            'div',
            { class: 'list' },
            open.map(x =>
              h(
                'a',
                { class: 'item', href: '#/damage/' + x.id },
                h('b', null, x.ven + (x.ref ? ' · ' + x.ref : '')),
                h(
                  'span',
                  { class: 'small muted' },
                  x.claims
                    .filter(c => !c.outcome)
                    .map(
                      c =>
                        c.n +
                        ' × ' +
                        nameOf(c.t, c.code) +
                        (c.sent ? ' · sent ' + A.fmtDate(c.sent.at.slice(0, 10)) : ' · not sent yet'),
                    )
                    .join(' · '),
                ),
              ),
            ),
          ),
        ),
      );
    v.append(ruleCard(null));
  }
  function ruleCard(x) {
    const r = ruleFor(x && x.ven);
    const list = x ? [r] : CLAIM_RULES.concat(FALLBACK);
    return h(
      'div',
      { class: 'card soft' },
      h('h2', null, x ? 'How ' + r.name + ' handles it' : "Each vendor's window"),
      ...list.map(r =>
        h(
          'div',
          null,
          h(
            'p',
            null,
            h('b', null, r.name === 'the vendor' ? 'Anyone else' : r.name),
            ': report within ' + r.days + ' days of delivery.' + (r.note ? ' ' + r.note : ''),
          ),
          x
            ? h(
                'ol',
                { class: 'small' },
                r.how.map(t => h('li', null, t)),
              )
            : null,
          x
            ? h('p', { class: 'small' }, h('b', null, 'They need: '), r.need, ' ', h('b', null, 'Keep: '), r.keep)
            : null,
          r.unsure ? h('p', { class: 'small muted teach' }, r.unsure) : null,
          h(
            'p',
            { class: 'small muted' },
            'Checked ' + A.fmtDate(r.checked) + '.',
            r.url ? [' ', h('a', { href: r.url, target: '_blank', rel: 'noopener' }, 'Their own page')] : null,
          ),
        ),
      ),
    );
  }
  function claimText(x, c) {
    const r = ruleFor(x.ven);
    return (
      c.n +
      ' ' +
      (c.n === 1 ? 'copy' : 'copies') +
      ' of ' +
      (claimT(c) || 'this item') +
      (c.code ? ' (' + c.code + ')' : '') +
      ' ' +
      (c.why === 'missing' ? 'were missing from' : 'arrived ' + (WHY[c.why] || 'damaged') + ' in') +
      ' the shipment delivered ' +
      A.fmtDate(deliveredOn(x)) +
      (x.ref ? ', order ' + x.ref : '') +
      (c.box ? ' (' + c.box + ')' : '') +
      '. ' +
      (c.why === 'missing' ? '' : "They can't be sold as new. ") +
      (c.note ? c.note.replace(/\.?$/, '. ') : '') +
      (c.photos && c.photos.length ? 'Photos attached. ' : '') +
      (c.want === 'refund'
        ? 'Please credit ' + (c.n === 1 ? 'it' : 'them') + '.'
        : 'Please send ' + c.n + ' replacement ' + (c.n === 1 ? 'copy' : 'copies') + '.') +
      (c.why === 'missing'
        ? ''
        : " We're keeping the damaged " + (c.n === 1 ? 'copy' : 'copies') + ' and the box in case you need them.') +
      (r.id === 'faire' ? '' : '\n\n' + A.site().name)
    );
  }
  // fixw42 (b04): PRH and most publishers take one claim per invoice, so a shipment gets one claim text: the claims
  // started here that aren't sent, plus what the count shows short or damaged that no claim covers yet.
  const isMiss = c => c.why === 'missing';
  const claimT = c => (c.t && c.t !== c.code ? c.t : typedT(c.code)) || (c.code ? '' : c.t || '');
  const shortOf = (x, l) =>
    x.status === 'done' || x.lines.some(y => y.got) ? Math.max(0, (l.qty || 0) - (l.got || 0)) : 0;
  function countRows(x) {
    const cl = x.claims || [],
      has = (l, miss) => cl.some(c => c.line === l.id && isMiss(c) === miss),
      row = (l, n, why) => ({
        line: l.id,
        t: l.t || typedT(l.code) || l.code,
        code: l.code,
        n,
        why,
        photos: l.badPhotos || [],
      });
    return x.lines
      .flatMap(l => [
        shortOf(x, l) && !has(l, true) ? row(l, shortOf(x, l), 'missing') : null,
        l.bad > 0 && !has(l, false) ? row(l, l.bad, 'damaged') : null,
      ])
      .filter(Boolean);
  }
  const openRows = x =>
    (x.claims || [])
      .filter(c => !c.sent && !c.outcome)
      .concat(countRows(x).map(c => Object.assign(c, { want: x.claimWant || 'replace', fromCount: true })));
  function shipText(x, rows) {
    if (rows.length === 1) return claimText(x, rows[0]);
    const cp = n => n + ' ' + (n === 1 ? 'copy' : 'copies'),
      wants = [...new Set(rows.map(c => (c.want === 'refund' ? 'refund' : 'replace')))],
      mixed = wants.length > 1;
    return (
      'Claim for ' +
      (x.ref ? 'order ' + x.ref : 'our order') +
      ', delivered ' +
      A.fmtDate(deliveredOn(x)) +
      '.\n' +
      rows
        .map(
          c =>
            '- ' +
            (claimT(c) || 'item') +
            (c.code ? ' (' + c.code + ')' : '') +
            ': ' +
            cp(c.n) +
            (isMiss(c) ? ' missing' : ' arrived ' + (WHY[c.why] || 'damaged')) +
            (c.box ? ' (' + c.box + ')' : '') +
            (c.note ? '. ' + c.note.replace(/\.$/, '') : '') +
            (mixed ? (c.want === 'refund' ? ' (credit, please)' : ' (replacement, please)') : ''),
        )
        .join('\n') +
      '\n\n' +
      (rows.some(c => (c.photos || []).length) ? 'Photos attached. ' : '') +
      (mixed ? '' : wants[0] === 'refund' ? 'Please credit these copies.' : 'Please send replacement copies.') +
      (rows.some(c => !isMiss(c)) ? " We're keeping the damaged copies and the box in case you need them." : '') +
      (ruleFor(x.ven).id === 'faire' ? '' : '\n\n' + A.site().name)
    );
  }
  function sendCard(x, rows) {
    const r = ruleFor(x.ven),
      want = rows.every(c => c.want === 'refund') ? 'refund' : 'replace';
    let text = shipText(x, rows);
    // fixp18 (p42): photos first, then the claim text and "I sent it" (the text says "Photos attached" once there are some)
    const pre = h('pre', { class: 'small', style: 'white-space:pre-wrap' }, text),
      retext = () => (pre.textContent = text = shipText(x, rows)),
      dmg = rows.filter(c => !isMiss(c)),
      photoStep = dmg.length
        ? h(
            'div',
            { class: 'grid claimphotos' },
            h('h3', null, '1. Take the photos'),
            ...dmg.map(c =>
              h('div', null, h('b', null, c.n + ' × ' + nameOf(c.t, c.code)), ...photoPart(x, c, true, retext)),
            ),
          )
        : null;
    const pickWant = h(
      'select',
      {
        'aria-label': 'What do you want?',
        onchange: e => {
          x.claimWant = e.target.value;
          (x.claims || []).forEach(c => {
            if (!c.sent && !c.outcome) c.want = e.target.value;
          });
          A.save();
          A.route();
        },
      },
      h('option', { value: 'replace' }, 'New copies (replacement)'),
      h('option', { value: 'refund' }, 'Money back or off the invoice'),
    );
    pickWant.value = want;
    const sf = h(
      'form',
      { class: 'row' },
      h('input', {
        type: 'text',
        name: 'n',
        maxlength: '140',
        'aria-label': 'Claim number or who you talked to',
        placeholder: 'Claim number or who you talked to (optional)',
      }),
      h('button', { class: 'btn sm', type: 'submit' }, 'I sent it'),
    );
    sf.addEventListener('submit', e => {
      e.preventDefault();
      const sent = { at: new Date().toISOString(), by: A.me(), note: String(new FormData(sf).get('n') || '').trim() };
      x.claims = x.claims || [];
      rows.forEach(c => {
        if (c.fromCount) {
          delete c.fromCount;
          x.claims.push(Object.assign(c, { id: uid(), photos: c.photos.slice(), at: sent.at, by: sent.by, sent }));
        } else c.sent = sent;
      });
      if (x.claims.every(y => y.sent)) x.claimed = { at: sent.at, by: sent.by, note: sent.note };
      if (!x.claimBy) x.claimBy = claimDue(x);
      A.save();
      toast('Marked as sent. Watch for the reply.');
      A.route();
    });
    return h(
      'div',
      { class: 'card grid shipclaim' },
      h('h2', null, rows.length === 1 ? 'The claim' : 'One claim for the whole shipment'),
      rows.length > 1
        ? h(
            'p',
            { class: 'small muted' },
            'Every line in one claim. ' + r.name + ' takes one claim per invoice or order.',
          )
        : null,
      h('label', { class: 'f' }, 'What do you want?', pickWant),
      photoStep,
      h('h3', null, (photoStep ? '2. ' : '') + 'Send it to ' + r.where),
      h(
        'ol',
        { class: 'small' },
        r.how.map(t => h('li', null, t)),
      ),
      h('p', { class: 'small' }, r.wants[want]),
      pre,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(text, e.currentTarget) },
          'Copy the claim text',
        ),
        r.url
          ? h(
              'a',
              { class: 'btn ghost sm', href: r.url, target: '_blank', rel: 'noopener' },
              'Open ' + r.name + ' help',
            )
          : null,
      ),
      sf,
    );
  }
  // fixw42 (b04): what the vendor still owes for short and damaged copies (at cost) until the claim is settled.
  // A claim line settles with its outcome (credit, replacement, said no, dropped); "Settled" on the shipment ends all.
  function creditOf(x) {
    if (!x || !x.lines || x.settled || !(x.claimBy || (x.claims || []).length)) return 0;
    const cl = x.claims || [],
      shut = (l, miss) => cl.some(c => c.line === l.id && isMiss(c) === miss && c.outcome);
    const t = x.lines.reduce(
      (a, l) =>
        a + (l.cost > 0 ? ((shut(l, true) ? 0 : shortOf(x, l)) + (shut(l, false) ? 0 : l.bad || 0)) * l.cost : 0),
      0,
    );
    return Math.round(t * 100) / 100;
  }
  A.shipCredit = creditOf;
  // Expenses: the shipment expense it came from (finish() keeps x.id on it)
  A.expCredit = e => (e && e.ship ? creditOf(R().find(s => s.id === e.ship)) : 0);

  // fixp18 (p42): the credit the vendor gave goes into Money. A bill for the invoice not paid yet (Bills and accounts)
  // comes down by it, so the owner pays the statement less the credit; else a minus line in Expenses (Inventory
  // purchases) on the day the credit came, with the memo number, so stock bought is right. Undo takes it back.
  const r2 = v => Math.round(v * 100) / 100;
  const billsOf = () => (((S().cashflow || {})[S().site] || {}).accounts || []).filter(a => a.kind === 'vendor');
  const billFor = x => billsOf().find(a => a.ship === x.id);
  const lineCost = (x, c) => {
    const l = c.line && x.lines.find(y => y.id === c.line);
    return l && l.cost > 0 ? l.cost * (c.n || 0) : 0;
  };
  function recordCredit(x, cs, amt, memo, day, all) {
    const s = S(),
      at = new Date().toISOString(),
      by = A.me(),
      id = uid(),
      bill = billFor(x),
      rec = { id, amt, memo, day, at, by };
    if (bill && +bill.balance > 0) {
      rec.bill = bill.id;
      rec.was = { balance: bill.balance, min: bill.min, note: bill.note || '' };
      bill.balance = r2(Math.max(0, +bill.balance - amt));
      bill.min = r2(Math.max(0, (+bill.min || 0) - amt));
      bill.note =
        (bill.note ? bill.note + ' · ' : '') + 'less credit ' + money(amt) + (memo ? ' (memo ' + memo + ')' : '');
    } else {
      const e = {
        id: uid(),
        site: x.site,
        date: day,
        cat: 'Inventory purchases',
        amt: -amt,
        payee: x.ven,
        note: 'Credit' + (memo ? ' memo ' + memo : '') + ' · claim on shipment' + (x.ref ? ' ' + x.ref : ''),
        ship: x.id,
        credit: true,
        at,
        by,
        status: 'ok',
      };
      (s.exp = s.exp || []).push(e);
      rec.exp = e.id;
      if (A.closedChange) A.closedChange(day, -amt, 'vendor credit');
    }
    (x.credits = x.credits || []).push(rec);
    cs.forEach(c => {
      if (!c.outcome) c.outcome = { k: 'credited', at, by };
      c.cr = id;
    });
    if (all && !x.settled) x.settled = { k: 'credited', at, by, cr: id };
    A.save();
    A.route();
    const undo = () => {
      const y = R().find(z => z.id === x.id) || x,
        b = rec.bill && billsOf().find(a => a.id === rec.bill);
      if (b && rec.was) Object.assign(b, rec.was);
      if (rec.exp) {
        s.exp = (S().exp || []).filter(e => e.id !== rec.exp);
        if (A.closedChange) A.closedChange(day, amt, 'vendor credit undone');
      }
      y.credits = (y.credits || []).filter(r => r.id !== id);
      (y.claims || []).forEach(c => {
        if (c.cr !== id) return;
        delete c.cr;
        if (c.outcome && c.outcome.at === at) delete c.outcome;
      });
      if (y.settled && y.settled.cr === id) delete y.settled;
      A.save();
      A.route();
    };
    const said = 'Credit ' + money(amt) + (bill && rec.bill ? ' taken off the bill.' : ' is in Money (Expenses).');
    if (A.undoToast) A.undoToast(said, undo);
    else toast(said);
  }
  // "How much did they credit?" prefilled with what those copies cost; the memo number and the day it came
  function creditAsk(x, cs, all, close) {
    const pre = r2(all ? creditOf(x) : cs.reduce((a, c) => a + lineCost(x, c), 0));
    const f = h(
      'form',
      { class: 'grid crask' },
      h('p', null, h('b', null, 'How much did they credit?')),
      h(
        'label',
        { class: 'f' },
        'Amount ($)',
        h('input', { type: 'number', name: 'amt', min: '0', step: '0.01', value: pre > 0 ? String(pre) : '' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Credit memo number (optional)',
        h('input', { type: 'text', name: 'memo', maxlength: '40', autocomplete: 'off' }),
      ),
      h('label', { class: 'f' }, 'Day it came', h('input', { type: 'date', name: 'day', value: isoDay(new Date()) })),
      h(
        'p',
        { class: 'small muted' },
        billFor(x) && +billFor(x).balance > 0
          ? 'It comes off the ' + money(+billFor(x).balance) + ' bill, so you pay the statement less the credit.'
          : 'It goes in Expenses as a minus line on that day, so stock bought is right.',
      ),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn sm', type: 'submit' }, 'Save the credit'),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => close() }, 'Cancel'),
      ),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        amt = A.amt ? A.amt(d.get('amt')) : +d.get('amt');
      if (!(amt > 0)) return toast('Type the amount they credited.');
      recordCredit(
        x,
        cs,
        r2(amt),
        String(d.get('memo') || '').trim(),
        String(d.get('day') || '') || isoDay(new Date()),
        all,
      );
    });
    setTimeout(() => f.amt && f.amt.focus(), 0);
    return f;
  }
  const creditLines = x =>
    (x.credits || []).map(r =>
      h(
        'p',
        { class: 'small crgot' },
        h('span', { class: 'chip calm' }, 'Credit ' + money(r.amt) + ' · ' + A.fmtDate(r.day)),
        ' ' +
          (r.memo ? 'Memo ' + r.memo + '. ' : '') +
          (r.bill ? 'Taken off the bill.' : 'In Expenses as a minus line.'),
      ),
    );

  // fixp18 (p42): customer orders waiting on a title (read only: the order screens own them). ISBN in the order's
  // item, or every word of the title. Names only for a manager or the owner.
  const OPEN_ORD = ['To order', 'Ordered'];
  function ordersFor(code, t, sts) {
    const cs = (((S().people || {}).customers || {})[S().site] || []).filter(c => c && c.orders),
      ib = isbnLike(code) ? norm(code) : '',
      tw = wkey(t).split(' ').filter(Boolean);
    return cs.flatMap(c =>
      c.orders
        .filter(o => (sts || OPEN_ORD).includes(o.status || 'To order'))
        .filter(o => {
          const it = String(o.item || '');
          if (ib && it.replace(/[\s-]/g, '').toUpperCase().includes(ib)) return true;
          const iw = ' ' + wkey(it.replace(/\([^)]*\)/g, ' ')) + ' ';
          return tw.length >= 2 && tw.every(w => iw.includes(' ' + w + ' '));
        })
        .map(o => ({ c, o })),
    );
  }
  const venLead = ven => {
    const v = ((S().people && S().people.vendors && S().people.vendors[S().site]) || []).find(
      y => y.name && (y.name === ven || wkey(y.name).split(' ')[0] === wkey(ven).split(' ')[0]),
    );
    return (v && +v.lead) || 7;
  };
  const sd = d => A.fmtDate(d).replace(/, \d{4}$/, '');
  // rows: [{code, t, why}] for late copies ('damaged'/'missing') or copies that came in ('in')
  function custCard(x, rows, late) {
    // a good copy of the same book in this box is theirs, so it isn't late
    const seen = new Set(late ? goodRows(x).flatMap(r => ordersFor(r.code, r.t).map(m => m.o.id)) : []),
      hits = [];
    rows.forEach(r =>
      ordersFor(r.code, r.t, late ? OPEN_ORD.concat('Arrived') : OPEN_ORD).forEach(m => {
        if (seen.has(m.o.id)) return;
        seen.add(m.o.id);
        hits.push(Object.assign(m, { r }));
      }),
    );
    if (!hits.length) return null;
    if (!can(MGR))
      return h(
        'p',
        { class: 'msg small custwait', role: 'status' },
        hits.length +
          (hits.length === 1 ? ' customer order waits' : ' customer orders wait') +
          ' on these. A manager tells ' +
          (hits.length === 1 ? 'them.' : 'them.'),
      );
    const sent = (x.claims || []).find(c => c.sent),
      about = sd(A.addDays(sent ? sent.sent.at.slice(0, 10) : isoDay(new Date()), venLead(x.ven)));
    x.told = x.told || {};
    return h(
      'div',
      { class: 'card soft custwait' },
      h('h2', null, late ? 'Customers waiting on these' : 'Customer orders in this box'),
      h(
        'div',
        { class: 'list' },
        hits.map(({ c, o, r }) => {
          const nm = nameOf(r.t, r.code),
            fn = String(c.n || '').split(' ')[0] || 'there',
            text = late
              ? 'Hi ' +
                fn +
                ', this is ' +
                A.site().name +
                '. The copy of ' +
                nm +
                ' we ordered for you ' +
                (r.why === 'missing' ? "wasn't in the box" : 'came damaged') +
                '. A new copy is on its way, about ' +
                about +
                ". We'll tell you when it's in."
              : 'Hi ' + fn + ', this is ' + A.site().name + '. ' + nm + ' is in! It is on the hold shelf for you.',
            t0 = x.told[o.id],
            sms = c.phone
              ? 'sms:' + String(c.phone).replace(/[^\d+]/g, '') + '?&body=' + encodeURIComponent(text)
              : null,
            told = () => {
              const y = R().find(z => z.id === x.id) || x;
              (y.told = y.told || {})[o.id] = { at: new Date().toISOString(), by: A.me(), k: late ? 'late' : 'in' };
              A.save();
              toast('Marked: told ' + fn);
              A.route();
            };
          return h(
            'div',
            { class: 'item' },
            h('b', null, c.n + ': ' + nm),
            h(
              'span',
              { class: 'small muted' },
              (o.status || 'To order') + (+o.paid > 0 ? ' · paid ' + money(+o.paid) : ' · nothing paid yet'),
            ),
            h('span', { class: 'small' }, text),
            t0 && t0.k === (late ? 'late' : 'in')
              ? h('span', { class: 'chip calm' }, 'Told ' + sd(t0.at.slice(0, 10)) + ' by ' + t0.by)
              : h(
                  'div',
                  { class: 'row' },
                  sms ? h('a', { class: 'btn sm', href: sms, onclick: told }, 'Text ' + fn) : null,
                  h(
                    'button',
                    { class: 'btn ghost sm', type: 'button', onclick: e => A.copy && A.copy(text, e.currentTarget) },
                    'Copy message',
                  ),
                  h('button', { class: 'btn quiet sm', type: 'button', onclick: told }, 'I told them'),
                ),
          );
        }),
      ),
      h(
        'p',
        { class: 'small muted' },
        late
          ? 'Their order stays as it is. Change it on their order when the new copy comes.'
          : 'Mark each order Arrived on the customer order when it is on the hold shelf.',
      ),
    );
  }
  // the short and damaged copies of a shipment, and the claim lines not settled by a replacement
  const replacedFor = (x, l, miss) =>
    (x.claims || []).some(c => c.line === l.id && isMiss(c) === miss && c.outcome && c.outcome.k === 'replaced');
  const lateRows = x =>
    x.lines
      .flatMap(l => [
        shortOf(x, l) && !replacedFor(x, l, true) ? { code: l.code, t: l.t || typedT(l.code), why: 'missing' } : null,
        l.bad > 0 && !replacedFor(x, l, false) ? { code: l.code, t: l.t || typedT(l.code), why: 'damaged' } : null,
      ])
      .filter(Boolean)
      .concat(
        (x.claims || [])
          .filter(c => !c.line && !(c.outcome && c.outcome.k === 'replaced'))
          .map(c => ({ code: c.code, t: c.t, why: c.why })),
      );
  A.shipCustCard = custCard;
  function damageClaim(v) {
    const [pid, qs] = String(A.param()).split('?'),
      wantLine = (/(?:^|&)line=([^&]+)/.exec(qs || '') || [])[1] || '';
    const x = R().find(s => s.id === pid);
    if (!x) {
      v.append(
        h('a', { href: '#/damage', class: 'small' }, '← Find another order'),
        h('div', { class: 'card' }, 'That shipment was not found.'),
      );
      return;
    }
    const r = ruleFor(x.ven),
      due = claimDue(x),
      left = daysLeft(due);
    x.claims = x.claims || [];
    v.append(
      h('a', { href: '#/damage', class: 'small' }, '← Find another order'),
      head(
        'Report damage · ' + x.ven,
        (x.ref ? x.ref + ' · ' : '') + 'arrived ' + A.fmtDate(deliveredOn(x)),
        r.note || '',
      ),
      h(
        'p',
        null,
        h(
          'span',
          // fixp2 (b04): a long vendor name ran past the right edge of a phone
          {
            class: 'chip ' + (left < 0 ? 'red' : left <= 3 ? 'amber' : ''),
            style: 'white-space:normal;line-height:1.3',
          },
          left < 0
            ? r.name + "'s window closed " + A.fmtDate(due) + '. Ask anyway: they can grant an extension.'
            : 'Report to ' +
                r.name +
                ' by ' +
                A.fmtDate(due) +
                ' (' +
                left +
                ' day' +
                (left === 1 ? '' : 's') +
                ' left)',
        ),
      ),
    );
    if (!can(LEAD)) {
      v.append(h('div', { class: 'card' }, 'Set the copies aside with the box and tell a shift lead or the owner.'));
      return;
    }
    // delivered date (the window counts from here)
    const dd = h('input', {
      type: 'date',
      value: deliveredOn(x),
      'aria-label': 'Delivered on',
      onchange: e => {
        if (e.target.value) {
          x.arrivedAt = e.target.value;
          if (x.claimBy && !x.claimed) x.claimBy = claimDue(x);
          A.save();
          A.route();
        }
      },
    });
    v.append(
      h('div', { class: 'card row' }, h('label', { class: 'f' }, 'Delivered on (the window counts from here)', dd)),
    );
    // one claim text for everything still to send, then each line's photos and answer
    const rows = openRows(x);
    if (rows.length) v.append(sendCard(x, rows));
    // fixp2 (b04): lines sent together are one claim (one invoice, one claim number): one card, each line's result in it
    const sentAs = new Map();
    x.claims.forEach(c => {
      if (!c.sent && !c.outcome) return; // fixp18 (p42): its photos are step 1 of the claim card above
      if (!c.sent) return v.append(claimBox(x, c));
      const k = c.sent.at + '|' + (c.sent.note || '');
      if (!sentAs.has(k)) sentAs.set(k, []);
      sentAs.get(k).push(c);
    });
    sentAs.forEach(cs => v.append(sentCard(x, cs)));
    {
      const cw = custCard(x, lateRows(x), true);
      if (cw) v.append(cw);
    } // fixp18 (p42)
    // new claim: the copies box follows the picked line's damaged or short count
    const lines = x.lines.filter(l => l.t || l.code);
    const nFor = id => {
      const l = lines.find(y => y.id === id);
      return l ? l.bad || shortOf(x, l) || 1 : 1;
    };
    const pick = h(
      'select',
      { name: 'line', 'aria-label': 'Which item' },
      lines.map(l =>
        h('option', { value: l.id }, nameOf(l.t, l.code) + (l.bad ? ' (' + l.bad + ' marked damaged)' : '')),
      ),
      h('option', { value: '' }, 'Something not on the list'),
    );
    if (wantLine && lines.some(l => l.id === wantLine)) pick.value = wantLine;
    else if (lines.some(l => l.bad || shortOf(x, l))) pick.value = lines.find(l => l.bad || shortOf(x, l)).id;
    const nIn = h('input', { type: 'number', name: 'n', min: '1', value: String(nFor(pick.value)), required: true });
    const whyIn = h(
      'select',
      { name: 'why' },
      Object.keys(WHY).map(k => h('option', { value: k }, WHY[k][0].toUpperCase() + WHY[k].slice(1))),
    );
    const follow = () => {
      const l = lines.find(y => y.id === pick.value);
      nIn.value = String(nFor(pick.value));
      if (l && !l.bad && shortOf(x, l)) whyIn.value = 'missing';
    };
    pick.addEventListener('change', follow);
    follow();
    const other = h('input', { type: 'text', name: 't', maxlength: '120', placeholder: 'Title or ISBN' });
    const f = h(
      'form',
      { class: 'card grid' },
      h('h2', null, rows.length ? 'Something else wrong?' : x.claims.length ? 'Another item' : '2. What came in wrong'),
      lines.length ? h('label', { class: 'f' }, 'Which item', pick) : null,
      h('label', { class: 'f' }, 'Not on the list? Title or ISBN', other),
      h('label', { class: 'f' }, 'How many copies', nIn),
      h('label', { class: 'f' }, "What's wrong", whyIn),
      h(
        'label',
        { class: 'f' },
        'What do you want?',
        h(
          'select',
          { name: 'want' },
          h('option', { value: 'replace' }, 'New copies (replacement)'),
          h('option', { value: 'refund' }, 'Money back or off the invoice'),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Box and label notes (optional)',
        h('input', { type: 'text', name: 'box', maxlength: '120', placeholder: 'e.g. carton 1 of 2, invoice 1605541' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Anything else they should know (optional)',
        h('input', {
          type: 'text',
          name: 'note',
          maxlength: '200',
          placeholder: 'e.g. The carton was torn near the label and crushed at one corner',
        }),
      ),
      h('button', { class: 'btn', type: 'submit' }, 'Next: photos and the claim'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        l = lines.find(y => y.id === pick.value && String(d.get('t') || '').trim() === '');
      const c = {
        id: uid(),
        line: l ? l.id : null,
        t: l ? l.t || l.code : String(d.get('t') || '').trim(),
        code: l ? l.code : '',
        n: Math.max(1, +d.get('n') || 1),
        why: String(d.get('why')),
        want: String(d.get('want')),
        box: String(d.get('box') || '').trim(),
        note: String(d.get('note') || '').trim(),
        photos: l ? (l.badPhotos || []).slice() : [],
        at: new Date().toISOString(),
        by: A.me(),
      };
      if (!c.t) return toast('Pick the item or type its title');
      if (l && c.why !== 'missing') l.bad = Math.max(l.bad || 0, c.n);
      x.claims.push(c);
      if (!x.claimBy) x.claimBy = due;
      A.save();
      A.route();
    });
    v.append(f, ruleCard(x));
  }
  // a claim line's damage photos and "Add a photo" (missing copies have nothing to photograph)
  function photoPart(x, c, ask, after) {
    const strip = h('div', { class: 'damagephotos' }),
      nIs = h('span', { class: 'photon' }, String((c.photos || []).length));
    const drawPhotos = () => {
      strip.replaceChildren();
      nIs.textContent = String((c.photos || []).length); // fixp18 (p42): "0 so far" stayed after a photo
      (c.photos || []).forEach(async id => {
        const d = A.photos ? await A.photos.get(id).catch(() => null) : null;
        strip.append(
          d
            ? h(
                'a',
                { href: d, download: 'damage-' + (x.ref || x.ven).replace(/\W+/g, '-') + '-' + id + '.jpg' },
                h('img', { src: d, alt: 'Damage photo, tap to save' }),
              )
            : h('span', { class: 'small muted' }, '(photo on another device)'),
        );
      });
    };
    const addPhoto = async () => {
      const d = await A.scanner.photo({ max: 1400 });
      if (!d) return;
      const pid = uid();
      try {
        if (!A.photos) throw 0;
        await A.photos.put(pid, d);
      } catch (e) {
        return toast('The photo could not be saved on this device');
      }
      // fixp18 (p42): a line from the count (no claim saved yet) keeps its photos on the line, for the claim it becomes
      const y = c.fromCount && (R().find(z => z.id === x.id) || x),
        ln = y && y.lines.find(l => l.id === c.line);
      if (ln) {
        (ln.badPhotos = ln.badPhotos || []).includes(pid) || ln.badPhotos.push(pid);
        c.photos = ln.badPhotos.slice();
      } else (c.photos = c.photos || []).push(pid);
      A.save();
      drawPhotos();
      if (after) after();
      toast('Photo saved');
    };
    drawPhotos();
    if (!ask || isMiss(c)) return [strip];
    return [
      h(
        'p',
        { class: 'small' },
        h('b', null, 'Photos: '),
        'one of each damaged copy with the title showing, one close-up of the damage, and one of the box and label. ',
        nIs,
        ' so far.',
      ),
      strip,
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn ghost sm', type: 'button', onclick: addPhoto }, '📸 Add a photo'),
      ),
    ];
  }
  const setOutcome = (cs, k) => {
    const at = new Date().toISOString();
    cs.forEach(c => {
      if (!c.outcome) c.outcome = { k, at, by: A.me() };
    });
    A.save();
    toast(OUTCOME[k]);
    A.route();
  };
  const outcomeNotes = cs => [
    cs.some(c => c.outcome && (c.outcome.k === 'denied' || c.outcome.k === 'dropped'))
      ? h(
          'p',
          { class: 'small muted' },
          'No credit coming: log the copies under Tax records as damaged stock so the loss is a write-off, or sell them marked down as "hurt books".',
        )
      : '',
    cs.some(c => c.outcome && c.outcome.k === 'replaced')
      ? h('p', { class: 'small muted' }, 'Check the new copies in like any delivery, so your counts go up.')
      : '',
    !can(MGR) && cs.some(c => c.outcome && c.outcome.k === 'credited' && !c.cr)
      ? h('p', { class: 'small muted' }, 'Tell a manager the credit amount and memo number, so it goes in Money.')
      : '',
  ];
  // a claim started here and not sent yet: its photos; the claim text and "I sent it" are one for the shipment (sendCard)
  function claimBox(x, c) {
    const box = h(
      'div',
      { class: 'card grid' },
      h('h2', null, c.n + ' × ' + nameOf(c.t, c.code)),
      h(
        'p',
        { class: 'small muted' },
        (WHY[c.why] || 'damaged') +
          ' · wants ' +
          (c.want === 'refund' ? 'money back' : 'new copies') +
          ' · started ' +
          A.fmtDate(c.at.slice(0, 10)) +
          ' by ' +
          c.by,
      ),
      ...photoPart(x, c, !c.outcome),
    );
    if (!c.sent && !c.outcome) box.append(h('p', { class: 'small muted' }, 'This line is in the claim text above.'));
    else if (c.outcome)
      box.append(h('p', null, h('span', { class: 'chip' }, OUTCOME[c.outcome.k])), ...outcomeNotes([c]));
    return box;
  }
  // fixp2 (b04): one card per claim sent (one invoice or claim number), each line's result inside it
  function sentCard(x, cs) {
    const r = ruleFor(x.ven),
      s0 = cs[0].sent,
      open = cs.filter(c => !c.outcome);
    const card = h(
      'div',
      { class: 'card grid sentclaim' },
      h('h2', null, 'Claim sent ' + A.fmtDate(s0.at.slice(0, 10)) + (s0.note ? ' · ' + s0.note : '')),
      h(
        'p',
        { class: 'small' },
        'Sent by ' +
          s0.by +
          '. ' +
          (!open.length
            ? 'Done.'
            : r.id === 'faire'
              ? 'The maker has 10 days to answer on Faire.'
              : 'Follow up if you hear nothing in a week.'),
      ),
    );
    // fixp18 (p42): "Credit or refund received" asks how much (a manager or the owner) and puts it in Money
    const askSlot = h('div', { class: 'crslot' }),
      answer = (list, k) =>
        k === 'credited' && can(MGR)
          ? askSlot.replaceChildren(creditAsk(x, list, false, () => askSlot.replaceChildren()))
          : setOutcome(list, k),
      noAmt = cs.filter(c => c.outcome && c.outcome.k === 'credited' && !c.cr);
    if (open.length)
      card.append(
        h('p', { class: 'small' }, h('b', null, open.length < cs.length ? 'The rest of this claim:' : 'Their answer:')),
        h(
          'div',
          { class: 'row' },
          Object.keys(OUTCOME).map(k =>
            h(
              'button',
              {
                class: 'btn ' + (k === 'replaced' || k === 'credited' ? 'sm' : 'ghost sm'),
                type: 'button',
                onclick: () => answer(open, k),
              },
              OUTCOME[k],
            ),
          ),
        ),
      );
    if (noAmt.length && can(MGR))
      card.append(
        h(
          'p',
          { class: 'small' },
          'Credit marked, but no amount in Money yet. ',
          h(
            'button',
            { class: 'btn ghost sm', type: 'button', onclick: () => answer(noAmt, 'credited') },
            'Type the credit',
          ),
        ),
      );
    card.append(askSlot);
    card.append(
      h(
        'ul',
        { class: 'claimlines' },
        cs.map(c =>
          h(
            'li',
            null,
            h('b', null, c.n + ' × ' + nameOf(c.t, c.code)),
            ' · ' + (WHY[c.why] || 'damaged') + ' · ',
            c.outcome
              ? h(
                  'span',
                  { class: 'chip ' + (c.outcome.k === 'denied' ? 'amber' : 'calm') },
                  OUTCOME[c.outcome.k] + ' · ' + A.fmtDate(c.outcome.at.slice(0, 10)),
                )
              : cs.length > 1
                ? h(
                    'select',
                    {
                      'aria-label': 'Answer for ' + nameOf(c.t, c.code),
                      onchange: e => e.target.value && answer([c], e.target.value),
                    },
                    h('option', { value: '' }, 'Waiting for their answer'),
                    Object.keys(OUTCOME).map(k => h('option', { value: k }, OUTCOME[k])),
                  )
                : h('span', { class: 'small muted' }, 'Waiting for their answer'),
            ...photoPart(x, c, !c.outcome),
          ),
        ),
      ),
      ...outcomeNotes(cs),
      ...creditLines({ credits: (x.credits || []).filter(r => cs.some(c => c.cr === r.id)) }),
    );
    return card;
  }

  A.register({
    id: 'receiving',
    name: 'Receiving',
    what: 'Track orders from publishers, Faire, Amazon and others; read invoices and packing slips; check shipments in and update Shopify counts.',
    tiers: ['lead', 'manager', 'owner'],
    views: {
      receiving: { t: 'Receiving', ic: '📦', render: list },
      shipment: { t: 'Shipment', ic: '📦', render: shipment, hidden: true },
      damage: { t: 'Report damage', ic: '🩹', render: v => (A.param() ? damageClaim(v) : damageFind(v)) },
    },
  });
  // fixp18 (p42): open claims on the manager's and owner's Today: to send by the vendor's date, or waiting for an answer
  if (window.SSAreas && window.SSAreas.needs)
    window.SSAreas.needs.push(() => {
      if (!can(MGR)) return [];
      return here()
        .filter(x => x.claimBy && !x.settled)
        .map(x => {
          const bare = x.claimed && !(x.claims || []).length,
            nm = x.ven + (x.ref ? ' ' + x.ref : ''),
            href = '#/damage/' + x.id;
          if (!bare && openRows(x).length)
            return {
              t: 'Send the claim for ' + nm + ' by ' + sd(x.claimBy),
              href,
              area: 'stock',
              dueOn: x.claimBy,
              first: daysLeft(x.claimBy) <= 3, // money at risk: near the vendor's date it leads
              hiddenOk: true,
            };
          const s0 = bare ? x.claimed : ((x.claims || []).find(c => c.sent && !c.outcome) || {}).sent;
          return s0
            ? {
                t: 'Claim for ' + nm + ': waiting for their answer (sent ' + sd(s0.at.slice(0, 10)) + ')',
                href,
                area: 'stock',
                hiddenOk: true,
                last: true,
              }
            : null;
        })
        .filter(Boolean);
    });
  A.ownerHooks.push(v => {
    const open = here().filter(x => x.status !== 'done'),
      claims = here().filter(x => x.claimBy && !x.claimed);
    if (!open.length && !claims.length) return;
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Shipments'),
        open.length ? h('p', null, open.length + ' not checked in yet') : null,
        claims.map(x =>
          h(
            'p',
            null,
            h('a', { href: '#/damage/' + x.id }, x.ven + (x.ref ? ' ' + x.ref : '')),
            ': vendor claim due ' + A.fmtDate(x.claimBy),
          ),
        ),
        h('a', { href: '#/receiving' }, 'Open Receiving'),
      ),
    );
  });
})();
