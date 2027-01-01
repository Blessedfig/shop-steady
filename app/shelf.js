// Shelf count (#/shelf): count a section from photos of its shelves instead of scanning every book.
//   1. Pick a section (Manga to start). Photograph each shelf, left to right, one photo per shelf.
//   2. The AI (Edge Function doc-import, mode "shelf") lists the spines it can read and the ones it can't. It only reads.
//   3. This screen matches each spine to a Shopify title (words + volume number, in code here) and shows:
//        counts that differ from Shopify, gaps (Shopify says it's here, no photo shows it), books out of place
//        (wrong section, volumes out of order), books on the shelf that aren't in Shopify, and spines to scan by hand.
//      Anyone can correct a match or a count. Unclear spines never count until a person says yes or scans them.
//   4. A manager or the owner reviews the list and sets the ticked counts in Shopify (shopify-sync action "count").
//      Nothing in Shopify changes before that press, and a title that sold since the photo is skipped for a recount.
// Christian, Dec 4 2026: "I could try to do my store's inventory that way". Start with one section to see how well it reads.
(function () {
  'use strict';
  const A = window.SSApp;
  if (!A) return;
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const S = () => A.state();
  const can = () => (RANK[S().tier] || 0) >= 2;
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const site = () => S().site;
  const today = () => A.isoDay(new Date());
  const counts = () => {
    const s = S();
    s.shelf = s.shelf || { counts: [] };
    s.shelf.counts = s.shelf.counts || [];
    return s.shelf.counts;
  };

  // ---------- matching (pure: the test runs these without a browser) ----------
  const norm = t =>
    String(t || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const STOP =
    /^(the|a|an|of|and|vol|volume|vols|v|no|book|hc|pb|tp|gn|ln|light|novel|manga|edition|paperback|hardcover|trade|in|to|on)$/;
  const VOL = /\b(?:vol(?:ume)?|v|book|no|#)\.?\s*(\d{1,3})\b/i;
  function volOf(t) {
    const s = String(t || '').replace(/\(.*?\)/g, ' '),
      m = VOL.exec(s);
    if (m) return +m[1];
    const e = /(?:,|\s)\s*(\d{1,3})\s*$/.exec(s.trim());
    return e ? +e[1] : null;
  }
  // the title without its volume part: "Moonlit Bakery, Vol. 3 (Paperback)" -> "Moonlit Bakery"
  const bare = t =>
    String(t || '')
      .replace(/\(.*?\)/g, ' ')
      .replace(/\s*[:,-]?\s*\b(?:vol(?:ume)?|v|book|no|#)\.?\s*\d{1,3}\b.*$/i, '')
      .replace(/(?:,|\s)\s*\d{1,3}\s*$/, '')
      .trim();
  const words = t =>
    norm(bare(t))
      .split(' ')
      .filter(w => w && !STOP.test(w) && !/^\d+$/.test(w));
  const seriesKey = t => words(t).join(' ');
  // spine {title, vol, isbn} against items [{key, code, t}] -> {best, alts}
  function match(sp, items) {
    const isbn = String(sp.isbn || '').replace(/\D/g, '');
    if (isbn.length >= 10) {
      const x = items.find(i => i.code === isbn);
      if (x) return { best: x, alts: [], score: 1 };
    }
    const sw = words(sp.title);
    if (!sw.length) return { best: null, alts: [], score: 0 };
    const sv = sp.vol == null || sp.vol === '' ? null : +sp.vol;
    const scored = [];
    items.forEach(it => {
      const iw = it._w || (it._w = words(it.t));
      if (!iw.length) return;
      const iv = it._v !== undefined ? it._v : (it._v = volOf(it.t));
      if (sv != null && iv != null && sv !== iv) return; // a different volume is a different book
      if (sv != null && iv == null) return; // a numbered spine is never a one-off book or a spin-off
      const common = sw.filter(w => iw.includes(w)).length;
      const cov = common / sw.length,
        back = common / iw.length;
      if (cov < 0.6) return;
      const score = cov * 0.7 + back * 0.3 - (sv == null && iv != null ? 0.3 : 0); // the reader may have missed the number;
      if (score >= 0.55) scored.push({ it, score });
    });
    scored.sort((a, b) => b.score - a.score);
    if (!scored.length) return { best: null, alts: [], score: 0 };
    const top = scored[0],
      close = scored.filter(x => x !== top && top.score - x.score < 0.05).map(x => x.it);
    return { best: top.it, alts: close.slice(0, 4), score: top.score };
  }

  // ---------- what's off (pure) ----------
  // c: a count {type, whole, shelves:[{n, spines:[...], unread:[...]}], scans:[{code}], fix:{key:n}}; items: the catalog
  function analyze(c, items) {
    const by = new Map(items.map(i => [i.key, i])),
      byCode = new Map(items.filter(i => i.code).map(i => [i.code, i]));
    const seen = new Map(),
      where = new Map(),
      seriesSeen = new Set(),
      notIn = [],
      unclear = [],
      misplaced = [],
      ambiguous = [];
    const add = (it, n, at) => {
      seen.set(it.key, (seen.get(it.key) || 0) + n);
      (where.has(it.key) ? where.get(it.key) : where.set(it.key, []).get(it.key)).push(at);
      seriesSeen.add(seriesKey(it.t));
    };
    (c.shelves || []).forEach(sh => {
      const last = new Map(); // series -> highest volume so far on this shelf, for volumes out of order
      (sh.spines || [])
        .slice()
        .sort((a, b) => a.pos - b.pos)
        .forEach(sp => {
          if (sp.skip) return;
          const m = sp.pick
            ? { best: sp.pick === 'none' ? null : by.get(sp.pick) || null, alts: [] }
            : match(sp, items);
          if (sp.sure === 'low' && !sp.ok && !sp.pick) {
            unclear.push({ kind: 'guess', sh, sp, guess: m.best });
            return;
          }
          if (!m.best) {
            notIn.push({ sh, sp });
            return;
          }
          if (m.alts.length && !sp.pick) ambiguous.push({ sh, sp, opts: [m.best].concat(m.alts) });
          const it = m.best;
          add(it, Math.max(1, +sp.copies || 1), 'shelf ' + sh.n);
          const v = it._v !== undefined ? it._v : volOf(it.t),
            s = seriesKey(it.t);
          if (v != null) {
            const prev = last.get(s);
            if (prev && v < prev.v)
              misplaced.push({
                kind: 'order',
                it,
                sh,
                t: 'Vol. ' + v + ' is shelved after Vol. ' + prev.v + ' on shelf ' + sh.n,
              });
            if (!prev || v > prev.v) last.set(s, { v });
          }
          if (c.type && it.type && norm(it.type) !== norm(c.type))
            misplaced.push({
              kind: 'section',
              it,
              sh,
              t: 'Shopify files it under ' + it.type + ', not ' + c.type + ' (shelf ' + sh.n + ')',
            });
        });
      (sh.unread || []).forEach(u => {
        if (!u.done) unclear.push({ kind: 'unread', sh, u });
      });
    });
    (c.scans || []).forEach(s => {
      const it = byCode.get(s.code);
      if (it) add(it, 1, 'scanned');
      else notIn.push({ scan: s });
    });
    Object.entries(c.fix || {}).forEach(([k, n]) => {
      if (by.has(k)) {
        if (!seen.has(k)) where.set(k, ['typed']);
        seen.set(k, Math.max(0, +n || 0));
        seriesSeen.add(seriesKey(by.get(k).t));
      }
    });
    const rows = [...seen.entries()]
      .map(([k, n]) => {
        const it = by.get(k);
        return {
          it,
          seen: n,
          have: it.have == null ? null : +it.have,
          diff: it.have == null ? null : n - +it.have,
          where: where.get(k) || [],
        };
      })
      .sort((a, b) => a.it.t.localeCompare(b.it.t, undefined, { numeric: true }));
    const gaps = [],
      missing = [];
    items.forEach(it => {
      if (seen.has(it.key) || !(+it.have > 0)) return;
      if (seriesSeen.has(seriesKey(it.t))) gaps.push(it);
      else if (c.whole && c.type && it.type && norm(it.type) === norm(c.type)) missing.push(it);
    });
    const sortT = (a, b) => a.t.localeCompare(b.t, undefined, { numeric: true });
    return {
      rows,
      diffs: rows.filter(r => r.diff),
      same: rows.filter(r => r.diff === 0),
      gaps: gaps.sort(sortT),
      missing: missing.sort(sortT),
      misplaced,
      notIn,
      unclear,
      ambiguous,
      books: rows.reduce((a, r) => a + r.seen, 0),
    };
  }
  // what "Set counts" would send: counted differences (ticked) and gaps/missing (ticked) at 0
  function changes(c, a) {
    const tick = c.tick || {},
      out = [];
    a.diffs.forEach(r => {
      if (tick[r.it.key] !== false) out.push({ it: r.it, qty: r.seen, was: r.have });
    });
    a.gaps.concat(a.missing).forEach(it => {
      if (tick[it.key] === true) out.push({ it, qty: 0, was: +it.have });
    });
    return out.filter(x => !(c.applied || {})[x.it.key] || !c.applied[x.it.key].ok);
  }

  // ---------- the catalog to match against ----------
  // Shopify's products (synced by shopify-sync) when signed in; this app's own inventory list otherwise; a sample shelf in the demo.
  const cats = {}; // count id -> {items, from}
  const fromInv = () =>
    ((S().inv || {})[site()] || []).map((x, i) => ({
      key: 'i:' + (x.isbn || x.sku || i),
      code: x.isbn || x.sku || '',
      t: x.t,
      type: x.cat || '',
      have: +x.have || 0,
      inv: x,
    }));
  async function loadCat(c, force) {
    if (cats[c.id] && !force) return cats[c.id];
    if (A.demo || !A.sb) {
      const items = A.demo ? demoCat() : fromInv();
      return (cats[c.id] = { items, from: A.demo ? 'demo' : 'app' });
    }
    const pick =
      'variant_id,inventory_item_id,product_title,variant_title,barcode,sku,product_type,available,on_hand,status';
    const got = new Map(),
      take = rows => (rows || []).forEach(r => got.set(r.variant_id, r));
    let err = null;
    try {
      if (c.type) {
        const r = await A.sb
          .from('shopify_variants')
          .select(pick)
          .neq('status', 'ARCHIVED')
          .ilike('product_type', c.type)
          .limit(3000);
        if (r.error) err = r.error;
        else take(r.data);
      }
      // every series seen on a shelf, wherever Shopify files it (so a book in the wrong section still matches)
      const keys = [
        ...new Set(
          (c.shelves || [])
            .flatMap(sh => (sh.spines || []).map(sp => words(sp.title).slice(0, 2).join('%')))
            .filter(Boolean),
        ),
      ];
      for (let i = 0; i < keys.length && !err; i += 8) {
        const r = await A.sb
          .from('shopify_variants')
          .select(pick)
          .neq('status', 'ARCHIVED')
          .or(
            keys
              .slice(i, i + 8)
              .map(k => 'product_title.ilike.%' + k + '%')
              .join(','),
          )
          .limit(500);
        if (r.error) err = r.error;
        else take(r.data);
      }
    } catch (e) {
      err = e;
    }
    if (err || !got.size) {
      const items = fromInv(),
        cut = !!err && A.netFail(err);
      const r = {
        items,
        from: 'app',
        why: cut
          ? "No connection, so Shopify's list can't be read right now"
          : err
            ? "Shopify's list could not be read here (" + (err.message || err) + ')'
            : 'No Shopify products matched yet',
      };
      if (!cut) cats[c.id] = r; // with no connection, look again next time
      return r;
    }
    const items = [...got.values()].map(r => ({
      key: 'v:' + r.variant_id,
      vid: r.variant_id,
      code: String(r.barcode || r.sku || '').replace(/[\s-]/g, ''),
      t: r.product_title + (r.variant_title && r.variant_title !== 'Default Title' ? ' · ' + r.variant_title : ''),
      type: r.product_type || '',
      have: r.on_hand != null ? +r.on_hand : r.available != null ? +r.available : null,
    }));
    return (cats[c.id] = { items, from: 'shopify' });
  }
  async function typeList() {
    if (A.demo || !A.sb)
      return [
        ...new Set(
          fromInv()
            .map(i => i.type)
            .concat(A.demo ? ['Manga'] : [])
            .filter(Boolean),
        ),
      ].sort();
    try {
      const r = await A.sb.from('shopify_variants').select('product_type').neq('status', 'ARCHIVED').limit(20000);
      if (r.error) throw r.error;
      const n = {};
      (r.data || []).forEach(x => {
        if (x.product_type) n[x.product_type] = (n[x.product_type] || 0) + 1;
      });
      return Object.keys(n).sort((a, b) => n[b] - n[a]);
    } catch (e) {
      return [
        ...new Set(
          fromInv()
            .map(i => i.type)
            .filter(Boolean),
        ),
      ].sort();
    }
  }

  // ---------- reading a photo ----------
  async function readPhoto(image, section) {
    const { data, error } = await A.sb.functions.invoke('doc-import', { body: { mode: 'shelf', image, section } });
    if (error)
      await A.fnThrow('doc-import', error, null, {
        busy: 'The reader is busy. Try again in a minute.',
        limit: "That's today's photo limit for this login. It resets tomorrow.",
        'too-long': 'Too many books in one photo. Photograph half the shelf at a time.',
      });
    if (data && data.error) throw new Error(data.hint || data.error);
    return data;
  }
  function addShelf(c, data, thumb) {
    const n = (c.shelves || []).length + 1,
      id = A.uid();
    c.shelves = (c.shelves || []).concat({
      id,
      n,
      at: new Date().toISOString(),
      note: data.note || '',
      spines: (data.spines || []).map(x => Object.assign({ id: A.uid() }, x)),
      unread: (data.unread || []).map(x => Object.assign({ id: A.uid(), done: false }, x)),
    });
    if (thumb) thumbs[id] = thumb;
    A.save();
    return n;
  }
  const thumbs = {};
  const small = (src, max) =>
    new Promise(res => {
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, max / Math.max(img.width, img.height)),
          cv = document.createElement('canvas');
        cv.width = Math.round(img.width * sc);
        cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        res(cv.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = () => res(null);
      img.src = src;
    });

  // ---------- demo: a sample manga shelf (made-up series), its picture and what the reader returns ----------
  let demoItems = null;
  function demoCat() {
    if (demoItems) return demoItems;
    const L = [
      ['Moonlit Bakery', [3, 2, 1, 2, 1]],
      ['Paper Kite', [2, 1, 1]],
      ['Iron Lantern', [1, 1, 0]],
      ['Garden of Small Gods', [2]],
    ];
    demoItems = [];
    let n = 100;
    L.forEach(([t, hv]) =>
      hv.forEach((h, i) =>
        demoItems.push({
          key: 'd:' + ++n,
          code: '97800009' + String(n).padStart(5, '0'),
          t: t + ', Vol. ' + (i + 1),
          type: 'Manga',
          have: h,
        }),
      ),
    );
    demoItems.push({
      key: 'd:prairie',
      code: '9780000099001',
      t: 'The Prairie Witch (novel)',
      type: 'Fiction',
      have: 1,
    });
    return demoItems.concat(fromInv().filter(i => i.type === 'Manga'));
  }
  const DEMO_READ = {
    note: 'Clear photo. One thin spine near the right end has glare.',
    spines: [
      {
        pos: 1,
        title: 'Moonlit Bakery',
        vol: 1,
        author: 'R. Hoshi',
        publisher: 'Kodama Press',
        isbn: '',
        copies: 3,
        sure: 'high',
        seen: 'MOONLIT BAKERY 1 Hoshi',
      },
      {
        pos: 2,
        title: 'Moonlit Bakery',
        vol: 2,
        author: 'R. Hoshi',
        publisher: 'Kodama Press',
        isbn: '',
        copies: 1,
        sure: 'high',
        seen: 'MOONLIT BAKERY 2',
      },
      {
        pos: 3,
        title: 'Moonlit Bakery',
        vol: 4,
        author: 'R. Hoshi',
        publisher: 'Kodama Press',
        isbn: '',
        copies: 2,
        sure: 'high',
        seen: 'MOONLIT BAKERY 4',
      },
      {
        pos: 4,
        title: 'Moonlit Bakery',
        vol: 5,
        author: 'R. Hoshi',
        publisher: 'Kodama Press',
        isbn: '',
        copies: 1,
        sure: 'high',
        seen: 'MOONLIT BAKERY 5',
      },
      {
        pos: 5,
        title: 'Paper Kite',
        vol: 2,
        author: 'M. Arai',
        publisher: 'Kite House',
        isbn: '',
        copies: 1,
        sure: 'high',
        seen: 'PAPER KITE 2 Arai',
      },
      {
        pos: 6,
        title: 'Paper Kite',
        vol: 1,
        author: 'M. Arai',
        publisher: 'Kite House',
        isbn: '',
        copies: 2,
        sure: 'high',
        seen: 'PAPER KITE 1 Arai',
      },
      {
        pos: 7,
        title: 'Paper Kite',
        vol: 3,
        author: '',
        publisher: 'Kite House',
        isbn: '',
        copies: 1,
        sure: 'medium',
        seen: 'PAPER KI.. 3',
      },
      {
        pos: 8,
        title: 'The Prairie Witch',
        vol: null,
        author: 'J. Lund',
        publisher: '',
        isbn: '',
        copies: 1,
        sure: 'high',
        seen: 'The Prairie Witch  J. LUND',
      },
      {
        pos: 9,
        title: 'Iron Lantern',
        vol: 1,
        author: 'K. Ito',
        publisher: 'Kodama Press',
        isbn: '',
        copies: 1,
        sure: 'high',
        seen: 'IRON LANTERN 01',
      },
      {
        pos: 10,
        title: 'Iron Lantern',
        vol: 3,
        author: 'K. Ito',
        publisher: 'Kodama Press',
        isbn: '',
        copies: 1,
        sure: 'high',
        seen: 'IRON LANTERN 03',
      },
      {
        pos: 12,
        title: 'Starfall Courier',
        vol: 1,
        author: '',
        publisher: '',
        isbn: '',
        copies: 1,
        sure: 'high',
        seen: 'STARFALL COURIER 1',
      },
      {
        pos: 13,
        title: 'Garden of Small Gods',
        vol: 1,
        author: '',
        publisher: '',
        isbn: '',
        copies: 2,
        sure: 'low',
        seen: 'GARD.. ..ODS 1',
      },
    ],
    unread: [{ pos: 11, where: 'between Iron Lantern 3 and Starfall Courier 1', why: 'thin white spine with glare' }],
  };
  function demoPicture() {
    const cv = document.createElement('canvas');
    cv.width = 1200;
    cv.height = 520;
    const g = cv.getContext('2d');
    g.fillStyle = '#6b4a2f';
    g.fillRect(0, 0, 1200, 520);
    g.fillStyle = '#3e2a1a';
    g.fillRect(0, 470, 1200, 50);
    const book = [
      ['MOONLIT BAKERY 1', '#c75b39', 3],
      ['MOONLIT BAKERY 2', '#c75b39', 1],
      ['MOONLIT BAKERY 4', '#c75b39', 2],
      ['MOONLIT BAKERY 5', '#c75b39', 1],
      ['PAPER KITE 2', '#3f6f8f', 1],
      ['PAPER KITE 1', '#3f6f8f', 2],
      ['PAPER KITE 3', '#3f6f8f', 1],
      ['The Prairie Witch', '#e8dcc0', 1],
      ['IRON LANTERN 01', '#2f2f35', 1],
      ['IRON LANTERN 03', '#2f2f35', 1],
      ['', '#f4f4f0', 1],
      ['STARFALL COURIER 1', '#d9a521', 1],
      ['GARDEN OF SMALL GODS 1', '#5f8a4a', 2],
    ];
    let x = 30;
    book.forEach(([t, col, n], bi) => {
      for (let k = 0; k < n; k++) {
        const w = bi === 10 ? 26 : 58 + (t.length % 3) * 6,
          hgt = 380 + ((bi * 37 + k * 11) % 60);
        g.fillStyle = col;
        g.fillRect(x, 470 - hgt, w, hgt);
        g.strokeStyle = 'rgba(0,0,0,.35)';
        g.strokeRect(x, 470 - hgt, w, hgt);
        g.save();
        g.translate(x + w / 2 + 7, 470 - hgt + 20);
        g.rotate(Math.PI / 2);
        g.fillStyle = /e8dc|f4f4|d9a5/.test(col) ? '#222' : '#fff';
        g.font = 'bold 22px sans-serif';
        g.fillText(t, 0, 0);
        g.restore();
        if (bi === 12) {
          g.fillStyle = 'rgba(255,255,255,.55)';
          g.fillRect(x, 470 - hgt, w, hgt * 0.6);
        }
        if (bi === 10) {
          g.fillStyle = 'rgba(255,255,255,.8)';
          g.fillRect(x - 4, 470 - hgt, w + 8, hgt);
        }
        x += w + 4;
      }
    });
    return cv.toDataURL('image/jpeg', 0.8);
  }

  // ---------- screen ----------
  const { h, head, toast } = A;
  const chip = (t, cls, title) => h('span', { class: 'chip ' + (cls || ''), title: title || null }, t);
  const cur = () => counts().find(c => c.site === site() && c.status !== 'done' && c.id === (S().shelf.open || ''));
  function view(v) {
    v.append(
      head(
        'Stock · ' + A.site().name,
        'Shelf count',
        "Photograph a shelf. The app reads the spines, checks them against Shopify and shows what's off. Shopify only changes when you say so.",
      ),
    );
    if (!can()) {
      v.append(
        h(
          'div',
          { class: 'card' },
          'A shift lead, manager or owner does shelf counts. Ask one if a shelf looks wrong.',
        ),
      );
      return;
    }
    const c = cur();
    if (!c) return startView(v);
    countView(v, c);
  }
  function startView(v) {
    const sec = h('input', {
        type: 'text',
        value: 'Manga',
        list: 'shelf-types',
        'aria-label': 'Section',
        placeholder: 'e.g. Manga',
      }),
      dl = h('datalist', { id: 'shelf-types' });
    typeList().then(ts => dl.replaceChildren(...ts.map(t => h('option', { value: t }))));
    const past = counts()
      .filter(c => c.site === site())
      .slice(0, 8);
    A.add(
      v,
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Count a section'),
        h(
          'p',
          { class: 'small' },
          h('b', null, 'Try one section first'),
          ' (manga is a good one: numbered spines read well). Check a few rows against the real shelf before you count the whole store.',
        ),
        h('label', null, 'Section ', sec),
        dl,
        h(
          'p',
          { class: 'small muted' },
          "Use the same name as Shopify's product type, so the app can tell when a book is in the wrong section and, if you finish the section, which books it never saw.",
        ),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              const name = sec.value.trim().slice(0, 60);
              if (!name) return toast('Name the section first');
              const c = {
                id: A.uid(),
                site: site(),
                section: name,
                type: name,
                at: today(),
                by: A.me(),
                shelves: [],
                scans: [],
                fix: {},
                tick: {},
                applied: {},
                status: 'open',
              };
              counts().unshift(c);
              S().shelf.counts = counts().slice(0, 40);
              S().shelf.open = c.id;
              A.save();
              A.route();
            },
          },
          'Start counting ' + '›',
        ),
      ),
      h(
        'details',
        { class: 'card' },
        h('summary', null, h('b', null, 'How to take photos it can read')),
        h(
          'ul',
          { class: 'small' },
          h('li', null, 'One shelf per photo, straight on, close enough that the shelf fills the frame.'),
          h('li', null, "Go left to right and don't let photos overlap, or books count twice."),
          h('li', null, 'Turn off the flash and step to the side of a glare.'),
          h('li', null, 'Thin spines and books turned around get set aside for you to scan by hand.'),
        ),
      ),
      past.length
        ? h(
            'div',
            { class: 'card' },
            h('h2', null, 'Earlier counts'),
            h(
              'ul',
              { class: 'small' },
              past.map(c =>
                h(
                  'li',
                  null,
                  A.fmtDate(c.at) +
                    ' · ' +
                    c.section +
                    ' · ' +
                    (c.shelves || []).length +
                    ' shelves' +
                    (c.status === 'done' ? ' · done' : ' '),
                  c.status !== 'done'
                    ? h(
                        'button',
                        {
                          class: 'linkbtn small',
                          type: 'button',
                          onclick: () => {
                            S().shelf.open = c.id;
                            A.save();
                            A.route();
                          },
                        },
                        'Open',
                      )
                    : null,
                ),
              ),
            ),
          )
        : null,
    );
  }

  async function countView(v, c) {
    const box = h('div');
    v.append(box);
    box.append(h('p', { class: 'small muted' }, "Loading Shopify's list…"));
    const cat = await loadCat(c);
    paint(box, c, cat);
  }
  function paint(box, c, cat) {
    const a = analyze(c, cat.items),
      ch = changes(c, a);
    const re = () => paint(box, c, cat);
    const reload = async () => {
      await loadCat(c, true).then(x => (cat = x));
      re();
    };
    box.replaceChildren(
      ...[
        photoCard(c, cat, reload),
        (c.shelves || []).length || (c.scans || []).length ? summaryCard(c, a, cat) : null,
        a.unclear.length ? unclearCard(c, a, cat, re) : null,
        a.diffs.length ? diffCard(c, a, re) : null,
        a.gaps.length || a.missing.length ? gapCard(c, a, re) : null,
        a.misplaced.length
          ? h(
              'div',
              { class: 'card' },
              h('h2', null, 'Out of place (' + a.misplaced.length + ')'),
              h(
                'ul',
                { class: 'small' },
                a.misplaced.map(m => h('li', null, h('b', null, m.it.t), ': ', m.t)),
              ),
            )
          : null,
        a.notIn.length
          ? h(
              'div',
              { class: 'card' },
              h('h2', null, 'On the shelf, not in Shopify (' + a.notIn.length + ')'),
              h(
                'p',
                { class: 'small muted' },
                "Add new books in Title search. Used or rare ones go through Book Intake, which makes the Shopify draft. If one isn't really there, tap Leave out.",
              ),
              h(
                'ul',
                { class: 'small' },
                a.notIn.map(x =>
                  h(
                    'li',
                    null,
                    x.scan
                      ? 'Scanned ' + x.scan.code
                      : [
                          h('b', null, x.sp.title + (x.sp.vol != null ? ', Vol. ' + x.sp.vol : '')),
                          (x.sp.copies > 1 ? ' ×' + x.sp.copies : '') + ' · shelf ' + x.sh.n + ' ',
                          h(
                            'a',
                            {
                              href:
                                '#/titles/' +
                                encodeURIComponent(
                                  x.scan ? x.scan.code : x.sp.title + (x.sp.vol != null ? ' ' + x.sp.vol : ''),
                                ),
                            },
                            'Find it',
                          ),
                          ' ',
                          x.scan ? null : ignoreBtn(c, x.sp, re),
                        ],
                  ),
                ),
              ),
            )
          : null,
        a.ambiguous.length
          ? h(
              'div',
              { class: 'card' },
              h('h2', null, 'Which one is it? (' + a.ambiguous.length + ')'),
              a.ambiguous.map(x =>
                h(
                  'p',
                  { class: 'small' },
                  '"' + (x.sp.seen || x.sp.title) + '" on shelf ' + x.sh.n + ': ',
                  pickSel(c, x.sp, x.opts, cat, re),
                ),
              ),
            )
          : null,
        a.same.length
          ? h(
              'details',
              { class: 'card' },
              h('summary', null, h('b', null, '✓ Matches Shopify (' + a.same.length + ' titles)')),
              h(
                'ul',
                { class: 'small' },
                a.same.map(r => h('li', null, r.it.t + ' · ' + r.seen + ' ', fixBtn(c, r, cat, re))),
              ),
            )
          : null,
        applyCard(c, a, ch, cat, re),
        (c.shelves || []).length
          ? h(
              'div',
              { class: 'stickybar' },
              h(
                'button',
                {
                  class: 'btn',
                  type: 'button',
                  onclick: () => {
                    const b = box.querySelector('[data-take]');
                    if (b) b.click();
                  },
                },
                '📸 Next shelf',
              ),
            )
          : null,
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            { class: 'btn ghost sm', type: 'button', onclick: () => download(c, a) },
            'Download the count (.csv)',
          ),
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => {
                c.status = 'done';
                S().shelf.open = '';
                A.save();
                toast(c.section + ' count closed');
                A.route();
              },
            },
            'Close this count',
          ),
        ),
      ].filter(Boolean),
    );
  }
  // No AI (fact ai.help, Dec 18 2026): count the section by scanning each book instead of photographing shelves.
  // Scans land in c.scans, the same list the photo count's "scan by hand" uses, so steps 2 on work the same.
  function scanCard(c, cat) {
    const byCode = new Map(cat.items.filter(i => i.code).map(i => [i.code, i]));
    const sf = A.scanner.field(
      code => {
        code = String(code).replace(/[\s-]/g, '');
        const it = byCode.get(code);
        c.scans = (c.scans || []).concat({ code, at: new Date().toISOString(), by: A.me() });
        A.timing && A.timing.unit(1);
        A.save();
        toast(it ? '+1 ' + it.t : 'Scanned ' + code + ' (not in Shopify)');
        if (A.scanner.beep) A.scanner.beep(!!it);
        A.route();
      },
      { placeholder: 'Scan each book, then Enter', inputmode: 'text', label: 'Scan a book' },
    );
    return h(
      'div',
      { class: 'card' },
      h('h2', null, c.section + ': step 1, scan each book'),
      h(
        'p',
        { class: 'small' },
        'Shelf by shelf, left to right: scan every copy, one beep each. ',
        A.ai.ready()
          ? h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                onclick: () => {
                  delete c.byScan;
                  A.save();
                  A.route();
                },
              },
              'Use photos instead',
            )
          : h('span', { class: 'muted' }, A.ai.offLine('Reading shelf photos')),
      ),
      h('div', { class: 'row' }, sf.input, sf.cam),
      sf.box,
      h('p', { class: 'small muted' }, (c.scans || []).length + ' scanned so far.'),
    );
  }
  function photoCard(c, cat, reload) {
    if (!A.demo && A.ai && (!A.ai.ready() || c.byScan) && A.scanner) return scanCard(c, cat);
    const status = h('p', { class: 'small', role: 'status' });
    const take = h(
      'button',
      { class: 'btn', type: 'button', 'data-take': '' },
      (c.shelves || []).length ? '📸 Photo of the next shelf' : '📸 Photo of the first shelf',
    );
    take.onclick = async () => {
      let img = null,
        data = null;
      if (A.demo) {
        img = demoPicture();
        data = JSON.parse(JSON.stringify(DEMO_READ));
        toast('Demo: using a sample shelf photo');
      } else {
        img = await A.scanner.photo({ max: 1568, quality: 0.82 });
        if (!img) return;
      }
      take.disabled = true;
      status.textContent = 'Reading the spines… (about 20 seconds)';
      try {
        if (!data && A.ai && !A.ai.ready()) throw new Error(A.ai.offLine('Reading shelf photos'));
        if (!data) data = await readPhoto(img, c.section);
        const n = addShelf(c, data, await small(img, 420));
        A.timing && A.timing.unit(data.spines.reduce((a, s) => a + (s.copies || 1), 0));
        toast(
          'Shelf ' +
            n +
            ': ' +
            data.spines.reduce((a, s) => a + (s.copies || 1), 0) +
            ' books read' +
            (data.unread.length ? ', ' + data.unread.length + ' to scan by hand' : ''),
        );
        await reload();
      } catch (e) {
        take.disabled = false;
        status.replaceChildren(
          'That photo was not read. ',
          A.scanner
            ? h(
                'button',
                {
                  class: 'linkbtn',
                  type: 'button',
                  onclick: () => {
                    c.byScan = true;
                    A.save();
                    A.route();
                  },
                },
                'Scan the books by hand instead',
              )
            : '',
        );
        A.errToast ? A.errToast(e) : toast(e.message || String(e));
      }
    };
    const shelves = (c.shelves || []).map(sh =>
      h(
        'div',
        { class: 'item' },
        thumbs[sh.id] ? h('img', { src: thumbs[sh.id], alt: 'Shelf ' + sh.n + ' photo', class: 'proof' }) : null,
        h('b', null, 'Shelf ' + sh.n),
        h(
          'span',
          { class: 'small muted' },
          sh.spines.reduce((x, s) => x + (s.copies || 1), 0) +
            ' books read' +
            (sh.unread.length ? ', ' + sh.unread.length + ' unread' : ''),
        ),
        sh.note ? h('p', { class: 'small muted' }, '📷 ' + sh.note) : null,
        h(
          'button',
          {
            class: 'linkbtn small',
            type: 'button',
            onclick: () => {
              c.shelves = c.shelves.filter(x => x !== sh);
              A.save();
              toast('Shelf ' + sh.n + ' removed. Take its photo again if you need it.');
              A.route();
            },
          },
          'Remove this shelf',
        ),
      ),
    );
    return h(
      'div',
      { class: 'card' },
      h('h2', null, c.section + ': step 1, photograph each shelf'),
      h('p', { class: 'small' }, 'One shelf per photo, left to right, no overlap. Flash off.'),
      h('div', { class: 'row' }, take),
      status,
      cat.from !== 'shopify'
        ? h(
            'p',
            { class: 'small muted' },
            cat.from === 'demo'
              ? 'Demo: a made-up manga shelf is matched against sample stock.'
              : (cat.why ? cat.why + '. ' : '') + "Matching against this app's own stock list instead.",
          )
        : null,
      shelves.length ? h('div', { class: 'list' }, shelves) : null,
    );
  }
  function summaryCard(c, a, cat) {
    const whole = h('input', { type: 'checkbox', checked: !!c.whole });
    whole.onchange = () => {
      c.whole = whole.checked;
      A.save();
      A.route();
    };
    return h(
      'div',
      { class: 'card' },
      h('h2', null, "Step 2: what's off"),
      h(
        'p',
        null,
        a.books +
          ' books counted across ' +
          (c.shelves || []).length +
          ' shelves' +
          ((c.scans || []).length ? ' and ' + c.scans.length + ' scans' : '') +
          '.',
      ),
      h(
        'div',
        { class: 'row small' },
        chip(a.same.length + ' match', 'calm'),
        chip(a.diffs.length + ' counts differ', a.diffs.length ? 'amber' : 'grey'),
        chip(a.gaps.length + a.missing.length + ' not seen', a.gaps.length + a.missing.length ? 'amber' : 'grey'),
        chip(a.misplaced.length + ' out of place', a.misplaced.length ? 'amber' : 'grey'),
        chip(a.notIn.length + ' not in Shopify', a.notIn.length ? 'amber' : 'grey'),
        chip(a.unclear.length + ' to scan', a.unclear.length ? 'red' : 'grey'),
      ),
      accuracy(c),
      h(
        'label',
        { class: 'small' },
        whole,
        " I've photographed every shelf in " +
          c.section +
          ' (also list ' +
          c.section +
          ' books Shopify has that no photo showed)',
      ),
    );
  }
  // how far to trust the reader here: fixes people made against the spines it read with confidence
  function accuracy(c) {
    const read = (c.shelves || []).reduce((n, sh) => n + sh.spines.filter(sp => sp.sure !== 'low').length, 0);
    const wrong = (c.fixes || []).filter(f => /left out|match picked|count fixed/.test(f.kind)).length;
    if (!read) return null;
    const pct = Math.max(0, Math.round((100 * (read - wrong)) / read));
    return h(
      'p',
      { class: 'small' },
      h('b', null, 'Reader check: '),
      wrong
        ? wrong + (wrong === 1 ? ' fix' : ' fixes') + ' so far on ' + read + ' spines it read (' + pct + '% right). '
        : 'no fixes yet on ' + read + ' spines it read. ',
      h('span', { class: 'muted' }, 'Spot-check a few rows against the shelf; every fix you make is counted here.'),
    );
  }
  function unclearCard(c, a, cat, re) {
    const byCode = new Map(cat.items.filter(i => i.code).map(i => [i.code, i]));
    const sf = A.scanner.field(
      code => {
        code = String(code).replace(/[\s-]/g, '');
        const it = byCode.get(code);
        // a scan settles one unclear spot: a guess it proves right counts as read (with its copies); otherwise the scan counts
        // one book and settles the first unread spine
        const g = it && a.unclear.find(u => u.kind === 'guess' && u.guess === it && !u.sp.ok);
        if (g) {
          g.sp.ok = true;
          note(c, 'guess confirmed by scan', readOf(g.sp), it.t);
        } else {
          c.scans = (c.scans || []).concat({ code, at: new Date().toISOString(), by: A.me() });
          const open = a.unclear.find(u => u.kind === 'unread' && !u.u.done);
          if (open) {
            open.u.done = true;
            note(c, 'unread spine scanned', open.u.where, it ? it.t : code);
          }
        }
        A.timing && A.timing.unit(1);
        A.save();
        toast(it ? '+1 ' + it.t : 'Scanned ' + code + ' (not in Shopify)');
        if (A.scanner.beep) A.scanner.beep(!!it);
        re();
      },
      { placeholder: 'Scan each unclear book here, then Enter', inputmode: 'text', label: 'Scan an unclear book' },
    );
    return h(
      'div',
      { class: 'card' },
      h('h2', null, 'Scan by hand (' + a.unclear.length + ')'),
      h(
        'p',
        { class: 'small muted' },
        "The reader couldn't be sure of these. They don't count until you scan them or say yes.",
      ),
      h('div', { class: 'row' }, sf.input, sf.cam),
      sf.box,
      h(
        'ul',
        { class: 'small' },
        a.unclear.map(u =>
          u.kind === 'unread'
            ? h(
                'li',
                null,
                '❓ Shelf ' +
                  u.sh.n +
                  ', ' +
                  (u.u.where || 'spot ' + u.u.pos) +
                  ' (' +
                  (u.u.why || 'unreadable') +
                  ') ',
                h(
                  'button',
                  {
                    class: 'linkbtn small',
                    type: 'button',
                    onclick: () => {
                      u.u.done = true;
                      note(c, 'unread: nothing there', u.u.where, '');
                      A.save();
                      re();
                    },
                  },
                  'Nothing there',
                ),
              )
            : h(
                'li',
                null,
                '❔ Shelf ' + u.sh.n + ': "' + (u.sp.seen || u.sp.title) + '"' + (u.guess ? ', looks like ' : '. '),
                u.guess ? h('b', null, u.guess.t + (u.sp.copies > 1 ? ' ×' + u.sp.copies : '')) : null,
                ' ',
                u.guess
                  ? h(
                      'button',
                      {
                        class: 'btn sm',
                        type: 'button',
                        onclick: () => {
                          u.sp.ok = true;
                          note(c, 'guess confirmed', readOf(u.sp), u.guess.t);
                          A.save();
                          re();
                        },
                      },
                      "Yes, that's it",
                    )
                  : null,
                ' ',
                ignoreBtn(c, u.sp, re),
              ),
        ),
      ),
    );
  }
  // Every time a person overrules or settles what the reader said, it's written down (idea from Christian's Book Intake
  // app, which logs AI corrections): it shows how far to trust the reader on this store's shelves, and goes in the download.
  function note(c, kind, read, now) {
    (c.fixes = c.fixes || []).push({
      kind,
      read: String(read || '').slice(0, 120),
      now: String(now == null ? '' : now).slice(0, 120),
      by: A.me(),
      at: new Date().toISOString(),
    });
    c.fixes = c.fixes.slice(-500);
  }
  const readOf = sp => (sp.seen || sp.title) + (sp.vol != null ? ' [vol ' + sp.vol + ']' : '');
  const ignoreBtn = (c, sp, re) =>
    h(
      'button',
      {
        class: 'linkbtn small',
        type: 'button',
        onclick: () => {
          sp.skip = true;
          note(c, 'left out', readOf(sp), '');
          A.save();
          re();
        },
      },
      'Leave out',
    );
  function pickSel(c, sp, opts, cat, re) {
    const sel = h(
      'select',
      { 'aria-label': 'Which book is it' },
      h('option', { value: '' }, 'Pick one…'),
      opts.map(o => h('option', { value: o.key }, o.t + (o.have != null ? ' (Shopify ' + o.have + ')' : ''))),
      h('option', { value: 'none' }, 'None of these (not in Shopify)'),
    );
    sel.onchange = () => {
      if (sel.value) {
        sp.pick = sel.value;
        const o = opts.find(x => x.key === sel.value);
        note(c, 'match picked', readOf(sp), o ? o.t : 'not in Shopify');
        A.save();
        re();
      }
    };
    return sel;
  }
  // correct a count by hand: a stepper that writes c.fix[key]
  function fixBtn(c, r, cat, re) {
    return h(
      'button',
      {
        class: 'linkbtn small',
        type: 'button',
        onclick: e => {
          const inp = h('input', {
            type: 'number',
            min: '0',
            max: '999',
            value: String(r.seen),
            style: 'width:4.5rem',
            'aria-label': 'Real count of ' + r.it.t,
          });
          const save = h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                const n = Math.max(0, Math.min(999, parseInt(inp.value, 10) || 0));
                (c.fix = c.fix || {})[r.it.key] = n;
                if (n !== r.seen) note(c, 'count fixed', r.it.t + ': read ' + r.seen, n);
                A.save();
                re();
              },
            },
            'Save',
          );
          e.target.replaceWith(h('span', null, inp, ' ', save));
          inp.focus();
        },
      },
      'Fix count',
    );
  }
  function diffCard(c, a, re) {
    const tick = (c.tick = c.tick || {});
    return h(
      'div',
      { class: 'card' },
      h('h2', null, 'Counts that differ (' + a.diffs.length + ')'),
      h(
        'p',
        { class: 'small muted' },
        'Fewer on the shelf can mean copies are on a display table, in the back or on hold. Untick those.',
      ),
      h(
        'div',
        { class: 'list' },
        a.diffs.map(r => {
          const cb = h('input', {
            type: 'checkbox',
            checked: tick[r.it.key] !== false,
            'aria-label': 'Fix ' + r.it.t + ' in Shopify',
          });
          cb.onchange = () => {
            tick[r.it.key] = cb.checked;
            A.save();
            re();
          };
          const done = (c.applied || {})[r.it.key];
          return h(
            'div',
            { class: 'item' },
            h('label', null, cb, ' ', h('b', null, r.it.t)),
            h(
              'span',
              { class: 'row small' },
              chip('Shelf ' + r.seen, r.diff < 0 ? 'amber' : 'calm'),
              chip('Shopify ' + r.have, 'grey'),
              h('span', { class: 'muted' }, (r.diff > 0 ? '+' : '') + r.diff + ' · ' + r.where.join(', ')),
              fixBtn(c, r, null, re),
            ),
            done
              ? h(
                  'p',
                  { class: 'small ' + (done.ok ? '' : 'guard-line') },
                  done.ok ? '✓ Set in Shopify ' + A.fmtDate(done.at) : '⚠ ' + done.note,
                )
              : null,
          );
        }),
      ),
    );
  }
  function gapCard(c, a, re) {
    const tick = (c.tick = c.tick || {});
    const line = it => {
      const cb = h('input', {
        type: 'checkbox',
        checked: tick[it.key] === true,
        'aria-label': 'Set ' + it.t + ' to 0 in Shopify',
      });
      cb.onchange = () => {
        tick[it.key] = cb.checked;
        A.save();
        re();
      };
      return h(
        'li',
        null,
        h('label', null, cb, ' ', h('b', null, it.t), ' · Shopify says ' + it.have + ' '),
        fixBtn(c, { it, seen: 0 }, null, re),
      );
    };
    return h(
      'div',
      { class: 'card' },
      h('h2', null, 'In Shopify, not on the shelf (' + (a.gaps.length + a.missing.length) + ')'),
      h(
        'p',
        { class: 'small muted' },
        "Look for these first: in the back, on hold, on a display or shelved somewhere else. Tick one only if it's really gone (lost, stolen or sold without ringing up), and Shopify goes to 0.",
      ),
      a.gaps.length
        ? [h('h3', null, 'Gaps in a series on these shelves'), h('ul', { class: 'small' }, a.gaps.map(line))]
        : null,
      a.missing.length
        ? [
            h('h3', null, 'Rest of ' + c.section),
            h('ul', { class: 'small' }, a.missing.slice(0, 200).map(line)),
            a.missing.length > 200
              ? h('p', { class: 'small muted' }, '…and ' + (a.missing.length - 200) + ' more in the download.')
              : null,
          ]
        : null,
    );
  }
  function applyCard(c, a, ch, cat, re) {
    if (!(c.shelves || []).length && !(c.scans || []).length) return null;
    const card = h('div', { class: 'card' }, h('h2', null, 'Step 3: update Shopify'));
    if (!ch.length) {
      card.append(
        h(
          'p',
          { class: 'small' },
          a.diffs.length || a.gaps.length ? 'Nothing ticked to change.' : 'Nothing to change.',
        ),
      );
      return card;
    }
    const noCode = ch.filter(x => !x.it.code && cat.from === 'shopify');
    if (!isMgr()) {
      card.append(
        h(
          'p',
          { class: 'small' },
          ch.length +
            ' counts are ready. A manager or the owner opens Shelf count to check them and set them in Shopify. This count is saved for them.',
        ),
      );
      return card;
    }
    const where =
      cat.from === 'shopify' ? 'Shopify' : cat.from === 'demo' ? 'the sample stock' : "the app's stock list";
    const review = h('div');
    const go = h(
      'button',
      {
        class: 'btn',
        type: 'button',
        onclick: () => {
          review.replaceChildren(
            h(
              'div',
              { class: 'guard', role: 'status' },
              h('p', { class: 'guard-line' }, 'Set these ' + ch.length + ' counts in ' + where + '?'),
              h(
                'ul',
                { class: 'small' },
                ch.map(x => h('li', null, x.it.t + ': ' + x.was + ' → ' + x.qty)),
              ),
              noCode.length
                ? h('p', { class: 'small' }, noCode.length + ' have no barcode or SKU in Shopify and will be skipped.')
                : null,
              h(
                'div',
                { class: 'row' },
                h(
                  'button',
                  { class: 'btn', type: 'button', onclick: e => apply(c, ch, cat, e.target, re) },
                  'Yes, set ' + ch.length + ' counts',
                ),
                h('button', { class: 'btn ghost', type: 'button', onclick: () => review.replaceChildren() }, 'Not yet'),
              ),
            ),
          );
        },
      },
      'Review ' + ch.length + ' changes',
    );
    card.append(
      h(
        'p',
        { class: 'small' },
        'Each ticked title gets the number counted on the shelf. A title that sells between the photo and this press is skipped, so you can recount it.',
      ),
      go,
      review,
    );
    return card;
  }
  async function apply(c, ch, cat, btn, re) {
    btn.disabled = true;
    btn.textContent = 'Setting…';
    const mark = (it, ok, note) =>
      ((c.applied = c.applied || {})[it.key] = { ok, note: note || '', at: today(), by: A.me() });
    try {
      if (cat.from === 'shopify') {
        const send = ch.filter(x => x.it.code);
        const { data, error } = await A.sb.functions.invoke('shopify-sync', {
          body: {
            action: 'count',
            count: c.id,
            section: c.section,
            lines: send.map(x => ({ code: x.it.code, qty: x.qty, was: x.was })),
          },
        });
        if (error) throw error;
        if (data && data.error)
          throw new Error(data.error === 'not-connected' ? 'Shopify is not connected yet' : data.error);
        const res = new Map((data.lines || []).map(l => [l.code, l]));
        send.forEach(x => {
          const r = res.get(x.it.code);
          mark(x.it, !!(r && r.ok), r ? r.note : 'no answer');
          if (r && r.ok) x.it.have = x.qty;
        });
        const bad = send.filter(x => !c.applied[x.it.key].ok).length;
        toast(
          bad
            ? send.length - bad + ' set, ' + bad + ' need a recount (see the list)'
            : send.length + ' counts set in Shopify at ' + data.location,
        );
      } else {
        ch.forEach(x => {
          if (x.it.inv) x.it.inv.have = x.qty;
          x.it.have = x.qty;
          mark(x.it, true);
        });
        toast(ch.length + ' counts set' + (cat.from === 'demo' ? ' (demo)' : ' in the app'));
      }
      A.save();
      re();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = 'Yes, set ' + ch.length + ' counts';
      toast(
        A.netFail(e)
          ? 'No connection, so Shopify’s counts are not changed yet. Your count is saved here. Press this again when you’re back online, or download it and type it into Shopify.'
          : 'Could not set counts: ' + (e.message || e),
      );
    }
  }
  function download(c, a) {
    const rows = [['Title', 'ISBN or SKU', 'On the shelf', 'Shopify', 'Difference', 'Where', 'Note']];
    a.rows.forEach(r =>
      rows.push([
        r.it.t,
        r.it.code,
        r.seen,
        r.have,
        r.diff,
        r.where.join(' '),
        (c.applied || {})[r.it.key] ? (c.applied[r.it.key].ok ? 'set ' : 'not set: ') + c.applied[r.it.key].note : '',
      ]),
    );
    a.gaps
      .concat(a.missing)
      .forEach(it => rows.push([it.t, it.code, 0, it.have, -it.have, '', 'not seen on any photo']));
    a.notIn.forEach(x =>
      rows.push([
        x.scan ? '' : x.sp.title + (x.sp.vol != null ? ', Vol. ' + x.sp.vol : ''),
        x.scan ? x.scan.code : x.sp.isbn,
        x.scan ? 1 : x.sp.copies,
        '',
        '',
        x.scan ? 'scanned' : 'shelf ' + x.sh.n,
        'not in Shopify',
      ]),
    );
    a.misplaced.forEach(m => rows.push([m.it.t, m.it.code, '', '', '', '', 'out of place: ' + m.t]));
    (c.fixes || []).forEach(f =>
      rows.push([
        '',
        '',
        '',
        '',
        '',
        f.read,
        'reader fix (' + f.kind + ')' + (f.now !== '' ? ': ' + f.now : '') + ' by ' + f.by,
      ]),
    );
    A.download(
      'shelf-count-' + c.section.replace(/\W+/g, '-').toLowerCase() + '-' + today() + '.csv',
      'text/csv',
      A.toCsv(rows),
    );
  }

  A.register({
    id: 'shelfcount',
    name: 'Shelf count',
    what: 'Count a section from photos of its shelves: the app reads the spines, compares them with Shopify, shows miscounts, gaps and books out of place, and sets counts in Shopify only after a manager confirms.',
    tiers: ['lead', 'manager', 'owner'],
    views: { shelf: { t: 'Shelf count', ic: '📷', render: view } },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      shelf:
        "Photograph each shelf; the app reads the spines and shows what doesn't match Shopify. Nothing changes in Shopify until a manager says yes.",
    });
  window.SSShelf = {
    norm,
    words,
    volOf,
    bare,
    seriesKey,
    match,
    analyze,
    changes,
    DEMO_READ,
    demoCat: () => {
      demoItems = null;
      return demoCat();
    },
  };
})();
