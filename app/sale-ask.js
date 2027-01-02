// "Was this an order?": a register sale typed in by hand (no product behind it) that matches no customer order.
// Special-ordered books can be paid for as one "Custom sale" with no name and no titles. The app follows every
// order saved in it, but it can't warn anyone about one that nobody saved.
// So this compares the hand-typed sales with the orders, and asks about the ones left over: who was it, and what for?
// It reads the sales Shopify already sends every 5 minutes (custom-sales.sql), so the register itself does no extra work.
// Answers live in people.saleAsks: {id: the Shopify order, k: 'no' | 'linked', at, by}, or {id: 't:coffee', k: 'never'}.
// The first part has no page code: tests/sale-ask-test.js and the morning alert (push-send) run it on its own.
(function () {
  const W = window;
  const DAY = 864e5;
  const KEEP = 14; // days a sale is asked about; after that nobody remembers
  const FRESH = 15 * 6e4; // the person at the register may still be writing the order down
  const SMALL = 3; // dollars: a pen or a tip is not an order
  const cents = n => Math.round((+n || 0) * 100);
  const norm = t =>
    String(t || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const receipt = t =>
    String(t || '')
      .replace(/[^0-9a-z]/gi, '')
      .toLowerCase();
  const NOTHING = /^(custom (sale|item|amount)|misc(ellaneous)?|item|sale|book|books|used books?|)$/;
  const isBlank = t => NOTHING.test(norm(t));
  const apart = (a, b) => (a && b ? Math.round((Date.parse(b) - Date.parse(a)) / DAY) : 999);

  // Register lines -> one entry per receipt. Lines the store said to never ask about are left out here.
  function receipts(rows, answers, now) {
    const never = new Set((answers || []).filter(a => a.k === 'never').map(a => a.id)),
      done = new Set((answers || []).filter(a => a.k !== 'never').map(a => String(a.id))),
      by = new Map();
    (rows || []).forEach(r => {
      if (!(+r.qty > 0) || !(+r.net > 0) || /^tips?$/.test(norm(r.title)) || done.has(String(r.order_id))) return;
      if (!isBlank(r.title) && never.has('t:' + norm(r.title))) return;
      const age = now - Date.parse(r.at);
      if (!(age >= FRESH && age <= KEEP * DAY)) return;
      const id = String(r.order_id),
        s = by.get(id) || {
          id,
          name: r.receipt || '',
          at: r.at,
          // the morning alert runs this with no app around it
          day: W.SSApp ? W.SSApp.dayOf(r.day || r.at) : String(r.day || r.at).slice(0, 10),
          who: r.customer || '',
          total: r.only_custom ? +r.total || 0 : 0,
          lines: [],
        };
      s.lines.push({ t: isBlank(r.title) ? '' : String(r.title).trim(), net: +r.net, qty: +r.qty });
      by.set(id, s);
    });
    return [...by.values()].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  }

  // Books ordered together were usually paid together, so they are matched together.
  function bundles(items) {
    const by = new Map();
    items.forEach(it => {
      const k = it.group ? 'g:' + it.group : it.kind + ':' + it.id;
      by.set(k, (by.get(k) || []).concat(it));
    });
    return [...by.values()].map(xs => ({ xs, start: false, end: false }));
  }
  // The amounts a register would show for these books: what was paid, the price, or what was left to pay. With or
  // without tax, because a custom sale is often typed in with the tax already in it.
  function fits(xs, net, taxPct, kinds) {
    const sum = f => xs.reduce((a, x) => a + cents(f(x)), 0),
      sums = {
        paid: sum(x => x.paid),
        price: sum(x => x.price),
        left: sum(x => Math.max(0, (+x.price || 0) - x.paid)),
      };
    return kinds.some(k =>
      [1, 1 + (+taxPct || 0) / 100].some(rate => sums[k] > 0 && Math.abs(Math.round(sums[k] * rate) - cents(net)) <= 2),
    );
  }

  // rows: register lines; items: every order in the app (SSTrace.everyOrder); answers: people.saleAsks.
  // Returns the sales nobody has explained, newest first.
  function ask(rows, items, answers, now, taxPct) {
    const T = W.SSTrace,
      open = (items || []).filter(it => it.what || it.paid),
      groups = bundles(open),
      numbered = new Set(open.map(it => receipt(it.sale)).filter(Boolean));
    const left = [];
    receipts(rows, answers, now).forEach(s => {
      if (numbered.has(receipt(s.name))) return;
      // an order written down up to 3 days after the sale, or one paid for up to two weeks after it was asked for
      const near = it => {
        const n = apart(it.asked, s.day);
        return n >= -3 && n <= KEEP;
      };
      const lines = s.lines.filter(
        l => !(l.t && open.some(it => T.sameTitle(l.t, it.what) && (near(it) || leaving(it, s.day)))),
      );
      if (!lines.length) return;
      const net = lines.reduce((a, l) => a + cents(l.net), 0) / 100;
      if (net < SMALL) return;
      const take = (field, test) => {
        const g = groups.find(x => !x[field] && test(x));
        if (g) g[field] = true;
        return !!g;
      };
      const hit =
        take('start', g => g.xs.some(near) && fits(g.xs, net, taxPct, ['paid', 'price'])) ||
        take('end', g => {
          const out = g.xs.filter(x => leaving(x, s.day));
          return (
            out.length > 0 &&
            (fits(out, net, taxPct, ['price', 'left']) || out.some(x => fits([x], net, taxPct, ['price', 'left'])))
          );
        }) ||
        take(
          'start',
          g =>
            !!s.who &&
            g.xs.some(x => norm(x.who) === norm(s.who) && x.paid > 0 && Math.abs(apart(x.asked, s.day)) <= 3),
        );
      if (!hit) left.push(Object.assign({}, s, { lines, net }));
    });
    return left.reverse();
  }
  // picked up around the day of the sale, or waiting on the hold shelf
  const leaving = (it, day) => (it.doneOn ? Math.abs(apart(it.doneOn, day)) <= 1 : ['here', 'told'].includes(it.stage));

  W.SSSaleAsk = { ask, isBlank, KEEP };

  // ==================== the screen ====================
  const A = W.SSApp;
  if (!A) return;
  const { h, money, toast } = A;
  const S = () => A.state();
  const people = () => A.peopleData();
  const answers = () => (people().saleAsks = people().saleAsks || []);
  let rows = [],
    asked = 0,
    busy = null;
  // At most one small read every 5 minutes, and never one that a screen waits for.
  function load() {
    if (busy || !A.sb || A.demo || Date.now() - asked < 3e5) return busy || Promise.resolve();
    asked = Date.now();
    busy = Promise.resolve(A.sb.rpc('custom_sales', { p_days: KEEP }))
      .then(r => {
        if (r.error) throw r.error;
        rows = r.data || [];
      })
      .catch(e => console.warn('custom sales', e.message || e)) // offline, or the SQL has not run yet: ask later
      .then(() => {
        busy = null;
      });
    return busy;
  }
  const open = () =>
    W.SSTrace && rows.length
      ? ask(rows, W.SSTrace.everyOrder(S()), answers(), Date.now(), W.SSCustomerOrder ? W.SSCustomerOrder.taxPct() : 0)
      : [];

  function answer(list, say) {
    const ids = new Set(list.map(a => a.id)),
      keep = answers().filter(a => !ids.has(a.id)),
      // an answer about one sale is only needed while that sale can still be asked about
      old = new Date(Date.now() - 3 * KEEP * DAY).toISOString();
    people().saleAsks = keep
      .filter(a => a.k === 'never' || a.at > old)
      .concat(list.map(a => Object.assign({ at: new Date().toISOString(), by: A.me() }, a)));
    A.save();
    A.route();
    const undo = () => {
      people().saleAsks = answers().filter(a => !ids.has(a.id));
      A.save();
      A.route();
    };
    if (A.undoToast) A.undoToast(say, undo);
    else toast(say);
  }
  const btn = (t, onclick, cls) => h('button', { class: 'btn ' + (cls || 'ghost sm'), type: 'button', onclick }, t);
  const when = s =>
    new Date(s.at).toLocaleString([], {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  // It is already written down, under another amount or day: tie the receipt to that order, and the payment with it.
  function linkForm(s) {
    const all = W.SSTrace.everyOrder(S()).filter(
      it => it.site === S().site && !it.sale && !['done', 'closed'].includes(it.stage) && it.rec,
    );
    if (!all.length)
      return h('p', { class: 'small' }, 'No open order here to tie it to. Tap “It was an order” instead.');
    const sel = h(
      'select',
      { 'aria-label': 'Which order' },
      all.map((it, i) => h('option', { value: String(i) }, (it.who || 'No name') + ': ' + it.what)),
    );
    return h(
      'div',
      { class: 'card soft grid' },
      h('label', { class: 'f' }, 'Which order did they pay for?', sel),
      h(
        'div',
        null,
        btn(
          'That’s the one',
          () => {
            const it = all[+sel.value],
              mates = it.group ? all.filter(x => x.group === it.group) : [it],
              unpaid = !mates.some(x => x.paid > 0),
              share =
                unpaid && W.SSCustomerOrder
                  ? W.SSCustomerOrder.spread(
                      mates.map(x => x.price),
                      s.net,
                    )
                  : [];
            const recs = new Set();
            mates.forEach((x, i) => {
              if (recs.has(x.rec)) return; // the lines of one list share one record, and it holds the whole payment
              recs.add(x.rec);
              x.rec.sale = s.name;
              if (unpaid) x.rec.paid = x.kind === 'list' ? s.net : share[i];
            });
            answer([{ id: s.id, k: 'linked' }], 'Tied to ' + (it.who || 'that order'));
          },
          'sm',
        ),
      ),
    );
  }
  function card(s) {
    const box = h('div', { 'aria-live': 'polite' }),
      titled = s.lines.filter(l => l.t);
    return h(
      'div',
      { class: 'item trace' },
      h('b', null, money(s.net) + ' on ' + when(s)),
      h(
        'div',
        { class: 'small' },
        'Receipt ' + (s.name || 'with no number') + ' · ' + (s.who || 'no name on the sale'),
      ),
      h(
        'p',
        { class: 'tracenow' },
        titled.length
          ? 'Rung up as “' + titled.map(l => l.t).join('”, “') + '”.'
          : 'Rung up by hand, with nothing written on it.',
      ),
      h(
        'div',
        { class: 'row' },
        btn(
          'It was an order',
          () => {
            W.SSCustomerOrder.startFromSale(s);
            A.go('neworder');
          },
          'sm',
        ),
        btn('It’s already on the list', () => box.replaceChildren(linkForm(s))),
        btn('Not an order', () => answer([{ id: s.id, k: 'no' }], 'Not an order')),
        titled.length === 1 && s.lines.length === 1
          ? btn(
              'Never ask about “' + (titled[0].t.length > 24 ? titled[0].t.slice(0, 23) + '…' : titled[0].t) + '”',
              () => answer([{ id: 't:' + norm(titled[0].t), k: 'never' }], 'Won’t ask about that again'),
              'quiet sm',
            )
          : null,
      ),
      box,
    );
  }
  // What "Where is it?" shows above the lists. Empty until there is something to ask.
  function section() {
    const el = h('div', { class: 'grid' });
    const draw = () => {
      const xs = open(),
        few = xs.slice(0, 3),
        rest = xs.slice(3);
      el.replaceChildren(
        ...(xs.length
          ? [
              h('h2', null, 'Was this an order?'),
              h(
                'p',
                { class: 'small' },
                'Paid at the register, but no order here matches. If a customer is waiting for something, nobody is following it yet.',
              ),
              h('div', { class: 'list' }, few.map(card)),
              rest.length
                ? h(
                    'details',
                    null,
                    h('summary', null, rest.length + ' older'),
                    h(
                      'p',
                      null,
                      btn('None of these ' + rest.length + ' were orders', () =>
                        answer(
                          rest.map(s => ({ id: s.id, k: 'no' })),
                          rest.length + ' marked as not orders',
                        ),
                      ),
                    ),
                    h('div', { class: 'list' }, rest.map(card)),
                  )
                : null,
            ].filter(Boolean)
          : []),
      );
    };
    draw();
    load().then(() => el.isConnected && !el.querySelector('select') && draw());
    return el;
  }
  Object.assign(W.SSSaleAsk, {
    section,
    // for the alerts: what is known now, and a refresh for next time
    waiting: () => {
      load();
      return open();
    },
    feed: xs => {
      rows = xs;
    }, // tests
  });
})();
