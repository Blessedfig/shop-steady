// Who has it, what it costs us, when it gets here, and the shortest way to have it ordered.
// Christian, Dec 26 2026, with a customer at the counter: "We need a faster version of this", "Waaaaaaay faster", then "I want
// to talk in what people want, get a price and have it on the way assp, more than anything else", and "I need this all
// automated on your end as much as possible after the conversation is loaded".
//   note()   keeps every answer anyone finds (has it, doesn't, our cost) with its date, so the next ask needs no looking up.
//            fastorder.js reads it back; an old answer is shown with its age and not trusted as today's.
//   plan()   what is left to do at each seller once the owner says yes. No bookseller here takes an order from an app
//            today without an agreement (Amazon has one to apply for), so each one gets the fewest taps that exist:
//              Hachette, small presses   the email is written, he presses Send
//              Amazon                    the cart is filled, he checks out
//              Penguin Random House, Bookazine, the rest   the numbers are copied and the order page opens
// Nothing here buys anything. No passwords, no reading of sellers' pages. Amazon prices stay in the store's own data and
// are never given to the chat assistant (promised on the store's Amazon application).
// The first part has no page code: tests/sellers-test.js runs it on its own.
(function () {
  'use strict';
  const inNode = typeof module !== 'undefined' && module.exports;
  const LO = inNode ? require('./listorder.js') : window.SSListOrder;
  const WB = inNode ? require('./wantbook.js') : window.SSWantBook;
  const KEEP = 800; // books remembered per store

  const enc = encodeURIComponent;
  // The page that answers "do they have it, how much, how soon" for this book. Checked Dec 26 2026.
  const LOOK = {
    amazon: b =>
      'https://www.amazon.com/' +
      (isbn10(b.isbn) ? 'dp/' + isbn10(b.isbn) : 's?i=stripbooks&k=' + enc(b.isbn || b.title)),
    prh: () => 'https://selfservice.penguinrandomhouse.biz/',
    hbg: () => 'https://retailerportal.hbgusa.com/',
    bookazine: () => 'https://www.bookazine.com/',
    faire: b => 'https://www.faire.com/search?q=' + enc(b.title || b.isbn),
  };
  const isbn10 = i => (/^978/.test(i || '') && LO.isbn10 ? LO.isbn10(i) : '');
  const base = id => (id === 'amazonFast' ? 'amazon' : String(id || ''));
  function lookUrl(id, b) {
    const f = LOOK[base(id)];
    if (f) return f(b);
    const c = LO.CHANNELS[base(id).replace(/^u_/, '')];
    return c && c.site ? c.site(b.isbn || b.title) : '';
  }

  // ---------- remembering ----------
  // x: {t, list, pub} about the book, or {ch, r, cost, by} about one seller
  function note(seen, isbn, x, today) {
    if (!LO.isbn13(isbn)) return seen;
    const s = (seen[isbn] = seen[isbn] || { ch: {} });
    s.at = today;
    ['t', 'pub'].forEach(k => x[k] && (s[k] = String(x[k]).slice(0, 200)));
    if (+x.list > 0) s.list = +x.list;
    if (x.ch) {
      const c = ((s.ch = s.ch || {})[x.ch] = s.ch[x.ch] || {});
      if (x.r) Object.assign(c, { r: x.r, on: today });
      if (+x.cost > 0) Object.assign(c, { cost: +x.cost, con: today });
      if (x.by) c.by = String(x.by).slice(0, 60);
    }
    const all = Object.keys(seen);
    if (all.length > KEEP)
      all
        .sort((a, b) => String(seen[a].at).localeCompare(String(seen[b].at)))
        .slice(0, all.length - KEEP)
        .forEach(k => delete seen[k]);
    return seen;
  }

  // ---------- one line about one seller ----------
  // o: an option from fastorder.js. say(day) turns 2026-12-26 into words.
  function stockWords(o, say) {
    const s = o.stock;
    if (!s) return 'Stock not checked yet';
    const t = {
      yes: s.n ? s.n + ' in stock' : 'Has it',
      late: 'Not right away',
      no: 'Doesn’t have it',
      oop: 'Out of print',
    }[s.r];
    return t + (s.on ? ', as of ' + say(s.on) : '') + (s.old ? '. Check again' : '');
  }
  const most = (list, target) => Math.floor(list * (1 - target) * 100 + 1e-6) / 100;

  // ---------- after the yes ----------
  // The seller's id from the name an order was saved under
  function sellerOf(ven, isbn) {
    const n = String(ven || '');
    if (/\(used\)/i.test(n))
      return (
        Object.keys(LO.CHANNELS).find(k => n.toLowerCase().startsWith(LO.CHANNELS[k].t.split(' (')[0].toLowerCase())) ||
        ''
      );
    return LO.vendorOf(n) || (/\(direct\)/i.test(n) && WB.pressOf(isbn, n) ? 'direct' : '');
  }
  const mail = (to, subject, body) => 'mailto:' + to + '?subject=' + enc(subject) + '&body=' + enc(body);
  // books: [{isbn, title, qty, needBy}]; store: {name, addr, phone, owner}
  // -> {kind: 'email'|'cart'|'copy'|'open', button, url, copy, then, email, phone, min}
  function plan(ven, books, store) {
    const id = sellerOf(ven, books[0].isbn),
      s = store || {},
      fast =
        books
          .map(b => b.needBy)
          .filter(Boolean)
          .sort()[0] || '',
      copy = books.map(b => (b.isbn || b.title) + '\t' + (b.qty || 1)).join('\n'),
      min = id === 'faire' ? (LO.FAIRE_SHOP[LO.groupOf(books[0].isbn, ven).g] || {}).min || 0 : 0;
    if (id === 'hbg' || id === 'direct') {
      const press = id === 'direct' ? WB.pressOf(books[0].isbn, ven) : null;
      if (press && !press.email)
        return {
          kind: 'open',
          button: 'Copy it and open their page',
          url: press.site,
          copy,
          then: 'Paste the numbers in and place the order.',
          phone: press.phone || '',
          min,
        };
      const to = press ? press.email : 'orders@hbgusa.com',
        n = books.reduce((a, b) => a + (b.qty || 1), 0),
        text = [
          'Hello,',
          '',
          'Please order for ' + (s.name || 'our store') + ':',
          '',
          ...books.map(b => (b.qty || 1) + ' x ' + b.isbn + '  ' + b.title),
          '',
          'Please reply with the order number, whether ' +
            (n > 1 ? 'they are' : 'it is') +
            ' in stock, the total with shipping, and the day it should arrive.',
          fast
            ? 'Our customer needs ' +
              (n > 1 ? 'them' : 'it') +
              ' by ' +
              fast +
              '. If that can’t be met, please tell us before shipping.'
            : '',
          'We pay by card before it ships. Please call us for the card.',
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
          .join('\n')
          .trim();
      return {
        kind: 'email',
        button: 'Open the email, ready to send',
        url: mail(to, 'Order from ' + (s.name || 'a bookstore') + ': ' + n + (n > 1 ? ' books' : ' book'), text),
        copy: text,
        email: to,
        phone: press ? press.phone || '' : '800-759-0190',
        then: 'Read it, press Send, then tap I sent it.',
        min,
      };
    }
    if (id === 'amazon') {
      const ok = books.every(b => isbn10(b.isbn)),
        one = books
          .map((b, i) => 'ASIN.' + (i + 1) + '=' + isbn10(b.isbn) + '&Quantity.' + (i + 1) + '=' + (b.qty || 1))
          .join('&');
      return ok
        ? {
            kind: 'cart',
            button: 'Fill my Amazon cart',
            url: 'https://www.amazon.com/gp/aws/cart/add.html?' + one,
            copy,
            then: 'Check the price and the day, then place the order on Amazon.',
            min,
          }
        : {
            kind: 'open',
            button: 'Open it on Amazon',
            url: lookUrl('amazon', books[0]),
            copy,
            then: 'Add it to the cart and place the order.',
            min,
          };
    }
    const url = lookUrl(id, books[0]);
    return {
      kind: url ? 'open' : 'copy',
      button: url ? 'Copy it and open ' + String(ven || 'the seller').replace(/ \(.*$/, '') : 'Copy the numbers',
      url,
      copy,
      then:
        id === 'faire'
          ? 'Add it to the cart on Faire and check out.'
          : 'Paste the numbers into the order page and place the order.',
      min,
    };
  }
  // Orders to the same seller go together: [{ven, orders}]
  function bySeller(orders) {
    const out = [];
    orders.forEach(o => {
      const g = out.find(x => x.ven === (o.ven || ''));
      if (g) g.orders.push(o);
      else out.push({ ven: o.ven || '', orders: [o] });
    });
    return out;
  }
  // The number is kept in the item's words, "Dune (9780441013593)"
  function bookOf(o) {
    const m = /97[89][\d-]{10,14}/.exec(o.item || '');
    return {
      isbn: m ? LO.isbn13(m[0]) : '',
      title: String(o.item || '')
        .replace(/\s*\(?97[89][\d-]{10,14}\)?/, '')
        .trim(),
      needBy: o.needBy || '',
      qty: 1,
    };
  }
  function booksOf(orders) {
    const out = [];
    orders.map(bookOf).forEach(b => {
      const same = out.find(x => x.title === b.title && x.isbn === b.isbn);
      if (same) same.qty++;
      else out.push(b);
    });
    return out;
  }

  const api = { note, plan, lookUrl, sellerOf, stockWords, most, bySeller, booksOf };
  if (inNode) {
    module.exports = api;
    return;
  }

  // ==================== the screen ====================
  const A = window.SSApp;
  window.SSSellers = api;
  if (!A) return;
  const { h, money, toast, isoDay } = A;
  const S = () => A.state(),
    today = () => isoDay(new Date()),
    doc = () => {
      const s = S();
      s.listorders = s.listorders || {};
      const m = (s.listorders[s.site] = s.listorders[s.site] || { lists: [], set: { target: 0.5, channels: {} } });
      m.set = m.set || { target: 0.5, channels: {} };
      m.set.channels = m.set.channels || {};
      return m;
    },
    tier = () => (A.tierHere ? A.tierHere() : S().tier),
    isMgr = () => /^(manager|owner)$/.test(tier());
  // Who may spend: a manager, or a person the owner gave ordering limits to (wantbook.js "Who can order on their own")
  const mayBuy = () =>
    isMgr() ||
    (doc().set.buyers || []).some(b => b.on && b.who && b.who.toLowerCase() === String(A.me()).toLowerCase());
  api.mayBuy = mayBuy;
  api.seen = () => ((S().listorders || {})[S().site] || {}).seen || {};
  api.remember = (l, x) => {
    if (!l.isbn) return;
    const m = doc();
    note(
      (m.seen = m.seen || {}),
      l.isbn,
      Object.assign({ t: l.title, pub: l.pub, list: l.list }, x, x.ch ? { by: A.me() } : {}),
      today(),
    );
    A.save();
  };
  // Name, address and phone for an email, from "Your store, once" (facts.js)
  const storeCard = () => {
    const f = k => (A.facts && A.facts.get && A.facts.get('business.' + k)) || '',
      town = [f('city'), [f('state'), f('zip')].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    return {
      name: A.site().name,
      addr: [f('street'), town].filter(Boolean).join('\n'),
      phone: f('phone'),
      owner: A.myName || '',
    };
  };
  api.storeCard = storeCard;
  const btn = (t, on, cls) => h('button', { class: 'btn ' + (cls || 'quiet sm'), type: 'button', onclick: on }, t);
  const link = (t, href, on, cls) =>
    h('a', { class: 'btn ' + (cls || 'quiet sm'), href, target: '_blank', rel: 'noopener', onclick: on || null }, t);

  // Every seller for one book, all at once. put() changes the line; redo() works the answer out again.
  api.board = (l, target, put, redo) => {
    const day = A.fmtDate,
      p = l.pick,
      box = h('div', { class: 'sellers', role: 'group', 'aria-label': 'Who has it' });
    const said = (o, r) => {
      api.remember(l, { ch: base(o.id), r });
      redo();
    };
    const rows = l.options
      .slice()
      .sort(
        (a, b) =>
          (p && a.id === p.id ? -1 : p && b.id === p.id ? 1 : 0) ||
          (a.cost == null) - (b.cost == null) ||
          (a.cost || 0) - (b.cost || 0),
      );
    rows.forEach(o => {
      const on = !!p && p.id === o.id,
        amazon = base(o.id) === 'amazon',
        url = o.site && o.id !== 'direct' ? o.site : lookUrl(o.id, l) || o.site,
        cost = h('input', {
          type: 'number',
          min: '0',
          step: '0.01',
          value: o.cost != null ? o.cost : '',
          'aria-label': 'Our cost with shipping from ' + o.t,
        });
      cost.addEventListener('change', () => {
        const n = +cost.value || 0;
        if (n) api.remember(l, { ch: o.id, cost: n, r: 'yes' });
        put({ pick: o.id, typed: { [o.id]: n } });
      });
      box.append(
        h(
          'div',
          { class: 'seller' + (on ? ' on' : '') },
          h(
            'div',
            null,
            h('b', null, o.t),
            on ? h('span', { class: 'chip calm' }, 'Picked') : null,
            h('br'),
            h(
              'span',
              null,
              o.cost != null
                ? money(o.cost) + (o.margin != null ? ', ' + Math.round(o.margin * 100) + '% margin' : '')
                : amazon && l.list
                  ? 'Pay ' + money(most(l.list, target)) + ' or less to keep ' + Math.round(target * 100) + '%'
                  : 'No price yet',
              ', here about ' + day(o.at) + (o.fit === 'late' ? ', too late' : ''),
            ),
            h('br'),
            h(
              'span',
              { class: 'small muted' },
              stockWords(o, day) +
                (o.was ? '. Was ' + money(o.was.cost) + ' on ' + day(o.was.on) : '') +
                (o.min ? '. ' + money(o.min) + ' order minimum' : ''),
            ),
          ),
          h(
            'div',
            { class: 'row' },
            on ? null : btn('Use this', () => put({ pick: o.id }), 'ghost sm'),
            url
              ? link(
                  amazon ? 'Check Amazon' : 'Check',
                  url,
                  () => l.isbn && !amazon && A.copy(l.isbn),
                  amazon ? 'sm' : 'quiet sm',
                )
              : null,
            o.typeIt || amazon || o.cost == null || /^u_/.test(o.id)
              ? h('label', { class: 'f small' }, 'Our cost with shipping', cost)
              : null,
            l.isbn && !o.used ? btn('Has it', () => said(o, 'yes')) : null,
            l.isbn && !o.used ? btn('Doesn’t', () => said(o, 'no')) : null,
          ),
        ),
      );
    });
    (l.closed || []).forEach(o =>
      box.append(
        h(
          'div',
          { class: 'seller off' },
          h(
            'div',
            null,
            h('b', null, o.t),
            h('br'),
            h(
              'span',
              { class: 'small muted' },
              (o.cost != null && !LO.ownAccounts(doc().set)
                ? 'Would be ' +
                  money(o.cost) +
                  (o.margin != null ? ', ' + Math.round(o.margin * 100) + '% margin' : '') +
                  '. '
                : '') +
                'Left out: ' +
                o.why,
            ),
          ),
          isMgr() && !o.wait
            ? btn('We have this account now', () => {
                const c = doc().set.channels;
                c[o.id] = Object.assign({}, c[o.id], { open: true, why: '' });
                A.save();
                toast(o.t + ' is now one of your sellers');
                redo();
              })
            : null,
        ),
      ),
    );
    return box;
  };

  // The orders are saved: one block per seller with the fewest taps left. again() draws the screen once more.
  api.placeCards = (orders, again) => {
    const open = orders.filter(o => o.status === 'To order');
    if (!open.length) return [];
    if (!mayBuy())
      return [
        h(
          'p',
          { class: 'card soft' },
          h('b', null, 'Next: '),
          'a manager says OK and orders it. It’s on ',
          h('a', { href: '#/trace' }, 'the list'),
          '.',
        ),
      ];
    const store = storeCard();
    return bySeller(open).map(g => {
      const books = booksOf(g.orders);
      // our own copies going on the same order (fastscreen.js)
      const LU = LO.ui,
        ours =
          LU && LU.Q
            ? LU.Q().filter(
                q => q.with && !q.placed && !q.gone && q.ven === g.ven && g.orders.some(o => o.grp === q.with),
              )
            : [];
      ours.forEach(q => {
        const b = books.find(y => (q.isbn ? y.isbn === q.isbn : y.title === q.title));
        if (b) b.qty += q.qty;
        else books.push({ isbn: q.isbn, title: q.title, needBy: '', qty: q.qty });
      });
      const x = plan(g.ven, books, store),
        box = h('div', { 'aria-live': 'polite' }),
        sent = g.orders.every(o => o.basket && o.basket.mail),
        number = () => box.replaceChildren(window.SSCustomerOrder.orderedForm(g.orders[0], g.orders, again));
      return h(
        'div',
        { class: 'card grid' },
        h('h3', null, 'Order from ' + (g.ven || 'the seller')),
        h(
          'p',
          { class: 'small' },
          books.map(b => b.qty + ' × ' + b.title).join(', ') +
            (ours.length ? ', with ' + ours.reduce((a, q) => a + q.qty, 0) + ' for our shelf' : '') +
            (x.min ? '. Their minimum is ' + money(x.min) + ', so it may wait for your next order there.' : ''),
        ),
        sent ? h('p', null, 'Emailed. When they answer, add their order number.') : h('p', { class: 'small' }, x.then),
        h(
          'div',
          { class: 'row' },
          sent
            ? null
            : x.kind === 'copy'
              ? btn(x.button, e => A.copy(x.copy, e.target), 'sm')
              : h(
                  'a',
                  Object.assign(
                    {
                      class: 'btn',
                      href: x.url,
                      onclick: () => (x.kind === 'open' ? A.copy(x.copy) : null, x.kind === 'email' ? null : number()),
                    },
                    x.kind === 'email' ? {} : { target: '_blank', rel: 'noopener' },
                  ),
                  x.button,
                ),
          x.kind === 'email' && !sent ? btn('Copy the email', e => A.copy(x.copy, e.target)) : null,
          x.kind === 'email' && !sent
            ? btn(
                'I sent it',
                () => {
                  g.orders.forEach(o => (o.basket = { ven: g.ven, url: '', at: today(), mail: true }));
                  A.save();
                  toast('Noted. It stays on the list until their order number is in.');
                  again();
                },
                'sm',
              )
            : null,
          x.phone
            ? h('a', { class: 'btn quiet sm', href: 'tel:' + x.phone.replace(/\D/g, '') }, 'Call ' + x.phone)
            : null,
          btn('I have the order number', number),
        ),
        box,
      );
    });
  };
})();
