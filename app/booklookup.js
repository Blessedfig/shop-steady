// Fast book lookup for "Order a book for a customer": one box in, the right book out, in seconds, with no chat AI.
// Christian, Dec 11 2026: "I want to show how fast I can
// order in books for you and have a price ready later. And so easy my untrained staff could do it." Then: "it takes some
// time some times, can the app do it faster and specialized?" and "This needs to be something we can offer easy and cheap".
//
// What was slow or wrong when it was done by hand that day (1.5 minutes, by a general assistant):
//   - "book 18" doesn't exist. The publisher counts In the Devil Wind (Nov 17 2026) as Sandman Slim #13; fan lists count
//     the short stories too. So a series ask has to mean "the newest one", said back to the customer to confirm.
//   - Open Library, the free lookup the screen used, didn't know the Nov 2026 book at all: its newest was King Bullet
//     (2021). New releases need a second, fresher list (Google Books; ISBNdb if the store adds a key).
//   - The list price is what the 50% margin is figured from, and the free lists rarely have it for print books.
//
// So: one lookup (the book-lookup function on the store's server, cached, or the browser itself when that isn't set up)
// asks the store's own catalog, Google Books and Open Library at the same time, merges them by ISBN, and this file decides
// what to show: for a series ask the newest first (and anything not out yet marked as a preorder), otherwise the closest
// title. Rules only. Cost: Google Books and Open Library are free; ISBNdb (list prices for almost every book) is optional.
(function () {
  'use strict';

  const isbn13 = raw => {
    const s = String(raw || '').replace(/[^0-9Xx]/g, '');
    if (/^97[89]\d{10}$/.test(s)) return s;
    if (/^\d{9}[\dXx]$/.test(s)) {
      const b = '978' + s.slice(0, 9);
      let t = 0;
      for (let i = 0; i < 12; i++) t += (+b[i]) * (i % 2 ? 3 : 1);
      return b + ((10 - (t % 10)) % 10);
    }
    return '';
  };
  const norm = s =>
    String(s || '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  // ---------- what kind of ask is it? ----------
  // "Sandman Slim book 18", "sandman slim #18", "vol 4 of witch hat atelier", "the new Kadrey", "latest Sandman Slim",
  // "newest one in the Murderbot series". Returns {series, n, newest} or null for a plain title ask.
  const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  function seriesAsk(text) {
    let t = String(text || '')
      .replace(/\b97[89][\d-]{10,}\b/g, ' ')
      .replace(/[“”"]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!t) return null;
    let n = null,
      newest = false;
    const num = t.match(/\b(?:book|bk|volume|vol|no|number|part|#)\.?\s*#?\s*(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i);
    if (num) {
      n = /^\d+$/.test(num[1]) ? +num[1] : NUMW[num[1].toLowerCase()];
      t = t.replace(num[0], ' ');
    } else {
      const hash = t.match(/#\s*(\d{1,3})\b/);
      if (hash) {
        n = +hash[1];
        t = t.replace(hash[0], ' ');
      }
    }
    if (/\b(newest|latest|new one|newest one|most recent|next one|just came out|came out)\b/i.test(t)) {
      newest = true;
      t = t.replace(/\b(the )?(newest|latest|most recent|next)( one| book)?\b|\bnew one\b|\bjust came out\b|\bcame out\b/gi, ' ');
    } else if (/^\s*(the )?new\b/i.test(t)) {
      newest = true;
      t = t.replace(/^\s*(the )?new\b/i, ' ');
    }
    if (n == null && !newest) return null;
    const series = t
      .replace(/\b(series|in the|of the|of|the|one|book|books|by|please|wants?|looking for)\b/gi, ' ')
      .replace(/[.,;:!?()]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { series, n, newest };
  }

  // ---------- turning each list's answer into the same shape ----------
  // {isbn, title, author, pub, date (YYYY-MM-DD or YYYY), fmt, list (US list price, 0 = unknown), cover, src}
  function fromGoogle(j) {
    return ((j && j.items) || [])
      .map(it => {
        const v = it.volumeInfo || {},
          s = it.saleInfo || {};
        const ids = v.industryIdentifiers || [];
        const i13 = (ids.find(x => x.type === 'ISBN_13') || {}).identifier || isbn13((ids.find(x => x.type === 'ISBN_10') || {}).identifier);
        const lp = s.listPrice && s.listPrice.currencyCode === 'USD' && !s.isEbook ? +s.listPrice.amount : 0;
        return {
          isbn: isbn13(i13),
          title: v.title || '',
          sub: v.subtitle || '',
          author: (v.authors || []).join(', '),
          pub: v.publisher || '',
          date: v.publishedDate || '',
          fmt: v.printType === 'BOOK' ? '' : v.printType || '',
          list: lp,
          cover: ((v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail)) || '').replace(/^http:/, 'https:'),
          src: 'Google Books',
        };
      })
      .filter(x => x.isbn && x.title);
  }
  function fromOpenLibrary(docs) {
    return (docs || [])
      .map(d => ({
        isbn: isbn13(((d.isbn || []).find(i => /^97[89]/.test(i)) || (d.isbn || [])[0]) || ''),
        title: d.title || '',
        sub: '',
        author: (d.author_name || []).join(', '),
        pub: (d.publisher || [])[0] || '',
        date: d.first_publish_year ? String(d.first_publish_year) : '',
        fmt: '',
        list: 0,
        cover: d.cover_i ? 'https://covers.openlibrary.org/b/id/' + d.cover_i + '-M.jpg' : '',
        src: 'Open Library',
      }))
      .filter(x => x.title);
  }
  // ISBNdb (optional, paid; its "msrp" is the publisher's list price).
  function fromIsbndb(j) {
    const books = (j && (j.books || (j.book ? [j.book] : []))) || [];
    return books
      .map(b => ({
        isbn: isbn13(b.isbn13 || b.isbn),
        title: b.title || '',
        sub: '',
        author: (b.authors || []).join(', '),
        pub: b.publisher || '',
        date: b.date_published || '',
        fmt: b.binding || '',
        list: +b.msrp > 0 ? +b.msrp : 0,
        cover: b.image || '',
        src: 'ISBNdb',
      }))
      .filter(x => x.isbn && x.title);
  }
  // Same ISBN from several lists: one entry, keeping the first known value of each field (catalog > ISBNdb > Google > OL).
  function merge(lists) {
    const by = new Map(),
      noIsbn = [];
    lists.flat().forEach(x => {
      if (!x) return;
      if (!x.isbn) return noIsbn.push(x);
      const o = by.get(x.isbn);
      if (!o) return by.set(x.isbn, Object.assign({}, x, { srcs: [x.src] }));
      Object.keys(x).forEach(k => {
        if ((o[k] == null || o[k] === '' || o[k] === 0) && x[k]) o[k] = x[k];
      });
      if (!o.srcs.includes(x.src)) o.srcs.push(x.src);
      if (String(x.date).length > String(o.date).length && x.date.slice(0, 4) === String(o.date).slice(0, 4)) o.date = x.date;
    });
    return [...by.values()].concat(noIsbn);
  }

  // Skip what a bookstore can't order new for a customer: ebooks/audio, study guides, foreign editions, box-set
  // duplicates of the same title are kept (they're real choices) but sorted below the plain book.
  const JUNK = /\b(summary of|study guide|sparknotes|cliffsnotes|analysis of|workbook for|trivia|coloring book for|unofficial)\b/i;
  const NOT_PRINT = /\b(audio|audiobook|cd|mp3|kindle|ebook|e-book)\b/i;

  const dayOf = d => {
    const s = String(d || '');
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    if (/^\d{4}-\d{2}$/.test(s)) return s + '-01';
    if (/^\d{4}$/.test(s)) return s + '-01-01';
    const t = Date.parse(s);
    return isNaN(t) ? '' : new Date(t).toISOString().slice(0, 10);
  };

  // What to show for the ask. today: 'YYYY-MM-DD'.
  // Returns {items:[...up to 6], top, series:{...}|null, say:'words to check with the customer'|'' , note:''}
  function decide(ask, found, today) {
    const s = seriesAsk(ask);
    const words = norm(s ? s.series : ask);
    const ws = words.split(' ').filter(w => w.length > 2);
    let items = merge([found])
      .filter(x => !JUNK.test(x.title + ' ' + x.sub) && !NOT_PRINT.test(x.fmt))
      .map(x => {
        const hay = norm(x.title + ' ' + x.sub + ' ' + x.author + ' ' + (x.series || ''));
        const hit = ws.length ? ws.filter(w => hay.includes(w)).length / ws.length : 0;
        const day = dayOf(x.date);
        return Object.assign({}, x, {
          day,
          hit,
          soon: !!(day && today && day > today),
          mine: (x.srcs || []).includes('Our catalog'),
        });
      })
      .filter(x => x.hit >= 0.5 || x.mine);
    // "Witch Hat Atelier vol 4": manga and comics carry the number in the title, so that exact volume wins.
    if (s && s.n) {
      const vol = new RegExp('(^|[^0-9])0*' + s.n + '([^0-9]|$)');
      const exact = items.filter(x => vol.test(x.title + ' ' + x.sub));
      if (exact.length) {
        exact.sort((a, b) => b.hit - a.hit || (b.list > 0) - (a.list > 0));
        return { items: exact.slice(0, 6), top: exact[0], series: s, say: '', note: '' };
      }
    }
    if (s) {
      // Newest first, but a preorder more than a year out is probably a placeholder record; out-now books lead.
      items.sort((a, b) => (b.day || '').localeCompare(a.day || '') || b.hit - a.hit);
      const out = items.filter(x => !x.soon),
        pre = items.filter(x => x.soon);
      const newest = out[0] || null;
      const next = pre.length ? pre[pre.length - 1] : null; // the nearest upcoming one
      // One entry per title (paperback and hardcover of the same book stay together, list price known first).
      const seen = new Set();
      items = [next, newest]
        .concat(out.slice(1))
        .filter(Boolean)
        .filter(x => {
          const k = norm(x.title);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      const say = newest
        ? 'The newest one is ' +
          newest.title +
          (newest.day ? ', out ' + fmt(newest.day) : '') +
          '. Is that the one?' +
          (next ? ' (The next one, ' + next.title + ', comes out ' + fmt(next.day) + '.)' : '')
        : '';
      const note =
        s.n && newest
          ? 'Book numbers differ from list to list (some count short stories, some don\'t), so "book ' +
            s.n +
            '" usually means the newest. Check it with them.'
          : '';
      return { items: items.slice(0, 6), top: newest || next, series: s, say, note };
    }
    items.sort((a, b) => b.mine - a.mine || b.hit - a.hit || (b.list > 0) - (a.list > 0) || (b.day || '').localeCompare(a.day || ''));
    return { items: items.slice(0, 6), top: items[0] || null, series: null, say: '', note: '' };
  }
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmt(day) {
    const m = String(day).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(day).slice(0, 4);
    return MON[+m[2] - 1] + ' ' + +m[3] + ', ' + m[1];
  }

  // The words sent to the lookup lists. A series ask searches the series name (newest first where the list can sort).
  function queryFor(ask) {
    const s = seriesAsk(ask);
    const i = (String(ask).match(/\b97[89][\d-]{10,16}\b/) || [])[0];
    if (i && isbn13(i)) return { isbn: isbn13(i), q: '', qn: '', newest: false };
    return {
      isbn: '',
      q: s ? s.series : String(ask || '').replace(/\s+/g, ' ').trim(),
      qn: s && s.n ? s.series + ' ' + s.n : '', // "Witch Hat Atelier 4": numbered volumes carry it in the title
      newest: !!s,
    };
  }

  // Demo store: the same books the walkthrough on the website uses, so the demo shows the real flow with no network.
  // Prices and dates are the real ones (publisher pages and Faire, Dec 11 2026).
  const DEMO = [
    { isbn: '9780063442528', title: 'In the Devil Wind', sub: 'A Sandman Slim Novel', author: 'Richard Kadrey', pub: 'Harper Voyager', date: '2026-11-17', fmt: 'Paperback', list: 20, series: 'Sandman Slim', src: 'Google Books' },
    { isbn: '9780062951571', title: 'King Bullet', sub: 'A Sandman Slim Novel', author: 'Richard Kadrey', pub: 'Harper Voyager', date: '2021-09-21', fmt: 'Paperback', list: 17.99, series: 'Sandman Slim', src: 'Google Books' },
    { isbn: '9780062672629', title: 'Ballistic Kiss', sub: 'A Sandman Slim Novel', author: 'Richard Kadrey', pub: 'Harper Voyager', date: '2020-06-30', fmt: 'Paperback', list: 16.99, series: 'Sandman Slim', src: 'Google Books' },
    { isbn: '9780061714306', title: 'Sandman Slim', sub: 'A Novel', author: 'Richard Kadrey', pub: 'Harper Voyager', date: '2009-08-04', fmt: 'Paperback', list: 17.99, series: 'Sandman Slim', src: 'Google Books' },
    { isbn: '9780385550369', title: 'James', sub: 'A Novel', author: 'Percival Everett', pub: 'Doubleday', date: '2024-03-19', fmt: 'Hardcover', list: 28, src: 'Google Books' },
  ];
  function demoFind(ask) {
    const qy = queryFor(ask);
    if (qy.isbn) return DEMO.filter(b => b.isbn === qy.isbn);
    const ws = norm(qy.q)
      .split(' ')
      .filter(w => w.length > 2);
    return DEMO.filter(b => {
      const hay = norm(b.title + ' ' + b.sub + ' ' + b.author + ' ' + (b.series || ''));
      return ws.length && ws.filter(w => hay.includes(w)).length / ws.length >= 0.5;
    });
  }

  const api = { isbn13, seriesAsk, fromGoogle, fromOpenLibrary, fromIsbndb, merge, decide, queryFor, demoFind, fmt, DEMO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;

  // ---------- in the app ----------
  // Wave 9 (zv326 #2): a lookup refused by the page's own Content-Security-Policy fails like "no internet". The browser
  // reports the refusal, so the message can say what really happened: 'blocked', 'offline' or 'down'.
  let blockedHost = '';
  document.addEventListener('securitypolicyviolation', e => {
    const u = String(e.blockedURI || '');
    if (/^connect-src/.test(e.effectiveDirective || e.violatedDirective || '') && /googleapis\.com|openlibrary\.org/.test(u))
      blockedHost = u.replace(/^https?:\/\//, '').split(/[/?#]/)[0];
  });
  const whyDown = () => (blockedHost ? 'blocked' : navigator.onLine === false ? 'offline' : 'down');
  const timed = (p, ms) => Promise.race([p, new Promise(res => setTimeout(() => res(null), ms))]);
  const getJson = (u, ms) =>
    timed(
      fetch(u)
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null),
      ms,
    );
  // In the browser, without the server function: Google Books (free; the store's own key if config has one) and Open
  // Library at the same time, 4 seconds at most.
  async function browserFind(qy) {
    const key = (window.SSConfig && window.SSConfig.googleBooksKey) || '';
    const g = qy.isbn ? 'isbn:' + qy.isbn : qy.q;
    const gu =
      'https://www.googleapis.com/books/v1/volumes?country=US&printType=books&maxResults=20' +
      (qy.newest ? '&orderBy=newest' : '') +
      '&q=' +
      encodeURIComponent(g) +
      (key ? '&key=' + encodeURIComponent(key) : '');
    const ou =
      'https://openlibrary.org/search.json?limit=15&fields=title,author_name,first_publish_year,isbn,publisher,cover_i' +
      (qy.newest ? '&sort=new' : '') +
      '&q=' +
      encodeURIComponent(qy.isbn || qy.q);
    const gn = qy.qn
      ? 'https://www.googleapis.com/books/v1/volumes?country=US&printType=books&maxResults=10&q=' +
        encodeURIComponent(qy.qn) +
        (key ? '&key=' + encodeURIComponent(key) : '')
      : '';
    const [gj, oj, nj] = await Promise.all([getJson(gu, 4000), getJson(ou, 4000), gn ? getJson(gn, 4000) : null]);
    return {
      found: fromGoogle(gj).concat(fromGoogle(nj), fromOpenLibrary(oj && oj.docs)),
      down: !gj && !oj && !nj,
    };
  }
  // The lists themselves: the store's server function (cached) first, the browser when that isn't set up.
  async function lookup(qy, ask) {
    const A = window.SSApp;
    if (A && A.demo) {
      await new Promise(r => setTimeout(r, 350)); // about what the cached server lookup takes
      return { found: demoFind(ask), down: false };
    }
    let r = null;
    if (A && A.sb) {
      try {
        const res = await timed(A.sb.functions.invoke('book-lookup', { body: qy }), 6000);
        if (res && res.data && Array.isArray(res.data.found)) r = res.data;
      } catch (e) {}
    }
    if (!r) r = await browserFind(qy);
    return { found: r.found || [], down: !!r.down };
  }
  // fixw42 (receiving, b04): one scanned ISBN -> that exact book {isbn, title, author, ...} or null.
  // fixp3 (p07): isbnDown(code) says the last try for that ISBN got no answer at all (no internet to the book lists),
  // so a screen can say "Couldn't look it up" instead of "Not found".
  const downIsbn = new Set();
  async function byIsbn(raw) {
    const i = isbn13(raw);
    if (!i) return null;
    downIsbn.add(i); // until an answer comes (a lookup cut off by a time limit counts as no answer)
    const r = await lookup({ isbn: i, q: '', qn: '', newest: false }, i);
    if (!r.down || r.found.length) downIsbn.delete(i);
    return merge([r.found]).find(x => x.isbn === i && x.title) || null;
  }
  const isbnDown = raw => downIsbn.has(isbn13(raw));
  // ask -> {items, top, say, note, ms, down}
  async function find(ask, extra) {
    const t0 = Date.now();
    const qy = queryFor(ask);
    const r = await lookup(qy, ask);
    const down = r.down;
    const found = r.found.concat((extra || []).map(x => Object.assign({ src: 'Our catalog' }, x)));
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    return Object.assign(decide(ask, found, today), { ms: Date.now() - t0, down: down && !found.length });
  }
  window.SSBookLookup = Object.assign({}, api, { find, byIsbn, isbnDown, whyDown, blockedHost: () => blockedHost });
})();
