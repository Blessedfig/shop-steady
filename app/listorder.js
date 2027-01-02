// Order a customer's list (a Christmas list, a teacher's class list, a grandparent's "one book for each grandkid").
// No AI: everything here is rules, lookups and the store's own data:
//   1. Type, paste or scan the list. One line per book; "Ana: House of Hades", an ISBN, "x2" all work.
//   2. Shelf first: Shopify's count for each book (the store's synced stock, or the Shopify file from Stock count).
//   3. Each line is Order / From shelf / Sold now / Skip. Lines on the shelf start as From shelf.
//   4. The vendor comes from the publisher (ISBN prefix table, then the publisher name, then the person picks), by the
//      store's routing rules: PRH direct (incl. Disney Hyperion, Kodansha), VIZ/S&S, Yen/Hachette, Harper and
//      Scholastic through Faire, Macmillan and Sourcebooks on Amazon. A closed or paused account falls to the next one.
//      Never Ingram; never Book Outlet or other remainder sellers.
//   5. Cost from the vendor's discount off list (PRH 50%) or the price typed from Amazon/eBay. Margin per line; under
//      the store's target (50%) it is flagged with the price that reaches it.
//   6. New copies only. eBay/AbeBooks lines need a tick: "new, no remainder mark".
//   7. Arrival estimate from each vendor's lead time, against the customer's needed-by date.
//   8. One order sheet per vendor: PRH Self-Service paste file, Amazon cart list (ISBN-10 = Amazon's book number),
//      Faire and others as a list. The owner places each order on the vendor's own site, then types the order number.
//   9. Then each line becomes the customer's special order (Customers), and the order goes in the order log
//      ("Are my orders all in?"), so the already-ordered guard, arrival tracking and "Tell the customer" all work.
// What can't be automated (said on the screen too): Amazon Business and eBay prices (no public price feed for a
// store's business price), Faire (no retailer API), PRH live stock until the PRH data feed is set up.
(function () {
  'use strict';

  // ---------- pure rules (also run by tests/listorder-test.js in Node) ----------
  const digits = s =>
    String(s || '')
      .toUpperCase()
      .replace(/[^0-9X]/g, '');
  function isbn13(raw) {
    const d = digits(raw);
    if (/^97[89]\d{10}$/.test(d)) {
      let s = 0;
      for (let i = 0; i < 12; i++) s += +d[i] * (i % 2 ? 3 : 1);
      return (10 - (s % 10)) % 10 === +d[12] ? d : '';
    }
    if (/^\d{9}[\dX]$/.test(d)) {
      let s = 0;
      for (let i = 0; i < 10; i++) s += (d[i] === 'X' ? 10 : +d[i]) * (10 - i);
      if (s % 11) return '';
      const b = '978' + d.slice(0, 9);
      let t = 0;
      for (let i = 0; i < 12; i++) t += +b[i] * (i % 2 ? 3 : 1);
      return b + ((10 - (t % 10)) % 10);
    }
    return '';
  }
  // Amazon lists every print book under its ISBN-10 (only 978 books have one)
  function isbn10(i13) {
    if (!/^978\d{10}$/.test(i13 || '')) return '';
    const b = i13.slice(3, 12);
    let s = 0;
    for (let i = 0; i < 9; i++) s += +b[i] * (10 - i);
    const c = (11 - (s % 11)) % 11;
    return b + (c === 10 ? 'X' : String(c));
  }

  // Publisher groups. Prefixes are publisher (registrant) blocks of the ISBN, longest match wins. Public facts, Dec 2026;
  // a store can always pick the group by hand on the line.
  const GROUPS = {
    prh: { t: 'Penguin Random House', also: 'incl. Disney Hyperion, Kodansha, Seven Seas, Dark Horse' },
    viz: { t: 'VIZ Media', also: 'distributed by Simon & Schuster' },
    yen: { t: 'Yen Press', also: 'distributed by Hachette' },
    hachette: { t: 'Hachette' },
    ss: { t: 'Simon & Schuster' },
    scholastic: { t: 'Scholastic' },
    harper: { t: 'HarperCollins' },
    macmillan: { t: 'Macmillan', also: "Tor, St. Martin's, Square Fish, Feiwel" },
    sourcebooks: { t: 'Sourcebooks' },
    other: { t: 'Other or not sure' },
  };
  const PREFIX = [
    [
      'prh',
      [
        '9780593',
        '9780525',
        '9780399',
        '9780385',
        '9780375',
        '9780679',
        '9780394',
        '9780345',
        '9780553',
        '9780440',
        '9780307',
        '9780451',
        '9780425',
        '9780142',
        '9780147',
        '9780448',
        '9780141',
        '9780143',
        '9780670',
        '9780735',
        '9780812',
        '9781101',
        '9781524',
        '9781984',
        '9780804',
        '9780571', // PRH imprints
        '9781368',
        '9781423',
        '9781484',
        '9780786', // Disney Hyperion / Disney Publishing (PRH distributes)
        '9781632',
        '9781646',
        '9781612',
        '978193542',
        '9781949980', // Kodansha
        '9781626',
        '9781638',
        '9781642',
        '9781645',
        '9781648',
        '9781685',
        '9798888',
        '9798891', // Seven Seas
        '9781506',
        '978159307',
        '978159582',
        '978161655',
      ],
    ], // Dark Horse
    ['viz', ['9781974', '9781421', '978159116', '978156931']],
    ['yen', ['9781975', '978075959', '9780759']],
    // 9781970276 is Global Brother (The Lost Ways, The Lost Skills of Independence): Hachette sells it to stores since Oct 2026
    ['hachette', ['9780316', '9781538', '9780446', '9781455', '9780762', '9781549', '9781970276']],
    ['scholastic', ['9781338', '9780545', '9780439', '9780590']],
    [
      'ss',
      [
        '9781442',
        '9781481',
        '9781416',
        '9781982',
        '9781665',
        '9781534',
        '9780743',
        '9780671',
        '9780689',
        '9781501',
        '9781476',
        '9781439',
        '9781451',
        '9781668',
      ],
    ],
    ['harper', ['978006']],
    ['macmillan', ['9781250', '9780312', '9780374', '9780765', '9780805', '9781427', '9781596']],
    ['sourcebooks', ['9781464', '9781492', '9781402', '9781728']],
  ];
  const NAMES = [
    ['viz', /\bviz\b/i],
    ['yen', /\byen (press|on|audio)\b/i],
    [
      'prh',
      /penguin|random house|knopf|vintage|del rey|ballantine|bantam|doubleday|crown|puffin|viking|putnam|dutton|grosset|kodansha|seven seas|dark horse|ten speed|clarkson|golden books|delacorte|razorbill|disney|hyperion|rick riordan presents/i,
    ],
    ['hachette', /hachette|little,? brown|grand central|orbit|jimmy patterson|workman|global brother/i],
    ['scholastic', /scholastic|graphix|chicken house/i],
    [
      'ss',
      /simon|schuster|atheneum|aladdin|margaret k|gallery|scribner|atria|saga press|\bs ?& ?s\b|beach lane|salaam reads/i,
    ],
    ['harper', /harper|william morrow|\bavon\b|balzer|katherine tegen|greenwillow|heartdrum|epic reads/i],
    [
      'macmillan',
      /macmillan|\btor\b|st\.? martin|square fish|feiwel|farrar|henry holt|roaring brook|first second|swoon reads|wednesday books/i,
    ],
    ['sourcebooks', /sourcebooks/i],
  ];
  function groupOf(isbn, pubName) {
    const i = isbn13(isbn);
    let best = '',
      g = '';
    if (i)
      PREFIX.forEach(([k, list]) =>
        list.forEach(p => {
          if (i.startsWith(p) && p.length > best.length) {
            best = p;
            g = k;
          }
        }),
      );
    if (g) return { g, how: 'ISBN' };
    if (pubName) {
      const m = NAMES.find(([, re]) => re.test(pubName));
      if (m) return { g: m[0], how: 'publisher name' };
    }
    return { g: 'other', how: '' };
  }

  // Where to buy. off = discount off list (cost = list × (1 − off)); null = type the price you see. lead = days to the door.
  const CHANNELS = {
    prh: {
      t: 'Penguin Random House (direct)',
      off: 0.5,
      lead: 5,
      open: true,
      sheet: 'paste',
      site: q => 'https://www.penguinrandomhouse.com/search/site?q=' + encodeURIComponent(q),
      note: 'PRH Self-Service: Order > Upload, paste the file. Discount from your PRH invoice.',
    },
    faire: {
      t: 'Faire',
      off: 0.46,
      lead: 12,
      open: true,
      sheet: 'list',
      site: q => 'https://www.faire.com/search?q=' + encodeURIComponent(q),
      note: "Order on faire.com from the publisher's Faire shop. Faire has no ordering API.",
    },
    ssd: {
      t: 'Simon & Schuster (direct)',
      off: 0.46,
      lead: 7,
      open: false,
      sheet: 'list',
      note: 'VIZ and S&S straight from S&S, the whole catalog, once the account is open.',
    },
    hbg: {
      t: 'Hachette (direct)',
      off: 0.46,
      lead: 7,
      open: false,
      sheet: 'list',
      note: 'Yen Press and Hachette straight from Hachette once the account is open.',
    },
    scholastic: {
      t: 'Scholastic (direct)',
      off: 0.46,
      lead: 10,
      open: false,
      sheet: 'list',
      note: 'Scholastic trade account; opening orders usually have a minimum (see your terms).',
    },
    bookazine: {
      t: 'Bookazine',
      off: 0.4,
      lead: 5,
      open: false,
      sheet: 'list',
      note: 'Catch-all wholesaler once the account is open.',
    },
    amazon: {
      t: 'Amazon Business',
      off: null,
      lead: 3,
      open: true,
      sheet: 'cart',
      site: q => 'https://www.amazon.com/s?i=stripbooks&k=' + encodeURIComponent(q),
      note: 'Type the new-copy price you see on Amazon Business; it changes daily and often has a business discount.',
    },
    ebay: {
      t: 'eBay (new copies only)',
      off: null,
      lead: 7,
      open: true,
      sheet: 'list',
      market: true,
      site: q => 'https://www.ebay.com/sch/i.html?_sacat=267&LH_ItemCondition=1000&_nkw=' + encodeURIComponent(q),
      note: 'Only listings marked New, and ask the seller: no remainder mark.',
    },
    abebooks: {
      t: 'AbeBooks (new copies only)',
      off: null,
      lead: 8,
      open: false,
      sheet: 'list',
      market: true,
      site: q => 'https://www.abebooks.com/servlet/SearchResults?n=100121501&kn=' + encodeURIComponent(q),
      note: 'Only "New" condition.',
    },
    direct: {
      t: 'Publisher direct',
      off: null,
      lead: 5,
      open: true,
      sheet: 'list',
      note: 'Straight from a small press (email or their site): type the cost they quote.',
    },
    // Used marketplaces, only for a customer who said used is fine (wantbook.js); never part of the new-copy check order.
    thriftbooks: {
      t: 'ThriftBooks (used)',
      off: null,
      lead: 8,
      open: true,
      sheet: 'list',
      market: true,
      usedOnly: true,
      site: q => 'https://www.thriftbooks.com/browse/?b.search=' + encodeURIComponent(q),
      note: 'Used copies only, for customers who said used is fine.',
    },
    biblio: {
      t: 'Biblio (used)',
      off: null,
      lead: 9,
      open: true,
      sheet: 'list',
      market: true,
      usedOnly: true,
      site: q => 'https://www.biblio.com/search.php?keyisbn=' + encodeURIComponent(q),
      note: 'Used copies only, for customers who said used is fine.',
    },
    alibris: {
      t: 'Alibris (used)',
      off: null,
      lead: 9,
      open: true,
      sheet: 'list',
      market: true,
      usedOnly: true,
      site: q => 'https://www.alibris.com/booksearch?keyword=' + encodeURIComponent(q),
      note: 'Used copies only, for customers who said used is fine.',
    },
  };
  // The order to try them in, per publisher group. The first open one is picked; the rest are fallbacks.
  const ROUTES = {
    prh: ['prh', 'amazon'],
    viz: ['ssd', 'faire', 'amazon'],
    yen: ['hbg', 'faire', 'amazon'],
    hachette: ['hbg', 'faire', 'amazon'],
    ss: ['ssd', 'faire', 'amazon'],
    scholastic: ['scholastic', 'faire', 'amazon'],
    harper: ['faire', 'amazon', 'ebay'],
    macmillan: ['faire', 'amazon'], // Macmillan's Faire shop until a store has a direct account
    sourcebooks: ['amazon'],
    other: ['bookazine', 'amazon', 'ebay'],
  };
  // How Faire usually ships, per publisher, in days.
  const FAIRE_LEAD = { harper: 14, viz: 14, ss: 14, scholastic: 10, yen: 7, hachette: 7 };
  // Each publisher's Faire shop: wholesale as a share off list, and the brand's order minimum (Faire search, Dec
  // 2026: half off list; HarperCollins $200 min; S&S, Hachette, Scholastic $150; Macmillan $100).
  // A one-book customer order rides along with the next order from that shop unless the owner fills it up now.
  const FAIRE_SHOP = {
    harper: { off: 0.5, min: 200, shop: 'HarperCollins' },
    viz: { off: 0.5, min: 150, shop: 'Simon & Schuster' },
    ss: { off: 0.5, min: 150, shop: 'Simon & Schuster' },
    yen: { off: 0.5, min: 150, shop: 'Hachette Book Group' },
    hachette: { off: 0.5, min: 150, shop: 'Hachette Book Group' },
    scholastic: { off: 0.5, min: 150, shop: 'Scholastic' },
    macmillan: { off: 0.5, min: 100, shop: 'Macmillan Publishers' },
  };
  // Never: Ingram (store rule), and remainder/overstock sellers (customer orders are new copies only).
  const BLOCK = [
    [/ingram/i, "The store doesn't buy from Ingram."],
    [/book ?outlet|bookoutlet/i, 'Book Outlet sells remainders and overstock. Customer orders are new copies only.'],
    [/hamilton ?book|daedalus/i, 'Remainder seller. Customer orders are new copies only.'],
  ];
  const blocked = name => {
    const m = BLOCK.find(([re]) => re.test(String(name || '')));
    return m ? m[1] : '';
  };

  // settings: {target, channels:{id:{open, off, lead, why}}}
  const chan = (set, id) =>
    Object.assign(
      { id },
      CHANNELS[id] || { t: id, off: null, lead: 7, open: true, sheet: 'list' },
      ((set && set.channels) || {})[id] || {},
    );
  function leadFor(set, id, g) {
    const c = chan(set, id);
    const own = ((set && set.channels) || {})[id];
    return id === 'faire' && !(own && own.lead) && FAIRE_LEAD[g] ? FAIRE_LEAD[g] : c.lead;
  }
  function routeOf(g, set) {
    const order = (set && set.routes && set.routes[g]) || ROUTES[g] || ROUTES.other;
    const open = order.filter(id => chan(set, id).open && !blocked(chan(set, id).t));
    const skipped = order
      .filter(id => !open.includes(id))
      .map(id => ({ id, why: chan(set, id).why || 'account not open' }));
    return { pick: open[0] || 'amazon', fallbacks: open.slice(1), skipped };
  }
  // ---------- the "checked" trail: every vendor, in the store's order, for every book ----------
  // Each book shows PRH, then Faire, then Amazon Business, then eBay / AbeBooks, each with what was found and how
  // the app knows: the vendor's data feed (Title search), the person's own check (one tap, dated), or a store rule
  // (account not open, never-buy list). A book can't be ordered from a later vendor while an earlier one is unchecked.
  const CHECK_ORDER = ['prh', 'ssd', 'hbg', 'scholastic', 'faire', 'bookazine', 'amazon', 'ebay', 'abebooks'];
  // A publisher's own counter sells only the publishers it ships for, so a VIZ book never asks about Penguin Random
  // House. Faire, wholesalers and marketplaces carry many, so those are always asked. Publisher not known: ask them all.
  const SELLS = { prh: ['prh'], ssd: ['ss', 'viz'], hbg: ['hachette', 'yen'], scholastic: ['scholastic'] };
  const sells = (id, g, set) =>
    !SELLS[id] ||
    !GROUPS[g] ||
    g === 'other' ||
    SELLS[id].includes(g) ||
    ((set && set.routes && set.routes[g]) || []).includes(id); // the owner's own route wins
  const RESULT = {
    yes: 'has it',
    late: 'has it, not right away (backorder or not out yet)',
    no: "doesn't have it",
    oop: 'out of print there',
    skip: 'not checked on purpose',
  };
  function trail(l, set) {
    const at = CHECK_ORDER.indexOf(l.ch),
      out = [];
    CHECK_ORDER.forEach((id, i) => {
      const c = chan(set, id),
        k = (l.checks || {})[id];
      let state,
        why = '';
      if (blocked(c.t)) {
        state = 'rule';
        why = blocked(c.t);
      } else if (!k && id !== l.ch && !sells(id, l.g, set)) {
        state = 'na';
        why = "doesn't sell " + GROUPS[l.g].t + ' books';
      } else if (!c.open) {
        state = 'closed';
        why = c.why || 'account not open';
      } else if (k) {
        state = k.r;
        why =
          RESULT[k.r] +
          (k.from === 'feed' ? ' (vendor feed' : ' (checked by ' + (k.by || 'you')) +
          (k.on ? ', ' + k.on : '') +
          ')';
      } else if (id === l.ch) {
        state = 'pick';
        why = 'buying here';
      } else {
        state = 'open';
        why = 'not checked yet';
      }
      if (id === l.ch && k && (k.r === 'yes' || k.r === 'late')) state = 'pick';
      out.push({ id, t: c.t, state, why, before: at >= 0 && i < at, after: at >= 0 && i > at });
    });
    return out;
  }
  // earlier vendors that still need a look before buying from this one
  const unchecked = (l, set) => trail(l, set).filter(x => x.before && x.state === 'open');
  const r2 = n => Math.round(n * 100 + 1e-6) / 100;
  // Price that reaches the margin target, rounded up to the cent (Christmas sheet: $10.11 cost -> $20.22 at 50%).
  // The margin target is a store fact (facts.js, 'money.margin_target'), shared with every screen that prices orders.
  // Before supabase/facts.sql has run, the target saved with these lists.
  const targetOf = set => {
    const SA = typeof window !== 'undefined' && window.SSApp,
      F = SA && SA.facts && SA.facts.ready() ? SA.facts : null;
    return F ? +F.get('money.margin_target') || 0.5 : (set && set.target) || 0.5;
  };
  // A lower target for game books (Warhammer, D&D and the like) when the owner sets one: tabletop books carry thinner trade
  // discounts, and a store may take 40% there to keep its players (Christian, Dec 6 2026). Plain matching on the publisher,
  // imprint or title; empty setting = one target for everything.
  const GAME_RE =
    /black library|games workshop|warhammer|horus heresy|siege of terra|wizards of the coast|dungeons (&|and) dragons|\bd&d\b|paizo|pathfinder|catalyst game|critical role/i;
  const isGameBook = x => GAME_RE.test([x && x.pub, x && x.title, x && x.ask, x && x.author].filter(Boolean).join(' '));
  const targetFor = (x, set) => {
    const g = set && +set.gameTarget;
    return g > 0 && g < 0.9 && isGameBook(x) ? g : targetOf(set);
  };
  const priceFor = (cost, target) => Math.ceil((cost / (1 - target)) * 100 - 1e-6) / 100;
  function costOf(line, set) {
    if (line.costTyped != null && line.costTyped !== '') return { cost: +line.costTyped, src: 'typed' };
    const fk = (line.checks || {})[line.ch];
    if (fk && fk.cost > 0) return { cost: +fk.cost, src: 'vendor feed' };
    const c = chan(set, line.ch);
    if (c.off != null && +line.list > 0)
      return { cost: r2(+line.list * (1 - c.off)), src: Math.round(c.off * 100) + '% off list' };
    return { cost: null, src: '' };
  }
  function marginOf(line, set) {
    const target = targetFor(line, set),
      k = costOf(line, set),
      price = +line.price || +line.list || 0;
    if (k.cost == null || !price)
      return { cost: k.cost, src: k.src, price, margin: null, ok: null, need: null, target };
    const m = (price - k.cost) / price; // a cent of rounding ($5.00 on $9.99 is 49.95%) still counts as on target
    return {
      cost: k.cost,
      src: k.src,
      price,
      margin: m,
      ok: m >= target - 0.001,
      need: priceFor(k.cost, target),
      target,
    };
  }
  const addDays = (iso, n) => {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  // ok: a day or more to spare; tight: arrives on the day; late: after
  function arrival(today, lead, needBy) {
    const at = addDays(today, lead || 0);
    if (!needBy) return { at, fit: '' };
    return { at, fit: at < needBy ? 'ok' : at === needBy ? 'tight' : 'late' };
  }

  // ---------- reading a list ----------
  // "Ana: House of Hades", "Ana - Heroes of Olympus House of Hades", "9781368051712", "Red Rising by Pierce Brown",
  // "To All the Boys x2", "JJK volume 10". A name before ":" or " - " (up to 3 words, no digits) is who it's for.
  // A pasted spreadsheet with For / ISBN / Title columns works too (the Christmas list CSV).
  function splitCsv(text) {
    const rows = [];
    let row = [],
      cell = '',
      q = false;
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
      else if (c === ',' || c === '\t') {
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
    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter(r => r.some(x => String(x).trim()));
  }
  function fromSheet(text) {
    const rows = splitCsv(text);
    if (rows.length < 2) return null;
    const hd = rows[0].map(x => String(x).trim().toLowerCase());
    const col = re => hd.findIndex(x => re.test(x));
    const iI = col(/^isbn|ean|barcode/),
      iT = col(/^(pick|title|book|item)/),
      iA = col(/^ask|wants?$|request/),
      iF = col(/^(for|who|name|kid|child)/),
      iP = col(/^publisher/),
      iL = col(/list ?price|^price|^list$/),
      iQ = col(/^(qty|quantity|copies)/);
    if (iI < 0 && iT < 0) return null;
    return rows
      .slice(1)
      .map(r => {
        const raw = [iF, iA, iT, iI]
          .filter(i => i >= 0)
          .map(i => r[i])
          .join(' · ');
        const isb = iI >= 0 ? String(r[iI]).split(/[/;]/).map(isbn13).find(Boolean) || '' : '';
        return {
          raw,
          forWho: iF >= 0 ? String(r[iF]).trim() : '',
          ask: iA >= 0 ? String(r[iA]).trim() : '',
          title: iT >= 0 ? String(r[iT]).trim() : '',
          isbn: isb,
          pub: iP >= 0 ? String(r[iP]).trim() : '',
          list: iL >= 0 ? +(String(r[iL]).match(/\d+(\.\d+)?/) || [])[0] || 0 : 0,
          qty: iQ >= 0 ? Math.max(1, parseInt(r[iQ]) || 1) : 1,
        };
      })
      .filter(x => x.title || x.isbn || x.ask);
  }
  function parseLine(s) {
    let t = String(s || '')
      .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')
      .trim();
    if (!t) return null;
    const out = { raw: t, forWho: '', ask: '', title: '', isbn: '', author: '', qty: 1, pub: '', list: 0 };
    const m = /^([A-Za-z][A-Za-z.'’]*(?:\s+[A-Za-z][A-Za-z.'’]*){0,2})\s*(?::|\s[-–—]\s|\s*=\s)\s*(.+)$/.exec(t);
    if (m && !/\d/.test(m[1]) && !/^(vol|volume|book|the|a|an)$/i.test(m[1])) {
      out.forWho = m[1].trim();
      t = m[2].trim();
    }
    const q = /(?:^|\s)(?:x\s?(\d{1,2})|(\d{1,2})\s?(?:x|copies|cps))(?:\s|$)/i.exec(t);
    if (q) {
      out.qty = +(q[1] || q[2]);
      t = (t.slice(0, q.index) + ' ' + t.slice(q.index + q[0].length)).trim();
    }
    const code = /(?:97[89][\d-]{10,14}|\b\d{9}[\dXx]\b)/.exec(t);
    if (code && isbn13(code[0])) {
      out.isbn = isbn13(code[0]);
      t = (t.slice(0, code.index) + t.slice(code.index + code[0].length))
        .replace(/\s+/g, ' ')
        .replace(/^[\s,;:-]+|[\s,;:-]+$/g, '');
    }
    const by = /^(.+?)\s+(?:by|[-–—])\s+([A-Z][^,]+)$/.exec(t);
    if (by && !/\d\s*$/.test(by[2])) {
      out.title = by[1].trim();
      out.author = by[2].trim();
    } else out.title = t;
    out.ask = out.title;
    return out;
  }
  function parseList(text) {
    const s = String(text || '');
    const sheet = /^[^\n]*(isbn|title|pick)[^\n]*[,\t]/i.test(s) ? fromSheet(s) : null;
    if (sheet && sheet.length) return sheet;
    return s.split(/\n|;/).flatMap(expandSeries).map(parseLine).filter(Boolean);
  }
  // "Siege of Terra 1-4, 7" or "Ajin vol 1, 3, 4 (has 2)" is one line per volume, so each gets its own edition, stock check
  // and vendor (Dec 18 2026 counter lesson: "I have 5, 6 and 8, I want 7 and the 4 before it"). A single number ("Dog Man 15",
  // "Fahrenheit 451") stays one book. Volumes they already have, in "(has ...)" or "(have ...)", are left out.
  function expandSeries(line) {
    const raw = String(line || '');
    if (/97[89][\d-]{10}/.test(raw)) return [raw];
    const hasM = /\(\s*(?:has|have|owns?|already has)\s+([\d,\s&and-]+)\)/i.exec(raw);
    const t = raw.replace(/\(\s*(?:has|have|owns?|already has)\s+[\d,\s&and-]+\)/i, '').trim();
    const NUM = '\\d{1,3}(?:\\s*(?:-|–|to)\\s*\\d{1,3})?';
    const m = new RegExp(
      '^(.*?[A-Za-z][^\\d]*?)\\s+(?:vols?\\.?\\s*|volumes?\\s*|v\\.?\\s*|#\\s*)?(' +
        NUM +
        '(?:\\s*(?:,|&|and)\\s*' +
        NUM +
        ')*)\\s*$',
      'i',
    ).exec(t);
    if (!m || !/[,&]|\band\b|-|–|\bto\b/i.test(m[2])) return [raw];
    const nums = list => {
      const out = [];
      String(list)
        .split(/\s*(?:,|&|\band\b)\s*/i)
        .forEach(part => {
          const r = /^(\d{1,3})\s*(?:-|–|to)\s*(\d{1,3})$/i.exec(part.trim());
          if (r) {
            for (let i = +r[1]; i <= +r[2] && out.length < 40; i++) out.push(i);
          } else if (/^\d{1,3}$/.test(part.trim())) out.push(+part.trim());
        });
      return out;
    };
    const want = nums(m[2]),
      have = hasM ? nums(hasM[1]) : [];
    if (want.length < 2 || want.length > 30) return [raw];
    const lead = m[1].replace(/[\s,:-]+$/, '');
    return [...new Set(want)].filter(n => !have.includes(n)).map(n => lead + ' vol ' + n);
  }
  // Same book twice (two kids want To All the Boys) is one order line with both copies.
  function sheets(lines, set) {
    const out = {};
    lines
      .filter(l => l.do === 'order' && !l.placed)
      .forEach(l => {
        const k = l.ch || 'amazon',
          s = (out[k] = out[k] || {
            ch: k,
            t: chan(set, k).t,
            kind: chan(set, k).sheet || 'list',
            rows: [],
            cost: 0,
            sales: 0,
            missing: 0,
          });
        const key = l.isbn || 't:' + String(l.title).toLowerCase();
        let r = s.rows.find(x => x.key === key);
        if (!r) {
          r = { key, isbn: l.isbn, isbn10: isbn10(l.isbn), title: l.title, qty: 0, for: [], ids: [] };
          s.rows.push(r);
        }
        r.qty += +l.qty || 1;
        if (l.forWho) r.for.push(l.forWho);
        r.ids.push(l.id);
        const mg = marginOf(l, set);
        if (mg.cost == null) s.missing++;
        else s.cost = r2(s.cost + mg.cost * (+l.qty || 1));
        s.sales = r2(s.sales + (mg.price || 0) * (+l.qty || 1));
      });
    Object.values(out).forEach(s => {
      s.paste = s.rows
        .filter(r => r.isbn)
        .map(r => r.isbn + ',' + r.qty)
        .join('\n');
      s.cart = s.rows.map(r => (r.isbn10 || r.isbn || '') + '\t' + r.title + '\tx' + r.qty).join('\n');
      s.text = s.rows
        .map(
          r =>
            r.qty +
            ' × ' +
            r.title +
            (r.isbn ? ' (' + r.isbn + ')' : '') +
            (r.for.length ? ' for ' + r.for.join(', ') : ''),
        )
        .join('\n');
    });
    return out;
  }
  function totals(lines, set) {
    let cost = 0,
      sales = 0,
      unknown = 0;
    lines
      .filter(l => l.do === 'order' || l.do === 'shelf' || l.do === 'sold')
      .forEach(l => {
        const n = +l.qty || 1,
          mg = marginOf(l, set);
        if (l.do !== 'order') {
          if (l.shelfCost != null) {
            cost += l.shelfCost * n;
            sales += mg.price * n;
          }
          return;
        }
        if (mg.cost == null || !mg.price) {
          unknown++;
          return;
        }
        cost += mg.cost * n;
        sales += mg.price * n;
      });
    return { cost: r2(cost), sales: r2(sales), margin: sales ? (sales - cost) / sales : null, unknown };
  }
  // A line that names no book yet ("two more", "dad book", "something for my niece"). Dec 19 2026 counter lesson: a paid
  // list ended with "two more + dad book" that nobody pinned down before the customer left, so it could not be ordered.
  const VAGUE_RE =
    /^(?:and\s+|plus\s+|\+\s*)?(?:(?:one|two|three|four|five|a few|a couple|couple|some|\d+)\s+more(?:\s+(?:books?|copies|of\s+(?:those|these|them)|for\b.*))?$|another\s+(?:one|book)$|(?:and\s+)?(?:the\s+|one\s+)?(?:other|third|last|next)\s+one\b|(?:something|anything)(?:\s+(?:for|like|about|else|similar)\b.*)?$|(?:a\s+)?(?:book|gift|present)\s+for\b|(?:a\s+|the\s+)?(?:dad|mom|grandpa|grandma|kid|kids|son|daughter|wife|husband|niece|nephew)(?:'s)?\s+(?:book|gift|one)\b|tbd\b|\?+$)/i;
  function isVague(l) {
    if (!l || l.isbn) return false;
    const t = String(l.ask || l.title || '').trim();
    return !t || VAGUE_RE.test(t);
  }
  // What has to be true before the owner can place a vendor's order.
  function problems(l, set) {
    const out = [],
      c = chan(set, l.ch),
      mg = marginOf(l, set);
    if (isVague(l))
      out.push(
        '"' +
          (l.ask || l.title || l.raw || '') +
          '" is not a book yet: ask the customer which title before they leave.',
      );
    if (blocked(c.t)) out.push(blocked(c.t));
    else if (!c.open)
      out.push(
        c.t + " isn't open yet (" + (c.why || 'account not open') + '): this book waits on the running order list.',
      );
    const un = unchecked(l, set);
    if (un.length)
      out.push('Check ' + un.map(x => x.t.replace(/ \(.*\)$/, '')).join(' and ') + ' first (or mark what you found).');
    const here = (l.checks || {})[l.ch];
    if (here && (here.r === 'no' || here.r === 'oop')) out.push(c.t + ' was marked as not having it.');
    if (!l.isbn) out.push('No ISBN yet: pick the edition.');
    if (mg.cost == null) out.push('Type your cost from ' + c.t + '.');
    if (!mg.price) out.push('Type the list price.');
    if (mg.ok === false && !l.underOk)
      out.push(
        'Under ' +
          Math.round(mg.target * 100) +
          '% margin: charge $' +
          mg.need.toFixed(2) +
          ', or tick "OK under target".',
      );
    if (c.market && !l.newOk && !l.usedOk) out.push('Tick "new copy, no remainder mark" after checking the listing.');
    if (c.usedOnly && !l.usedOk) out.push(c.t + ' sells used copies: only for a customer who said used is fine.');
    if (l.cond && l.cond !== 'new' && !l.usedOk) out.push('Customer orders are new copies only.');
    return out;
  }
  // ---------- the running order list: everything waiting to be ordered, by vendor ----------
  // Customer list lines, special orders still "To order", restock and counter asks wait under the vendor they should
  // come from. A closed or paused account keeps its lines waiting, so when it opens the whole batch goes in one order
  // (and opening-order minimums are easier to reach).
  const vendorOf = name => {
    const n = String(name || '');
    return /faire/i.test(n)
      ? 'faire'
      : /penguin|random house|\bprh\b/i.test(n)
        ? 'prh'
        : /bookazine/i.test(n)
          ? 'bookazine'
          : /amazon/i.test(n)
            ? 'amazon'
            : /ebay/i.test(n)
              ? 'ebay'
              : /abebooks/i.test(n)
                ? 'abebooks'
                : /simon|s ?& ?s\b/i.test(n)
                  ? 'ssd'
                  : /hachette/i.test(n)
                    ? 'hbg'
                    : /scholastic/i.test(n)
                      ? 'scholastic'
                      : '';
  };
  // the vendor a new line goes to: the first OPEN one in its route (p26, pass 12: every line landed on Bookazine,
  // "account not open", so a new manager's first order sat unsent). None open: Amazon Business, as routeOf says.
  const preferred = (isbn, pub, set) => routeOf(groupOf(isbn, pub).g, set).pick;
  function importRows(text, set) {
    const rows = splitCsv(String(text || ''));
    if (rows.length < 2) return [];
    const hd = rows[0].map(x => String(x).trim().toLowerCase()),
      col = re => hd.findIndex(x => re.test(x));
    const iI = col(/^isbn|ean|barcode|code/),
      iT = col(/^(title|book|item|pick)/),
      iQ = col(/^(qty|quantity|copies)/),
      iV = col(/^(vendor|route|buy from|supplier)/),
      iS = col(/^source/),
      iF = col(/^(for|customer|who)/),
      iSt = col(/^status/),
      iN = col(/^note/),
      iC = col(/cost/);
    return rows
      .slice(1)
      .map(r => {
        const g = i => (i >= 0 ? String(r[i] || '').trim() : '');
        const isbn = isbn13(g(iI)),
          ch = vendorOf(g(iV)) || preferred(isbn, '', set),
          st = g(iSt),
          // owner-p17 (p36 #3): a Route name that isn't one of the vendors ("Ingram") is said, not silently rerouted
          miss = g(iV) && !vendorOf(g(iV)) ? g(iV) : '';
        if (/already ordered|on the way/i.test(st + ' ' + g(iV))) return null;
        return {
          isbn,
          title: g(iT),
          qty: iQ >= 0 ? Math.max(0, parseInt(g(iQ)) || 0) || 1 : 1,
          ch,
          src: g(iS),
          forWho: g(iF),
          status: st,
          note: g(iN),
          cost: +(g(iC).match(/\d+(\.\d+)?/) || [])[0] || null,
          ...(miss ? { routeMiss: miss } : {}),
        };
      })
      .filter(x => x && (x.isbn || x.title));
  }
  // items: [{ch, qty, cost (each, or null)}]  ->  per vendor: open?, books, known cost, minimum progress
  function queueGroups(items, set) {
    const out = {};
    items.forEach(it => {
      const k = it.ch || 'amazon',
        c = chan(set, k),
        gr = (out[k] = out[k] || {
          ch: k,
          t: c.t,
          open: !!c.open && !blocked(c.t),
          why: c.why || (c.open ? '' : 'account not open'),
          items: [],
          books: 0,
          cost: 0,
          unpriced: 0,
          min: +c.min || 0,
          ship: +c.ship || 0,
        });
      // buying-p20 (p48 #7): one minimum per vendor, kept on Vendors (people.js A.vendorMin): $ or books
      const vm =
        typeof window !== 'undefined' && window.SSApp && window.SSApp.vendorMin ? window.SSApp.vendorMin(c.t) : null;
      if (vm && (vm.min || vm.ship)) Object.assign(gr, { min: vm.min, minBy: vm.by, ship: vm.ship });
      gr.items.push(it);
      const n = +it.qty || 1;
      gr.books += n;
      if (it.cost != null && it.cost !== '' && +it.cost > 0) gr.cost = r2(gr.cost + it.cost * n);
      else gr.unpriced++;
    });
    Object.values(out).forEach(gr => {
      gr.toMin = gr.min ? Math.max(0, gr.minBy === 'books' ? gr.min - gr.books : r2(gr.min - gr.cost)) : 0;
      gr.toShip = gr.ship ? Math.max(0, r2(gr.ship - gr.cost)) : 0;
    });
    return Object.values(out).sort((a, b) => b.open - a.open || CHECK_ORDER.indexOf(a.ch) - CHECK_ORDER.indexOf(b.ch));
  }
  const api = {
    vendorOf,
    preferred,
    importRows,
    queueGroups,
    trail,
    unchecked,
    CHECK_ORDER,
    isbn13,
    isbn10,
    groupOf,
    routeOf,
    chan,
    leadFor,
    costOf,
    marginOf,
    priceFor,
    targetFor,
    isGameBook,
    arrival,
    parseList,
    parseLine,
    expandSeries,
    isVague,
    fromSheet,
    sheets,
    totals,
    problems,
    blocked,
    GROUPS,
    CHANNELS,
    ROUTES,
    FAIRE_SHOP,
    addDays,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  window.SSListOrder = api;

  // ---------- screen ----------
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, isoDay, uid } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const site = () => S().site;
  const today = () => isoDay(new Date());
  const pct = m => (m == null ? '?' : Math.round(m * 100) + '%');
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  const hint = t => (newMode() ? h('p', { class: 'small muted lo-hint' }, t) : ''); // not null: append(null) writes the word "null"
  function L() {
    const s = S();
    s.listorders = s.listorders || {};
    const m = (s.listorders[site()] = s.listorders[site()] || { lists: [], set: { target: 0.5, channels: {} } });
    m.lists = m.lists || [];
    m.set = m.set || { target: 0.5, channels: {} };
    m.set.channels = m.set.channels || {};
    return m;
  }
  const set = () => L().set;
  const customers = () => (A.peopleData ? A.peopleData().customers[site()] : []) || [];

  // ---------- lookups: Shopify stock (the store's synced copy), then the Shopify file, then Open Library ----------
  const norm = t =>
    String(t || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const words = t =>
    norm(t)
      .split(' ')
      .filter(w => w && !/^(the|a|an|of|and|vol|volume|book|by)$/.test(w));
  function invByTitle(title) {
    const tw = words(title);
    if (tw.length < 1) return [];
    const inv = (S().inv && S().inv[site()]) || [];
    return (Array.isArray(inv) ? inv : [])
      .filter(x => {
        const xw = ' ' + words(x.t).join(' ') + ' ';
        return tw.every(w => xw.includes(' ' + w + ' '));
      })
      .slice(0, 4);
  }
  async function shelfOf(l) {
    if (l.isbn && A.scanner) {
      try {
        const r = await A.scanner.lookup(l.isbn);
        if (r && r.title) {
          if (!l.title || l.title === l.ask) l.title = r.title;
          if (r.author && !l.author) l.author = r.author;
          if (r.price && !+l.list) l.list = +r.price;
          return { n: r.onhand == null ? null : +r.onhand, from: r.from };
        }
      } catch (e) {}
    }
    const hits = invByTitle(l.title || l.ask);
    if (hits.length === 1) {
      const x = hits[0];
      if (!l.isbn && x.isbn) l.isbn = isbn13(x.isbn) || l.isbn;
      if (x.price && !+l.list) l.list = +x.price;
      return { n: +x.have || 0, from: 'inventory', name: x.t };
    }
    if (hits.length > 1) return { n: null, from: 'several', names: hits.map(x => x.t + ' (' + (+x.have || 0) + ')') };
    return { n: l.isbn ? 0 : null, from: l.isbn ? 'not in Shopify' : '' };
  }
  const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
  async function olFind(q) {
    try {
      const r = await within(
        fetch(
          'https://openlibrary.org/search.json?limit=5&lang=en&fields=key,title,author_name,isbn,publisher,first_publish_year,editions,editions.isbn,editions.publisher,editions.title&q=' +
            encodeURIComponent(q),
        ),
        8000,
      );
      if (!r || !r.ok) return null;
      const docs = (await r.json()).docs || [];
      return docs
        .map(d => {
          const ed = d.editions && d.editions.docs && d.editions.docs[0];
          const isbns = [
            ...new Set(
              ((ed && ed.isbn) || [])
                .concat(d.isbn || [])
                .map(isbn13)
                .filter(Boolean),
            ),
          ];
          return {
            title: (ed && ed.title) || d.title,
            author: (d.author_name || []).slice(0, 2).join(', '),
            pub: ((ed && ed.publisher) || d.publisher || [])[0] || '',
            isbns: isbns.slice(0, 12),
            year: d.first_publish_year,
          };
        })
        .filter(x => x.isbns.length);
    } catch (e) {
      return null;
    }
  }
  async function olPublisher(isbn) {
    try {
      const r = await within(fetch('https://openlibrary.org/isbn/' + isbn + '.json'), 6000);
      if (!r || !r.ok) return '';
      const b = await r.json();
      return (b.publishers || [])[0] || '';
    } catch (e) {
      return '';
    }
  }
  // Fill in what rules and lookups can: shelf count, ISBN candidates, publisher group, vendor, arrival.
  async function resolve(list, l) {
    l.busy = true;
    if (!l.isbn && (l.title || l.ask) && !A.demo) {
      const c = await olFind([l.title || l.ask, l.author].filter(Boolean).join(' '));
      if (c && c.length) {
        l.cands = c.slice(0, 4);
      }
    }
    if (l.isbn && !A.demo && A.sb) {
      try {
        const r = await within(A.sb.rpc('search_titles', { p_q: l.isbn, p_limit: 1, p_qty: +l.qty || 1 }), 6000);
        const t = r && r.data && r.data[0];
        if (t && t.item_key === l.isbn) {
          if (!+l.list && t.list_price) l.list = +t.list_price;
          if (!l.pub && t.publisher) l.pub = t.publisher;
          (t.offers || []).forEach(o => {
            const id = chanOfVendor(o.vendor);
            if (!id) return;
            const av = o.availability;
            const res =
              av === 'in_stock' || av === 'low'
                ? 'yes'
                : av === 'backorder' || av === 'forthcoming'
                  ? 'late'
                  : av === 'out_of_print'
                    ? 'oop'
                    : av === 'not_available'
                      ? 'no'
                      : null;
            if (res || o.cost != null) {
              l.checks = l.checks || {};
              const old = l.checks[id];
              if (!old || old.from === 'feed')
                l.checks[id] = {
                  r: res || 'yes',
                  from: 'feed',
                  on: o.checked_at ? A.dayOf(o.checked_at) : '',
                  cost: o.cost != null ? +o.cost : null,
                };
            }
          });
        }
      } catch (e) {}
    }
    const sh = await shelfOf(l);
    l.shelf = sh.n;
    l.shelfFrom = sh.from;
    l.shelfNames = sh.names || null;
    if (!l.do) l.do = l.shelf > 0 ? 'shelf' : 'order';
    if (l.isbn && !l.pub && !A.demo && groupOf(l.isbn).g === 'other') l.pub = await olPublisher(l.isbn);
    reroute(l);
    l.busy = false;
  }
  const chanOfVendor = n =>
    /penguin|random house|\bprh\b/i.test(n)
      ? 'prh'
      : /faire/i.test(n)
        ? 'faire'
        : /bookazine/i.test(n)
          ? 'bookazine'
          : /amazon/i.test(n)
            ? 'amazon'
            : /ebay/i.test(n)
              ? 'ebay'
              : /abebooks/i.test(n)
                ? 'abebooks'
                : '';
  function reroute(l) {
    if (!l.gPicked) {
      const g = groupOf(l.isbn, l.pub);
      l.g = g.g;
      l.gHow = g.how;
    }
    if (!l.chPicked) {
      const r = routeOf(l.g, set());
      l.ch = r.pick;
    }
  }
  function guardOf(l) {
    const K = window.SSKeep;
    const out = [];
    if (K && K.alreadyFor)
      K.alreadyFor({ code: l.isbn, title: l.title }).forEach(x =>
        out.push(K.lineText ? K.lineText(x) : 'Already ordered ' + x.qty),
      );
    const mine = customers().flatMap(c =>
      (c.orders || [])
        .filter(
          o =>
            ['To order', 'Ordered', 'Arrived'].includes(o.status) &&
            l.isbn &&
            String(o.item).replace(/[\s-]/g, '').includes(l.isbn) &&
            !String(o.fromList || '').includes(l.id),
        )
        .map(
          o => c.n + ' already has a special order for this (' + o.status.toLowerCase() + ', ' + A.fmtDate(o.at) + ').',
        ),
    );
    return out.concat(mine);
  }

  // ---------- screens ----------
  function listsView(v) {
    const id = A.param && A.param();
    if (id) {
      const x = L().lists.find(y => y.id === id);
      if (x) return one(v, x);
    }
    v.append(
      head(
        'Ordering · ' + A.site().name,
        "Order a customer's list",
        'A Christmas list, a class list, "one book for each grandkid": shelf first, then the right vendor, the margin, and whether it gets here in time.',
      ),
    );
    v.append(
      h(
        'p',
        null,
        h('a', { class: 'btn ghost sm', href: '#/tobuy' }, '🧺 Running order list: everything waiting, by vendor'),
      ),
    );
    v.append(startCard());
    const open = L()
      .lists.filter(x => !x.done)
      .sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    if (open.length)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Lists in progress'),
          h(
            'div',
            { class: 'list' },
            open.map(x => {
              const n = x.lines.length,
                ordered = x.lines.filter(l => l.placed || l.do !== 'order').length;
              return h(
                'a',
                { class: 'item', href: '#/listorder/' + x.id },
                h('b', null, x.cust || 'Customer'),
                h(
                  'span',
                  { class: 'small muted' },
                  n +
                    ' book' +
                    (n === 1 ? '' : 's') +
                    ' · ' +
                    ordered +
                    ' done' +
                    (x.needBy ? ' · needed by ' + A.fmtDate(x.needBy) : '') +
                    ' · started ' +
                    A.fmtDate(x.at),
                ),
              );
            }),
          ),
        ),
      );
    const done = L().lists.filter(x => x.done);
    if (done.length)
      v.append(
        h(
          'details',
          { class: 'card soft' },
          h('summary', null, done.length + ' finished list' + (done.length === 1 ? '' : 's')),
          h(
            'div',
            { class: 'list' },
            done
              .slice(-20)
              .reverse()
              .map(x =>
                h(
                  'a',
                  { class: 'item', href: '#/listorder/' + x.id },
                  h('b', null, x.cust),
                  h('span', { class: 'small muted' }, x.lines.length + ' books · ' + A.fmtDate(x.at)),
                ),
              ),
          ),
        ),
      );
    v.append(rulesCard());
  }
  // The order behind this list was scanned in at the counter before anyone marked the book bought.
  const cameAlready = x =>
    !!x.fromWant &&
    x.lines.some(l => l.do === 'order' && !l.placed) &&
    ((S().wants || {}).list || []).some(w => w && w.id === x.fromWant && w.arrivedAt);
  function startCard() {
    const names = customers().map(c => c.n);
    const ta = h('textarea', {
      name: 'list',
      rows: '7',
      placeholder: 'Ana: The Lake Road\nBen - Winter Birds\n9780000000019\nCora: Garden Year\nDad: Moon Harbor 3',
      'aria-label': 'The list, one book per line',
    });
    const cam = h('div', { class: 'camwrap' });
    const addCode = code => {
      const i = isbn13(code) || A.scanner.clean(code);
      ta.value = (ta.value.trim() ? ta.value.replace(/\s*$/, '\n') : '') + i;
      toast('Added ' + i);
    };
    const f = h(
      'form',
      { class: 'card grid' },
      h('h2', null, 'Start a list'),
      hint(
        'Type it the way the customer said it. A name before ":" is who the book is for. ISBNs, "x2" and "by Author" are understood. You can paste a spreadsheet too.',
      ),
      h(
        'label',
        { class: 'f' },
        "Customer (who's paying)",
        h('input', {
          type: 'text',
          name: 'cust',
          required: true,
          maxlength: '80',
          list: 'loCust',
          autocomplete: 'off',
        }),
      ),
      h(
        'datalist',
        { id: 'loCust' },
        names.map(n => h('option', { value: n })),
      ),
      h('label', { class: 'f' }, 'Needed by', h('input', { type: 'date', name: 'need' })),
      h('label', { class: 'f' }, 'The list', ta),
      A.scanner
        ? h(
            'div',
            { class: 'row' },
            A.scanner.camButton(addCode, cam, { camText: '📷 Scan books' }),
            h('span', { class: 'small muted' }, 'or scan with the barcode scanner'),
          )
        : null,
      cam,
      h('button', { class: 'btn', type: 'submit' }, 'Check the list'),
    );
    if (A.scanner) A.scanner.listen(f, addCode);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const d = new FormData(f),
        rows = parseList(ta.value);
      if (!rows.length) return toast('Add at least one book');
      const x = {
        id: uid(),
        at: today(),
        by: A.me(),
        cust: String(d.get('cust')).trim(),
        needBy: String(d.get('need') || ''),
        lines: rows.map(r => Object.assign({ id: uid(), do: '' }, r)),
      };
      L().lists.push(x);
      A.save();
      A.go('listorder/' + x.id);
      for (const l of x.lines) {
        await resolve(x, l);
      }
      A.save();
      A.route();
    });
    return f;
  }

  function one(v, x) {
    const st = set();
    v.append(h('div', { class: 'row' }, h('a', { class: 'linkbtn small', href: '#/listorder' }, '← All lists')));
    v.append(
      head(
        'Customer list · ' + A.site().name,
        x.cust,
        (x.needBy ? 'Needed by ' + A.fmtDate(x.needBy) + ' · ' : '') +
          x.lines.length +
          ' book' +
          (x.lines.length === 1 ? '' : 's') +
          ' · started ' +
          A.fmtDate(x.at),
      ),
    );
    if (x.lines.some(l => l.busy)) v.append(h('p', { class: 'muted' }, 'Checking the shelf and the vendors…'));
    const t = totals(x.lines, st);
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'The whole list'),
        cameAlready(x)
          ? h(
              'p',
              { class: 'soft' },
              h('b', null, "This book already came in. Don't buy it again. "),
              'Someone marked it here at the counter. You can mark this list finished.',
            )
          : null,
        h(
          'p',
          null,
          'Cost ' +
            money(t.cost) +
            ' · sales ' +
            money(t.sales) +
            ' · margin ' +
            pct(t.margin) +
            (t.unknown ? ' · ' + t.unknown + ' line' + (t.unknown === 1 ? '' : 's') + ' still need a cost' : ''),
        ),
        t.margin != null && t.margin < targetOf(st)
          ? h(
              'p',
              { class: 'small' },
              h('b', null, 'Under your ' + pct(targetOf(st)) + ' target overall. '),
              'The lines below say which books pull it down and what price fixes each.',
            )
          : null,
        hint(
          'Shelf first: anything we have is pulled for the customer, so we only order the gaps. Then each book goes to the vendor your rules pick.',
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'label',
            { class: 'f' },
            'Needed by',
            (() => {
              const i = h('input', { type: 'date', value: x.needBy || '' });
              i.addEventListener('change', () => {
                x.needBy = i.value;
                A.save();
                A.route();
              });
              return i;
            })(),
          ),
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: async () => {
                for (const l of x.lines.filter(l => !l.placed)) {
                  await resolve(x, l);
                }
                A.save();
                A.route();
              },
            },
            'Check the shelf again',
          ),
        ),
      ),
    );
    x.lines.forEach(l => v.append(lineCard(x, l)));
    v.append(addLineCard(x));
    v.append(sheetsCard(x));
    v.append(
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () =>
              A.download(
                'list-' + norm(x.cust).replace(/ /g, '-') + '-' + x.at + '.csv',
                'text/csv',
                A.toCsv(
                  [
                    [
                      'For',
                      'Asked',
                      'Title',
                      'ISBN',
                      'Publisher',
                      'Do',
                      'Vendor',
                      'Cost',
                      'Price',
                      'Margin',
                      'Arrives',
                      'Order #',
                    ],
                  ].concat(
                    x.lines.map(l => {
                      const m = marginOf(l, st);
                      return [
                        l.forWho,
                        l.ask,
                        l.title,
                        l.isbn,
                        (GROUPS[l.g] || {}).t || '',
                        l.do,
                        chan(st, l.ch).t,
                        m.cost == null ? '' : m.cost.toFixed(2),
                        m.price ? m.price.toFixed(2) : '',
                        pct(m.margin),
                        l.do === 'order' ? arrival(l.placedOn || x.at, leadFor(st, l.ch, l.g), '').at : '',
                        l.ref || '',
                      ];
                    }),
                  ),
                ),
              ),
          },
          'Download the list (.csv)',
        ),
        isMgr()
          ? h(
              'button',
              {
                class: 'btn quiet sm',
                type: 'button',
                onclick: () => {
                  x.done = !x.done;
                  A.save();
                  A.route();
                },
              },
              x.done ? 'Reopen this list' : 'Mark the list finished',
            )
          : null,
        isMgr() && !x.lines.some(l => l.placed)
          ? h(
              'button',
              {
                class: 'btn quiet sm',
                type: 'button',
                onclick: () => {
                  if (!confirm('Delete this list? Nothing was ordered from it.')) return;
                  L().lists.splice(L().lists.indexOf(x), 1);
                  A.save();
                  location.hash = '#/listorder';
                },
              },
              'Delete',
            )
          : null,
      ),
    );
  }

  const DO = [
    ['order', 'Order'],
    ['shelf', 'From shelf'],
    ['sold', 'Sold now'],
    ['skip', 'Skip'],
  ];
  function lineCard(x, l) {
    const st = set(),
      mg = marginOf(l, st),
      c = chan(st, l.ch),
      r = routeOf(l.g || 'other', st);
    const save = () => {
      A.save();
      A.route();
    };
    const card = h('div', { class: 'card lo-line' + (l.placed ? ' soft' : '') });
    card.append(
      h(
        'div',
        { class: 'row' },
        l.forWho ? h('span', { class: 'chip' }, 'For ' + l.forWho) : null,
        h('b', null, l.title || l.ask || '(no title)'),
        l.qty > 1 ? h('span', { class: 'chip' }, '× ' + l.qty) : null,
        l.placed ? h('span', { class: 'chip calm' }, 'Ordered' + (l.ref ? ' · ' + l.ref : '')) : null,
      ),
    );
    if (l.ask && l.ask !== l.title) card.append(h('p', { class: 'small muted' }, 'Asked for: ' + l.ask));
    // edition
    const isbnIn = h('input', {
      type: 'text',
      inputmode: 'numeric',
      value: l.isbn || '',
      maxlength: '17',
      'aria-label': 'ISBN',
      placeholder: 'ISBN',
      style: 'max-width:11rem',
    });
    isbnIn.addEventListener('change', async () => {
      const i = isbn13(isbnIn.value);
      if (!i) return toast("That isn't a valid ISBN");
      l.isbn = i;
      l.pub = '';
      l.gPicked = false;
      l.chPicked = false;
      await resolve(x, l);
      save();
    });
    const ed = h(
      'div',
      { class: 'row' },
      h('span', { class: 'small' }, 'Edition '),
      isbnIn,
      l.author ? h('span', { class: 'small muted' }, l.author) : null,
    );
    if (!l.placed && l.cands && l.cands.length && !l.isbn)
      card.append(
        h(
          'div',
          { class: 'lo-cands' },
          h(
            'p',
            { class: 'small' },
            h('b', null, 'Pick the edition. '),
            "From Open Library; check the cover and format with the customer's note.",
          ),
          h(
            'div',
            { class: 'list' },
            l.cands.map(cd =>
              h(
                'div',
                { class: 'item' },
                h(
                  'span',
                  null,
                  cd.title +
                    (cd.author ? ', ' + cd.author : '') +
                    (cd.pub ? ' · ' + cd.pub : '') +
                    (cd.year ? ' · ' + cd.year : ''),
                ),
                h(
                  'div',
                  { class: 'row' },
                  cd.isbns.slice(0, 4).map(i =>
                    h(
                      'button',
                      {
                        class: 'btn quiet sm',
                        type: 'button',
                        onclick: async () => {
                          l.isbn = i;
                          l.title = cd.title;
                          l.author = l.author || cd.author;
                          l.pub = cd.pub;
                          l.gPicked = false;
                          l.chPicked = false;
                          await resolve(x, l);
                          save();
                        },
                      },
                      i,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    else if (!l.isbn && !l.placed)
      card.append(
        h(
          'p',
          { class: 'small' },
          'No ISBN yet. Type or scan it, or look it up: ',
          ['amazon', 'prh'].map(k =>
            h(
              'a',
              { class: 'linkbtn small', href: CHANNELS[k].site(l.title || l.ask), target: '_blank', rel: 'noopener' },
              CHANNELS[k].t + ' ',
            ),
          ),
          '.',
        ),
      );
    if (!l.placed) card.append(ed);
    else card.append(h('p', { class: 'small muted' }, (l.isbn || '') + (l.author ? ' · ' + l.author : '')));
    // shelf
    const shelfTxt =
      l.shelf > 0
        ? 'On the shelf: ' + l.shelf + ' (Shopify)'
        : l.shelf === 0
          ? 'Not on the shelf (Shopify: 0' + (l.shelfFrom === 'not in Shopify' ? ', not in the store yet' : '') + ')'
          : l.shelfNames
            ? 'Several matches in Shopify: ' + l.shelfNames.join('; ')
            : 'Shelf count unknown: add the ISBN, or glance at the shelf.';
    card.append(h('p', { class: 'small' }, '📚 ' + shelfTxt));
    if (!l.placed) {
      const seg = h(
        'div',
        { class: 'seg', role: 'group', 'aria-label': 'What to do with this book' },
        DO.map(([k, t]) =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(l.do === k),
              onclick: () => {
                l.do = k;
                save();
              },
            },
            t,
          ),
        ),
      );
      card.append(seg);
      if (l.do === 'shelf')
        card.append(
          hint(
            "Pull it now and put it on the hold shelf with the customer's name. It becomes a pickup, so it can't be sold twice.",
          ),
        );
      if (l.do === 'sold') card.append(hint('Already rung up at the register: nothing to order.'));
    }
    const g = guardOf(l);
    if (g.length && l.do === 'order' && !l.placed)
      card.append(
        h(
          'div',
          { class: 'guard', role: 'status' },
          g.map(t => h('p', { class: 'guard-line' }, t)),
        ),
      );
    if (l.do !== 'order' && !l.placed) {
      card.append(priceRow(l, mg, st, save));
      return card;
    }
    // publisher and vendor
    const gSel = h(
      'select',
      { 'aria-label': 'Publisher' },
      Object.entries(GROUPS).map(([k, gg]) => h('option', { value: k, selected: k === l.g }, gg.t)),
    );
    gSel.addEventListener('change', () => {
      l.g = gSel.value;
      l.gPicked = true;
      l.gHow = 'picked';
      l.chPicked = false;
      reroute(l);
      save();
    });
    const order = (st.routes && st.routes[l.g]) || ROUTES[l.g] || ROUTES.other;
    const opts = [...new Set(order.concat(Object.keys(CHANNELS)))];
    const cSel = h(
      'select',
      { 'aria-label': 'Buy from' },
      opts.map(k => {
        const cc = chan(st, k);
        return h(
          'option',
          { value: k, selected: k === l.ch, disabled: !cc.open },
          cc.t + (cc.open ? '' : ' (not open)'),
        );
      }),
    );
    cSel.addEventListener('change', () => {
      l.ch = cSel.value;
      l.chPicked = true;
      l.costTyped = null;
      l.newOk = false;
      save();
    });
    if (!l.placed) {
      card.append(
        h(
          'div',
          { class: 'row' },
          h('label', { class: 'f' }, 'Publisher', gSel),
          h('label', { class: 'f' }, 'Buy from', cSel),
        ),
        h(
          'p',
          { class: 'small muted' },
          (GROUPS[l.g] || {}).t +
            ((GROUPS[l.g] || {}).also ? ' (' + GROUPS[l.g].also + ')' : '') +
            (l.gHow ? ', from the ' + l.gHow : '') +
            '. ' +
            (r.skipped.length ? r.skipped.map(s => chan(st, s.id).t + ' skipped: ' + s.why).join('; ') + '. ' : '') +
            (c.note || ''),
        ),
      );
      card.append(trailBox(l, save));
      const waitFor = r.skipped.filter(y => !blocked(chan(st, y.id).t) && y.id !== l.ch)[0];
      if (waitFor)
        card.append(
          h(
            'p',
            { class: 'small' },
            h(
              'button',
              {
                class: 'btn quiet sm',
                type: 'button',
                onclick: () => {
                  l.ch = waitFor.id;
                  l.chPicked = true;
                  l.costTyped = null;
                  save();
                },
              },
              'Wait for ' + chan(st, waitFor.id).t.replace(/ \(.*\)$/, '') + ' instead',
            ),
            ' ',
            h('span', { class: 'muted' }, 'better margin; it goes on the running order list until the account opens'),
          ),
        );
    } else card.append(h('p', { class: 'small' }, 'From ' + c.t + ' · ordered ' + A.fmtDate(l.placedOn)));
    // cost and margin
    card.append(priceRow(l, mg, st, save));
    // condition
    if (c.market && !l.placed) {
      const cb = h('input', { type: 'checkbox', checked: !!l.newOk });
      cb.addEventListener('change', () => {
        l.newOk = cb.checked;
        save();
      });
      card.append(
        h(
          'label',
          { class: 'checkrow' },
          cb,
          'I checked the listing: a NEW copy, and the seller says no remainder mark',
        ),
      );
    }
    // arrival
    const ar = arrival(l.placedOn || today(), leadFor(st, l.ch, l.g), x.needBy);
    const fitTxt =
      { ok: 'in time', tight: "arrives the day it's needed: tight", late: 'LATE for ' + A.fmtDate(x.needBy) }[ar.fit] ||
      '';
    card.append(
      h(
        'p',
        { class: 'small' + (ar.fit === 'late' ? ' lo-late' : '') },
        '🚚 ' +
          (l.placed ? 'Expected about ' : 'If ordered today: about ') +
          A.fmtDate(ar.at) +
          (fitTxt ? ', ' + fitTxt : '') +
          ' (' +
          c.t +
          ' usually ' +
          leadFor(st, l.ch, l.g) +
          ' days)',
      ),
    );
    if (ar.fit === 'late' && !l.placed) {
      const fast = opts
        .filter(k => k !== l.ch && chan(st, k).open && !chan(st, k).market)
        .map(k => ({ k, a: arrival(today(), leadFor(st, k, l.g), x.needBy) }))
        .filter(y => y.a.fit !== 'late')
        .sort((a, b) => a.a.at.localeCompare(b.a.at))[0];
      if (fast)
        card.append(
          h(
            'p',
            { class: 'small' },
            'Faster: ' +
              chan(st, fast.k).t +
              ', about ' +
              A.fmtDate(fast.a.at) +
              (chan(st, fast.k).off == null ? ' (type its price to see the margin)' : ''),
            ' ',
            h(
              'button',
              {
                class: 'btn quiet sm',
                type: 'button',
                onclick: () => {
                  l.ch = fast.k;
                  l.chPicked = true;
                  l.costTyped = null;
                  save();
                },
              },
              'Switch',
            ),
          ),
        );
    }
    if (!l.placed) {
      const p = problems(l, st).filter(t => !/^Under \d+% margin/.test(t));
      if (p.length)
        card.append(
          h(
            'ul',
            { class: 'small lo-todo' },
            p.map(t => h('li', null, t)),
          ),
        );
    }
    return card;
  }
  const MARK = { pick: '✅', yes: '✓', late: '⏳', no: '✗', oop: '✗', skip: '–', closed: '⛔', rule: '⛔', open: '○' };
  function trailBox(l, save) {
    const st = set(),
      tr = trail(l, st),
      q = l.isbn || l.title || l.ask;
    const box = h('div', { class: 'lo-trail' }, h('p', { class: 'small' }, h('b', null, 'Checked, in your order: ')));
    const na = tr.filter(x => x.state === 'na');
    tr.filter(x => x.state !== 'na').forEach(x => {
      const c = chan(st, x.id),
        row = h(
          'div',
          { class: 'lo-check lo-' + x.state },
          h('span', { class: 'lo-mark', 'aria-hidden': 'true' }, MARK[x.state] || '○'),
          h('span', null, h('b', null, x.t.replace(/ \(.*\)$/, '')), ' ' + x.why),
        );
      if (x.state !== 'closed' && x.state !== 'rule') {
        const tools = h('span', { class: 'lo-tools' });
        if (c.site && q)
          tools.append(h('a', { class: 'linkbtn small', href: c.site(q), target: '_blank', rel: 'noopener' }, 'Look'));
        const mark = r => () => {
          l.checks = l.checks || {};
          l.checks[x.id] = { r, from: 'hand', by: A.me ? A.me() : '', on: today() };
          if ((r === 'yes' || r === 'late') && x.id !== l.ch && (x.before || !l.chPicked)) {
            l.ch = x.id;
            l.chPicked = true;
            l.costTyped = null;
            l.newOk = false;
          }
          save();
        };
        if (x.id !== l.ch && !x.after)
          tools.append(h('button', { class: 'btn quiet sm', type: 'button', onclick: mark('yes') }, 'Has it'));
        if (!x.after)
          tools.append(h('button', { class: 'btn quiet sm', type: 'button', onclick: mark('no') }, 'Not there'));
        row.append(tools);
      }
      box.append(row);
    });
    if (na.length)
      box.append(
        h(
          'p',
          { class: 'small muted' },
          'No need to check: ' +
            na.map(x => x.t.replace(/ \(.*\)$/, '')).join(', ') +
            (na.length > 1 ? " don't" : " doesn't") +
            ' sell ' +
            GROUPS[l.g].t +
            ' books.',
        ),
      );
    const un = unchecked(l, st);
    if (un.length)
      box.append(
        h(
          'p',
          { class: 'small lo-under' },
          'Not checked yet: ' +
            un.map(x => x.t.replace(/ \(.*\)$/, '')).join(', ') +
            '. Tap Look, then Has it or Not there.',
        ),
      );
    else box.append(hint('Every vendor before this one has an answer, so nothing was skipped.'));
    return box;
  }
  function priceRow(l, mg, st, save) {
    const wrap = h('div', { class: 'grid g2' });
    const listIn = h('input', {
      type: 'number',
      step: '0.01',
      min: '0',
      value: +l.list ? (+l.list).toFixed(2) : '',
      'aria-label': 'List price',
    });
    listIn.addEventListener('change', () => {
      l.list = +listIn.value || 0;
      save();
    });
    const priceIn = h('input', {
      type: 'number',
      step: '0.01',
      min: '0',
      value: l.price ? (+l.price).toFixed(2) : '',
      placeholder: 'list',
      'aria-label': 'Charge the customer',
    });
    priceIn.addEventListener('change', () => {
      l.price = +priceIn.value || null;
      save();
    });
    wrap.append(
      h('label', { class: 'f' }, 'List price ($)', listIn),
      h('label', { class: 'f' }, 'Charge ($, empty = list)', priceIn),
    );
    if (l.do === 'order') {
      const costIn = h('input', {
        type: 'number',
        step: '0.01',
        min: '0',
        value: l.costTyped != null && l.costTyped !== '' ? (+l.costTyped).toFixed(2) : '',
        placeholder: mg.cost != null && mg.src !== 'typed' ? mg.cost.toFixed(2) : 'type it',
        'aria-label': 'Your cost',
      });
      costIn.addEventListener('change', () => {
        l.costTyped = costIn.value === '' ? null : +costIn.value;
        save();
      });
      if (!l.placed)
        wrap.append(
          h('label', { class: 'f' }, 'Your cost ($)' + (mg.src && mg.src !== 'typed' ? ', ' + mg.src : ''), costIn),
        );
    }
    const out = h('div', null, wrap);
    if (l.do === 'order' && mg.margin != null) {
      out.append(
        h(
          'p',
          { class: 'small' + (mg.ok ? '' : ' lo-under') },
          'Cost ' +
            money(mg.cost) +
            ' · charge ' +
            money(mg.price) +
            ' · margin ' +
            pct(mg.margin) +
            (mg.ok ? ' ✓' : ' · under ' + pct(mg.target) + ': ' + money(mg.need) + ' reaches it'),
          !mg.ok && !l.placed
            ? h(
                'button',
                {
                  class: 'btn quiet sm',
                  type: 'button',
                  onclick: () => {
                    l.price = mg.need;
                    save();
                  },
                },
                'Charge ' + money(mg.need),
              )
            : null,
        ),
      );
      if (!mg.ok && !l.placed) {
        const cb = h('input', { type: 'checkbox', checked: !!l.underOk });
        cb.addEventListener('change', () => {
          l.underOk = cb.checked;
          save();
        });
        out.append(
          h(
            'label',
            { class: 'checkrow' },
            cb,
            'OK under target for this one (a regular, a gift for the list, or worth it to keep them)',
          ),
        );
      }
    }
    return out;
  }
  function addLineCard(x) {
    const i = h('input', {
      type: 'text',
      maxlength: '160',
      placeholder: 'Cora: Garden Year',
      'aria-label': 'Add a book',
    });
    const f = h('form', { class: 'row' }, i, h('button', { class: 'btn sm', type: 'submit' }, 'Add'));
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const r = parseLine(i.value);
      if (!r) return;
      const l = Object.assign({ id: uid(), do: '' }, r);
      x.lines.push(l);
      i.value = '';
      await resolve(x, l);
      A.save();
      A.route();
    });
    return h('div', { class: 'card soft' }, h('h3', null, 'Add a book they remembered'), f);
  }

  // ---------- order sheets, one per vendor; the owner places the order on the vendor's site ----------
  function sheetsCard(x) {
    const st = set(),
      sh = sheets(x.lines, st),
      box = h('div', { class: 'card' }, h('h2', null, 'Order sheets'));
    const keys = Object.keys(sh);
    if (!keys.length) {
      box.append(
        h(
          'p',
          null,
          x.lines.some(l => l.placed)
            ? 'Everything to order has been ordered.'
            : 'Nothing to order: every book is on the shelf, sold or skipped.',
        ),
      );
    }
    box.append(
      hint(
        "One sheet per vendor. Place the order on the vendor's own site (the app never logs in for you), then type the order number here. That makes each book a special order for " +
          x.cust +
          ' and puts it in the order log, so you get told when it ships and arrives.',
      ),
    );
    keys.forEach(k => {
      const s = sh[k],
        c = chan(st, k),
        lines = x.lines.filter(l => l.do === 'order' && !l.placed && l.ch === k);
      const issues = lines.flatMap(l =>
        problems(l, st).map(p => (l.forWho ? l.forWho + ': ' : '') + (l.title || l.ask) + ': ' + p),
      );
      const card = h(
        'div',
        { class: 'item lo-sheet' },
        h(
          'div',
          { class: 'row' },
          h('b', null, c.t),
          h(
            'span',
            { class: 'small muted' },
            s.rows.reduce((a, r) => a + r.qty, 0) +
              ' books · cost ' +
              money(s.cost) +
              (s.missing ? ' + ' + s.missing + ' to price' : '') +
              ' · sales ' +
              money(s.sales),
          ),
        ),
      );
      card.append(
        h(
          'pre',
          { class: 'small lo-pre' },
          s.kind === 'paste'
            ? s.paste
            : s.kind === 'cart'
              ? s.rows.map(r => (r.isbn10 || r.isbn || '?') + ' · ' + r.title + ' × ' + r.qty).join('\n')
              : s.text,
        ),
      );
      const tools = h('div', { class: 'row' });
      if (s.kind === 'paste')
        tools.append(
          h(
            'button',
            { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(s.paste, e.target) },
            'Copy the PRH paste',
          ),
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: () =>
                A.download(
                  'prh-paste-' + norm(x.cust).replace(/ /g, '-') + '-' + today() + '.txt',
                  'text/plain',
                  s.paste + '\n',
                ),
            },
            'Download .txt',
          ),
        );
      if (s.kind === 'cart') {
        tools.append(
          h(
            'button',
            { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(s.cart, e.target) },
            'Copy the cart list',
          ),
        );
        s.rows
          .filter(r => r.isbn10 || r.isbn)
          .forEach(r =>
            tools.append(
              h(
                'a',
                {
                  class: 'btn quiet sm',
                  href: 'https://www.amazon.com/dp/' + (r.isbn10 || r.isbn),
                  target: '_blank',
                  rel: 'noopener',
                },
                'Open ' + r.title.slice(0, 24),
              ),
            ),
          );
      }
      if (s.kind === 'list')
        tools.append(
          h(
            'button',
            { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(s.text, e.target) },
            'Copy the list',
          ),
        );
      card.append(tools);
      if (issues.length)
        card.append(
          h(
            'ul',
            { class: 'small lo-todo' },
            issues.map(t => h('li', null, t)),
          ),
        );
      if (!c.open)
        card.append(
          h(
            'p',
            { class: 'small' },
            h('b', null, 'Waiting: '),
            (c.why || 'account not open') + '. These books stay on the ',
            h('a', { href: '#/tobuy' }, 'running order list'),
            ' and go in one order when it opens.',
          ),
        );
      else if (isMgr()) {
        const ref = h('input', {
          type: 'text',
          maxlength: '40',
          placeholder: 'Order number from ' + c.t.replace(/ \(.*\)$/, ''),
          'aria-label': 'Order number',
        });
        const go = h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            disabled: issues.length ? true : null,
            onclick: () => placed(x, k, lines, ref.value.trim()),
          },
          'I placed this order',
        );
        card.append(h('div', { class: 'row' }, ref, go));
        if (issues.length) card.append(h('p', { class: 'small muted' }, 'Fix the lines above first.'));
      } else
        card.append(
          h('p', { class: 'small muted' }, 'The owner or store manager places orders. This sheet is ready for them.'),
        );
      box.append(card);
    });
    // shelf lines: hold them
    const shelf = x.lines.filter(l => l.do === 'shelf' && !l.placed);
    if (shelf.length) {
      box.append(
        h(
          'div',
          { class: 'item' },
          h('b', null, 'Pull from the shelf'),
          h(
            'ul',
            null,
            shelf.map(l =>
              h('li', null, (l.forWho ? l.forWho + ': ' : '') + (l.title || l.ask) + (l.qty > 1 ? ' × ' + l.qty : '')),
            ),
          ),
          h(
            'button',
            { class: 'btn sm', type: 'button', onclick: () => pulled(x, shelf) },
            'Pulled and on the hold shelf',
          ),
        ),
      );
    }
    return box;
  }
  function custFor(x) {
    const list = customers();
    let c = A.custMatch(list, x.cust, x.contact);
    if (!c && A.peopleData) {
      c = {
        id: uid(),
        n: x.cust,
        email: '',
        phone: '',
        bday: '',
        likes: '',
        consent: false,
        notes: A.custTwinNote(list, x.cust),
        orders: [],
        since: today(),
      };
      list.push(c);
    }
    if (c) c.orders = c.orders || [];
    // the phone or email from the counter request, so there is a way to tell them it's in
    if (c && x.contact && !c.phone && !c.email) c[/@/.test(x.contact) ? 'email' : 'phone'] = x.contact;
    return c;
  }
  const itemText = l => (l.title || l.ask) + (l.isbn ? ' (' + l.isbn + ')' : '') + (l.forWho ? ' for ' + l.forWho : '');
  // Money taken on the list follows its books, or pickup would charge for them again (Dec 24). The books share what the
  // customer paid, up to each price; what is left waits for the lines not placed yet.
  function paidOnto(x, c) {
    if (!c || !(+x.paid > 0)) return;
    const mine = c.orders.filter(o => String(o.fromList || '').startsWith(x.id + ':'));
    let left = Math.round((+x.paid - mine.reduce((a, o) => a + (+o.paid || 0), 0)) * 100);
    mine
      .filter(o => !o.paid && !['Picked up', 'Not coming'].includes(o.status))
      .forEach(o => {
        const part = Math.min(left, Math.round((+o.price || 0) * 100));
        if (part <= 0) return;
        o.paid = part / 100;
        left -= part;
      });
  }
  function placed(x, k, lines, ref, quiet) {
    if (
      !quiet &&
      !ref &&
      !confirm(
        'No order number? The app can still track it, but matching the ship email is easier with one. Save anyway?',
      )
    )
      return;
    const st = set(),
      c = custFor(x),
      d = today(),
      ven = chan(st, k).t;
    lines.forEach(l => {
      const mg = marginOf(l, st),
        n = +l.qty || 1;
      l.placed = true;
      l.placedOn = d;
      l.ref = ref;
      l.cost = mg.cost;
      l.charged = mg.price;
      if (c)
        for (let i = 0; i < n; i++)
          c.orders.push({
            id: uid(),
            at: d,
            item: itemText(l),
            ven,
            cost: mg.cost || 0,
            ship: 0,
            price: mg.price || 0,
            status: 'Ordered',
            noret: false,
            paid: 0, // filled in below from what they paid on the list
            needBy: x.needBy || '',
            when: { 'To order': x.at, Ordered: d },
            contacts: [],
            orderRef: ref,
            fromList: x.id + ':' + l.id,
            expect: arrival(d, leadFor(st, k, l.g), '').at,
          });
    });
    paidOnto(x, c);
    if (quiet) return;
    // one order in the order log, so the already-ordered guard, ship emails and "Tell the customer" all see it
    if (window.SSAllIn && SSAllIn.addNotices) {
      const rows = sheets(
        lines.map(l => Object.assign({}, l, { placed: false })),
        st,
      )[k];
      SSAllIn.addNotices(
        [
          {
            kind: 'order',
            ven,
            order: ref,
            po: '',
            date: d,
            lines: (rows ? rows.rows : []).map(r => ({ code: r.isbn || 't:' + norm(r.title), t: r.title, qty: r.qty })),
            special: x.cust,
          },
        ],
        'list',
      );
    }
    A.timing && A.timing.unit(lines.length);
    A.save();
    toast(
      ven + ' order saved: ' + lines.length + ' special order' + (lines.length === 1 ? '' : 's') + ' for ' + x.cust,
    );
    A.route();
  }
  function pulled(x, shelf) {
    const c = custFor(x),
      d = today();
    shelf.forEach(l => {
      const mg = marginOf(l, set());
      l.placed = true;
      l.placedOn = d;
      l.ref = 'shelf';
      if (c)
        c.orders.push({
          id: uid(),
          at: d,
          item: itemText(l),
          ven: 'From the shelf',
          cost: 0,
          ship: 0,
          price: mg.price || 0,
          status: 'Arrived',
          noret: false,
          paid: 0,
          when: { Arrived: d },
          contacts: [],
          orderRef: '',
          fromList: x.id + ':' + l.id,
        });
    });
    paidOnto(x, c);
    A.save();
    toast(shelf.length + ' on the hold shelf for ' + x.cust);
    A.route();
  }

  // ---------- the running order list (#/tobuy) ----------
  function Q() {
    const m = L();
    m.queue = m.queue || [];
    return m.queue;
  }
  function gather() {
    const st = set(),
      out = [];
    L()
      .lists.filter(x => !x.done)
      .forEach(x =>
        x.lines
          .filter(l => l.do === 'order' && !l.placed)
          .forEach(l => {
            const mg = marginOf(l, st);
            out.push({
              kind: 'list',
              key: 'l:' + l.id,
              x,
              l,
              ch: l.ch,
              isbn: l.isbn,
              title: l.title || l.ask,
              qty: +l.qty || 1,
              cost: mg.cost,
              forWho: l.forWho,
              who: x.cust,
              src: 'List: ' + x.cust,
              note: '',
              status: '',
            });
          }),
      );
    customers().forEach(c =>
      (c.orders || [])
        .filter(o => o.status === 'To order' && !o.fromList)
        .forEach(o => {
          const i = (String(o.item).match(/97[89][\d-]{10,14}/) || [])[0],
            isbn = i ? isbn13(i) : '';
          out.push({
            kind: 'special',
            key: 's:' + o.id,
            c,
            o,
            ch: vendorOf(o.ven) || preferred(isbn, '', st),
            isbn,
            title: String(o.item).replace(/\s*\(97[89][\d-]+\)/, ''),
            qty: 1,
            cost: +o.cost || null,
            who: c.n,
            src: 'Special order: ' + c.n,
            note: '',
            status: '',
          });
        }),
    );
    Q()
      .filter(it => !it.placed && !it.gone)
      .forEach(it =>
        out.push(Object.assign({ kind: 'item', key: 'q:' + it.id, it }, it, { src: it.src || 'Added by hand' })),
      );
    return out;
  }
  function guardText(it) {
    const K = window.SSKeep;
    if (!K || !K.alreadyFor) return [];
    return K.alreadyFor({ code: it.isbn, title: it.title }).map(x =>
      K.lineText ? K.lineText(x) : 'Already ordered ' + x.qty,
    );
  }
  function moveTo(it, k) {
    if (it.kind === 'list') {
      it.l.ch = k;
      it.l.chPicked = true;
      it.l.costTyped = null;
    } else if (it.kind === 'special') it.o.ven = chan(set(), k).t;
    else it.it.ch = k;
  }
  function placeBatch(k, items, ref, total) {
    A.timing && A.timing.unit((items || []).length);
    if (
      !ref &&
      !confirm(
        'No order number? The app can still track it, but matching the ship email is easier with one. Save anyway?',
      )
    )
      return;
    const st = set(),
      d = today(),
      ven = chan(st, k).t;
    const byList = new Map();
    items
      .filter(i => i.kind === 'list')
      .forEach(i => {
        if (!byList.has(i.x)) byList.set(i.x, []);
        byList.get(i.x).push(i.l);
      });
    byList.forEach((ls, x) => placed(x, k, ls, ref, true));
    items
      .filter(i => i.kind === 'special')
      .forEach(i => {
        Object.assign(i.o, { status: 'Ordered', ven, orderRef: ref });
        i.o.when = Object.assign({}, i.o.when, { Ordered: d });
      });
    items.filter(i => i.kind === 'item').forEach(i => Object.assign(i.it, { placed: true, ref, on: d }));
    // buying-p20 (p48 #4): the order's total goes into Buying budget's "Spent or promised" (shared, every device);
    // its lines are then not counted a second time from their own prices
    if (+total > 0 && A.buyCommit) {
      A.buyCommit({ t: ven + (ref ? ' ' + ref : ''), amt: +total, pay: 'terms', ref });
      items.filter(i => i.kind === 'item').forEach(i => (i.it.totalTyped = true));
    }
    const lines = [];
    items.forEach(i => {
      const code = i.isbn || 't:' + norm(i.title),
        have = lines.find(z => z.code === code);
      if (have) have.qty += i.qty;
      else lines.push({ code, t: i.title, qty: i.qty });
    });
    if (window.SSAllIn && SSAllIn.addNotices)
      SSAllIn.addNotices([{ kind: 'order', ven, order: ref, po: '', date: d, lines }], 'list');
    A.save();
    toast(ven + ' order saved: ' + items.length + ' line' + (items.length === 1 ? '' : 's'));
    A.route();
  }
  function tobuyView(v) {
    const st = set();
    v.append(
      head(
        'Ordering · ' + A.site().name,
        'Running order list',
        "Everything waiting to be ordered, by vendor: customer lists, special orders, restock and counter asks. A vendor that isn't open yet keeps its books waiting, so they go in one order when it opens.",
      ),
    );
    const hv = hint(
      "Each vendor below is one order. Open vendors are ready now; the rest wait (Faire until the bill is paid, new accounts until they're approved). Lines warn you when the book is already on order somewhere.",
    );
    if (hv) v.append(hv);
    (A.tobuyTop || []).forEach(f => {
      try {
        f(v);
      } catch (e) {
        console.warn(e);
      }
    });
    const all = gather(),
      groups = queueGroups(all, st);
    // buy-p16 (p36 #3): the whole list in dollars, against the spring buying budget when one is saved (buybudget.js)
    if (all.length && isMgr()) {
      const tot = groups.reduce((a, g) => a + g.cost, 0),
        un = groups.reduce((a, g) => a + g.unpriced, 0),
        sp = A.springBudget && A.springBudget();
      v.append(
        h(
          'p',
          { class: 'msg lo-total' },
          h('b', null, 'Order total: ' + money(tot) + (sp ? ' of your ' + money(sp.amt) + ' spring budget' : '')),
          un ? ' (+ ' + un + ' not priced yet)' : '',
          ' · ',
          h('a', { href: '#/buybudget' }, 'Buying budget ›'),
        ),
      );
    }
    if (!all.length)
      v.append(
        h(
          'div',
          { class: 'card' },
          h(
            'p',
            null,
            'Nothing waiting. Add books below, start a ',
            h('a', { href: '#/listorder' }, 'customer list'),
            ', or load a restock sheet.',
          ),
        ),
      );
    groups.forEach(gr => {
      const c = chan(st, gr.ch),
        card = h('div', { class: 'card' + (gr.open ? '' : ' soft') });
      card.append(
        h(
          'div',
          { class: 'row' },
          h('h2', null, c.t),
          h(
            'span',
            { class: 'chip ' + (gr.open ? 'calm' : 'amber') },
            gr.open ? 'Ready to order' : 'Waiting: ' + gr.why,
          ),
          // buying-p20 (p48 #8): Vendors says otherwise: one tap there settles both
          gr.open && A.vendorFor && A.vendorFor(c.t) && A.vendorFor(c.t).status !== 'Active'
            ? h('a', { class: 'chip amber', href: '#/vendors' }, 'Vendors says: ' + A.vendorFor(c.t).status + ' ›')
            : null,
        ),
        h(
          'p',
          { class: 'small' },
          gr.items.length +
            ' line' +
            (gr.items.length === 1 ? '' : 's') +
            ' · ' +
            gr.books +
            ' book' +
            (gr.books === 1 ? '' : 's') +
            ' · cost so far ' +
            money(gr.cost) +
            (gr.unpriced ? ' (+ ' + gr.unpriced + ' not priced yet)' : '') +
            (gr.min && gr.minBy === 'books'
              ? ' · minimum ' + gr.min + ' books' + (gr.toMin ? ': add ' + gr.toMin : ' reached ✓')
              : gr.min
                ? ' · minimum ' +
                  money(gr.min) +
                  (gr.toMin
                    ? ': ' + money(gr.toMin) + ' to go' + (gr.unpriced ? ' (price the lines to be sure)' : '')
                    : ' reached ✓')
                : '') +
            (gr.ship
              ? ' · free shipping at ' +
                money(gr.ship) +
                (gr.toShip ? ': ' + money(gr.toShip) + ' to go' : ' reached ✓')
              : ''),
        ),
        gr.toMin || gr.toShip
          ? h(
              'p',
              { class: 'small muted' },
              'Short of the ' + (gr.toMin ? 'minimum' : 'free-shipping line') + '? ',
              h('a', { href: '#/buybudget' }, 'Buying budget'),
              ' suggests what to add from this vendor, paid from the free money.',
            )
          : '',
      );
      const list = h('div', { class: 'list' });
      gr.items.forEach(it => {
        const g = guardText(it),
          row = h(
            'div',
            { class: 'item' },
            h(
              'div',
              { class: 'row' },
              h('b', null, (it.qty > 1 ? it.qty + ' × ' : '') + it.title),
              it.isbn ? h('span', { class: 'small muted' }, it.isbn) : null,
            ),
            h(
              'span',
              { class: 'small muted' },
              [it.src, it.forWho ? 'for ' + it.forWho : '', it.status, it.cost ? money(it.cost) + ' each' : '', it.note]
                .filter(Boolean)
                .join(' · '),
            ),
          );
        if (g.length)
          row.append(
            h(
              'div',
              { class: 'guard', role: 'status' },
              g.map(t => h('p', { class: 'guard-line' }, t)),
            ),
          );
        const sel = h(
          'select',
          { 'aria-label': 'Move to another vendor' },
          h('option', { value: '' }, 'Move to…'),
          Object.keys(CHANNELS)
            .filter(k => k !== gr.ch && !blocked(chan(st, k).t))
            .map(k => h('option', { value: k }, chan(st, k).t + (chan(st, k).open ? '' : ' (waits)'))),
        );
        sel.addEventListener('change', () => {
          if (!sel.value) return;
          moveTo(it, sel.value);
          A.save();
          A.route();
        });
        const tools = h('div', { class: 'row lo-qtools' }, sel);
        // buy-p16 (p36 #3): a line added by hand or pasted gets its copies and cost here (same fields: qty, cost each)
        if (it.kind === 'item' && isMgr()) {
          const qIn = h('input', {
            type: 'number',
            min: '1',
            max: '999',
            step: '1',
            value: String(+it.it.qty || 1),
            style: 'width:4.5em',
            'aria-label': 'Copies of ' + it.title,
          });
          const cIn = h('input', {
            type: 'number',
            min: '0',
            step: '0.01',
            value: +it.it.cost > 0 ? (+it.it.cost).toFixed(2) : '',
            placeholder: 'cost',
            style: 'width:6em',
            'aria-label': 'Cost each for ' + it.title,
          });
          qIn.addEventListener('change', () => {
            it.it.qty = Math.max(1, Math.min(999, Math.round(+qIn.value || 1)));
            A.save();
            A.route();
          });
          cIn.addEventListener('change', () => {
            it.it.cost = cIn.value === '' ? null : Math.max(0, Math.round(+cIn.value * 100) / 100);
            A.save();
            A.route();
          });
          tools.append(
            h('label', { class: 'small' }, 'Copies ', qIn),
            h('label', { class: 'small' }, 'Cost each $', cIn),
          );
        }
        if (it.kind === 'list')
          tools.append(h('a', { class: 'linkbtn small', href: '#/listorder/' + it.x.id }, 'Open the list'));
        if (it.kind === 'item')
          tools.append(
            h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                onclick: () => {
                  it.it.gone = true;
                  A.save();
                  A.route();
                },
              },
              'Remove',
            ),
          );
        row.append(tools);
        list.append(row);
      });
      card.append(
        gr.items.length > 12
          ? h('details', null, h('summary', null, 'Show all ' + gr.items.length + ' lines'), list)
          : list,
      );
      if (gr.open) {
        const rows = sheets(
          gr.items.map(i => ({
            do: 'order',
            id: i.key,
            ch: gr.ch,
            isbn: i.isbn,
            title: i.title,
            qty: i.qty,
            forWho: i.forWho,
            costTyped: i.cost,
          })),
          st,
        )[gr.ch];
        const text = !rows ? '' : rows.kind === 'paste' ? rows.paste : rows.kind === 'cart' ? rows.cart : rows.text;
        // buying-p20 (p48 #5): the PRH paste takes ISBNs only: lines without one are listed, not left out
        const noIsbn = rows && rows.kind === 'paste' ? rows.rows.filter(r => !r.isbn) : [];
        card.append(
          h(
            'details',
            null,
            h('summary', null, 'Order sheet' + (noIsbn.length ? ' (' + noIsbn.length + ' need an ISBN)' : '')),
            noIsbn.length
              ? h(
                  'p',
                  { class: 'small guard-line lo-noisbn' },
                  '⚠ Not in the paste, no ISBN yet: ' +
                    noIsbn.map(r => r.qty + ' × ' + r.title).join(', ') +
                    '. Find the ISBN in Title search, or order these by title.',
                )
              : null,
            h('pre', { class: 'small lo-pre' }, text),
            h('button', { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(text, e.target) }, 'Copy'),
          ),
        );
        const blockers = gr.items
          .filter(i => i.kind === 'list')
          .flatMap(i => problems(i.l, st).map(p => (i.forWho ? i.forWho + ': ' : '') + i.title + ': ' + p));
        if (blockers.length)
          card.append(
            h(
              'ul',
              { class: 'small lo-todo' },
              blockers.map(t => h('li', null, t)),
            ),
          );
        (A.tobuyGroup || []).forEach(f => {
          try {
            f(card, gr, blockers);
          } catch (e) {
            console.warn(e);
          }
        });
        if (isMgr()) {
          const ref = h('input', {
            type: 'text',
            maxlength: '40',
            placeholder: 'Order number',
            'aria-label': 'Order number',
          });
          // buying-p20 (p48 #4): the total, prefilled from the priced lines; it counts in Buying budget
          const tot = h('input', {
            type: 'number',
            min: '0',
            step: '0.01',
            placeholder: 'Order total $',
            value: gr.cost && !gr.unpriced ? String(gr.cost) : '',
            style: 'max-width:9rem',
            'aria-label': 'Order total, dollars',
          });
          card.append(
            h(
              'div',
              { class: 'row' },
              ref,
              tot,
              h(
                'button',
                {
                  class: 'btn sm',
                  type: 'button',
                  disabled: blockers.length ? true : null,
                  onclick: () => placeBatch(gr.ch, gr.items, ref.value.trim(), tot.value),
                },
                'I placed this order',
              ),
            ),
          );
        }
      } else if (isMgr()) {
        const open =
          gr.ch !== 'amazon'
            ? h(
                'button',
                {
                  class: 'btn quiet sm',
                  type: 'button',
                  onclick: () => {
                    // buying-p20 (p48 #8): Vendors' status moves too; anyone but the owner is asked first
                    if (A.vendorFor && A.vendorFor(c.t)) {
                      if (!A.vendorStatusSet(c.t, 'Active')) return;
                    } else if (
                      S().tier !== 'owner' &&
                      !confirm('The owner usually opens vendor accounts. Mark ' + c.t + ' as open anyway?')
                    )
                      return;
                    st.channels[gr.ch] = Object.assign(st.channels[gr.ch] || {}, { open: true, why: '' });
                    A.save();
                    A.route();
                  },
                },
                'The account is open now',
              )
            : null;
        const now = h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => {
              if (
                !confirm(
                  'Move all ' + gr.items.length + ' lines to Amazon Business now? Margin is usually lower there.',
                )
              )
                return;
              gr.items.forEach(i => moveTo(i, 'amazon'));
              A.save();
              A.route();
            },
          },
          'Buy all from Amazon now instead',
        );
        card.append(h('div', { class: 'row' }, open, now));
      }
      v.append(card);
    });
    v.append(addItemCard());
  }
  function addItemCard() {
    const st = set();
    const one = h('input', {
      type: 'text',
      maxlength: '160',
      placeholder: '9781974768639 After God 10 x2',
      'aria-label': 'Add a book',
    });
    const f = h('form', { class: 'row' }, one, h('button', { class: 'btn sm', type: 'submit' }, 'Add'));
    f.addEventListener('submit', e => {
      e.preventDefault();
      const r = parseLine(one.value);
      if (!r) return;
      Q().push({
        id: uid(),
        at: today(),
        by: A.me ? A.me() : '',
        isbn: r.isbn,
        title: r.title || r.isbn,
        qty: r.qty,
        forWho: r.forWho,
        ch: preferred(r.isbn, '', st),
        src: 'Added by hand',
        status: '',
        note: '',
        cost: null,
      });
      A.save();
      A.route();
    });
    const ta = h('textarea', {
      rows: '4',
      placeholder: 'Paste a sheet with ISBN, Title, Qty and Route or Vendor columns (the Dec 4 restock sheet works)',
      'aria-label': 'Paste a sheet',
    });
    const fi = h('input', { type: 'file', accept: '.csv,.tsv,.txt', 'aria-label': 'Sheet file' });
    const load = text => {
      const rows = importRows(text, st);
      if (!rows.length) return toast('No books found in that sheet');
      const have = new Set(
        Q()
          .filter(x => !x.gone && !x.placed) // already ordered is not "already here": a new sheet may want it again
          .map(x => (x.isbn || x.title) + '|' + (x.forWho || '') + '|' + (x.src || '')),
      );
      let n = 0;
      rows.forEach(r => {
        const k = (r.isbn || r.title) + '|' + (r.forWho || '') + '|' + (r.src || '');
        if (have.has(k)) return;
        have.add(k);
        Q().push(Object.assign({ id: uid(), at: today() }, r));
        n++;
      });
      A.save();
      // owner-p17 (p36 #3): name the Route names that matched no vendor, and where those lines went
      const miss = {};
      rows.forEach(r => {
        if (r.routeMiss) (miss[r.routeMiss] = miss[r.routeMiss] || new Set()).add(chan(st, r.ch).t);
      });
      const ms = Object.entries(miss).map(
        ([k, to]) =>
          '"' +
          k +
          '" isn\'t one of your vendors: ' +
          rows.filter(r => r.routeMiss === k).length +
          ' line(s) went by the ISBN rules to ' +
          [...to].join(', ') +
          '.',
      );
      toast(
        n +
          ' added' +
          (rows.length - n ? ', ' + (rows.length - n) + ' were already here' : '') +
          (ms.length
            ? '. ' + ms.join(' ') + " Change a line's vendor on the list, or add that vendor under Vendor setup."
            : ''),
        ms.length ? { first: true } : undefined,
      );
      A.route();
    };
    fi.addEventListener('change', async () => {
      const fl = fi.files[0];
      if (fl) load(await fl.text());
    });
    return h(
      'div',
      { class: 'card soft grid' },
      h('h2', null, 'Add to the list'),
      f,
      h(
        'details',
        null,
        h('summary', null, 'Load a restock or order sheet'),
        ta,
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn sm', type: 'button', onclick: () => load(ta.value) }, 'Add these'),
          fi,
        ),
        h(
          'p',
          { class: 'small muted' },
          'Lines marked "Already ordered" or "On the way" are left out. Each line goes under the vendor its Route column names, or the one your rules pick from the ISBN.',
        ),
      ),
    );
  }

  // ---------- the store's rules: target, which accounts are open, discounts, lead times ----------
  function rulesCard() {
    const st = set();
    const box = h(
      'details',
      { class: 'card soft' },
      h('summary', null, 'Your ordering rules (margin target, open accounts, discounts, lead times)'),
    );
    if (!isMgr()) {
      box.append(h('p', { class: 'small' }, 'The owner or store manager sets these.'));
      return box;
    }
    const tIn = h('input', {
      type: 'number',
      min: '0',
      max: '90',
      step: '1',
      value: String(Math.round(targetOf(st) * 100)),
      style: 'max-width:6rem',
      'aria-label': 'Margin target',
    });
    tIn.addEventListener('change', () => {
      const t = Math.min(0.9, Math.max(0, (+tIn.value || 50) / 100));
      if (A.facts && A.facts.ready())
        A.facts.set('money.margin_target', t).then(
          () => A.route(),
          e => toast(e.message),
        );
      else {
        st.target = t;
        A.save();
        A.route();
      }
    });
    const gIn = h('input', {
      type: 'number',
      min: '0',
      max: '90',
      step: '1',
      value: st.gameTarget ? String(Math.round(st.gameTarget * 100)) : '',
      placeholder: 'same',
      style: 'max-width:6rem',
      'aria-label': 'Margin target for game books',
    });
    gIn.addEventListener('change', () => {
      const v = String(gIn.value).trim();
      st.gameTarget = v === '' ? null : Math.min(0.9, Math.max(0, (+v || 0) / 100));
      A.save();
      A.route();
    });
    box.append(
      h('label', { class: 'f' }, 'Margin target for customer orders (%)', tIn),
      A.facts ? A.facts.usedLine('money.margin_target', 'listorder') : '',
      h(
        'label',
        { class: 'f' },
        'Game books (Warhammer, D&D, Pathfinder) can go lower (%), or leave empty for the same target',
        gIn,
      ),
    );
    box.append(
      h(
        'p',
        { class: 'small muted' },
        'Routing by publisher: ' +
          Object.entries(ROUTES)
            .map(([g, r]) => GROUPS[g].t + ' → ' + r.map(k => chan(st, k).t.replace(/ \(.*\)$/, '')).join(', then '))
            .join(' · ') +
          '. Never Ingram; never Book Outlet or other remainder sellers.',
      ),
    );
    Object.keys(CHANNELS).forEach(k => {
      const c = chan(st, k),
        own = (st.channels[k] = st.channels[k] || {});
      const open = h('input', { type: 'checkbox', checked: !!c.open });
      open.addEventListener('change', () => {
        own.open = open.checked;
        A.save();
        A.route();
      });
      const why = h('input', {
        type: 'text',
        maxlength: '80',
        value: own.why || '',
        placeholder: "Why it's closed (e.g. paused until the overdue bill is paid)",
      });
      why.addEventListener('change', () => {
        own.why = why.value.trim();
        A.save();
      });
      const off = h('input', {
        type: 'number',
        min: '0',
        max: '90',
        step: '1',
        value: c.off == null ? '' : String(Math.round(c.off * 100)),
        placeholder: 'type price',
        style: 'max-width:6rem',
        'aria-label': c.t + ' discount',
      });
      off.addEventListener('change', () => {
        own.off = off.value === '' ? null : Math.min(0.9, +off.value / 100);
        A.save();
      });
      const lead = h('input', {
        type: 'number',
        min: '0',
        max: '60',
        value: String(c.lead),
        style: 'max-width:5rem',
        'aria-label': c.t + ' days to arrive',
      });
      lead.addEventListener('change', () => {
        own.lead = +lead.value || 0;
        A.save();
      });
      const min = h('input', {
        type: 'number',
        min: '0',
        step: '1',
        value: c.min ? String(c.min) : '',
        placeholder: 'none',
        style: 'max-width:7rem',
        'aria-label': c.t + ' order minimum',
      });
      min.addEventListener('change', () => {
        own.min = +min.value || 0;
        A.save();
      });
      const ship = h('input', {
        type: 'number',
        min: '0',
        step: '1',
        value: c.ship ? String(c.ship) : '',
        placeholder: 'none',
        style: 'max-width:7rem',
        'aria-label': c.t + ' free shipping at',
      });
      ship.addEventListener('change', () => {
        own.ship = +ship.value || 0;
        A.save();
      });
      box.append(
        h(
          'div',
          { class: 'item' },
          h('label', { class: 'checkrow' }, open, h('b', null, c.t), ' account open'),
          h(
            'div',
            { class: 'row' },
            h('label', { class: 'f' }, 'Discount off list (%)', off),
            h('label', { class: 'f' }, 'Days to arrive', lead),
            h('label', { class: 'f' }, 'Order minimum ($)', min),
            h('label', { class: 'f' }, 'Free shipping at ($)', ship),
          ),
          c.open ? null : why,
          k === 'faire'
            ? h(
                'p',
                { class: 'small muted' },
                'Faire lead times by publisher when you leave this as is: Harper and S&S about 14 days, Scholastic 10, Hachette/Yen 7 (typical, checked Nov 2026).',
              )
            : null,
        ),
      );
    });
    box.append(
      h(
        'p',
        { class: 'small muted' },
        "What this can't do by itself: Amazon Business and eBay prices change daily and have no public price feed for a store's own business price, so you type them. Faire has no ordering API. PRH stock shows here once the PRH data feed is set up (Title search). Everything else is the store's own data and these rules: no AI.",
      ),
    );
    return box;
  }

  window.SSListOrder.ui = { Q, set: () => set(), gather, placeBatch, chan: k => chan(set(), k) };
  A.register({
    id: 'listorder',
    name: 'Customer list orders',
    what: 'Order a whole customer list (Christmas lists, class lists): shelf first, vendor by publisher rules, margin per book with the price that hits your target, arrival vs needed-by, one order sheet per vendor, then special orders with tracking.',
    tiers: ['lead', 'manager', 'owner'],
    views: {
      listorder: { t: "Order a customer's list", ic: '🎁', render: listsView, area: 'stock', group: 'Ordering' },
      tobuy: { t: 'Running order list', ic: '🧺', render: tobuyView, area: 'stock', group: 'Ordering' },
    },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      tobuy:
        'Everything waiting to be ordered, one group per vendor. Closed accounts keep their books waiting; when one opens, the whole batch is one order.',
      listorder:
        'Type or scan the list, one book per line, a name before ":" for who it\'s for. The app checks the shelf, picks the vendor by publisher, shows each book\'s margin and arrival, and makes one order sheet per vendor.',
    });
  if (window.SSAreas && SSAreas.needs)
    SSAreas.needs.push(() => {
      if (!isMgr()) return [];
      const n = L().lists.filter(x => !x.done && x.lines.some(l => l.do === 'order' && !l.placed)).length;
      return n
        ? [
            {
              t: n + ' customer list' + (n === 1 ? '' : 's') + ' with books still to order',
              href: '#/listorder',
              area: 'stock',
            },
          ]
        : [];
    });
})();
