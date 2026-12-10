// One pricing core for every screen that prices a book (Christian, Dec 10 2026: "you equalized the code we have using
// across everything with it?"). Price used books (usedin.js), Old and rare books (intake.js, his Book Intake app),
// Price a stack (stack.js) and Price check (pricelook.js) all call these, so a rule changed here changes everywhere:
//   - ISBN: checksum, ISBN-10 <-> 13, the EAN-5 cover-price add-on
//   - condition: share of the new price per condition, the floor, rounding, the typical-book guess
//   - comps: a sold price counts soldWeight times (2), an asking price is cut by discount (20%) first
//   - old books: before oldYear (1990) or ISBN-10 only -> "check sold prices"
//   - margin: the margin at a price, and the least price that keeps the store's rule (50% for new books)
//   - the one-tap searches a person runs (eBay sold first). Never scraped.
// The screens keep their own wording and their own settings; only the rules live here. Pure: no DOM, runs in Node tests.
// The special-order quote stays in SQL (special_order_price in supabase/catalog.sql), since the server prices from cost.
(function () {
  'use strict';

  // ---------- ISBN ----------
  function isbn13(raw) {
    const s = String(raw || '')
      .replace(/[\s-]/g, '')
      .toUpperCase();
    if (/^97[89]\d{10}$/.test(s)) {
      let t = 0;
      for (let i = 0; i < 12; i++) t += +s[i] * (i % 2 ? 3 : 1);
      return (10 - (t % 10)) % 10 === +s[12] ? s : '';
    }
    if (/^\d{9}[\dX]$/.test(s)) {
      let t = 0;
      for (let i = 0; i < 10; i++) t += (s[i] === 'X' ? 10 : +s[i]) * (10 - i);
      if (t % 11) return '';
      const b = '978' + s.slice(0, 9);
      let u = 0;
      for (let i = 0; i < 12; i++) u += +b[i] * (i % 2 ? 3 : 1);
      return b + ((10 - (u % 10)) % 10);
    }
    return '';
  }
  function isbn10(i13) {
    if (!/^978\d{10}$/.test(i13 || '')) return '';
    const b = i13.slice(3, 12);
    let s = 0;
    for (let i = 0; i < 9; i++) s += +b[i] * (10 - i);
    const c = (11 - (s % 11)) % 11;
    return b + (c === 10 ? 'X' : String(c));
  }
  // EAN-5 price add-on on a book barcode: "5" + price in US cents ("51799" = $17.99). 90000 / 59999 = no price.
  function addonPrice(raw) {
    const s = String(raw || '').replace(/[\s-]/g, ''),
      m = /^97[89]\d{10}(\d{5})$/.exec(s);
    if (!m) return null;
    const a = m[1];
    if (a[0] !== '5' || a === '59999') return null;
    const c = +a.slice(1);
    return c > 0 ? c / 100 : null;
  }

  // ---------- condition: a share of the new price ----------
  // Common used-bookstore practice is a third to a half of cover; each store changes these in Price used books.
  const CONDS = [
    { id: 'L', t: 'Like new', pct: 0.5, d: 'Looks unread. No marks, tight spine, clean pages.' },
    { id: 'V', t: 'Very good', pct: 0.4, d: 'Read once or twice. A little shelf wear, no writing.' },
    {
      id: 'G',
      t: 'Good',
      pct: 0.33,
      d: 'Clearly read. Creased spine or worn corners, still complete and clean inside.',
    },
    { id: 'F', t: 'Fair', pct: 0.25, d: 'Heavily read: loose spine, some writing or stains, but every page there.' },
    { id: 'R', t: 'Reading copy', pct: 0.15, d: 'Rough but readable. Priced to move.' },
  ];
  const condOf = id => CONDS.find(c => c.id === id) || null;
  const COND_SET = { pct: { L: 0.5, V: 0.4, G: 0.33, F: 0.25, R: 0.15 }, floor: 2, round: 'whole', guess: 12 };
  function roundPrice(x, how) {
    if (!(x > 0)) return 0;
    if (how === 'half') return Math.round(x * 2) / 2;
    if (how === '99') return Math.max(0.99, Math.round(x) - 0.01);
    return Math.max(1, Math.round(x));
  }
  // {price, why, guessed}: why is the sum in words, so staff can say it to a customer who asks.
  function conditionPrice(list, cond, set) {
    set = Object.assign({}, COND_SET, set || {});
    const c = condOf(cond);
    if (!c) return { price: 0, why: 'Pick the condition.' };
    const pct = set.pct && set.pct[cond] != null ? +set.pct[cond] : c.pct,
      floor = +set.floor || 0;
    const base = +list > 0 ? +list : 0;
    if (!base)
      return {
        price: roundPrice(Math.max(floor, (+set.guess || 0) * pct), set.round),
        why:
          'No new price known: ' +
          Math.round(pct * 100) +
          '% of a typical $' +
          (+set.guess || 0) +
          ' book. Type the price printed on the back for a better number.',
        guessed: true,
      };
    const raw = base * pct,
      p = roundPrice(Math.max(floor, raw), set.round);
    const why =
      c.t +
      ' = ' +
      Math.round(pct * 100) +
      '% of $' +
      base.toFixed(2) +
      ' new' +
      (raw < floor ? ', raised to the $' + floor + ' floor' : '') +
      ' → $' +
      p.toFixed(2);
    return { price: p, why };
  }

  // ---------- comps: what copies sold for, and what sellers ask ----------
  const COMPS_SET = { discount: 0.2, soldWeight: 2 };
  // "$12, 15 / 20" -> [12, 15, 20]
  const nums = s =>
    String(s == null ? '' : s)
      .split(/[\s,;/]+/)
      .map(x => +x.replace(/^\$/, ''))
      .filter(x => x > 0 && x < 100000);
  // comps: [{sold:true|false, price}]. Returns the weighted average (not rounded: each screen rounds its own way) or null.
  function weighComps(comps, set) {
    set = Object.assign({}, COMPS_SET, set || {});
    const C = (comps || []).filter(c => +c.price > 0);
    if (!C.length) return null;
    const discount = Math.max(0, Math.min(0.9, +set.discount || 0)),
      soldWeight = +set.soldWeight || 2;
    let sum = 0,
      w = 0;
    C.forEach(c => {
      if (c.sold) {
        sum += c.price * soldWeight;
        w += soldWeight;
      } else {
        sum += c.price * (1 - discount);
        w += 1;
      }
    });
    return { avg: sum / w, n: C.length, sold: C.filter(c => c.sold).length, discount, soldWeight };
  }

  // ---------- old books: the cover price says nothing about today's value ----------
  function isOld(b, oldYear) {
    const y = parseInt(b && b.year, 10);
    if (y > 0) return y < (+oldYear || 1990);
    const raw = String((b && (b.isbnRaw || b.isbn)) || '').replace(/[\s-]/g, '');
    return /^\d{9}[\dX]$/.test(raw) || (!raw && !(b && b.list));
  }

  // ---------- margin ----------
  // The least price that keeps the margin rule: cost / (1 - margin), up to the next .99.
  function priceForMargin(cost, minMargin) {
    if (!(cost > 0)) return null;
    const m = Math.max(0, Math.min(0.9, +minMargin || 0)),
      raw = cost / (1 - m);
    return Math.max(0.99, Math.ceil(raw + 0.01) - 0.01);
  }
  // {margin, ok, need} at a price, or null.
  function marginCheck(price, cost, minMargin) {
    if (!(price > 0) || cost === null || !(cost >= 0)) return null;
    const margin = Math.round((1 - cost / price) * 100) / 100,
      ok = margin + 1e-9 >= (+minMargin || 0);
    return { margin, ok, need: ok ? null : priceForMargin(cost, minMargin) };
  }

  // ---------- the searches a person runs (no scraping): sold first, because sold prices count most ----------
  // b: {title, author, isbn, first, signed}. Returns [[name, url]] in this order: eBay sold, AbeBooks, viaLibri, Biblio,
  // BookFinder. Each screen takes the ones it shows by name with pick().
  function searches(b) {
    b = b || {};
    const e = encodeURIComponent,
      words = [b.title, b.author].filter(Boolean).join(' '),
      extra = (b.first ? ' first edition' : '') + (b.signed ? ' signed' : ''),
      q = (words || b.isbn || '') + extra;
    const abe =
      b.isbn && !b.first && !b.signed
        ? 'https://www.abebooks.com/servlet/SearchResults?isbn=' + b.isbn
        : b.title
          ? 'https://www.abebooks.com/servlet/SearchResults?tn=' +
            e(b.title) +
            '&an=' +
            e(b.author || '') +
            (b.first ? '&fe=on' : '') +
            (b.signed ? '&sgnd=on' : '') +
            '&sortby=1'
          : 'https://www.abebooks.com/servlet/SearchResults?kn=' + e(q);
    return [
      ['eBay sold', 'https://www.ebay.com/sch/i.html?_nkw=' + e(q) + '&LH_Sold=1&LH_Complete=1&_sacat=267'],
      ['AbeBooks', abe],
      ['viaLibri', 'https://www.vialibri.net/?all_text=' + e(q)],
      [
        'Biblio',
        b.title
          ? 'https://www.biblio.com/search.php?title=' + e(b.title) + '&author=' + e(b.author || '')
          : 'https://www.biblio.com/search.php?keyisbn=' + e(q),
      ],
      [
        'BookFinder',
        b.isbn
          ? 'https://www.bookfinder.com/search/?isbn=' + b.isbn + '&mode=isbn&st=sr&ac=qr'
          : 'https://www.bookfinder.com/search/?keywords=' + e(q),
      ],
    ];
  }
  const pick = (links, names) => names.map(n => links.find(l => l[0] === n)).filter(Boolean);

  const api = {
    isbn13,
    isbn10,
    addonPrice,
    CONDS,
    condOf,
    COND_SET,
    roundPrice,
    conditionPrice,
    COMPS_SET,
    nums,
    weighComps,
    isOld,
    priceForMargin,
    marginCheck,
    searches,
    pick,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.SSBookPrice = api;
})();
