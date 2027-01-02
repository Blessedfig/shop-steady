// "Order a book for a customer": one book, one customer, while they are still standing at the counter.
//   1. When do they need it? Asked FIRST, because speed often decides the sale.
//   2. What did they ask for? Type it, paste the text from a screenshot of a search (on a phone, press and hold the text in
//      the photo and Copy), scan the barcode, or (optional, AI) send the photo and the app reads the titles off it.
//   3. Pick the edition. If the search showed several books with that name, the screen says so: ask which one they mean.
//   4. Every way to get a NEW copy, side by side: what it costs us, the margin at list price, when it would get here,
//      and whether that is in time. "Fastest" and "best margin" are both marked, so staff can offer speed or price.
//   5. The words to say to the customer, with the price and the date.
//   6. They say yes -> a request for the owner's OK (nothing is bought from this screen). They say no -> tap why
//      (too slow, price, wants used...), so declines are counted and the reasons show up over time.
//   7. Owner or manager: Approve -> it becomes a one-book customer list on "Order a customer's list" (vendor trail,
//      order number, special order, order log all work from there). Publisher-direct orders get an email drafted.
// Rules only (ISBN tables, the store's vendor settings, Open Library); the photo reader is the one optional AI step and
// a person always picks the edition. Data: the shared 'wants' list (app/jot.js), so anyone can make a request.
(function () {
  'use strict';
  const LO = typeof module !== 'undefined' && module.exports ? require('./listorder.js') : window.SSListOrder;
  // the store's own day, not the first ten letters of a saved UTC time (an evening one is tomorrow's date)
  const localDay = t => {
    const s = String(t || ''),
      d = typeof t === 'number' || s.length > 10 ? new Date(t) : NaN;
    return isNaN(d) ? s.slice(0, 10) : new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  };

  // ---------- reading what they asked for ----------
  // Works on typed asks ("tale of two rivers by lasko") and on text copied out of a search-result screenshot
  // ("... most commonly refers to Ronald F. Lasko's 2013 book on fly fishing ...").
  function parseAsk(text) {
    const raw = String(text || '')
      .replace(/\s+/g, ' ')
      .trim();
    const out = { raw, title: '', author: '', year: '', isbn: '', others: [] };
    if (!raw) return out;
    const code = /(?:97[89][\d-]{10,14}|\b\d{9}[\dXx]\b)/.exec(raw);
    if (code && LO.isbn13(code[0])) out.isbn = LO.isbn13(code[0]);
    const q = /["“]([^"”]{3,120})["”]/.exec(raw); // a quoted title is the title
    const poss =
      /\b([A-Z][a-z]+(?:\s[A-Z]\.?)*(?:\s[A-Z][a-z]+)+)['’]s\s+(?:(\d{4})\s+)?(?:book|novel|memoir|guide|history)/.exec(
        raw,
      );
    const by = /^(.+?)\s+by\s+([A-Za-z][\w.'’ -]{2,60})$/i.exec(raw.replace(/[.?!]+$/, ''));
    if (q) out.title = q[1].trim();
    if (poss) {
      out.author = poss[1];
      out.year = poss[2] || '';
    }
    if (!out.title && by) {
      out.title = by[1].trim();
      out.author = out.author || by[2].trim();
    }
    if (!out.title) {
      out.title = raw
        .replace(code ? code[0] : '', '')
        .replace(/^(she|he|they|customer)\s+(wants|needs|asked for)\s+/i, '')
        .trim()
        .slice(0, 120);
    }
    // "Arizona History Book (Stanley C. Brown): The Tale of Two Rivers" -> another book with the same name
    const re = /\(([A-Z][\w.]*(?:\s[A-Z][\w.]*)+)\)\s*:\s*([^.;]{3,80})/g;
    let m;
    while ((m = re.exec(raw))) {
      const who = m[1].trim();
      if (who !== out.author)
        out.others.push({
          author: who,
          title: m[2].replace(/\s+(covers|is|focuses|about|tells|follows)\b.*$/i, '').trim(),
        });
    }
    if (!out.year) {
      const y = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(raw);
      if (y && poss) out.year = y[1];
    }
    return out;
  }
  // Several different books (different authors) behind one title: staff must ask which one.
  function ambiguous(cands) {
    const who = new Set(
      (cands || [])
        .map(c =>
          String(c.author || '')
            .toLowerCase()
            .split(',')[0]
            .trim(),
        )
        .filter(Boolean),
    );
    return who.size > 1;
  }

  // ---------- small presses: who sells their books new, and how ----------
  // Facts from each publisher's own retailer page or Faire shop (checked Dec 5 2026). Discounts that a publisher does
  // not publish stay null: the person types the cost once they have the quote.
  const PRESSES = {
    schiffer: {
      t: 'Schiffer Publishing',
      prefixes: ['9780764', '978088740'],
      name: /schiffer/i,
      email: 'customercare@schifferbooks.com',
      phone: '610-593-1777',
      site: 'https://schifferbooks.com/pages/customer-care-center',
      shipsIn: 1,
      transit: 4,
      off: null,
      note: "Bookstores can open an account with terms; orders usually ship within 24 hours. The discount isn't published: ask in the email.",
      faire: { min: 150, lead: 10, note: "Schiffer's Faire shop: $150 minimum per order." },
    },
    arcadia: {
      t: 'Arcadia Publishing / The History Press',
      prefixes: ['9780738', '9781467'],
      name: /arcadia|history press/i,
      site: 'https://arcadiapublishing.com/pages/retailers',
      shipsIn: 2,
      transit: 5,
      off: null,
      note: 'Local history. Retailer accounts through their retailer page.',
    },
    dover: {
      t: 'Dover Publications',
      prefixes: ['9780486'],
      name: /dover/i,
      site: 'https://store.doverpublications.com/pages/retailers',
      shipsIn: 2,
      transit: 5,
      off: null,
      note: 'Retailer accounts through their retailer page.',
    },
  };
  function pressOf(isbn, pub) {
    const i = LO.isbn13(isbn);
    let best = '',
      k = '';
    if (i)
      Object.entries(PRESSES).forEach(([id, p]) =>
        p.prefixes.forEach(x => {
          if (i.startsWith(x) && x.length > best.length) {
            best = x;
            k = id;
          }
        }),
      );
    if (!k && pub) {
      const m = Object.entries(PRESSES).find(([, p]) => p.name.test(pub));
      if (m) k = m[0];
    }
    return k ? Object.assign({ id: k }, PRESSES[k]) : null;
  }

  // ---------- every way to get a new copy ----------
  // input: {isbn, pub, list, today, needBy, set (listorder settings), typed:{amazon, amazonFast, direct, faire, ...},
  //         fastDays (Amazon Prime/expedited days, default 2)}
  // Each option: {id, t, cost, src, margin, ok (meets target), at (arrives), fit (ok/tight/late), open, why, min, note}
  function options(inp) {
    const set = inp.set || { target: 0.5, channels: {} },
      target = LO.targetFor ? LO.targetFor(inp, set) : set.target || 0.5,
      list = +inp.list || 0,
      typed = inp.typed || {};
    const g = LO.groupOf(inp.isbn, inp.pub).g,
      press = pressOf(inp.isbn, inp.pub),
      out = [];
    // Shipping per copy is part of the cost (Christian, Dec 17: margin is checked AFTER shipping, before any quote).
    // Typed prices (Amazon, used sellers, a publisher's quote) already include it; for % off list we add the channel's
    // per-copy shipping (store setting channels[id].ship, else SHIP_EACH).
    const shipOf = (id, src) =>
      /typed|quote/.test(src || '') ? 0 : +(((set.channels || {})[id] || {}).ship ?? SHIP_EACH[id] ?? 0) || 0;
    const mk = (id, t, cost, src, lead, extra) => {
      const base = cost == null || cost === '' || !(+cost > 0) ? null : +cost,
        ship = base == null ? 0 : shipOf(id, src);
      const c = base == null ? null : Math.round((base + ship) * 100) / 100;
      const m = c != null && list ? (list - c) / list : null,
        ar = LO.arrival(inp.today, lead, inp.needBy || '');
      out.push(
        Object.assign(
          {
            id,
            t,
            cost: c,
            src: c == null ? '' : src,
            margin: m,
            ok: m == null ? null : m >= target - 0.001,
            need: c != null ? LO.priceFor(c, target) : null,
            at: ar.at,
            fit: ar.fit,
            lead,
            open: true,
            why: '',
            ship,
          },
          extra || {},
        ),
      );
    };
    // not offered, and no date promised, when the account isn't open or one book can't be ordered alone
    const openOr = (c, min, cost, shop) =>
      !c.open
        ? { open: false, why: c.why || 'account not open' }
        : LO.tooSmall(set, min, cost)
          ? {
              open: false,
              wait: true,
              why:
                'needs an order of $' +
                min +
                ' or more' +
                (shop ? ' from ' + shop : '') +
                ", so one book can't go alone",
            }
          : { open: true, why: '' };
    const route = (set.routes && set.routes[g]) || LO.ROUTES[g] || LO.ROUTES.other;
    route.forEach(id => {
      if (id === 'amazon' || id === 'ebay' || id === 'abebooks') return; // added below, with their own rules
      const c0 = LO.chan(set, id);
      if (LO.blocked(c0.t)) return;
      // Faire: that publisher's own Faire shop (discount and order minimum differ by shop), unless the owner set Faire's.
      const fs = id === 'faire' && LO.FAIRE_SHOP ? LO.FAIRE_SHOP[g] : null,
        ownOff = ((set.channels || {}).faire || {}).off != null;
      const mineMin = LO.ownAccounts(set) ? ((set.channels || {}).faire || {}).min : null, // a new store's own number wins
        fmin = fs && mineMin != null ? +mineMin : fs && fs.min;
      const c = fs
        ? Object.assign({}, c0, { off: ownOff ? c0.off : fs.off, min: fmin, t: 'Faire (' + fs.shop + ' shop)' })
        : c0;
      const cost =
        typed[id] != null ? typed[id] : c.off != null && list ? Math.round(list * (1 - c.off) * 100) / 100 : null;
      mk(
        id,
        c.t,
        cost,
        typed[id] != null ? 'typed' : c.off != null ? Math.round(c.off * 100) + '% off list' : '',
        LO.leadFor(set, id, g),
        {
          ...openOr(c, +c.min || 0, cost, fs && fs.shop),
          min: +c.min || 0,
          note:
            fs && fmin
              ? 'One book rides along with the next ' +
                fs.shop +
                ' order on Faire ($' +
                fmin +
                ' minimum), unless you fill the order now.'
              : c.note || '',
        },
      );
    });
    if (press) {
      mk('direct', press.t + ' (direct)', typed.direct, 'their quote', press.shipsIn + press.transit, {
        press: press.id,
        note: press.note,
        email: press.email || '',
        phone: press.phone || '',
        site: press.site,
        quote: typed.direct == null,
      });
      if (press.faire && !out.some(o => o.id === 'faire')) {
        const c = LO.chan(set, 'faire');
        const cost =
          typed.faire != null ? typed.faire : c.off != null && list ? Math.round(list * (1 - c.off) * 100) / 100 : null;
        mk(
          'faire',
          'Faire (' + press.t + ' shop)',
          cost,
          typed.faire != null ? 'typed' : 'about ' + Math.round((c.off || 0) * 100) + '% off list (check Faire)',
          press.faire.lead,
          {
            ...openOr(c, press.faire.min, cost, press.t),
            min: press.faire.min,
            note: press.faire.note,
          },
        );
      }
    }
    // Amazon Business: two speeds, both new copies only. Prices are typed (no public feed for a store's business price).
    const az = LO.chan(set, 'amazon');
    if (az.open) {
      mk('amazon', 'Amazon Business (standard)', typed.amazon, 'typed', LO.leadFor(set, 'amazon', g), {
        typeIt: typed.amazon == null,
        note: 'New copies sold by Amazon.com, not marketplace "like new".',
      });
      mk(
        'amazonFast',
        'Amazon (Prime / fastest shipping)',
        typed.amazonFast != null ? typed.amazonFast : typed.amazon,
        'typed',
        inp.fastDays || 2,
        {
          typeIt: typed.amazonFast == null && typed.amazon == null,
          fast: true,
          note: 'Pick the fastest delivery date Amazon shows; type the price with that shipping.',
        },
      );
    }
    if (inp.usedOk)
      Object.entries(USED).forEach(([id, u]) => {
        if (LO.blocked(u.t)) return;
        mk('u_' + id, u.t, typed['u_' + id], 'typed, with shipping', u.lead, {
          used: true,
          typeIt: typed['u_' + id] == null,
          cond: typed['u_' + id + 'Cond'] || '',
          site: u.site(inp.isbn || inp.title || ''),
          note:
            u.note + ' Often the only copy: buy it the day they pay (a basket or saved-for-later does not hold it).',
        });
      });
    return out;
  }
  // Used copies: only when the customer says used is fine (customer orders are new copies by default; Christian, Dec 4).
  // Christian, Dec 5: "often if it's used, it's hard to know where to bring them in." So every used marketplace is listed
  // with a search link; staff type the price WITH shipping and the condition they see. Days are typical for independent
  // sellers shipping media mail to Wisconsin, not a promise: the listing's own delivery date wins.
  const USED = {
    abebooks: {
      t: 'AbeBooks (used)',
      lead: 9,
      site: q => 'https://www.abebooks.com/servlet/SearchResults?kn=' + encodeURIComponent(q),
      note: 'Independent booksellers; condition graded by each seller.',
    },
    ebay: {
      t: 'eBay (used)',
      lead: 7,
      site: q => 'https://www.ebay.com/sch/i.html?_sacat=267&_nkw=' + encodeURIComponent(q),
      note: 'Check seller feedback and the photos.',
    },
    thriftbooks: {
      t: 'ThriftBooks (used)',
      lead: 8,
      site: q => 'https://www.thriftbooks.com/browse/?b.search=' + encodeURIComponent(q),
      note: 'Their own warehouses; cheap, slower shipping.',
    },
    biblio: {
      t: 'Biblio (used)',
      lead: 9,
      site: q => 'https://www.biblio.com/search.php?keyisbn=' + encodeURIComponent(q),
      note: 'Independent booksellers.',
    },
    alibris: {
      t: 'Alibris (used)',
      lead: 9,
      site: q => 'https://www.alibris.com/booksearch?keyword=' + encodeURIComponent(q),
      note: 'Independent booksellers.',
    },
  };
  const CONDS = ['Like new', 'Very good', 'Good', 'Acceptable'];
  // Typical shipping per copy when buying at a % off list, until the store types its own (Settings, per channel).
  // PRH, Faire and the publisher accounts ship a special order inside the store's regular order (free freight over the
  // minimum), so a single copy adds nothing; a one-book publisher-direct parcel or a wholesaler box share does.
  const SHIP_EACH = { prh: 0, faire: 0, ssd: 0, hbg: 0, scholastic: 0, bookazine: 2, direct: 6 };

  // ---------- what was said at the counter ----------
  // "she wants the third wandering inn by christmas, used is fine, for Nora" -> {ask, needBy, usedOk, name, newOnly}
  // Works on spoken words (dictation has no punctuation) and on typed notes. today = 'YYYY-MM-DD'.
  const MONTHS = [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
  ];
  const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const ORD = {
    first: 1,
    second: 2,
    third: 3,
    fourth: 4,
    fifth: 5,
    sixth: 6,
    seventh: 7,
    eighth: 8,
    ninth: 9,
    tenth: 10,
  };
  function parseSpoken(text, today) {
    let t =
      ' ' +
      String(text || '')
        .replace(/\s+/g, ' ')
        .trim() +
      ' ';
    const out = { ask: '', needBy: '', needWords: '', usedOk: false, newOnly: false, name: '' };
    const cut = re => {
      const m = re.exec(t);
      if (m) t = t.replace(m[0], ' ');
      return m;
    };
    // used / new
    if (
      cut(/[,.]?\s*(?:a\s+)?used(?:\s+(?:is|copy|one|copies))?\s*(?:is\s+)?(?:fine|ok|okay|good|works)\b/i) ||
      cut(/\b(?:doesn'?t|does not|don'?t) (?:mind|care if it'?s?) used\b/i)
    )
      out.usedOk = true;
    else if (cut(/\b(?:has to be|must be|only|wants? it)\s+new\b/i)) out.newOnly = true;
    // when
    const d0 = new Date((today || localDay(Date.now())) + 'T12:00:00');
    const iso = d => d.toISOString().slice(0, 10);
    const ahead = (mo, day) => {
      const d = new Date(d0);
      d.setMonth(mo, day);
      if (d < d0) d.setFullYear(d.getFullYear() + 1);
      return iso(d);
    };
    let m;
    if ((m = cut(/\b(?:by|before|for|needs? it (?:by|for))\s+christmas(?:\s+eve)?\b/i))) {
      // the 22nd leaves room to wrap; once that has passed, the day itself, never next year's
      const eve = /eve/i.test(m[0]),
        t0 = iso(d0).slice(5);
      out.needBy = ahead(11, eve ? (t0 > '12-23' ? 24 : 23) : t0 > '12-22' ? 25 : 22);
      out.needWords = 'before Christmas';
    } else if (
      (m = cut(
        /\b(?:by|before|for)\s+(?:her|his|their|a|the)?\s*birthday\s+(?:on\s+)?(\w+)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i,
      )) &&
      MONTHS.includes(m[1].toLowerCase())
    ) {
      out.needBy = ahead(MONTHS.indexOf(m[1].toLowerCase()), +m[2]);
      out.needWords = 'by ' + m[1] + ' ' + m[2];
    } else if (
      (m = cut(
        /\b(?:by|before|needs? it by)\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i,
      ))
    ) {
      out.needBy = ahead(MONTHS.indexOf(m[1].toLowerCase()), +m[2]);
      out.needWords = 'by ' + m[1] + ' ' + m[2];
    } else if (
      (m = cut(
        /\b(?:by|before|needs? it by)\s+(?:this\s+|next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
      ))
    ) {
      const want = DAYS.indexOf(m[1].toLowerCase());
      let n = (want - d0.getDay() + 7) % 7 || 7;
      if (/next/i.test(m[0]) && n < 7) n += 7;
      const d = new Date(d0);
      d.setDate(d.getDate() + n);
      out.needBy = iso(d);
      out.needWords = 'by ' + m[1];
    } else if ((m = cut(/\b(?:by\s+)?(tomorrow|next week|this week|in (?:two|2) weeks|end of the month)\b/i))) {
      const k = m[1].toLowerCase(),
        add =
          k === 'tomorrow'
            ? 1
            : k === 'this week'
              ? 6 - d0.getDay() || 1
              : k === 'next week'
                ? 7
                : k === 'end of the month'
                  ? null
                  : 14;
      const d = new Date(d0);
      if (add == null) {
        d.setMonth(d.getMonth() + 1, 0);
      } else d.setDate(d.getDate() + add);
      out.needBy = iso(d);
      out.needWords = k;
    } else if (cut(/\b(?:no rush|whenever|no hurry)\b/i)) out.needWords = 'no rush';
    // who it's for (a name the customer gave), "for Nora", "name is Nora", "it's for Max"
    if (
      (m = cut(
        /\b(?:(?:her|his|their|the) name is|name'?s|for|it'?s for)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b(?!\s+(?:book|series|volume))/,
      ))
    )
      out.name = m[1];
    // what: drop the counter chatter, keep the book words
    t = t
      .replace(
        /\b(?:she|he|they|the customer|customer|someone|this (?:lady|guy|person))\s+(?:wants|needs|is looking for|asked for|asked about|would like)\s+/i,
        ' ',
      )
      .replace(/\b(?:do you have|can you (?:get|order)|looking for|i'?m looking for|i want|we need to order)\s+/i, ' ')
      .replace(/^\s*(?:um+|uh+|so|okay|ok)[,\s]+/i, ' ');
    // "the third wandering inn" -> "wandering inn 3"
    t = t.replace(
      /\bthe\s+(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+(?:one\s+(?:of|in)\s+)?(?:the\s+)?(.+?)(?=\s*(?:[,.;]|$|\s+by\s|\s+for\s))/i,
      (_, o, rest) => rest.trim() + ' ' + ORD[o.toLowerCase()],
    );
    t = t.replace(
      /\b(?:volume|vol\.?|book|number|no\.?)\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/gi,
      (_, n) =>
        'vol ' +
        ({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }[
          String(n).toLowerCase()
        ] || n),
    );
    out.ask = t
      .replace(/\s*[,.;?!]+\s*$/, '')
      .replace(/^[\s,.;]+/, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([,.;])/g, '$1')
      .trim();
    return out;
  }

  // ---------- the read-back and the customer's copy ----------
  // The statement staff read before the customer says yes (owner can edit the words in Settings; this is the starter).
  // It goes on the customer's written copy too, which is the record (no audio is kept).
  const STATEMENT = {
    all: "This is a special order, so we're getting it just for you. Arrival dates come from the seller and sometimes slip. If it's lost in the mail or doesn't come, we'll reorder it or refund you in full, your choice.",
    used: "Used books vary. We'll check it when it arrives. If it's worse than described, you don't have to take it.",
    deposit: 'Your deposit holds the order and goes toward the price.',
  };
  // o = the picked option, price = what we charge, dep = deposit dollars, words = the store's own STATEMENT (or the starter)
  function readBack(r, o, price, dep, fmtDate, words) {
    const w = Object.assign({}, STATEMENT, words || {}),
      when = o ? (fmtDate ? fmtDate(o.at) : o.at) : '';
    const lines = [
      (r.title || 'The book') +
        (r.author ? ' by ' + r.author : '') +
        (r.isbn ? ' (ISBN ' + r.isbn + ')' : '') +
        (o && o.used ? ', used' + (o.cond ? ', ' + o.cond.toLowerCase() : '') : ', new'),
      'Price $' +
        (+price).toFixed(2) +
        (dep > 0
          ? ', deposit today $' + (+dep).toFixed(2) + ', $' + Math.max(0, price - dep).toFixed(2) + ' when it comes in'
          : ''),
      when ? 'Should be here about ' + when : '',
    ];
    const say = [w.all, o && o.used ? w.used : '', dep > 0 ? w.deposit : ''].filter(Boolean);
    return { lines: lines.filter(Boolean), say, text: lines.filter(Boolean).join('\n') + '\n\n' + say.join(' ') };
  }
  // What to charge: list price, or more when the pick costs too much to keep the margin target (e.g. fast shipping).
  // Never under list. Rounded up to the next .99 so it looks like a price.
  function chargeFor(o, list, target) {
    const l = +list || 0;
    if (!o || o.cost == null) return l;
    if (o.ok && l) return l; // a cent of rounding ($6.00 on $11.99) is on target: don't add a dollar for it
    const need = LO.priceFor(o.cost, target || 0.5);
    if (need <= l) return l;
    return Math.ceil(need) - 0.01 >= need ? Math.ceil(need) - 0.01 : Math.ceil(need) + 0.99;
  }
  // Fastest that arrives in time, best margin, and the one to recommend:
  // in time first, then at or above the margin target, then the higher margin, then sooner.
  function rank(opts) {
    const live = opts.filter(o => o.open);
    const sooner = (a, b) => a.at.localeCompare(b.at);
    const fastest = live.slice().sort(sooner)[0] || null;
    const priced = live.filter(o => o.margin != null);
    const best = priced.slice().sort((a, b) => b.margin - a.margin || sooner(a, b))[0] || null;
    const inTime = o => o.fit !== 'late';
    const score = o => (inTime(o) ? 4 : 0) + (o.ok ? 2 : 0) + (o.margin != null ? 1 : 0);
    const pick =
      live.slice().sort((a, b) => score(b) - score(a) || (b.margin || 0) - (a.margin || 0) || sooner(a, b))[0] || null;
    const noneOk = !priced.some(o => o.ok),
      noneInTime = !live.some(inTime);
    return { fastest, best, pick, noneOk, noneInTime };
  }
  // What to say at the counter. price = what we'd charge (list unless the owner says otherwise).
  function quoteText(o, price, fmtDate) {
    if (!o) return '';
    const d = fmtDate ? fmtDate(o.at) : o.at;
    return (
      "It's $" +
      (+price).toFixed(2) +
      (o.used ? ' for a used copy' + (o.cond ? ' in ' + o.cond.toLowerCase() + ' condition' : '') : ' new') +
      ', and we can have it here by about ' +
      d +
      '. Want me to order it for you?'
    );
  }
  // Email to a publisher for one copy (owner sends it from the store mailbox after approving).
  function directEmail(r, store) {
    const s = store || {};
    return {
      to: r.email || '',
      subject: 'Bookstore order: 1 x ' + r.title + ' (' + r.isbn + ')',
      body: [
        'Hello,',
        '',
        "We're " + (s.name || 'an independent bookstore') + '. A customer has asked us for a new copy of:',
        '',
        '  ' + r.title + (r.author ? ', ' + r.author : '') + ', ISBN ' + r.isbn + ', qty ' + (r.qty || 1),
        '',
        "Please tell us your bookstore discount and the shipping cost for one copy, and set us up as a retail account if we aren't one yet. We can prepay by card and send our resale certificate.",
        r.needBy ? 'The customer needs it by ' + r.needBy + ', so the fastest reasonable shipping helps.' : '',
        '',
        'Ship to:',
        s.name || '',
        s.addr || '',
        s.phone ? 'Phone ' + s.phone : '',
        '',
        'Thank you,',
        s.owner || '',
      ]
        .filter((x, i, a) => !(x === '' && a[i - 1] === ''))
        .join('\n'),
    };
  }
  // Why customers said no, counted (last 90 days by default), biggest first.
  const REASONS = {
    slow: 'Too slow',
    price: 'Too expensive',
    used: 'Wanted it used',
    elsewhere: 'Will get it elsewhere',
    browsing: 'Just asking',
    other: 'Other',
  };
  function declineStats(list, today, days) {
    const since = LO.addDays(today, -(days || 90)),
      n = {};
    (list || [])
      .filter(x => x.status === 'declined' && String(x.at || '').slice(0, 10) >= since)
      .forEach(x => {
        const k = x.why || 'other';
        n[k] = (n[k] || 0) + 1;
      });
    return Object.entries(n)
      .map(([k, c]) => ({ k, t: REASONS[k] || k, n: c }))
      .sort((a, b) => b.n - a.n);
  }
  // ---------- who may order on their own, and how far ----------
  // Christian, Dec 5: give "the ordering capability to certain employees knowing the limitations". The owner gives a
  // person a limit per order and per day, which vendors, and whether used copies are OK. Inside the limits they order
  // themselves; outside, it goes to the owner with the reason. Vendor logins are never stored in the app: the person
  // uses the store's own vendor login the owner shared with them.
  // perm: {who, on, maxOrder, maxDay, vendors:[channel ids] (empty = any open one), used}
  const baseCh = id => (id === 'amazonFast' ? 'amazon' : String(id || '').replace(/^u_/, ''));
  function canBuy(perm, o, price, spentToday) {
    const no = [];
    if (!perm || !perm.on)
      return { ok: false, why: ['Only the owner or a manager orders (no ordering permission set for you).'] };
    if (!o || o.cost == null) no.push('Type our cost first.');
    else {
      if (+perm.maxOrder > 0 && o.cost > +perm.maxOrder)
        no.push('Over your $' + (+perm.maxOrder).toFixed(2) + ' limit per order.');
      if (+perm.maxDay > 0 && (+spentToday || 0) + o.cost > +perm.maxDay)
        no.push(
          'Over your $' +
            (+perm.maxDay).toFixed(2) +
            ' limit for today ($' +
            (+spentToday || 0).toFixed(2) +
            ' already).',
        );
    }
    if (o && perm.vendors && perm.vendors.length && !perm.vendors.includes(baseCh(o.id)))
      no.push("You aren't set up to order from " + o.t + '.');
    if (o && o.used && !perm.used) no.push("Used copies need the owner's OK.");
    if (o && o.id === 'direct' && o.cost == null) no.push("Wait for the publisher's quote.");
    return { ok: !no.length, why: no };
  }
  // ---------- which book, which edition (Dec 9 2026) ----------
  // "There's so many versions it is a confusing mess. We should probably scan our publishers and vendors first."
  // So: the store's own shelf and vendor lists come first; then different BOOKS are kept apart from EDITIONS of the
  // same book; then only editions a store can actually order new are shown (an ISBN, printed recently, in English,
  // a print book, not a print-on-demand reprint of an old public-domain text), with the ones from the store's open
  // accounts on top. Everything else is one tap away, never hidden for good.
  const normT = t =>
    String(t || '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\b(the|a|an)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const COLLECTION =
    /\b(novels|works|collected|complete|omnibus|box(ed)? set|collection|selected|three|trilogy|stories)\b|\/| and other /i;
  // Different books behind a title search. same = this IS the book they asked for (title match), other = a different book.
  function worksFrom(docs, q) {
    const want = normT(q),
      out = [];
    (docs || []).forEach(d => {
      const t = normT(d.title),
        author = (d.author_name || [])[0] || '';
      const guide =
        /notes|study guide|sparknotes|cliffs|summary|analysis|teacher|workbook|lesson plan|unit plan|quiz/i.test(
          (d.title || '') + ' ' + author,
        );
      const same =
        !!want &&
        !guide &&
        (t === want ||
          (t.length > 3 && want.includes(t) && t.split(' ').length >= 2) ||
          (want.length > 3 &&
            (' ' + t + ' ').includes(' ' + want + ' ') &&
            !COLLECTION.test(d.title) &&
            t.split(' ').length - want.split(' ').length <= 3));
      const w = {
        key: d.key,
        keys: [d.key],
        title: d.title,
        author,
        year: d.first_publish_year || '',
        editions: +d.edition_count || 0,
        same,
        collection: COLLECTION.test(d.title || '') && !same,
      };
      // Open Library often has the same book twice (two "works"): fold them into one.
      const twin = out.find(x => normT(x.title) === t && normT(x.author) === normT(author));
      if (twin) {
        twin.keys.push(d.key);
        if (w.editions > twin.editions) {
          twin.key = d.key;
        }
        twin.editions += w.editions;
        return;
      }
      out.push(w);
    });
    return out.sort((a, b) => b.same - a.same || b.editions - a.editions);
  }
  // Publishers that reprint old public-domain books on demand: no returns, no trade discount, often poor copies.
  const POD =
    /createspace|independently published|lulu|wentworth|creative media partners|legare street|forgotten books|hansebooks|alpha editions|bibliolife|biblio ?bazaar|kessinger|nabu|fb ?& ?c|gale,? ecco|outlook verlag|prabhat|sagwan|digireads|dalmatian|blurb|book on demand|books on demand|createspace|kindle direct|wildside|tredition|reprint services|pantianos|chump change|samaira|maple press|grapevine india|fingerprint|general books|nuvision|echo library|1st world|aegitas|sovereign|wisehouse|anboco|mint editions|bottom of the hill/i;
  // Trade publishers outside the big groups whose classics stay in print for decades.
  const TRADE =
    /norton|oxford|cambridge|dover|wordsworth|barnes|bedford|modern library|library of america|everyman|vintage|signet|bantam|puffin|scribner|harper|penguin|chronicle|candlewick|bloomsbury|graywolf|new directions|nyrb|new york review/i;
  const NOT_PRINT = /e-?book|electronic|kindle|audio|cd|cassette|mp3|braille|microform|online/i;
  const yearOf = s => {
    const m = /(1[5-9]\d\d|20\d\d)/.exec(String(s || ''));
    return m ? +m[1] : 0;
  };
  function fmtOf(e) {
    const f = String(e.physical_format || '').toLowerCase();
    if (/mass/.test(f)) return 'Mass market paperback';
    if (/hard|cloth|library binding/.test(f)) return 'Hardcover';
    if (/paper|soft|trade/.test(f)) return 'Paperback';
    if (/board/.test(f)) return 'Board book';
    return f ? f.replace(/^./, c => c.toUpperCase()) : '';
  }
  // The store's own facts for one ISBN: on the shelf (inventory / Shopify) and in its vendor lists (catalog search).
  // mine: {[isbn13]: {onhand, price, cover, offers:[{vendor, availability}], fmt, pub, year, title}}
  // set: the list-order settings (which accounts are open, discounts).
  function vendorOf(isbn, pub, set) {
    const g = LO.groupOf(isbn, pub).g,
      r = LO.routeOf(g, set),
      c = LO.chan(set, r.pick);
    return {
      g,
      ch: r.pick,
      t: c.t.replace(/ \(.*\)$/, ''),
      off: c.off,
      direct: /direct/.test(c.t) && r.pick !== 'direct',
    };
  }
  function cleanEditions(entries, mine, set) {
    mine = mine || {};
    set = set || { target: 0.5, channels: {} };
    const seen = new Set(),
      keep = [],
      hidden = { noIsbn: 0, old: 0, pod: 0, lang: 0, notPrint: 0 };
    const thisYear = new Date().getFullYear();
    (entries || []).forEach(e => {
      const isbn =
        []
          .concat(e.isbn_13 || [], e.isbn_10 || [])
          .map(LO.isbn13)
          .find(Boolean) || '';
      const pub = (e.publishers || [])[0] || '',
        year = yearOf(e.publish_date),
        m = isbn && mine[isbn];
      if (!isbn) {
        hidden.noIsbn++;
        return;
      }
      if (seen.has(isbn)) return;
      seen.add(isbn);
      if (!m) {
        // what the store already has or can get from its own vendors is never hidden
        if (NOT_PRINT.test(e.physical_format || '')) {
          hidden.notPrint++;
          return;
        }
        const langs = (e.languages || []).map(l =>
          String(l.key || l)
            .split('/')
            .pop(),
        );
        if (langs.length && !langs.includes('eng')) {
          hidden.lang++;
          return;
        }
        if (POD.test(pub) || (/^9798/.test(isbn) && !pub)) {
          hidden.pod++;
          return;
        }
        // Old printings: only from publishers we don't know (a 1994 Dover Thrift is still sold new; a 1950 one-off isn't).
        const known = LO.groupOf(isbn, pub).g !== 'other' || pressOf(isbn, pub) || TRADE.test(pub);
        if (!year || (year < thisYear - 30 && !known)) {
          hidden.old++;
          return;
        }
      }
      const v = vendorOf(isbn, pub || (m && m.pub), set),
        fmt = (m && m.fmt) || fmtOf(e);
      const onhand = m && m.onhand > 0 ? m.onhand : 0,
        offers = (m && m.offers) || [];
      const inFeed = offers.some(o => o.availability === 'in_stock' || o.availability === 'low');
      const score =
        (onhand ? 100 : 0) +
        (inFeed ? 60 : offers.length ? 30 : 0) +
        (v.direct ? 40 : v.off != null && v.ch !== 'amazon' ? 25 : 0) +
        (v.g !== 'other' ? 10 : 0) +
        (/^Paperback/.test(fmt) ? 6 : /^Mass/.test(fmt) ? 4 : /^Hard/.test(fmt) ? 2 : 0) +
        Math.max(0, (year || 0) - (thisYear - 30)) / 10;
      keep.push({
        isbn,
        title: (m && m.title) || e.title || '',
        sub: e.subtitle || '',
        pub: pub || (m && m.pub) || '',
        year: year || (m && m.year) || '',
        fmt,
        pages: +e.number_of_pages || 0,
        cover:
          (m && m.cover) ||
          (e.covers && e.covers[0] > 0 ? 'https://covers.openlibrary.org/b/id/' + e.covers[0] + '-M.jpg' : ''),
        list: (m && m.price) || 0,
        onhand,
        offers,
        inFeed,
        v,
        score,
      });
    });
    keep.sort((a, b) => b.score - a.score || (+b.year || 0) - (+a.year || 0));
    // One card per publisher + format: the newest printing stands for the rest (they are the same book to the customer).
    const top = [],
      more = [],
      key = x => normT(x.pub).split(' ').slice(0, 2).join(' ') + '|' + x.fmt;
    const used = new Set();
    keep.forEach(x => {
      if (top.length < 4 && !used.has(key(x))) {
        used.add(key(x));
        top.push(x);
      } else more.push(x);
    });
    return { top, more, hidden, hiddenN: Object.values(hidden).reduce((a, b) => a + b, 0) };
  }
  // The short reason a card is on top, in counter words.
  function whyEd(x) {
    if (x.onhand) return '📚 ' + x.onhand + ' on our shelf';
    if (x.inFeed) return '✓ In stock at ' + (x.offers[0].vendor || x.v.t);
    if (x.v.direct)
      return (
        'Order from ' + x.v.t + ' (our account)' + (x.v.off != null ? ' · ' + Math.round(x.v.off * 100) + '% off' : '')
      );
    if (x.v.ch !== 'amazon' && x.v.off != null)
      return 'Through ' + x.v.t + (x.v.off ? ' · about ' + Math.round(x.v.off * 100) + '% off' : '');
    return 'Amazon or by hand (no account for this publisher)';
  }
  // ---------- special-order tracker + the paid-but-never-ordered alarm ----------
  // Christian approved (Dec 19 2026) the council plan: special-order tracking with an alarm is the base of the Shopify
  // app. One customer order moves: asked -> owner OK -> ordered -> here -> customer told -> picked up. The alarm is the
  // thing nobody else catches: a customer PAID a deposit and nobody ever placed the order.
  // x = one item on the shared "wants" list. now = Date ms. set = the store's settings (alarm hours etc.).
  const STAGES = {
    request: "Waiting for the owner's OK",
    buying: "OK'd: order it",
    ordered: 'Ordered',
    here: 'Here: tell them',
    told: 'Told: waiting for pickup',
    done: 'Picked up',
    closed: 'Closed',
  };
  function stageOf(x) {
    if (!x) return 'closed';
    if (x.pickedAt) return 'done';
    if (x.status === 'declined' || x.status === 'skip' || x.cancelledAt) return 'closed';
    if (x.toldAt) return 'told';
    if (x.arrivedAt) return 'here';
    if (x.status === 'special' || x.orderedAt) return 'ordered';
    if (x.status === 'buying') return 'buying';
    if (x.status === 'request') return 'request';
    return 'closed';
  }
  const HOUR = 3600000,
    DAY = 24 * HOUR;
  function alarmsFor(x, now, set) {
    const s = set || {},
      st = stageOf(x),
      out = [];
    const since = t => (t ? now - Date.parse(t) : 0);
    // the store's own date: by UTC a Midwest evening is already tomorrow
    const todayIso = new Date(now).toLocaleDateString('en-CA', { timeZone: s.tz || 'America/Chicago' });
    const who = x.name ? ' for ' + x.name : '';
    if (x.paid && (st === 'request' || st === 'buying') && since(x.paidAt || x.at) > (+s.alarmHours || 24) * HOUR)
      out.push({
        k: 'paid',
        level: 'red',
        t:
          'PAID but not ordered' +
          who +
          ' (' +
          Math.floor(since(x.paidAt || x.at) / DAY) +
          'd). Order it today or call them.',
      });
    else if (st === 'request' && since(x.at) > 2 * DAY)
      out.push({
        k: 'ok',
        level: 'amber',
        t: 'Waiting ' + Math.floor(since(x.at) / DAY) + " days for the owner's OK" + who + '.',
      });
    // rung up, but no finished sale has come back from Shopify: they backed out, or it was paid some other way
    if (x.cartAt && !x.paid && ['request', 'buying', 'ordered'].includes(st) && since(x.cartAt) > HOUR)
      out.push({
        k: 'cart',
        level: 'amber',
        t: 'Rung up' + who + ', but no payment seen. Check the receipts before ordering it.',
      });
    const due = x.pick && x.pick.at;
    if (st === 'ordered' && /^\d{4}-\d\d-\d\d$/.test(due || '') && LO.addDays(due, 3) < todayIso)
      out.push({
        k: 'late',
        level: 'amber',
        t: 'Late: was due ' + due + '. Check the order, then tell' + (x.name ? ' ' + x.name : ' them') + '.',
      });
    if ((st === 'request' || st === 'buying' || st === 'ordered') && x.needBy && x.needBy < todayIso)
      out.push({
        k: 'missed',
        level: 'red',
        t: 'Missed the date they needed it (' + x.needBy + '). Call them: still want it?',
      });
    if (st === 'here' && since(x.arrivedAt) > DAY)
      out.push({
        k: 'tell',
        level: 'amber',
        t: 'Here since ' + localDay(x.arrivedAt) + ': tell' + (x.name ? ' ' + x.name : ' them') + '.',
      });
    if (st === 'told' && since(x.toldAt) > (+s.pickupDays || 14) * DAY)
      out.push({
        k: 'pickup',
        level: 'amber',
        t: 'Not picked up in ' + Math.floor(since(x.toldAt) / DAY) + ' days. Call once more, then shelf it.',
      });
    return out;
  }
  // The whole board: open orders by stage, alarms first. Closed and picked-up ones drop off after 30 days.
  function track(list, now, set, site) {
    const rows = (list || [])
      .filter(x => x && (!site || x.site === site))
      .map(x => ({ x, stage: stageOf(x), alarms: alarmsFor(x, now, set) }));
    const open = rows.filter(r => r.stage !== 'done' && r.stage !== 'closed');
    const order = Object.keys(STAGES),
      lvl = r => (r.alarms.some(a => a.level === 'red') ? 0 : r.alarms.length ? 1 : 2);
    open.sort(
      (a, b) =>
        lvl(a) - lvl(b) ||
        order.indexOf(a.stage) - order.indexOf(b.stage) ||
        String(a.x.at).localeCompare(String(b.x.at)),
    );
    const count = {};
    open.forEach(r => {
      count[r.stage] = (count[r.stage] || 0) + 1;
    });
    return { open, count, red: open.filter(r => lvl(r) === 0).length, amber: open.filter(r => lvl(r) === 1).length };
  }
  // Moving an order along (from the POS button or the app). Returns the fields to set, or null if that move isn't allowed.
  const MOVES = {
    cart: ['request', 'buying', 'ordered'],
    paid: ['request', 'buying', 'ordered'],
    ordered: ['request', 'buying'],
    here: ['ordered', 'buying'],
    told: ['here'],
    picked: ['here', 'told'],
    cancel: ['request', 'buying', 'ordered', 'here', 'told'],
  };
  function move(x, to, whenIso, extra) {
    const st = stageOf(x),
      e = extra || {};
    // the book itself was scanned: it is here, even if nobody ever marked it ordered
    const found = to === 'here' && e.scan && (st === 'request' || st === 'buying');
    if (!found && (!MOVES[to] || !MOVES[to].includes(st))) return null;
    // in the cart is not paid: the finished sale says that (paidFromSales), or a person does
    if (to === 'cart') return { cartAt: whenIso, cartTitle: String(e.title || '').slice(0, 200) };
    if (to === 'paid') return { paid: true, paidAt: whenIso };
    if (to === 'ordered')
      return { status: 'special', orderedAt: whenIso, ref: String(e.ref || x.ref || '').slice(0, 60) };
    if (to === 'here') {
      const ch = { arrivedAt: whenIso };
      if (found) Object.assign(ch, { status: 'special', orderedAt: x.orderedAt || whenIso });
      // an order taken by title learns its ISBN from the scan; one with another ISBN keeps it, and what came is noted
      const got = LO.isbn13(e.isbn || '');
      if (got && !x.isbn) ch.isbn = got;
      else if (got && got !== LO.isbn13(x.isbn)) ch.gotIsbn = got;
      return ch;
    }
    if (to === 'told') return { toldAt: whenIso };
    if (to === 'picked') return { pickedAt: whenIso };
    if (to === 'cancel') return { cancelledAt: whenIso, why: String(e.why || 'other').slice(0, 20) };
    return null;
  }
  // ---------- undo a wrong tap ----------
  // Each tap on the board keeps what it changed (old and new values) under that tap's own id, so it can be put back.
  // Only while nothing has happened to the order since: an undo must never wipe out a newer step.
  const UNDOABLE = ['ordered', 'here', 'told', 'picked', 'paid'];
  function applyMove(x, ch, entry) {
    const e = Object.assign({}, entry);
    if (e.m && UNDOABLE.includes(e.to))
      e.chg = Object.fromEntries(Object.keys(ch).map(k => [k, [x[k] === undefined ? null : x[k], ch[k]]]));
    // approved or placed in the app after this tap: these change, and the tap can't be undone any more
    if (e.chg && ch.status) ['doneAt', 'placedBy', 'list'].forEach(k => (e.chg[k] = [x[k] ?? null, x[k] ?? null]));
    Object.assign(x, ch);
    e.st = stageOf(x);
    // undo is offered for a day: after that the old values are dropped, so the shared list stays small
    x.log = (Array.isArray(x.log) ? x.log : [])
      .map(l => {
        if (!l || !l.chg || Date.parse(e.at) - Date.parse(l.at) < DAY) return l;
        const { chg: _chg, ...rest } = l;
        return rest;
      })
      .concat(e)
      .slice(-20);
  }
  const canUndo = (x, e) =>
    !!(e && e.chg && !e.undone) &&
    (e.to === 'paid' ? !x.sale : stageOf(x) === e.st) &&
    Object.entries(e.chg).every(([k, [, now]]) => (x[k] ?? null) === now);
  // 'ok' (also when it was already undone), 'gone' = no such tap, 'moved-on' = something newer happened to the order
  function undoMove(x, m, whenIso, by) {
    const e = (x && Array.isArray(x.log) ? x.log : []).find(l => l && l.m === m && l.chg);
    if (!e) return 'gone';
    if (e.undone) return 'ok';
    if (!canUndo(x, e)) return 'moved-on';
    Object.entries(e.chg).forEach(([k, [old]]) => {
      if (old === null) delete x[k];
      else x[k] = old;
    });
    e.undone = whenIso;
    x.log = x.log.concat({ to: 'undo', of: e.to, at: whenIso, by: by || '' }).slice(-20);
    return 'ok';
  }
  // The last few taps that can still be put back, newest first.
  function recentMoves(list, now, site) {
    const out = [];
    (list || [])
      .filter(x => x && (!site || x.site === site))
      .forEach(x =>
        (Array.isArray(x.log) ? x.log : []).forEach(e => {
          if (canUndo(x, e) && now - Date.parse(e.at) < DAY) out.push({ x, to: e.to, m: e.m, at: e.at });
        }),
      );
    return out.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 12);
  }
  // Finished register sales -> the orders they paid for. lines = [{title, qty, at, order, cancelled, status, tag}]; tag is
  // the hidden order id the Customer order button put on the line ("id" or "id:full"). A line that lost its tag is matched by
  // its exact title, and only when one order fits. Marks those orders paid and returns how many; the same sale twice is fine.
  function paidFromSales(list, lines) {
    let n = 0;
    (lines || []).forEach(l => {
      if (!l || l.cancelled || !(l.qty > 0) || l.status !== 'PAID') return;
      const [id, full] = String(l.tag || '').split(':'),
        title = String(l.title || '').slice(0, 200);
      const open = (list || []).filter(x => x && !x.paid && !['done', 'closed'].includes(stageOf(x)));
      // someone already tapped Deposit paid: keep the sale's number, so that tap can no longer be undone
      const byHand = id && (list || []).find(o => o && o.id === id && o.paid && !o.sale);
      if (byHand && l.order) {
        byHand.sale = String(l.order).slice(0, 30);
        n++; // so it is saved
      }
      let x = id ? (list || []).find(o => o && o.id === id && !o.paid && stageOf(o) !== 'closed') : null;
      if (!id && /^Special order/.test(title)) {
        const near = open.filter(o => {
          const gap = Date.parse(l.at) - Date.parse(o.cartAt);
          return o.cartAt && o.cartTitle === title && gap > -5 * 60000 && gap < 12 * HOUR;
        });
        if (near.length === 1) x = near[0];
      }
      if (!x) return;
      Object.assign(x, { paid: true, paidAt: l.at, sale: String(l.order || '').slice(0, 30) });
      if (full === 'full' || (!id && /^Special order \(paid in full\)/.test(title))) x.paidFull = true;
      x.log = (Array.isArray(x.log) ? x.log : [])
        .concat({ to: 'paid', at: l.at, by: 'Sale ' + (l.order || '') })
        .slice(-20);
      n++;
    });
    return n;
  }
  // ---------- plans (the Shopify App Store listing) ----------
  // Christian approved Dec 19: Stock check free in every plan; Special orders $14 = tracker + alarm; Pro $29 adds the
  // Customer order button (sourcing, cost with shipping, margin, arrival). Shopify bills (App Store rule 1.2).
  const PLANS = {
    free: { t: 'Free', price: 0, has: ['stock'] },
    orders: { t: 'Special orders', price: 14, has: ['stock', 'track'] },
    pro: { t: 'Pro', price: 29, has: ['stock', 'track', 'quote'] },
  };
  // names = the store's active Shopify subscription names; fallback = plan when billing is off (our own store)
  function planOf(names, fallback) {
    const n = (names || []).join(' ').toLowerCase();
    return /pro/.test(n) ? 'pro' : /special|order/.test(n) ? 'orders' : n ? 'free' : fallback || 'free';
  }
  const allows = (plan, feature) => !!(PLANS[plan] || PLANS.free).has.includes(feature);

  // ---------- the desk station (Christian, Dec 20 2026) ----------
  // "Most of the front desk people would be communicating through that": the counter iPad sends a question to the
  // desk (a computer, or the owner's phone when there's no computer), the desk answers, and the answer pops up on the
  // iPad with a one-tap next step. Kept in the shared area 'posdesk' = {list:[ask...], names:{staffId:name}}.
  // Legal check (docs/DESK-STATION-LEGAL.md): no customer phone/email in here (first name only), nothing recorded,
  // kept DESK_KEEP_DAYS then deleted, staff told on the screen that the store keeps these.
  const DESK_KINDS = {
    ok: 'OK needed',
    stuck: "I'm stuck",
    return: 'Return or refund',
    price: 'Price question',
    other: 'Question',
  };
  const DESK_QUICK = {
    ok: ['Yes, go ahead', 'No, sorry', 'Call me'],
    stuck: ['Open Help me on the iPad', 'Coming over', 'Call me'],
    return: ['Store credit is OK', 'Full refund is OK', 'No return on this one', 'Call me'],
    price: ['Charge the sticker price', 'Take 10% off', 'Call me'],
    other: ['Yes', 'No', 'Call me'],
  };
  const DESK_KEEP_DAYS = 90,
    DESK_LATE_MIN = 5,
    DESK_MAX = 400;
  const deskClip = (x, n) =>
    String(x == null ? '' : x)
      .replace(/[\u0000-\u001f]/g, ' ')
      .trim()
      .slice(0, n);
  // phone numbers and emails are taken out of anything the counter types (a first name is all the desk needs)
  // (a 13-digit ISBN is not a phone number); scrubbed first, cut after, so half a number can't slip through
  const deskScrub = t =>
    deskClip(t, 2000)
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
      .replace(/(^|\D)(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '$1[phone]')
      .slice(0, 300);
  function deskTidy(doc, now) {
    const d = doc && typeof doc === 'object' ? doc : {};
    d.list = Array.isArray(d.list) ? d.list : [];
    const cut = now - DESK_KEEP_DAYS * DAY;
    d.list = d.list.filter(a => a && Date.parse(a.at) >= cut).slice(-DESK_MAX);
    return d;
  }
  // a new question from the counter; returns the saved ask
  function deskAsk(doc, q, now, id) {
    const d = deskTidy(doc, now),
      kind = DESK_KINDS[q && q.kind] ? q.kind : 'other';
    const a = {
      id: String(id || 'd' + now.toString(36) + Math.random().toString(36).slice(2, 6)),
      kind,
      text: deskScrub(q && q.text) || DESK_KINDS[kind],
      ref: deskClip(q && q.ref, 60),
      staff: deskClip(q && q.staff, 30),
      device: deskClip(q && q.device, 60),
      at: new Date(now).toISOString(),
      status: 'open',
    };
    d.list.push(a);
    if (d.list.length > DESK_MAX) d.list.splice(0, d.list.length - DESK_MAX);
    return a;
  }
  // the desk's answer; null if the ask is gone or already answered (the first answer wins)
  function deskAnswer(doc, id, ans, now) {
    const d = deskTidy(doc, now),
      a = d.list.find(x => x.id === id);
    if (!a || a.status !== 'open') return null;
    Object.assign(a, {
      status: 'answered',
      answer: deskClip(ans && ans.text, 300) || 'Seen',
      by: deskClip(ans && ans.by, 40),
      answeredAt: new Date(now).toISOString(),
    });
    return a;
  }
  // what the counter gets back for the asks it sent: only those ids, only what it needs
  function deskReplies(doc, ids) {
    const want = new Set((ids || []).map(String));
    return ((doc && doc.list) || [])
      .filter(a => a && want.has(a.id))
      .map(a => ({
        id: a.id,
        kind: a.kind,
        text: a.text,
        status: a.status,
        answer: a.answer || '',
        by: a.by || '',
        at: a.answeredAt || '',
      }));
  }
  // the desk's list: open first (oldest first, "late" after DESK_LATE_MIN minutes), then today's answered ones
  function deskBoard(doc, now) {
    const list = ((doc && doc.list) || []).filter(Boolean),
      names = (doc && doc.names) || {};
    const who = a => names[a.staff] || (a.staff ? 'Staff ' + String(a.staff).slice(-4) : 'The counter');
    const open = list
      .filter(a => a.status === 'open')
      .map(a => Object.assign({}, a, { who: who(a), mins: Math.max(0, Math.floor((now - Date.parse(a.at)) / 60000)) }))
      .map(a => Object.assign(a, { late: a.mins >= DESK_LATE_MIN }))
      .sort((x, y) => String(x.at).localeCompare(String(y.at)));
    const day = localDay(now);
    const done = list
      .filter(a => a.status === 'answered' && localDay(a.answeredAt) === day)
      .map(a => Object.assign({}, a, { who: who(a) }))
      .reverse();
    return { open, done, late: open.filter(a => a.late).length };
  }
  // Answering from a phone off the clock is work (FLSA: hourly staff are paid for it). Owners and salaried managers aren't
  // clocked, so the note shows only for someone hourly who isn't clocked in.
  const deskWorkNote = (hourly, clockedIn) =>
    hourly && !clockedIn
      ? "You're off the clock. Answering counts as paid work time: add the minutes to your hours."
      : '';

  let justSaved = null; // the request just saved, for one tap to the owner
  const NEED = [
    ['today', 'Today', 0],
    ['tmr', 'Tomorrow', 1],
    ['2d', 'In 2 days', 2],
    ['week', 'This week', 6],
    ['2w', 'In 2 weeks', 14],
    ['none', 'No rush', ''],
  ];
  const dayName = day => {
    const dt = new Date(day + 'T12:00');
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getDay()] + ' ' + dt.getDate();
  };
  const needDate = (today, k) => {
    const x = NEED.find(n => n[0] === k);
    return !x || x[2] === '' ? '' : LO.addDays(today, x[2]);
  };

  // ---------- "heard as": the store's own nicknames and misheard titles (Dec 18 2026 counter lesson) ----------
  // A customer says "Kirby" and means Kiki's Delivery Service; "the Warped and the Wicked" is The Infinite and the Divine.
  // Every time an ask is saved with a book that doesn't share the ask's words, the pair is kept, so the next person who hears
  // it gets "Heard this before: ..." No AI, no guessing beyond the store's own past orders. list: [{heard, title, isbn, n}]
  const hw = t =>
    String(t || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter(
        w =>
          w.length > 1 &&
          !/^(the|a|an|of|and|book|books|she|he|they|wants|want|needs|for|by|one|that|this|it)$/.test(w),
      );
  function learnHeard(list, ask, title, isbn) {
    const a = hw(ask),
      t = hw(title);
    if (!a.length || !t.length || a.length > 8) return list;
    const shared = a.filter(w => t.includes(w)).length;
    if (shared >= Math.min(2, t.length) && shared / a.length >= 0.5) return list; // they said the title: nothing to learn
    const key = a.join(' '),
      have = list.find(x => x.heard === key);
    if (have) {
      have.title = title;
      have.isbn = isbn || have.isbn;
      have.n = (have.n || 1) + 1;
    } else list.unshift({ heard: key, title, isbn: isbn || '', n: 1 });
    if (list.length > 300) list.length = 300;
    return list;
  }
  function heardAs(list, ask) {
    const a = hw(ask);
    if (!a.length) return null;
    let best = null,
      bestScore = 0;
    (list || []).forEach(x => {
      const k = x.heard.split(' '),
        hit = k.filter(w => a.includes(w)).length;
      const score =
        hit === k.length && hit === a.length
          ? 2
          : hit >= 2 && hit / Math.max(k.length, a.length) >= 0.6
            ? hit / Math.max(k.length, a.length)
            : 0;
      if (score > bestScore) {
        bestScore = score;
        best = x;
      }
    });
    return best;
  }

  const api = {
    localDay,
    DESK_KINDS,
    DESK_QUICK,
    DESK_KEEP_DAYS,
    DESK_LATE_MIN,
    deskScrub,
    deskTidy,
    deskAsk,
    deskAnswer,
    deskReplies,
    deskBoard,
    deskWorkNote,
    STAGES,
    stageOf,
    alarmsFor,
    track,
    MOVES,
    applyMove,
    undoMove,
    recentMoves,
    paidFromSales,
    move,
    PLANS,
    planOf,
    allows,
    SHIP_EACH,
    parseSpoken,
    STATEMENT,
    readBack,
    chargeFor,
    worksFrom,
    cleanEditions,
    whyEd,
    fmtOf,
    POD,
    canBuy,
    baseCh,
    USED,
    CONDS,
    parseAsk,
    ambiguous,
    PRESSES,
    pressOf,
    options,
    rank,
    quoteText,
    directEmail,
    REASONS,
    declineStats,
    needDate,
    NEED,
    learnHeard,
    heardAs,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  window.SSWantBook = api;

  // ---------- screen ----------
  const A = window.SSApp;
  if (!A || !LO) return;
  const { h, head, toast, money, isoDay, uid } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const today = () => isoDay(new Date());
  const pct = m => (m == null ? '?' : Math.round(m * 100) + '%');
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  const hint = t => (newMode() ? h('p', { class: 'small muted' }, t) : '');
  // "Heard this before": the store's own past nicknames for a book (learned when an ask was saved as a different title).
  const heardLine = (d, ta, redraw) => {
    const box = h('p', { class: 'small', 'aria-live': 'polite' });
    const fill = () => {
      box.textContent = '';
      const m = d.ask && !d.isbn ? heardAs((S().wants || {}).heard, d.ask) : null;
      if (!m) return;
      box.append(
        'Heard this before: last time "' + d.ask.trim() + '" meant ',
        h('b', null, m.title),
        '. ',
        h(
          'button',
          {
            class: 'linkbtn small',
            type: 'button',
            onclick: () => {
              d.ask = m.isbn ? m.title + ' ' + m.isbn : m.title;
              ta.value = d.ask;
              redraw();
            },
          },
          'Use that',
        ),
        ' (check with the customer first)',
      );
    };
    ta.addEventListener('input', () => {
      clearTimeout(box._t);
      box._t = setTimeout(fill, 250);
    });
    fill();
    return box;
  };
  const W = () => {
    const s = S();
    if (!s.wants || !Array.isArray(s.wants.list)) s.wants = { list: [] };
    return s.wants.list;
  };
  const here = () => W().filter(x => x.site === S().site);
  const loSet = () => {
    const s = S();
    s.listorders = s.listorders || {};
    const m = (s.listorders[s.site] = s.listorders[s.site] || { lists: [], set: { target: 0.5, channels: {} } });
    m.set = m.set || { target: 0.5, channels: {} };
    m.set.channels = m.set.channels || {};
    return LO.ui && LO.ui.mySet ? LO.ui.mySet(m.set) : m.set;
  };
  let draft = null; // the request being built on this device
  // Kept on this device too, so a reload or a wifi blink mid-order loses nothing (round 4: the whole order was wiped).
  // w29 (security): on the store tablet it is the tapped-in person's (A.personKey), and a lock clears it from the screen.
  const DKEY = 'ss-wantdraft',
    dkey = () => (A.personKey ? A.personKey(DKEY) : DKEY);
  // Every saved draft key on this device (A.storeKeys works in every store; Object.keys(localStorage) only in the home one)
  const draftKeys = () =>
    (A.storeKeys ? A.storeKeys() : Object.keys(localStorage)).filter(
      k => k === DKEY || (k && k.startsWith(DKEY + ':')),
    );
  // w31 (security): a draft past 12 hours is never used, so it is deleted (on load and on every lock), not left behind
  const dropOld = () => {
    try {
      draftKeys().forEach(k => {
        let o = null;
        try {
          o = JSON.parse(localStorage.getItem(k) || 'null');
        } catch (e) {}
        if (!fresh(o)) localStorage.removeItem(k);
      });
    } catch (e) {}
  };
  document.addEventListener('ss-lock', () => {
    draft = null;
    dropOld();
  });
  const keepDraft = () => {
    try {
      if (draft) localStorage.setItem(dkey(), JSON.stringify({ ...draft, cands: null, byN: A.me(), at: Date.now() }));
    } catch (e) {}
  };
  const dropDraft = () => {
    try {
      localStorage.removeItem(dkey());
    } catch (e) {}
  };
  const fresh = o => o && Date.now() - o.at < 12 * 36e5;
  dropOld();
  const oldDraft = () => {
    try {
      const o = JSON.parse(localStorage.getItem(dkey()) || 'null');
      return fresh(o) && (o.ask || o.name || o.contact || o.needBy || +o.paid > 0) ? o : null;
    } catch (e) {
      return null;
    }
  };
  // w29 (security): orders someone else left on this tablet with a deposit taken stay for the store, with who started
  // them and the book only (never the customer's name, phone or words)
  A.wantLeft = () => {
    const out = [];
    try {
      draftKeys()
        .filter(k => k !== dkey())
        .forEach(k => {
          const o = JSON.parse(localStorage.getItem(k) || 'null');
          if (fresh(o) && +o.paid > 0) out.push({ title: o.title || '', paid: +o.paid, byN: o.byN || '' });
        });
    } catch (e) {}
    return out;
  };
  const blankDraft = () => ({
    id: uid(),
    need: '',
    needBy: '',
    ask: '',
    name: '',
    contact: '',
    cands: null,
    isbn: '',
    title: '',
    author: '',
    pub: '',
    list: 0,
    typed: {},
  });
  // Round 24 (zv129): an order left half done (with a deposit typed) was out of sight after ← Home. Today shows it.
  A.wantDraft = () => {
    const o = draft && (draft.ask || draft.title || +draft.paid > 0) ? draft : oldDraft();
    return o && (o.ask || o.title || +o.paid > 0) ? o : null;
  };
  // Round 19 (zv109, council r26): the one-line box on Today saved "…paid 10, needed in 2 weeks" as a plain note with
  // no deposit and no date. When the words mention money or a date, it opens this form with what was typed instead.
  A.startWant = o => {
    draft = Object.assign(blankDraft(), { fromQuick: true }, o || {});
    keepDraft();
    A.go('wantbook');
  };
  const buyers = () => {
    const st = loSet();
    st.buyers = st.buyers || [];
    return st.buyers;
  };
  const permOf = who => buyers().find(b => b.who && who && b.who.toLowerCase() === String(who).toLowerCase()) || null;
  const spentToday = who =>
    here()
      .filter(x => x.selfBy === who && x.doneAt === today() && x.pick && x.pick.cost != null)
      .reduce((a, x) => a + x.pick.cost, 0);

  const timed = (p, ms) => Promise.race([p, new Promise(res => setTimeout(() => res(null), ms))]);
  // Different books behind the words (Open Library "works"). null = lookup unreachable.
  // Wave 9 (zv326 #2): say why the lookup failed. A block by the app's own security settings is not "no internet".
  function downSay() {
    const why = window.SSBookLookup && SSBookLookup.whyDown ? SSBookLookup.whyDown() : 'down';
    if (why === 'blocked')
      return (
        "The book lookup was blocked by this app's security settings (" +
        SSBookLookup.blockedHost() +
        '). It is not your internet. Tell the owner it needs an app fix. Your words are fine.'
      );
    if (why === 'offline')
      return 'No internet on this device right now. Your words are fine. Try again when it is back.';
    return "The book lookup site isn't answering right now. Try again in a minute. Your words are fine.";
  }
  async function olWorks(q) {
    try {
      const r = await timed(
        fetch(
          'https://openlibrary.org/search.json?limit=12&fields=key,title,author_name,edition_count,first_publish_year&q=' +
            encodeURIComponent(q),
        ),
        8000,
      );
      if (!r || !r.ok) return null;
      return (await r.json()).docs || [];
    } catch (e) {
      return null;
    }
  }
  // Every edition of one book (all of Open Library's records for it, up to 2,000).
  async function olEditions(keys) {
    const get = (k, off) =>
      timed(
        fetch('https://openlibrary.org' + k + '/editions.json?limit=1000&offset=' + off).then(r =>
          r.ok ? r.json() : null,
        ),
        12000,
      ).catch(() => null);
    const first = await Promise.all(keys.slice(0, 3).map(k => get(k, 0)));
    const out = [];
    const extra = [];
    first.forEach((j, n) => {
      if (!j) return;
      out.push(...(j.entries || []));
      if ((j.size || 0) > 1000) extra.push(get(keys[n], 1000));
    });
    (await Promise.all(extra)).forEach(j => {
      if (j) out.push(...(j.entries || []));
    });
    return out;
  }
  // What the store itself has or can get from its own vendor lists, for these words: shelf first, then vendor feeds.
  async function storeHits(q) {
    const mine = {},
      words = normT(q);
    const inv = (S().inv && S().inv[S().site]) || [];
    if (Array.isArray(inv))
      inv.forEach(x => {
        const i = LO.isbn13(x.isbn);
        if (i && words && normT(x.t).includes(words))
          mine[i] = { title: x.t, onhand: +x.have || 0, price: +x.price || 0, offers: [], pub: x.vendor || '' };
      });
    if (A.sb && !A.demo) {
      try {
        const r = await timed(A.sb.rpc('search_titles', { p_q: q, p_limit: 40, p_qty: 1 }), 3500);
        ((r && r.data) || []).forEach(t => {
          const i = LO.isbn13(t.isbn13 || t.item_key);
          if (!i) return;
          const o = mine[i] || (mine[i] = { offers: [] });
          Object.assign(o, {
            title: o.title || t.title,
            pub: t.imprint || t.publisher || o.pub || '',
            fmt: t.format || '',
            year: t.pub_date ? +String(t.pub_date).slice(0, 4) : '',
            cover: t.cover_url || '',
            price: o.price || +(t.store && t.store.price) || +t.list_price || 0,
            onhand: Math.max(o.onhand || 0, +(t.store && t.store.available) || 0),
            offers: (t.offers || [])
              .filter(f => f.status !== 'Closed')
              .map(f => ({ vendor: f.vendor, availability: f.availability })),
          });
        });
      } catch (e) {}
    }
    return mine;
  }
  async function readShot(image) {
    if (A.ai && !A.ai.ready()) throw new Error(A.ai.offLine('Reading a search screenshot'));
    const { data, error } = await A.sb.functions.invoke('doc-import', { body: { mode: 'searchshot', image } });
    if (error)
      await A.fnThrow('doc-import', error, null, {
        busy: 'The reader is busy. Try again in a minute.',
        limit: "That's today's photo limit for this login.",
      });
    if (data && data.error) throw new Error(data.hint || data.error);
    return data;
  }
  const shrink = file =>
    new Promise(res => {
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, 1600 / Math.max(img.width, img.height)),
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

  function view(v) {
    v.append(
      head(
        'Customers · ' + A.site().name,
        'Order a book for a customer',
        // Wave 9 (zv326 #5): front-desk staff don't see the word "margin"; the owner and managers still do
        'When they need it, what they asked for, then every way to get a new copy: ' +
          (isMgr() ? 'price, margin and the day it gets here.' : 'price and the day it gets here.'),
      ),
    );
    if (A.viewOn && A.viewOn('talk'))
      v.append(
        h(
          'p',
          null,
          h('a', { class: 'btn ghost sm', href: '#/talk' }, '🎙 Several books, or still talking? Talk it through'),
        ),
      );
    if (!draft && (draft = oldDraft())) {
      draft.back = true; // says so until they type again (the screen can redraw more than once)
      delete draft.at;
    }
    if (!draft) draft = blankDraft();
    const d = draft,
      redraw = () => {
        keepDraft();
        A.route();
      };
    v.addEventListener('input', () => {
      d.back = false;
      d.fromQuick = false;
      setTimeout(keepDraft, 0);
    });
    v.addEventListener('change', () => setTimeout(keepDraft, 0));
    // round 27 (zv139, zv142, council r51): only when what came over really has a deposit or a date
    if (d.fromQuick && (+d.paid > 0 || d.needBy))
      v.append(
        h(
          'p',
          { class: 'msg', role: 'status' },
          h('b', null, 'Finish it here. '),
          'What you typed on Today mentions a deposit or a date. Check the deposit and needed-by date below: they get saved right here.',
        ),
      );
    else if (d.back)
      v.append(
        h(
          'p',
          { class: 'msg', role: 'status' },
          'Picked up where you left off: ' +
            ([
              d.needBy ? 'needed by ' + A.fmtDate(d.needBy) : '',
              d.ask ? '"' + String(d.ask).slice(0, 40) + '"' : '',
              d.name,
              d.contact,
            ]
              .filter(Boolean)
              .join(', ') || 'nothing typed yet') +
            '. Check it, then carry on.',
        ),
      );
    if (justSaved && Date.now() - justSaved.at < 30 * 60000) {
      const j = justSaved,
        line =
          'Special order to look up: ' +
          j.ask +
          ' for ' +
          (j.name || 'a customer') +
          (j.contact ? ', ' + j.contact : '') +
          (j.needBy ? ', needed by ' + A.fmtDate(j.needBy) : '') +
          (j.paid ? ', $' + j.paid.toFixed(2) + ' deposit taken' : ', no deposit');
      v.append(
        h(
          'div',
          { class: 'card soft', role: 'status' },
          h('p', null, h('b', null, 'Saved. '), line + '.'),
          j.sent
            ? h('p', { class: 'small' }, 'Sent to the owner ✓')
            : A.ownerAsk
              ? h(
                  'button',
                  {
                    class: 'btn sm',
                    type: 'button',
                    onclick: () => {
                      A.ownerAsk(line, true);
                      j.sent = true;
                      redraw();
                    },
                  },
                  'Tell the owner now',
                )
              : null,
          // Round 9 (4 of 6 read "(needed today)" as the order's date). Council check: say what the tap does, and if it's needed.
          !j.sent && A.ownerAsk
            ? h(
                'p',
                { class: 'small muted' },
                j.needBy && new Date(j.needBy + 'T23:59') - Date.now() < 3 * 864e5
                  ? 'Sends the owner an urgent message. Do it: this one is needed soon.'
                  : 'Not needed. The owner will see it on their order list.',
              )
            : null,
          h(
            'button',
            {
              class: 'linkbtn small',
              type: 'button',
              onclick: () => {
                justSaved = null;
                redraw();
              },
            },
            'Start a new one',
          ),
        ),
      );
    }
    // 1. needed by
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, '1. When do they need it?'),
        hint('Ask this first. A week can be fine for one customer and a lost sale for another.'),
        h(
          'div',
          { class: 'seg', role: 'group', 'aria-label': 'Needed by' },
          NEED.filter(n => ['today', 'tmr', '2w', 'none'].includes(n[0])).map(([k, t]) =>
            h(
              'button',
              {
                type: 'button',
                'aria-pressed': String(d.need === k),
                onclick: () => {
                  d.need = k;
                  d.needBy = needDate(today(), k);
                  redraw();
                },
              },
              k === 'tmr' ? 'Tomorrow (' + dayName(LO.addDays(today(), 1)) + ')' : t,
            ),
          ),
        ),
        // "By Saturday" in one tap (round 7, Dec 11: on a Friday, "In 2 days" was Sunday and "This week" next
        // Thursday, so nobody could say Saturday without the calendar box)
        h(
          'div',
          { class: 'seg', role: 'group', 'aria-label': 'Or by a day' },
          [2, 3, 4, 5, 6, 7, 8].map(n => {
            const day = LO.addDays(today(), n),
              dt = new Date(day + 'T12:00'),
              t = 'By ' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getDay()] + ' ' + dt.getDate();
            return h(
              'button',
              {
                type: 'button',
                'aria-pressed': String(d.needBy === day && d.need === 'day'),
                onclick: () => {
                  d.need = 'day';
                  d.needBy = day;
                  redraw();
                },
              },
              t,
            );
          }),
        ),
        (() => {
          const i = h('input', { type: 'date', value: d.needBy || '', 'aria-label': 'Or pick a date' });
          i.addEventListener('change', () => {
            d.need = 'date';
            d.needBy = i.value;
            redraw();
          });
          return h('label', { class: 'f' }, 'Or a date', i);
        })(),
      ),
    );
    // 2. what
    const ta = h('textarea', {
      rows: '3',
      maxlength: '1500',
      placeholder: 'Title, author, ISBN, or paste the text from a screenshot of a search',
      'aria-label': 'What did they ask for',
    });
    ta.value = d.ask;
    const name = h('input', {
      type: 'text',
      maxlength: '80',
      value: d.name,
      placeholder: 'Their name (needed to save the order)',
      'aria-label': 'Customer name',
    });
    const contact = h('input', {
      type: 'text',
      maxlength: '120',
      value: d.contact,
      inputmode: 'tel',
      placeholder: 'Phone or email (needed with a deposit)',
      'aria-label': 'Phone or email',
    });
    // council r51: a deposit with no name yet is flagged on the box itself, not left silently empty
    if (+d.paid > 0)
      [name, contact].forEach(i => {
        if (!i.value.trim()) {
          i.classList.add('needed');
          i.setAttribute('aria-invalid', 'true');
          i.placeholder = (i === name ? 'Name needed: ' : 'Phone needed: ') + 'a deposit was taken';
        }
      });
    // Keep what's typed through a redraw (bot playtest round 2: picking the date wiped the title, name and phone).
    ta.addEventListener('input', () => (d.ask = ta.value));
    name.addEventListener('input', () => (d.name = name.value));
    contact.addEventListener('input', () => (d.contact = contact.value));
    const file = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
    const cam = h('div', { class: 'camwrap' });
    const status = h('p', { class: 'small muted', 'aria-live': 'polite' });
    const find = async () => {
      d.ask = ta.value.trim();
      d.name = name.value.trim();
      d.contact = contact.value.trim();
      if (!d.ask) return toast('Type or paste what they asked for');
      const p = parseAsk(d.ask);
      d.parsed = p;
      if (!d.slow)
        Object.assign(d, {
          isbn: '',
          list: 0,
          shelf: null,
          typed: {},
          choice: null,
          price: null,
          pay: null,
          quick: null,
        });
      if (p.isbn && !window.SSBookLookup) {
        d.isbn = p.isbn;
        d.cands = null;
        await fill(d);
        return redraw();
      }
      status.textContent = 'Looking it up…';
      // Fast lookup first (app/booklookup.js, Dec 11 2026): our catalog + Google Books + Open Library at once, newest
      // first for "book 18" / "the newest one" asks. One clear answer goes straight to prices; "Not it?" opens the full
      // edition search below.
      const BL = window.SSBookLookup;
      if (BL && !d.slow) {
        const t0 = Date.now();
        const mine0 = A.demo ? {} : await storeHits(p.title || d.ask);
        const extra = Object.entries(mine0).map(([i, m]) => ({
          isbn: i,
          title: m.title,
          pub: m.pub,
          list: m.price,
          fmt: m.fmt || '',
          date: m.year ? String(m.year) : '',
        }));
        const r = await BL.find(d.ask, extra);
        d.mine = mine0;
        d.quick = r;
        d.quickMs = Date.now() - t0;
        status.textContent = '';
        if (r.items.length) {
          d.cands = null;
          d.scrollTo = 'wb-quick';
          return redraw();
        }
      }
      d.quick = null;
      if (p.isbn) {
        // A scanned or typed ISBN the lists don't know yet: go straight to the ways to get it (type the list price).
        d.isbn = p.isbn;
        d.cands = null;
        await fill(d);
        return redraw();
      }
      status.textContent = 'Looking in our store and vendor lists, then everywhere…';
      const q = [p.title, p.author].filter(Boolean).join(' ');
      const [mine, docs] = A.demo ? [{}, []] : await Promise.all([storeHits(p.title || q), olWorks(q)]);
      d.mine = mine;
      d.down = docs === null;
      d.work = null;
      d.eds = null;
      let ws = worksFrom(docs || [], p.title || q);
      if (p.author) {
        const last = p.author.split(' ').pop().toLowerCase();
        ws = ws
          .filter(w => w.author.toLowerCase().includes(last))
          .concat(ws.filter(w => !w.author.toLowerCase().includes(last)));
      }
      d.cands = ws;
      // One book clearly matches (one author among the same-titled books): open its editions straight away.
      const same = ws.filter(w => w.same);
      // (Also when one of them is plainly THE book: ten times the printings of any other same-titled one.)
      const plain = same.length > 1 && same[0].editions >= 10 * Math.max(...same.slice(1).map(w => w.editions));
      if (same.length && (plain || !ambiguous(same)) && !(p.others && p.others.length))
        await openWork(d, same[0], status);
      // Lookup down or nothing there, but our shelf or vendor lists have it: show those.
      else if (!ws.length && Object.keys(mine).length)
        d.eds = cleanEditions(
          Object.entries(mine).map(([i, m]) => ({ isbn_13: [i], title: m.title, publishers: m.pub ? [m.pub] : [] })),
          mine,
          loSet(),
        );
      redraw();
    };
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      status.textContent = 'Reading the photo…';
      try {
        const img = await shrink(f);
        const r = await readShot(img);
        const b = r.books || [];
        ta.value =
          b
            .map(
              x =>
                (x.title ? '"' + x.title + '"' : '') +
                (x.author ? ' by ' + x.author : '') +
                (x.year ? ' (' + x.year + ')' : '') +
                (x.isbn ? ' ' + x.isbn : ''),
            )
            .join('\n') || ta.value;
        status.textContent = b.length
          ? 'Read ' + b.length + ' book' + (b.length === 1 ? '' : 's') + ' from the photo. Check them, then Find it.'
          : 'Nothing readable. Type the title instead.';
      } catch (e) {
        status.textContent = "Couldn't read the photo: " + (e.message || e) + '. Type the title instead.';
      }
    });
    const scanAdd = code => {
      const i = LO.isbn13(code);
      if (i) {
        ta.value = i;
        find();
      } else toast("That barcode isn't a book's ISBN. Type the title instead.");
    };
    // Dec 10 check run: a Bluetooth or USB scanner here opened the general "Scanned" panel instead of looking the book up.
    if (A.scanner && A.scanner.listen) A.scanner.listen(ta, scanAdd);
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, '2. What did they ask for?'),
        hint(
          'Showing you a search on their phone? Press and hold the text in the screenshot, Copy, and paste it here. The app picks out the title, author and year.',
        ),
        ta,
        h(
          'div',
          { class: 'row' },
          A.sb && !A.demo && (!A.ai || A.ai.ready())
            ? h(
                'button',
                { class: 'btn quiet sm', type: 'button', onclick: () => file.click() },
                '📷 Photo of a search result',
              )
            : null,
          file,
          A.scanner ? A.scanner.camButton(scanAdd, cam, { camText: 'Scan the barcode' }) : null,
        ),
        cam,
        heardLine(d, ta, redraw),
        (() => {
          // council r94: say what this customer already has while typing, before anything is saved
          const g = h('div', { class: 'grid g2' }, name, contact);
          const hint = A.dupHint ? A.dupHint(g, () => [ta.value, name.value, contact.value]) : '';
          if (A.dupHint) ta.addEventListener('input', () => g.dispatchEvent(new Event('input')));
          return [g, hint];
        })(),
        status,
        h('button', { class: 'btn', type: 'button', onclick: find }, 'Find it'),
      ),
    );
    // 3. which book, then which edition
    if (d.quick && d.quick.items.length && !d.isbn) v.append(quickCard(d, redraw, find));
    if (d.cands && !d.isbn) v.append(pickCard(d, redraw, status));
    if (d.isbn) v.append(compareCard(d, redraw));
    [placeCard(), queueCard(), paidCard()].filter(Boolean).forEach(c => v.append(c));
    checkPaid(false);
    const dc = declinesCard();
    if (dc) v.append(dc);
    if (S().tier === 'owner') v.append(permsCard());
    // Bring the answer into view (Dec 11: on a phone it landed below the fold and looked like nothing happened).
    if (d.scrollTo) {
      const id = d.scrollTo;
      d.scrollTo = null;
      setTimeout(() => {
        const el = document.getElementById(id);
        if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }, 60);
    }
  }
  // The fast lookup's answer: the likely book big, a few others small, and "Not it?" for the full edition search.
  function quickCard(d, redraw, findAll) {
    const r = d.quick,
      BL = window.SSBookLookup;
    const box = h('div', { class: 'card grid', id: 'wb-quick' }, h('h2', null, '3. Is this the one?'));
    if (r.say)
      box.append(h('p', { class: 'wb-say', style: 'font-size:1.1rem' }, h('b', null, 'Ask them: '), '“' + r.say + '”'));
    if (r.note) box.append(hint(r.note));
    const take = x => {
      d.isbn = x.isbn;
      d.title = x.title;
      d.author = x.author || '';
      d.pub = x.pub || '';
      d.fmt = x.fmt || '';
      d.cover = x.cover || '';
      d.out = x.day || '';
      d.soon = !!x.soon;
      if (x.list) d.list = +x.list;
      const m = d.mine && d.mine[x.isbn];
      if (m && m.onhand > 0) d.shelf = m.onhand;
      d.scrollTo = 'wb-tell'; // the price and the words, not the vendor list, are what they need next
      fill(d).then(redraw);
    };
    r.items.forEach((x, n) => {
      const top = x === r.top;
      const img = x.cover
        ? h('img', { class: 'wb-cover', src: x.cover, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })
        : null;
      const mine = d.mine && d.mine[x.isbn];
      box.append(
        h(
          'div',
          { class: 'item' + (top ? ' wb-top' : ''), style: top ? '' : 'opacity:.92' },
          img,
          h(
            'div',
            null,
            h('b', null, x.title),
            x.author ? ', ' + x.author : '',
            h(
              'div',
              { class: 'small muted' },
              [
                x.pub,
                x.fmt,
                x.day ? (x.soon ? 'comes out ' : 'out ') + BL.fmt(x.day) : '',
                x.list ? 'list ' + money(x.list) : '',
                mine && mine.onhand > 0 ? '📚 ' + mine.onhand + ' on our shelf' : '',
              ]
                .filter(Boolean)
                .join(' · '),
            ),
            top && r.series ? h('span', { class: 'chip' }, x.soon ? 'Next one (preorder)' : 'Newest') : null,
          ),
          h(
            'button',
            { class: 'btn' + (top ? '' : ' quiet sm'), type: 'button', onclick: () => take(x) },
            top ? 'This one' : 'This',
          ),
        ),
      );
      if (n === 0 && r.items.length > 1) box.append(h('p', { class: 'small muted' }, 'Or one of these:'));
    });
    box.append(
      h(
        'p',
        { class: 'small' },
        h(
          'button',
          {
            class: 'linkbtn',
            type: 'button',
            onclick: () => {
              d.slow = true;
              d.quick = null;
              findAll().then(() => (d.slow = false));
            },
          },
          'Not it? Search every edition',
        ),
        d.quickMs ? h('span', { class: 'muted' }, ' · looked up in ' + (d.quickMs / 1000).toFixed(1) + ' s') : null,
      ),
    );
    return box;
  }
  async function openWork(d, w, status) {
    d.work = w;
    if (status) status.textContent = 'Finding the editions you can order…';
    const entries = await olEditions(w.keys || [w.key]),
      wt = normT(w.title);
    // Store copies and vendor-feed editions of this book that Open Library doesn't list still count.
    const have = new Set(entries.flatMap(e => [].concat(e.isbn_13 || [], e.isbn_10 || []).map(LO.isbn13)));
    Object.entries(d.mine || {}).forEach(([i, m]) => {
      if (!have.has(i) && normT(m.title).includes(wt))
        entries.push({ isbn_13: [i], title: m.title, publishers: m.pub ? [m.pub] : [] });
    });
    d.eds = cleanEditions(entries, d.mine, loSet());
    if (status) status.textContent = '';
  }
  const choose = async (d, x, redraw) => {
    d.isbn = x.isbn;
    d.title = x.title || (d.work && d.work.title) || '';
    d.author = (d.work && d.work.author) || d.author || '';
    d.pub = x.pub;
    d.fmt = x.fmt;
    d.cover = x.cover;
    if (x.list) d.list = x.list;
    await fill(d);
    redraw();
  };
  function edCard(d, x, redraw, star) {
    const img = x.cover
      ? h('img', { class: 'wb-cover', src: x.cover, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })
      : h('span', { class: 'wb-cover wb-nocover', 'aria-hidden': 'true' }, '📕');
    if (img.tagName === 'IMG') {
      img.addEventListener('error', () =>
        img.replaceWith(h('span', { class: 'wb-cover wb-nocover', 'aria-hidden': 'true' }, '📕')),
      );
    }
    const facts = [x.fmt || 'Format not listed', x.pub || 'Publisher not listed', x.year ? 'printed ' + x.year : '']
      .filter(Boolean)
      .join(' · ');
    return h(
      'button',
      {
        class: 'item wb-ed' + (star ? ' wb-star' : ''),
        type: 'button',
        onclick: () => choose(d, x, redraw),
        'aria-label': 'Pick ' + facts,
      },
      img,
      h(
        'span',
        { class: 'wb-edtext' },
        star ? h('span', { class: 'chip' }, 'Best pick') : null,
        h('b', null, (x.pub || x.title || 'Publisher not listed') + (x.sub && x.sub.length < 40 ? ' · ' + x.sub : '')),
        x.fmt || x.year
          ? h(
              'span',
              null,
              [x.fmt, x.year ? 'printed ' + x.year : '', x.pages ? x.pages + ' pages' : ''].filter(Boolean).join(' · '),
            )
          : null,
        h('span', { class: 'small' }, whyEd(x) + (x.list ? ' · list ' + money(x.list) : '')),
        h('span', { class: 'small muted' }, 'ISBN ' + x.isbn),
      ),
    );
  }
  function pickCard(d, redraw, status) {
    const p = d.parsed || {},
      ws = d.cands || [],
      same = ws.filter(w => w.same),
      others = ws.filter(w => !w.same);
    const box = h('div', { class: 'card grid' }, h('h2', null, '3. Which book?'));
    const pickWork = async w => {
      await openWork(d, w, status);
      redraw();
    };
    if (!d.work) {
      if (ambiguous(same) || (p.others && p.others.length))
        box.append(
          h(
            'p',
            { class: 'small' },
            h('b', null, 'Different books share this title. '),
            'Ask which one they mean by the author.',
          ),
        );
      if (!ws.length && !(d.eds && d.eds.top.length)) {
        box.append(
          h(
            'p',
            { class: 'small' },
            d.down
              ? downSay()
              : "The lookup didn't find that one. It may be new, spelled differently, or not listed yet.",
          ),
          A.jotAdd
            ? h(
                'button',
                {
                  class: 'btn',
                  type: 'button',
                  onclick: () => {
                    // needBy goes in its own field (round 4: "(needed by Dec 12, 2026)" in the text got cut to "Dec ·").
                    const extra = { needBy: d.needBy || '', paid: +d.paid || 0, via: 'order request' }; // round 41 (council r86): counts as an order
                    if (A.jotAdd(d.ask, d.name, d.contact, extra)) {
                      // keep a one-tap "tell the owner" after the form clears (round 8: the hint vanished on save)
                      justSaved = {
                        at: Date.now(),
                        ask: d.ask,
                        name: d.name,
                        contact: d.contact,
                        needBy: d.needBy,
                        paid: +d.paid || 0,
                      };
                      dropDraft();
                      d.paid = null;
                      d.cands = null;
                      d.ask = '';
                      d.name = '';
                      d.contact = '';
                      d.needBy = ''; // round 19 (zv109): a kept date brought a saved order "back" after a reload
                      d.need = '';
                      redraw();
                    }
                  },
                },
                'Save it as a request for ' + (d.name || 'this customer'),
              )
            : '',
          h(
            'p',
            { class: 'small muted' },
            // Round 12 (4 of 6 bots, council-backed): this said "Customer wants" while the save message says Customer
            // pickup. Both list saved requests; Customer pickup is where staff go when the customer comes back.
            'Find it again under ',
            h('a', { href: '#/pickup' }, 'Customer pickup'),
            ' (Saved requests), with the name and number, so someone can look it up and order it later.',
          ),
        );
        box.insertBefore(noPriceYet(d), box.querySelector('button.btn'));
        return box;
      }
      const wBtn = w =>
        h(
          'button',
          { class: 'item', type: 'button', onclick: () => pickWork(w) },
          h('b', null, w.title),
          h(
            'span',
            { class: 'small' },
            (w.author || 'Author not listed') + (w.collection ? ' · a collection with other books in it' : ''),
          ),
        );
      if (same.length) box.append(h('div', { class: 'list' }, same.slice(0, 4).map(wBtn)));
      if (d.eds && d.eds.top.length)
        box.append(
          h('p', { class: 'small' }, h('b', null, 'In our store or vendor lists:')),
          h(
            'div',
            { class: 'list' },
            d.eds.top.map((x, n) => edCard(d, x, redraw, n === 0)),
          ),
        );
      if (others.length)
        box.append(
          h(
            'details',
            null,
            h(
              'summary',
              { class: 'small' },
              (same.length ? 'Not it? ' : '') +
                others.length +
                ' other book' +
                (others.length === 1 ? '' : 's') +
                ' with similar words',
            ),
            h('div', { class: 'list' }, others.slice(0, 8).map(wBtn)),
          ),
        );
      return box;
    }
    const w = d.work,
      e = d.eds || { top: [], more: [], hidden: {}, hiddenN: 0 };
    box.append(
      h('p', null, h('b', null, w.title), ', ' + (w.author || 'author not listed')),
      hint(
        'Same book, different printings. The top one is the easiest to get: on our shelf, in stock at our vendors, or from a publisher we have an account with. Ask if they want a paperback or a hardcover.',
      ),
    );
    if (!e.top.length)
      box.append(
        h(
          'p',
          { class: 'small' },
          "No edition you can order new turned up. Look at all of them below, or type the ISBN from the customer's phone.",
        ),
      );
    box.append(
      h(
        'div',
        { class: 'list' },
        e.top.map((x, n) => edCard(d, x, redraw, n === 0)),
      ),
    );
    if (e.more.length)
      box.append(
        h(
          'details',
          null,
          h(
            'summary',
            { class: 'small' },
            e.more.length + ' more printing' + (e.more.length === 1 ? '' : 's') + ' you could order',
          ),
          h(
            'div',
            { class: 'list' },
            e.more.slice(0, 40).map(x => edCard(d, x, redraw, false)),
          ),
        ),
      );
    if (e.hiddenN)
      box.append(
        h(
          'p',
          { class: 'small muted' },
          'Left out ' +
            e.hiddenN +
            " you can't order new: " +
            [
              e.hidden.old ? e.hidden.old + ' printed more than 30 years ago' : '',
              e.hidden.pod ? e.hidden.pod + ' print-on-demand reprints' : '',
              e.hidden.noIsbn ? e.hidden.noIsbn + ' with no ISBN (old printings)' : '',
              e.hidden.lang ? e.hidden.lang + ' not in English' : '',
              e.hidden.notPrint ? e.hidden.notPrint + ' ebooks or audio' : '',
            ]
              .filter(Boolean)
              .join(', ') +
            '.',
        ),
      );
    box.append(
      h(
        'button',
        {
          class: 'linkbtn small',
          type: 'button',
          onclick: () => {
            d.work = null;
            d.eds = null;
            redraw();
          },
        },
        '← A different book',
      ),
    );
    return box;
  }
  // A person ordering inside their limits places it here (they may not see the full list screen).
  function placeCard() {
    const mine = here().filter(x => x.status === 'buying' && (x.selfBy === A.me() || isMgr()));
    if (!mine.length) return null;
    const box = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Place your order' + (mine.length > 1 ? 's' : '')),
      hint(
        "Use the store's own login for that vendor (the owner shares it; the app never keeps passwords). Order exactly this edition, new unless it says used, shipped to the store.",
      ),
    );
    mine.forEach(x => {
      const p = x.pick || {},
        m = ((S().listorders || {})[S().site] || {}).lists || [],
        list = m.find(y => y.id === x.list),
        line = list && list.lines[0];
      const ch = line ? line.ch : baseCh(p.id),
        c = LO.chan(loSet(), ch);
      const ref = h('input', {
        type: 'text',
        maxlength: '40',
        placeholder: 'Order number',
        'aria-label': 'Order number',
      });
      const look = /^amazon/.test(p.id)
        ? 'https://www.amazon.com/dp/' + (LO.isbn10(x.isbn) || x.isbn)
        : c.site
          ? c.site(x.isbn)
          : '';
      box.append(
        h(
          'div',
          { class: 'item' },
          h('b', null, x.title + ' · ' + x.isbn),
          h(
            'span',
            { class: 'small' },
            'From ' +
              p.t +
              (p.cost != null ? ' · about ' + money(p.cost) : '') +
              (p.used ? ' · USED, ' + (p.cond || 'any condition') : ' · new copy') +
              (x.name ? ' · for ' + x.name : ''),
          ),
          h(
            'div',
            { class: 'row' },
            look
              ? h(
                  'a',
                  { class: 'btn quiet sm', href: look, target: '_blank', rel: 'noopener' },
                  'Open ' + (p.t || 'the vendor').replace(/ \(.*\)$/, '') + ' ↗',
                )
              : null,
            p.id === 'direct' && p.email
              ? h('a', { class: 'btn quiet sm', href: mailto(x) }, 'Email the publisher')
              : null,
            ref,
            h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: () => {
                  if (list && line && LO.ui && LO.ui.placeBatch)
                    LO.ui.placeBatch(
                      ch,
                      [{ kind: 'list', x: list, l: line, isbn: x.isbn, title: x.title, qty: 1 }],
                      ref.value.trim(),
                    );
                  x.status = 'special';
                  x.ref = ref.value.trim();
                  x.placedBy = A.me();
                  A.save();
                  A.route();
                },
              },
              'I placed it',
            ),
          ),
        ),
      );
    });
    return box;
  }
  // Owner: who may order on their own, and the limits.
  function permsCard() {
    const box = h(
      'details',
      { class: 'card soft' },
      h('summary', null, 'Who can order on their own (' + buyers().filter(b => b.on).length + ')'),
      hint(
        'Give a trusted person a limit. Inside it they order themselves; anything over it comes to you with the reason. Use their name exactly as it shows when they sign in.',
      ),
    );
    // Paid by pay link -> on the order list by itself (on unless the owner turns it off).
    const auto = h('input', { type: 'checkbox', checked: autoOn() });
    auto.addEventListener('change', () => {
      const s = S();
      s.listorders = s.listorders || {};
      const m = (s.listorders[s.site] = s.listorders[s.site] || { lists: [], set: { target: 0.5, channels: {} } });
      m.set = m.set || { target: 0.5, channels: {} };
      m.set.autoPaid = auto.checked;
      A.save();
    });
    box.append(
      h(
        'label',
        { class: 'checkrow' },
        auto,
        'When a customer pays a pay link, put the book on the order list by itself (no OK needed: they already paid)',
      ),
    );
    const vend = ['prh', 'faire', 'amazon', 'direct', 'ebay', 'abebooks', 'thriftbooks', 'biblio', 'alibris'];
    buyers().forEach(b => {
      const num = (k, lbl) => {
        const i = h('input', {
          type: 'number',
          min: '0',
          step: '1',
          value: b[k] || '',
          placeholder: 'no limit',
          style: 'max-width:7rem',
          'aria-label': lbl,
        });
        i.addEventListener('change', () => {
          b[k] = +i.value || 0;
          A.save();
        });
        return h('label', { class: 'f small' }, lbl, i);
      };
      const on = h('input', { type: 'checkbox', checked: !!b.on });
      on.addEventListener('change', () => {
        b.on = on.checked;
        A.save();
        A.route();
      });
      const used = h('input', { type: 'checkbox', checked: !!b.used });
      used.addEventListener('change', () => {
        b.used = used.checked;
        A.save();
      });
      const vs = h(
        'div',
        { class: 'row small' },
        vend.map(k => {
          const cbx = h('input', { type: 'checkbox', checked: (b.vendors || []).includes(k) });
          cbx.addEventListener('change', () => {
            b.vendors = vend.filter(z => (z === k ? cbx.checked : (b.vendors || []).includes(z)));
            A.save();
          });
          return h('label', { class: 'checkrow' }, cbx, LO.chan(loSet(), k).t.replace(/ \(.*\)$/, ''));
        }),
      );
      box.append(
        h(
          'div',
          { class: 'item' },
          h('label', { class: 'checkrow' }, on, h('b', null, b.who), ' may order'),
          h('div', { class: 'row' }, num('maxOrder', 'Max per order ($)'), num('maxDay', 'Max per day ($)')),
          h('p', { class: 'small muted' }, 'Vendors (none ticked = any open one):'),
          vs,
          h('label', { class: 'checkrow small' }, used, 'May buy used copies when the customer says used is fine'),
          h(
            'button',
            {
              class: 'linkbtn small',
              type: 'button',
              onclick: () => {
                buyers().splice(buyers().indexOf(b), 1);
                A.save();
                A.route();
              },
            },
            'Remove',
          ),
        ),
      );
    });
    const seen = [
      ...new Set(
        here()
          .map(x => x.by)
          .filter(Boolean),
      ),
    ].filter(n => !permOf(n));
    const who = h('input', {
      type: 'text',
      maxlength: '80',
      list: 'wbWho',
      placeholder: 'Name as they sign in',
      'aria-label': 'Person',
    });
    box.append(
      h(
        'datalist',
        { id: 'wbWho' },
        seen.map(n => h('option', { value: n })),
      ),
      h(
        'div',
        { class: 'row' },
        who,
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              const n = who.value.trim();
              if (!n) return;
              if (permOf(n)) return toast('Already on the list');
              buyers().push({ who: n, on: true, maxOrder: 40, maxDay: 100, vendors: ['amazon'], used: false });
              A.save();
              A.route();
            },
          },
          'Add a person',
        ),
      ),
      h(
        'p',
        { class: 'small muted' },
        'New people start at $40 per order, $100 a day, Amazon only, new copies only. Change any of it.',
      ),
    );
    return box;
  }
  async function fill(d) {
    if (A.scanner && !A.demo) {
      try {
        const r = await A.scanner.lookup(d.isbn);
        if (r) {
          d.title = d.title || r.title || '';
          d.author = d.author || r.author || '';
          if (r.price && !d.list) d.list = +r.price;
          d.shelf = r.onhand == null ? null : +r.onhand;
        }
      } catch (e) {}
    }
    if (!d.title && d.parsed) d.title = d.parsed.title;
  }
  // Which how-to opens the account for a publisher's books (guides-data.js); a wholesaler for the rest.
  const ACCOUNT_GUIDE = {
    prh: 'prh',
    viz: 'ss',
    ss: 'ss',
    yen: 'hachette',
    hachette: 'hachette',
    scholastic: 'scholastic',
    harper: 'harper',
    macmillan: 'macmillan',
  };
  function compareCard(d, redraw) {
    const set = loSet(),
      opts = options({
        isbn: d.isbn,
        title: d.title,
        pub: d.pub,
        list: d.list,
        today: today(),
        needBy: d.needBy,
        set,
        typed: d.typed,
        usedOk: !!d.usedOk,
      }),
      r = rank(opts);
    const card = h(
      'div',
      { class: 'card' },
      h('h2', null, '3. Ways to get it new'),
      h(
        'p',
        null,
        h('b', null, d.title || d.isbn),
        d.author ? ', ' + d.author : '',
        d.pub ? ' · ' + d.pub : '',
        d.fmt ? ' · ' + d.fmt : '',
        ' · ',
        d.isbn,
      ),
    );
    if (d.shelf > 0)
      card.append(
        h(
          'p',
          { class: 'small' },
          h('b', null, '📚 We have ' + d.shelf + ' on the shelf. '),
          'Pull it for them: nothing to order.',
        ),
      );
    const listIn = h('input', {
      type: 'number',
      step: '0.01',
      min: '0',
      value: d.list ? (+d.list).toFixed(2) : '',
      style: 'max-width:8rem',
      'aria-label': 'List price',
    });
    listIn.addEventListener('change', () => {
      d.list = +listIn.value || 0;
      redraw();
    });
    card.append(h('label', { class: 'f' }, "List price ($, printed on the book or the publisher's page)", listIn));
    if (!d.list)
      card.append(hint(isMgr() ? 'Type the list price to see margins.' : 'Type the list price to see what to charge.'));
    const used = h('input', { type: 'checkbox', checked: !!d.usedOk });
    used.addEventListener('change', () => {
      d.usedOk = used.checked;
      redraw();
    });
    card.append(
      h(
        'label',
        { class: 'checkrow' },
        used,
        'The customer is OK with a used copy (ask first: customer orders are new unless they say so)',
      ),
    );
    if (!d.usedOk && !opts.some(o => o.open && !o.used && (o.cost != null || o.typeIt || o.quote)))
      card.append(
        hint(
          'No new copy anywhere? It may be out of print. Ask if used is OK, then tick the box for the used sellers.',
        ),
      );
    const askAcct = LO.ui && LO.ui.askAccounts ? LO.ui.askAccounts(redraw) : null;
    if (askAcct) card.append(askAcct);
    const tbl = h('div', { class: 'list' });
    opts
      .slice()
      .sort((a, b) => b.open - a.open)
      .forEach(o => {
        const tags = [
          r.pick === o ? 'Recommended' : '',
          r.fastest === o ? 'Fastest' : '',
          r.best === o ? (isMgr() ? 'Best margin' : 'Best for the store') : '',
        ].filter(Boolean);
        const fit = { ok: 'in time', tight: 'just in time', late: 'too late' }[o.fit] || '';
        const row = h(
          'div',
          { class: 'item' + (o.open ? '' : ' muted') },
          h(
            'div',
            null,
            h('b', null, o.t),
            ' ',
            tags.map(t => h('span', { class: 'chip' }, t)),
          ),
          h(
            'span',
            { class: 'small' },
            o.open
              ? [
                  'Arrives about ' + A.fmtDate(o.at) + (fit ? ' (' + fit + ')' : ''),
                  o.cost != null ? 'our cost ' + money(o.cost) + ' (' + o.src + ')' : 'cost: type it',
                  isMgr()
                    ? 'margin ' +
                      pct(o.margin) +
                      (o.ok === false && o.need ? ', charge ' + money(o.need) + ' for ' + pct(set.target || 0.5) : '')
                    : o.ok === false && o.need
                      ? 'charge ' + money(o.need)
                      : '',
                  o.min ? 'order minimum $' + o.min : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : o.wait
                ? o.why.replace(/^n/, 'N') + '. Give a date once that order is placed.'
                : 'Not open: ' + o.why,
          ),
        );
        if (o.open && (o.typeIt || o.quote || o.src === 'typed')) {
          const k = o.id,
            i = h('input', {
              type: 'number',
              step: '0.01',
              min: '0',
              value: d.typed[k] != null ? d.typed[k] : '',
              placeholder: o.quote ? 'their price' : 'price you see',
              style: 'max-width:8rem',
              'aria-label': o.t + ' price',
            });
          i.addEventListener('change', () => {
            if (i.value === '') delete d.typed[k];
            else d.typed[k] = +i.value;
            redraw();
          });
          row.append(h('label', { class: 'f small' }, o.quote ? 'Quoted cost' : 'Price on the site', i));
        }
        if (o.used && o.open) {
          const k = o.id + 'Cond',
            sel = h(
              'select',
              { 'aria-label': o.t + ' condition' },
              h('option', { value: '' }, 'Condition?'),
              CONDS.map(c => h('option', { value: c, selected: d.typed[k] === c }, c)),
            );
          sel.addEventListener('change', () => {
            d.typed[k] = sel.value;
            redraw();
          });
          row.append(h('label', { class: 'f small' }, 'Condition', sel));
        }
        const look =
          o.site && /^https:/.test(o.site) && !o.press
            ? o.site
            : o.id === 'faire'
              ? LO.CHANNELS.faire.site(d.isbn)
              : /^amazon/.test(o.id)
                ? LO.CHANNELS.amazon.site(d.isbn)
                : o.press
                  ? o.site
                  : '';
        if (look && o.open)
          row.append(
            h(
              'a',
              { class: 'linkbtn small', href: look, target: '_blank', rel: 'noopener' },
              o.press ? 'Their retailer page ↗' : 'Look ↗',
            ),
          );
        if (o.note && !o.wait && (o.open || !LO.ownAccounts(set)))
          row.append(h('span', { class: 'small muted' }, o.note));
        tbl.append(row);
      });
    card.append(tbl);
    // A new store with no supplier account sees Amazon on top, and nothing said there is a better way.
    const G = (window.SSGuideData || {}).guides || {},
      acct = ACCOUNT_GUIDE[LO.groupOf(d.isbn, d.pub).g] || 'bookazine';
    if (
      isMgr() &&
      window.STUBE &&
      window.STUBE.other &&
      G[acct] &&
      !askAcct &&
      !(set.have || []).length &&
      !Object.values(set.channels || {}).some(c => c && c.open)
    )
      card.append(
        h(
          'p',
          { class: 'small' },
          'No account with a publisher or wholesaler yet? With one, a book usually costs you less than on Amazon. ',
          h('a', { href: '#/guide/' + acct }, 'Open an account: ' + G[acct].name + ' ›'),
          ' · ',
          h('a', { href: '#/vendorbasics' }, 'How vendor accounts work ›'),
        ),
      );
    if (r.noneInTime && d.needBy)
      card.append(
        h(
          'p',
          { class: 'small' },
          h('b', null, 'Nothing gets here by ' + A.fmtDate(d.needBy) + '. '),
          'Tell them now, give the soonest date, and let them choose.',
        ),
      );
    if (r.noneOk && opts.some(o => o.margin != null && (o.open || !LO.ownAccounts(set))))
      card.append(
        h(
          'p',
          { class: 'small' },
          ...(isMgr()
            ? [
                h('b', null, 'No source reaches the ' + pct(set.target || 0.5) + ' margin. '),
                'Options: charge the price shown, add a special-order fee, combine it with other books from the same publisher to reach a better discount, or let the owner take a thinner margin this time.',
              ]
            : [h('b', null, 'Every way costs the store a lot. '), 'Say the price shown. Not sure? Ask the owner.']),
        ),
      );
    const choice = (d.choice && opts.find(o => o.id === d.choice)) || r.pick;
    if (choice) {
      const price = +d.price || +d.list || 0;
      const pickSel = h(
        'select',
        { 'aria-label': 'Offer' },
        opts.filter(o => o.open).map(o => h('option', { value: o.id, selected: o === choice }, o.t)),
      );
      pickSel.addEventListener('change', () => {
        d.choice = pickSel.value;
        redraw();
      });
      const priceIn = h('input', {
        type: 'number',
        step: '0.01',
        min: '0',
        value: d.price || '',
        placeholder: d.list ? (+d.list).toFixed(2) : 'price',
        style: 'max-width:8rem',
        'aria-label': 'Price to the customer',
      });
      priceIn.addEventListener('change', () => {
        d.price = +priceIn.value || null;
        redraw();
      });
      card.append(
        h(
          'div',
          { class: 'card soft', id: 'wb-tell' },
          h('h3', null, '4. Tell them'),
          h(
            'div',
            { class: 'row' },
            h('label', { class: 'f' }, 'Offer', pickSel),
            h('label', { class: 'f' }, 'Their price ($)', priceIn),
          ),
          price
            ? h('p', { style: 'font-size:1.15rem' }, '“' + quoteText(choice, price, A.fmtDate) + '”')
            : hint('Add the list price to get the words to say.'),
          // the link is a Shopify checkout, so a store on another register isn't offered one
          price && (A.demo || !A.usesShopify || A.usesShopify() || d.pay) ? payBox(d, choice, price, redraw) : null,
          price && A.depositFor && !(d.pay && d.pay.url) ? depositBox(d, price, choice) : null,
          r.fastest && r.fastest !== choice
            ? h(
                'p',
                { class: 'small' },
                'Faster: ' +
                  r.fastest.t +
                  ', about ' +
                  A.fmtDate(r.fastest.at) +
                  (r.fastest.margin != null && isMgr() ? ' (margin ' + pct(r.fastest.margin) + ')' : '') +
                  '. Offer both if speed matters to them.',
              )
            : null,
        ),
      );
      const yes = () => save(d, choice, opts, 'request');
      const perm = !isMgr() ? permOf(A.me()) : null,
        cb = perm ? canBuy(perm, choice, price, spentToday(A.me())) : null;
      if (perm)
        card.append(
          cb.ok
            ? h('p', { class: 'small' }, h('b', null, 'You can order this yourself. '), "It's inside your limits.")
            : h(
                'div',
                { class: 'small' },
                h('p', null, h('b', null, 'This one goes to the owner: ')),
                h(
                  'ul',
                  null,
                  cb.why.map(t => h('li', null, t)),
                ),
              ),
        );
      const why = h(
        'div',
        { class: 'seg', role: 'group', 'aria-label': 'Why they said no' },
        Object.entries(REASONS).map(([k, t]) =>
          h(
            'button',
            {
              type: 'button',
              onclick: () => {
                d.why = k;
                save(d, choice, opts, 'declined');
              },
            },
            t,
          ),
        ),
      );
      card.append(
        h(
          'div',
          { class: 'row' },
          cb && cb.ok
            ? h(
                'button',
                { class: 'btn', type: 'button', onclick: () => save(d, choice, opts, 'self') },
                "They want it: I'll order it",
              )
            : null,
          h(
            'button',
            { class: 'btn' + (cb && cb.ok ? ' quiet' : ''), type: 'button', onclick: yes },
            isMgr() ? 'They want it: save and order' : 'They want it: ask the owner',
          ),
          h(
            'button',
            {
              class: 'btn ghost',
              type: 'button',
              onclick: () => {
                d.no = !d.no;
                redraw();
              },
            },
            'They said no',
          ),
        ),
      );
      if (d.no)
        card.append(
          h(
            'div',
            null,
            h('p', { class: 'small' }, 'Why? One tap. Declines are counted so the store learns what loses sales.'),
            why,
          ),
        );
    }
    return card;
  }
  // Pay link (Dec 11 2026, Christian: "order it for him with a payment receipt he needs to fill"): a Shopify checkout
  // link for this one book at the quoted price, picked up at the store, made in one tap and sent by text or email.
  // The customer pays on their phone; Shopify adds the tax. Shopify not connected (or not allowed yet): the same thing by
  // hand in Shopify, step by step.
  function payBox(d, o, price, redraw) {
    const p = d.pay || null;
    const when = o && o.at ? A.fmtDate(o.at) : '';
    const msg = url =>
      'Hi' +
      (d.name ? ' ' + String(d.name).split(' ')[0] : '') +
      '! ' +
      (d.title || 'Your book') +
      ' is ' +
      money(price) +
      ' + tax' +
      (when ? ', here about ' + when : '') +
      '. ' +
      (url ? "Pay here and we'll order it: " + url : 'Want me to order it?') +
      ' (' +
      A.site().name +
      ')';
    const box = h('div', { class: 'card soft', role: 'group', 'aria-label': 'Pay link' });
    box.append(h('h3', null, '💳 Pay link (optional)'));
    if (!p) {
      box.append(
        hint(
          "For a customer who isn't at the counter: they pay on their phone, then you order. At the counter, ring it up instead.",
        ),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: async e => {
              e.target.disabled = true;
              d.pay = await makePayLink(d, price, when);
              redraw();
            },
          },
          'Make a pay link for ' + money(price) + ' + tax',
        ),
      );
      return box;
    }
    if (p.url) {
      const text = msg(p.url);
      const phone = String(d.contact || '').replace(/[^0-9+]/g, '');
      const email = /@/.test(d.contact || '') ? d.contact.trim() : '';
      box.append(
        h(
          'p',
          { class: 'small' },
          h('b', null, p.demo ? 'Sample link (demo): ' : 'Ready' + (p.name ? ' (Shopify ' + p.name + ')' : '') + ': '),
          h('a', { href: p.url, target: '_blank', rel: 'noopener' }, p.url),
        ),
        h('p', { class: 'small muted' }, '“' + text + '”'),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => {
                (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
                  .then(() => toast('Copied. Paste it in a text or message.'))
                  .catch(() => toast('Press and hold the words above to copy them.'));
              },
            },
            'Copy message',
          ),
          phone.length >= 10
            ? h('a', { class: 'btn quiet', href: 'sms:' + phone + '?&body=' + encodeURIComponent(text) }, 'Text it')
            : null,
          email
            ? h(
                'a',
                {
                  class: 'btn quiet',
                  href:
                    'mailto:' +
                    email +
                    '?subject=' +
                    encodeURIComponent('Your book: ' + (d.title || '')) +
                    '&body=' +
                    encodeURIComponent(text),
                },
                'Email it',
              )
            : null,
        ),
        hint(
          'Now tap "They want it" below so the request is saved. Once they pay, it goes on the order list by itself.',
        ),
      );
      return box;
    }
    // No link: say why, and the steps to make it in Shopify by hand (about a minute).
    box.append(
      h('p', { class: 'small' }, h('b', null, 'No link from here: '), p.why || "Shopify isn't connected."),
      h(
        'ol',
        { class: 'small' },
        h('li', null, 'Shopify admin > Orders > Drafts > Create order.'),
        h(
          'li',
          null,
          'Custom item: "' + (d.title || 'the book') + '", price ' + (+price).toFixed(2) + ', taxable. Add item.',
        ),
        h('li', null, 'Save. Then Share > Copy link.'),
        h('li', null, 'Paste it in a text to them with the price and the date.'),
      ),
      h('p', { class: 'small muted' }, '“' + msg('') + '”'),
    );
    return box;
  }
  async function makePayLink(d, price, when) {
    if (A.demo)
      return {
        url: 'https://shop.example/invoices/demo-' + String(d.isbn || '').slice(-6),
        name: '#D-demo',
        demo: true,
      };
    if (!A.sb) return { why: 'Not signed in to the store.' };
    try {
      const { data, error } = await A.sb.functions.invoke('shopify-sync', {
        body: {
          action: 'paylink',
          title: d.title || d.isbn,
          author: d.author || '',
          isbn: d.isbn || '',
          price,
          note:
            'Special order' +
            (d.name ? ' for ' + d.name : '') +
            (d.contact ? ' (' + d.contact + ')' : '') +
            (when ? ', due about ' + when : ''),
        },
      });
      if (data && data.url) return { url: data.url, name: data.name, id: data.id || '' };
      const code = (data && data.error) || (error && error.context && error.context.status) || '';
      return {
        why:
          code === 'scope'
            ? 'Shopify needs one more permission for pay links. The owner taps Connect again once in Stock > Shopify.'
            : code === 'not-connected'
              ? "Shopify isn't connected to the app yet."
              : (data && data.hint) || "Shopify didn't answer.",
      };
    } catch (e) {
      return { why: "Shopify didn't answer (" + (e.message || e) + ').' };
    }
  }
  // The deposit, by the store's rule (people.js depositFor): what to take, and a box for what was taken. Ringing it up
  // happens on the register like any sale; this only records it on the order.
  // Lookup down (bot playtest round 2, Dec 10: all four bots stopped here): no price yet, so say the store's deposit
  // rule, what to tell the customer, and let them write down any money taken now.
  function noPriceYet(d) {
    const rule = A.depositRule ? A.depositRule() : null;
    const soon = d.needBy && new Date(d.needBy + 'T23:59') - Date.now() < 4 * 864e5;
    const got = h('input', {
      type: 'number',
      min: '0',
      step: '0.01',
      inputmode: 'decimal',
      value: d.paid ? String(d.paid) : '',
      placeholder: '0',
      'aria-label': 'Deposit taken now, in dollars',
      oninput: e => {
        d.paid = Math.max(0, +e.target.value || 0);
        keepDraft(); // round 24 (zv129): money typed here survives ← Home and a reload
      },
    });
    return h(
      'div',
      { class: 'card soft', role: 'note' },
      h(
        'p',
        null,
        h('b', null, 'What to tell them: '),
        '"We\'ll look it up and call or text you ' +
          (soon ? 'today' : 'within a day') +
          ' with the price' +
          (d.needBy ? ' and whether it can be here by ' + A.fmtDate(d.needBy) : '') +
          '."',
      ),
      h(
        'p',
        null,
        h('b', null, '💵 Deposit: '),
        'No price yet. ' +
          (rule && rule.pct
            ? "When the price is known, the store's rule is " +
              Math.round(rule.pct * 100) +
              '% of it up front (at least $5' +
              (rule.under ? '; none under $' + rule.under : '') +
              '). '
            : '') +
          'Taking $5 now holds the order. Ring it up on the register as a deposit (see ',
        h('a', { href: '#/ringup/deposit' }, 'Take a deposit'),
        '), then write the amount here. Not paying now is fine too.',
      ),
      h('label', { class: 'f' }, 'Deposit taken now ($, leave blank if none)', got),
      soon
        ? h(
            'p',
            { class: 'small' },
            h('b', null, 'Soon: '),
            'needed in the next few days: after you save, tap Tell the owner now.',
          )
        : null,
    );
  }
  function depositBox(d, price, o) {
    const dep = A.depositFor(price, !!(o && o.noReturn));
    const got = h('input', {
      type: 'number',
      min: '0',
      step: '0.01',
      inputmode: 'decimal',
      // Round 22-23 (zv120, council r34/r38): never pre-fill money that wasn't taken. The suggestion is a placeholder.
      value: d.paid ? String(d.paid) : '',
      placeholder: dep.amount ? 'suggested ' + String(dep.amount) : '0',
      'aria-label': 'Deposit taken, in dollars',
      oninput: e => {
        d.paid = Math.max(0, +e.target.value || 0);
      },
    });
    return h(
      'div',
      { class: 'card ' + (dep.amount ? 'warn' : 'soft'), role: 'note' },
      h('p', null, h('b', null, '💵 Deposit: '), dep.text),
      dep.amount
        ? h(
            'p',
            { class: 'small' },
            'Ring it up on the register as a deposit (',
            h('a', { href: '#/ringup/deposit' }, 'deposit steps'),
            '), then write what they paid here.' + (A.afterCountOut ? A.afterCountOut() : ''),
          )
        : null,
      h('label', { class: 'f' }, 'Deposit taken ($)', got),
    );
  }
  // council r50 (zv137): the confirmation repeats what was saved, so nobody wonders whether the phone or deposit stuck
  const savedSay = x =>
    ' Saved for ' +
    (x.name || 'no name') +
    ' · Phone: ' +
    (x.contact || 'none given') +
    ' · Deposit: ' +
    (+x.paid > 0 ? money(+x.paid) + ' taken' : 'none') +
    '.';
  function save(d, o, opts, status) {
    // Dec 23 2026 counter lesson: a book was OK'd to order with no name on it, and an earlier one arrived rung up under a
    // nickname, so nobody knew who it was for. An order needs a name; a decline doesn't.
    if (status !== 'declined' && !String(d.name || '').trim())
      return toast("Add their name first (back on step 1), so we know who it's for when it comes in.");
    const price = +d.price || +d.list || 0;
    // Round 3 (nina 065): a blank price went to the owner as $0.00. Ask for it; "not set" can still go, and says so.
    if (status !== 'declined' && !(price > 0) && !(d.noPrice && status === 'request')) {
      const box = document.querySelector('#wb-tell [aria-label="Price to the customer"]');
      if (box) box.focus();
      const ask = 'No price yet. Type their price under "Tell them".';
      if (status !== 'request') return toast(ask);
      return A.undoToast(
        ask,
        () => {
          d.noPrice = true;
          save(d, o, opts, status);
        },
        12000,
        isMgr() ? 'Save it, price not set' : 'Ask the owner for the price',
      );
    }
    // Round 23 (zv125, council r38): a deposit needs someone to give it back to.
    const okC = c => /@/.test(c) || String(c || '').replace(/\D/g, '').length >= 7;
    if (status !== 'declined' && +d.paid > 0 && !d.noContact && !(String(d.name || '').trim() && okC(d.contact))) {
      const msg =
        "A deposit needs the customer's name and a phone (or email), so it can be found and given back. Add them at the top, then save.";
      if (String(d.name || '').trim() && !String(d.contact || '').trim())
        return A.undoToast(
          msg,
          () => {
            d.noContact = true;
            save(d, o, opts, status);
          },
          12000,
          "They won't give a phone: save with the name",
        );
      return toast(msg);
    }
    const x = {
      id: uid(),
      site: S().site,
      at: new Date().toISOString(),
      by: A.me(),
      via: 'order request',
      text: d.ask || d.title,
      name: d.name,
      contact: d.contact,
      status,
      title: d.title,
      author: d.author,
      isbn: d.isbn,
      pub: d.pub,
      list: +d.list || 0,
      price,
      needBy: d.needBy || '',
      paid: status === 'declined' ? 0 : +d.paid || 0,
      ...(d.noContact ? { noContact: true } : {}),
      why: status === 'declined' ? d.why || 'other' : '',
      pay:
        d.pay && d.pay.url ? { url: d.pay.url, name: d.pay.name || '', id: d.pay.id || '', demo: !!d.pay.demo } : null,
      pick: o
        ? {
            id: o.id,
            t: o.t,
            min: +o.min || 0,
            cost: o.cost,
            margin: o.margin,
            at: o.at,
            email: o.email || '',
            used: !!o.used,
            cond: o.cond || '',
          }
        : null,
      seen: opts.filter(y => y.open).map(y => ({ id: y.id, t: y.t, cost: y.cost, at: y.at })),
    };
    if (status === 'self') {
      x.status = 'request';
      x.selfBy = A.me();
      W().unshift(x);
      draft = null;
      dropDraft();
      approve(x, true);
      return;
    }
    if (x.title && x.text && x.text !== x.title) {
      const ws = S().wants;
      ws.heard = learnHeard(ws.heard || [], x.text, x.title, x.isbn);
    }
    W().unshift(x);
    A.timing && A.timing.unit(1);
    A.save();
    draft = null;
    dropDraft();
    // The owner said yes at the counter: nobody else's OK to wait for. A pay link still waits for the payment.
    if (status === 'request' && isMgr() && x.price > 0 && !x.pay && !(o && o.id === 'direct' && o.email))
      return approve(x, false, false, savedSay(x));
    toast(
      status === 'declined'
        ? 'Saved as declined: ' + REASONS[x.why]
        : isMgr()
          ? (x.pay
              ? 'Saved. It goes on the order list when they pay, or when you tap OK below.'
              : 'Saved. Tap OK below to put it on the order list.') + savedSay(x)
          : 'Sent to the owner for an OK.' + savedSay(x),
      { mood: status === 'declined' ? 'worried' : 'happy' },
    );
    A.route();
  }
  // ---------- owner / manager: requests waiting ----------
  function queueCard() {
    const open = here().filter(x => x.status === 'request');
    if (!open.length) return null;
    const box = h('div', { class: 'card' }, h('h2', null, 'Waiting for an OK (' + open.length + ')'));
    open.forEach(x => {
      const p = x.pick || {};
      const row = h(
        'div',
        { class: 'item' },
        h('b', null, (x.title || x.text) + (x.qty > 1 ? ' × ' + x.qty : '')),
        h(
          'span',
          { class: 'small' },
          [
            x.name ? 'for ' + x.name : '',
            // round 26 (zv137, council r50): the phone and the deposit are on the line, so a later look shows they saved
            'Phone: ' + (x.contact || 'none given'),
            'Deposit: ' + (+x.paid > 0 ? money(+x.paid) + ' taken' : 'none'),
            x.needBy ? 'needed by ' + A.fmtDate(x.needBy) : 'no rush',
            p.t ? 'from ' + p.t : '',
            p.cost != null ? 'cost ' + money(p.cost) : '',
            x.price > 0 ? 'price ' + money(x.price) : 'price not set',
            p.margin != null ? 'margin ' + pct(p.margin) : '',
            p.at ? 'arrives about ' + A.fmtDate(p.at) : '',
            'asked by ' + (x.by || '?'),
          ]
            .filter(Boolean)
            .join(' · '),
        ),
      );
      if (x.payCheck)
        row.append(
          h(
            'p',
            { class: 'msg warn small paycheck', role: 'alert' },
            h('b', null, 'Check the amount. '),
            'Their pay link shows paid in Shopify' +
              (x.payOrder ? ' (order ' + x.payOrder + ')' : '') +
              (x.payCheck.amt != null
                ? ', but only ' + money(x.payCheck.amt) + ' of ' + money(x.price || 0) + '.'
                : ', but not how much was paid. Look at the order in Shopify.') +
              ' It was not ordered by itself.',
          ),
        );
      if (x.pay && x.pay.url && !x.payCheck)
        row.append(
          h(
            'div',
            { class: 'row small' },
            h(
              'span',
              null,
              '💳 Pay link sent' +
                (x.pay.name ? ' (' + x.pay.name + ')' : '') +
                ': not paid yet. ' +
                (autoOn() ? 'It goes on the order list by itself once they pay.' : ''),
            ),
            h('button', { class: 'btn quiet sm', type: 'button', onclick: () => checkPaid(true) }, 'Check now'),
          ),
        );
      // nina 110: the owner could OK a book with no price and had nowhere to type one
      const ask =
        isMgr() && !(x.price > 0)
          ? h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal', style: 'max-width:8rem' })
          : null;
      if (ask) row.append(h('label', { class: 'f' }, 'Their price for each ($)', ask));
      const okIt = () => {
        if (ask) {
          const n = Math.round(+ask.value * 100) / 100;
          if (!(n > 0)) {
            ask.focus();
            return toast('Type the price first. They were not told one yet.');
          }
          x.price = n;
          if (p.cost != null) p.margin = (n - p.cost) / n;
        }
        approve(x);
      };
      if (isMgr())
        row.append(
          h(
            'div',
            { class: 'row' },
            h('button', { class: 'btn sm', type: 'button', onclick: okIt }, 'OK, put it on the order list'),
            p.id === 'direct' && p.email
              ? h('a', { class: 'btn quiet sm', href: mailto(x) }, 'Email the publisher')
              : null,
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => {
                  A.closeWant(x, 'declined', 'they changed their mind');
                  if (x.owe)
                    toast('Give back ' + A.money(x.owe.amt) + '. It stays on Where is it until you tap Refund given.');
                  x.why = x.why || 'other';
                  x.doneBy = A.me();
                  x.doneAt = today();
                  A.save();
                  A.route();
                },
              },
              'Customer changed their mind',
            ),
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => {
                  A.closeWant(x, 'skip', 'we did not order it');
                  if (x.owe)
                    toast('Give back ' + A.money(x.owe.amt) + '. It stays on Where is it until you tap Refund given.');
                  x.doneBy = A.me();
                  x.doneAt = today();
                  A.save();
                  A.route();
                },
              },
              "Don't order",
            ),
          ),
        );
      box.append(row);
    });
    if (!isMgr())
      box.append(hint("The owner or a manager approves these. You'll see it move to the order list when they do."));
    return box;
  }
  function mailto(x) {
    const f = k => (A.facts && A.facts.get && A.facts.get('business.' + k)) || '';
    const e = directEmail(
      { email: (x.pick || {}).email, title: x.title, author: x.author, isbn: x.isbn, needBy: x.needBy },
      {
        name: A.site().name,
        addr: [f('street'), f('city'), f('state'), f('zip')].filter(Boolean).join(', '),
        phone: f('phone'),
        owner: A.myName || '',
      },
    );
    return 'mailto:' + e.to + '?subject=' + encodeURIComponent(e.subject) + '&body=' + encodeURIComponent(e.body);
  }
  // ---------- paid pay links order themselves ----------
  // When a link's Shopify order shows paid, the request is approved on its own and goes on the order
  // list (the same as tapping OK), marked paid. If its vendor has an order minimum (Faire's HarperCollins shop:
  // $200), it says so: it waits for that order. The owner can switch this off (Settings below, owner only).
  const autoOn = () => {
    const m = (S().listorders || {})[S().site];
    return !(m && m.set && m.set.autoPaid === false);
  };
  // What a paid link pays for. A link can be made for any amount (one cent, even), so "paid" alone never orders a book:
  // 'full' = covers the price, 'deposit' = covers the deposit the store asks for, 'short' = less than that,
  // 'check' = the amount or the price isn't known.
  const payCovers = (x, amt) => {
    const price = +x.price || 0;
    if (amt == null || amt === '' || !isFinite(+amt) || !(price > 0)) return 'check';
    if (+amt >= price - 0.005) return 'full';
    const dep = A.depositFor ? A.depositFor(price).amount : 0;
    return dep > 0 && +amt >= dep - 0.005 ? 'deposit' : 'short';
  };
  A.payCovers = payCovers;
  let lastCheck = 0;
  async function checkPaid(now) {
    if (!A.state || !S()) return;
    const open = here().filter(x => x.status === 'request' && x.pay && x.pay.url && !x.paidAt);
    if (!open.length) {
      if (now) toast('Nothing waiting on a pay link.');
      return;
    }
    if (!now && Date.now() - lastCheck < 5 * 60e3) return;
    lastCheck = Date.now();
    let paid = {};
    if (A.demo || open.every(x => x.pay.demo)) {
      if (!now) return; // the demo pretends they paid only when someone taps Check now
      open.forEach(
        x => (paid[x.pay.id || x.id] = { order: '#1001', at: new Date().toISOString(), paid: +x.price || 0 }),
      );
    } else if (A.sb) {
      try {
        const { data } = await A.sb.functions.invoke('shopify-sync', {
          body: { action: 'paylink-check', ids: open.map(x => x.pay.id).filter(Boolean) },
        });
        paid = (data && data.paid) || {};
      } catch (e) {
        if (now) toast("Couldn't reach Shopify. Try again in a minute.");
        return;
      }
    }
    let n = 0,
      part = 0,
      odd = 0;
    const got = [];
    open.forEach(x => {
      const hit = paid[x.pay.id || x.id];
      if (!hit) return;
      const what = payCovers(x, hit.paid);
      x.payOrder = hit.order;
      if (what === 'check' || what === 'short') {
        // Paid, but not enough, or Shopify didn't say how much: a person looks before any money is spent on the book.
        const was = JSON.stringify(x.payCheck || null);
        x.payCheck = { why: what, at: hit.at, amt: hit.paid == null ? null : +hit.paid };
        if (JSON.stringify(x.payCheck) !== was) odd++;
        return;
      }
      n++;
      got.push(x);
      if (what === 'deposit') part++;
      delete x.payCheck;
      x.paidAt = hit.at;
      x.paid = what === 'full' ? +x.price : +hit.paid;
      if (autoOn()) {
        approve(x, false, true);
        const p = x.pick || {};
        x.waitMin = p.min ? 'Waits for the next ' + (p.t || 'vendor') + ' order ($' + p.min + ' minimum)' : '';
      }
    });
    if (odd && !n) {
      A.save();
      toast('A pay link was paid, but the amount needs a look before the book is ordered. See the request.');
      if (location.hash.indexOf('wantbook') >= 0) A.route();
    } else if (n) {
      A.save();
      toast(
        n === 1
          ? (part ? 'Deposit paid' : 'Paid') +
              (got[0].name ? ' by ' + got[0].name : '') +
              (autoOn() ? ': on the order list now.' : '. Approve it to order.')
          : n + ' pay links paid' + (autoOn() ? ': on the order list now.' : '.'),
        { mood: 'celebrating' },
      );
      if (location.hash.indexOf('wantbook') >= 0) A.route();
    } else if (now) toast('Not paid yet.');
  }
  // Paid, and on the order list by itself: shown so nobody wonders where it went.
  function paidCard() {
    const recent = here().filter(x => x.paidAt && x.doneAt && x.doneAt >= LO.addDays(today(), -14));
    if (!recent.length) return null;
    return h(
      'div',
      { class: 'card soft' },
      h('h2', null, 'Paid by link, ordered by itself'),
      recent.map(x =>
        h(
          'p',
          { class: 'small' },
          h('b', null, x.title || x.text),
          [
            x.name ? ' for ' + x.name : '',
            x.payOrder ? ' · Shopify order ' + x.payOrder : '',
            ' · ' +
              money(x.paid != null ? x.paid : x.price || 0) +
              ' paid' +
              (x.price && +x.paid < +x.price ? ' (deposit)' : ''),
            x.waitMin ? ' · ' + x.waitMin : x.status === 'special' ? ' · on the order list' : '',
          ].join(''),
        ),
      ),
    );
  }
  const daysFrom = (a, b) =>
    Math.max(0, Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5));
  // Approved -> a one-book customer list on "Order a customer's list", with the vendor and prices filled in.
  function approve(x, self, quiet, more) {
    const s = S();
    s.listorders = s.listorders || {};
    const m = (s.listorders[s.site] = s.listorders[s.site] || { lists: [], set: { target: 0.5, channels: {} } });
    m.lists = m.lists || [];
    const p = x.pick || {},
      ch = p.id === 'amazonFast' ? 'amazon' : p.id === 'direct' ? 'direct' : String(p.id || '').replace(/^u_/, '');
    const line = {
      id: uid(),
      do: 'order',
      raw: x.text,
      ask: x.text,
      title: x.title,
      isbn: x.isbn,
      author: x.author,
      pub: x.pub,
      qty: +x.qty || 1,
      list: x.list,
      price: x.price || null,
      forWho: x.name || '',
      ch: LO.CHANNELS[ch] ? ch : 'amazon',
      okT: p.t || '',
      chPicked: true,
      costTyped: p.cost != null ? p.cost : null,
      usedOk: !!p.used,
      cond: p.used ? p.cond || 'used' : '',
      // what was agreed at the counter stands: this vendor, this price, this many days
      okCh: LO.CHANNELS[ch] ? ch : '',
      okLead: p.at ? daysFrom(A.isoDay(new Date(x.at)), p.at) : null,
      underOk: p.cost != null && !!x.price && (!self || isMgr()), // a lead buying within their own limit has not OK'd a thin margin
      note:
        (p.t ? 'Picked at the counter: ' + p.t : '') +
        (x.paidAt ? (p.t ? '. ' : '') + 'Paid by pay link' + (x.payOrder ? ' (Shopify ' + x.payOrder + ')' : '') : ''),
    };
    const list = {
      id: uid(),
      at: today(),
      by: A.me(),
      cust: x.name || 'Counter customer',
      contact: x.contact || '',
      needBy: x.needBy || '',
      paid: +x.paid || 0,
      lines: [line],
      fromWant: x.id,
    };
    Object.assign(line, { g: LO.groupOf(line.isbn, line.pub).g, gHow: LO.groupOf(line.isbn, line.pub).how });
    m.lists.push(list);
    x.status = self ? 'buying' : 'special';
    x.list = list.id;
    x.doneBy = A.me();
    x.doneAt = today();
    A.save();
    if (quiet) return list;
    if (self || !A.viewOn('listorder')) {
      toast('Place the order, then type the order number.' + (more || ''), { mood: 'proud' });
      A.route();
      return;
    }
    toast('On the order list. Place it, then type the order number.' + (more || ''), { mood: 'celebrating' });
    A.go('listorder/' + list.id);
  }
  function declinesCard() {
    const st = declineStats(here(), today(), 90);
    if (!st.length) return null;
    const tot = st.reduce((a, b) => a + b.n, 0);
    return h(
      'details',
      { class: 'card soft' },
      h('summary', null, tot + ' customer' + (tot === 1 ? '' : 's') + ' said no in the last 90 days'),
      h(
        'ul',
        { class: 'small' },
        st.map(x => h('li', null, x.t + ': ' + x.n)),
      ),
      st[0].k === 'slow'
        ? hint(
            'Speed is the top reason. Open "Fastest" options first, and keep the books people ask for on the shelf (Keep in stock).',
          )
        : null,
      h(
        'div',
        { class: 'list' },
        here()
          .filter(x => x.status === 'declined')
          .slice(0, 10)
          .map(x =>
            h(
              'div',
              { class: 'item small' },
              (x.title || x.text) + ' · ' + (REASONS[x.why] || 'Other') + ' · ' + A.fmtDate(x.at),
            ),
          ),
      ),
    );
  }

  window.SSWantBook.checkPaid = checkPaid;
  setTimeout(() => checkPaid(false), 8000); // shortly after the app opens, any device at the store
  window.SSWantBook.approve = approve; // talkorder.js: "Talk it through" puts approved books on the order list the same way
  A.register({
    id: 'wantbook',
    name: 'Order a book for a customer',
    what: "One book for a customer at the counter: when they need it, the edition, every way to get it new with cost, margin and arrival, the words to say, then the owner's OK. Declines are counted with the reason.",
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: { wantbook: { t: 'Order a book for a customer', ic: '⚡', render: view, area: 'stock', group: 'Ordering' } },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      wantbook:
        'Ask when they need it first. Then type, paste or photograph what they asked for, pick the edition, and offer the fastest way or the one best for the store. They say yes: it goes to the owner. They say no: tap why.',
    });
  if (window.SSAreas && SSAreas.needs)
    SSAreas.needs.push(() => {
      if (!isMgr()) return [];
      const n = here().filter(x => x.status === 'request').length;
      const red = track(here(), Date.now(), {}).open.filter(r => r.alarms.some(a => a.level === 'red')).length;
      return [].concat(
        red
          ? [
              {
                t: '🚨 ' + red + ' customer order' + (red === 1 ? '' : 's') + ' paid or overdue but not ordered',
                href: '#/wantbook',
                area: 'stock',
                first: true,
              },
            ]
          : [],
        n
          ? [
              {
                t: n + ' customer book request' + (n === 1 ? '' : 's') + ' waiting for your OK',
                href: '#/wantbook',
                area: 'stock',
                first: true, // a person is waiting on the owner: above chores and checklists
              },
            ]
          : [],
      );
    });
})();
