// Where is it? (#/trace): one search for any order, answered in one sentence.
// Christian, Dec 2026: what he keeps asking an assistant ("did it come?", "who is this for?", "did we order it?")
// should be a screen that answers better than asking. Those answers used to take a search of order logs, email and
// Shopify, and one customer was told a book was coming after the vendor had stopped the order.
// So this screen joins what the app already has: special orders (people.js), customer wants (jot.js, wantbook.js),
// vendor emails (allin.js) and check-ins (receive.js). It only reads. Each answer says what the store knows, what it
// does not know, and what is safe to tell the customer. No AI, and it works offline; the shelf count and register
// sales are added when there is a connection.
// Taking an order, the next-step buttons and the promises that must not break live in customer-order.js.
// The first part has no page code, so tests/trace-test.js can run it on its own.
(function () {
  const W = window;
  const DAY = 864e5;

  // ---------- words ----------
  const norm = t =>
    String(t || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f'’]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const ASKING = new Set(
    'where wheres is my the a an of and for it its did do does we i order ordered orders come came coming in on has have had any what whats happened to with who whos this that was yet here get got book books movie movies dvd copy copies paid about from customer please find status'.split(
      ' ',
    ),
  );
  const EDITION = new Set(
    'the a an of and by used new hc pb tp hardcover paperback dvd blu ray book novel volume vol manga edition copy copies hold'.split(
      ' ',
    ),
  );
  // The words that matter in a question: "where is Kiki's for Sue?" is kikis + sue. If nothing is left ("It"), keep all.
  function terms(q) {
    const all = norm(q).split(' ').filter(Boolean),
      left = all.filter(w => !ASKING.has(w));
    return left.length ? left : all;
  }
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++)
        next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  }
  // 3 = the word, 2 = the start of it, 1 = a letter or two off, 0 = no. Numbers must be exact (vol 1 is not vol 11).
  function near(t, w) {
    if (t === w) return 3;
    if (/^\d+$/.test(t) || /^\d+$/.test(w)) return 0;
    if (t.length >= 3 && w.startsWith(t)) return 2;
    const off = t.length >= 7 ? 2 : t.length >= 4 ? 1 : 0;
    return off && Math.abs(t.length - w.length) <= off && distance(t, w) <= off ? 1 : 0;
  }
  const plainCode = x =>
    String(x || '')
      .replace(/[^0-9a-z]/gi, '')
      .toLowerCase();
  const titleWords = t =>
    norm(t)
      .split(' ')
      .filter(w => w && !EDITION.has(w));
  const isNum = w => /^\d{1,3}$/.test(w);
  // Same book? Every word of the shorter title is in the longer one, and volume numbers do not disagree.
  function sameTitle(a, b) {
    const x = titleWords(a),
      y = titleWords(b),
      nx = x.filter(isNum),
      ny = y.filter(isNum);
    if (nx.length && ny.length && !nx.some(n => ny.includes(n))) return false;
    const tx = x.filter(w => !isNum(w)),
      ty = y.filter(w => !isNum(w)),
      [s, l] = tx.length <= ty.length ? [tx, ty] : [ty, tx];
    if (!s.length || (s.length === 1 && l.length > 1 && s[0].length < 5)) return false;
    return s.every(w => l.includes(w));
  }

  // ---------- what the vendors said: one row per title per order ----------
  // state: ordered, shipped, delivered, stopped (needs payment or it cancels), cancelled
  function boxLines(groups, receiving, today) {
    const out = [];
    (groups || []).forEach(g => {
      const rows = {};
      const row = l =>
        (rows[l.code] = rows[l.code] || { code: l.code, t: '', ordered: 0, shipped: 0, off: 0, ships: [] });
      const add = (list, field) =>
        list.forEach(n =>
          (n.lines || []).forEach(l => {
            const r = row(l);
            r[field] += +l.qty || 0;
            r.t = r.t || l.t;
            if (field === 'shipped') r.ships.push(n);
          }),
        );
      const full = g.orders.filter(o => o.full).slice(-1);
      add(full.length ? full : g.orders, 'ordered');
      add(g.ships, 'shipped');
      add(g.cancels, 'off');
      const whole = g.ships.filter(s => s.whole && !(s.lines || []).length);
      const pay = g.pays.filter(p => !p.done);
      pay.forEach(p => (p.lines || []).forEach(l => (row(l).t = row(l).t || l.t)));
      Object.values(rows).forEach(r => {
        if (/^t:faire order /i.test(r.code)) return;
        const ships = r.ships.concat(whole),
          checkIn = s => (receiving || []).find(x => x.fromArrival === s.id && x.status !== 'ordered'),
          here = ships.filter(s => s.deliveredOn || checkIn(s)),
          last = here[0] || ships[ships.length - 1],
          owed = pay.find(p => !(p.lines || []).length || p.lines.some(l => l.code === r.code)),
          done = last && checkIn(last);
        const allOff = g.cancels.some(c => !(c.lines || []).length) || (r.off > 0 && r.off >= r.ordered);
        const state = here.length
          ? 'delivered'
          : ships.length
            ? 'shipped'
            : allOff
              ? 'cancelled'
              : owed
                ? 'stopped'
                : 'ordered';
        out.push({
          t: r.t || r.code,
          code: /^t:/.test(r.code) ? '' : r.code,
          qty: (state === 'delivered' || state === 'shipped' ? r.shipped : 0) || r.ordered || 1,
          ven: g.ven,
          order: g.order || g.po || '',
          date: g.date || '',
          state,
          shippedOn: last ? last.date || '' : '',
          arrivedOn: here.length
            ? here[0].deliveredOn || String((done && (done.arrivedAt || done.doneAt)) || '').slice(0, 10)
            : '',
          checkedIn: !!(done && done.status === 'done'),
          eta:
            (last && last.eta) ||
            g.orders
              .map(o => o.eta)
              .filter(Boolean)
              .pop() ||
            '',
          tracking: (last && last.tracking) || '',
          carrier: (last && last.carrier) || '',
          cancelOn: (owed && owed.cancelOn) || '',
          past: !!(owed && owed.cancelOn && owed.cancelOn < today),
        });
      });
    });
    return out;
  }

  // ---------- what each customer is waiting for ----------
  // A time of day is turned into the store's own day: picked up at 7 PM on the 3rd read "Picked up on Jan 4"
  const day = x => (/T/.test(String(x || '')) && A && A.dayOf ? A.dayOf(x) : String(x || '').slice(0, 10));
  function fromPeople(customers) {
    return (customers || []).flatMap(c =>
      (c.orders || []).map(o => {
        const st = o.status === 'Arrived, customer told' ? 'Customer told' : o.status,
          w = o.when || {};
        return {
          kind: 'special',
          id: o.id,
          who: c.n || '',
          contact: [c.phone, c.email].filter(Boolean).join(' '),
          what: String(o.item || ''),
          stage:
            { 'To order': 'asked', Ordered: 'ordered', Arrived: 'here', 'Customer told': 'told', 'Picked up': 'done' }[
              st
            ] || 'closed',
          ven: o.ven || '',
          ref: o.orderRef || '',
          paid: +o.paid || 0,
          asked: day(o.at),
          orderedOn: day(w.Ordered),
          hereOn: day(w.Arrived || o.arrivedAt),
          toldOn: day(w['Customer told'] || o.toldAt),
          doneOn: day(w['Picked up'] || o.pickedAt),
          needBy: o.needBy || '',
          due: o.expected || o.expect || '',
          phoned: o.phoned || '',
          lateTold: o.lateTold || null,
          owe: o.owe || null,
          price: +o.price || 0,
          sale: o.sale || '',
          basket: o.basket || null,
          group: o.grp || '',
          rec: o,
          c,
          o,
        };
      }),
    );
  }
  function wantStage(x) {
    if (x.pickedAt) return 'done';
    if (x.cancelledAt || x.status === 'declined' || x.status === 'skip') return 'closed';
    if (x.toldAt) return 'told';
    if (x.arrivedAt || (x.hold && x.status === 'new')) return 'here';
    if (x.orderedAt || x.status === 'special') return 'ordered';
    return ['new', 'request', 'buying'].includes(x.status) ? 'asked' : 'closed';
  }
  // The Shopify button marks an order paid with a plain yes, and keeps the amounts beside it (deposit, or the full price).
  function wantPaid(x) {
    if (x.paid !== true) return +x.paid || 0;
    const full = (+x.price || 0) * (+x.qty || 1);
    return (x.paidFull ? full : +x.deposit || full) || full;
  }
  // A request closed with money taken on it: the money is owed back, and stays red on Where is it until it is given
  // (stress test, Dec 24: "Can't get it" made a $5 deposit disappear).
  function closeWant(x, status, why) {
    x.status = status;
    const paid = wantPaid(x);
    if (paid > 0 && !x.owe) x.owe = { amt: paid, why: why || 'the order was stopped', at: A.isoDay(new Date()) };
  }
  function fromWants(wants) {
    return (wants || []).map(x => ({
      kind: 'want',
      id: x.id,
      who: x.name || '',
      contact: x.contact || '',
      what: String(x.title || x.text || '').replace(/^hold:?\s+(?=\S)/i, ''),
      isbn: x.isbn || '',
      stage: wantStage(x),
      hold: !!x.hold,
      ven: (x.pick && x.pick.t) || '',
      ref: x.ref || '',
      paid: wantPaid(x),
      owe: x.owe || null,
      price: (+x.price || 0) * (+x.qty || 1),
      sale: x.sale || '',
      group: x.group || '',
      rec: x,
      asked: day(x.at),
      orderedOn: day(x.orderedAt),
      hereOn: day(x.arrivedAt),
      toldOn: day(x.toldAt),
      doneOn: day(x.pickedAt),
      needBy: x.needBy || '',
      due: day(x.pick && x.pick.at),
    }));
  }

  // Lines of a customer's list (listorder.js) nobody has bought yet. An approved request waits here too, so it must not
  // read as ordered: once a line is placed, listorder.js makes it a special order and it leaves this list.
  function fromLists(lists) {
    return (lists || [])
      .filter(x => !x.done)
      .flatMap(x => {
        const left = (x.lines || []).filter(l => l.do === 'order' && !l.placed);
        const share = W.SSCustomerOrder
          ? W.SSCustomerOrder.spread(
              left.map(l => (+l.price || +l.list || 0) * (+l.qty || 1)),
              +x.paid || 0,
            )
          : [];
        return left.map((l, i) => ({
          kind: 'list',
          id: x.id + ':' + l.id,
          list: x.id,
          want: x.fromWant || '',
          who: x.cust || '',
          contact: x.contact || '',
          what: String(l.title || l.ask || l.isbn || ''),
          isbn: l.isbn || '',
          stage: 'asked',
          ven: '',
          ref: '',
          paid: share[i] || 0,
          price: (+l.price || +l.list || 0) * (+l.qty || 1),
          sale: x.sale || '',
          group: x.id,
          rec: x,
          asked: day(x.at),
          needBy: x.needBy || '',
        }));
      });
  }

  // Every order in every location, open or finished, as saved: sale-ask.js checks the register's sales against them.
  function everyOrder(docs) {
    const people = (docs.people || {}).customers || {},
      lists = docs.listorders || {},
      at = (site, xs) => xs.map(x => Object.assign(x, { site }));
    return Object.keys(people)
      .flatMap(s => at(s, fromPeople(people[s])))
      .concat(
        Object.keys(lists).flatMap(s => at(s, fromLists((lists[s] || {}).lists))),
        ((docs.wants || {}).list || []).flatMap(x => at(x.site, fromWants([x]))),
      );
  }

  // Ties a customer's order to a vendor's row. The order number is proof; the title alone is a good guess and says so.
  function link(it, rows) {
    const mine = it.ref ? rows.filter(r => r.order && plainCode(r.order) === plainCode(it.ref)) : [];
    const code = plainCode(it.isbn || (/97[89][\d -]{10,14}/.exec(it.what) || [])[0]);
    const alike = r => (code && r.code === code) || sameTitle(it.what, r.t);
    if (mine.length) return { row: mine.find(alike) || (mine.length === 1 ? mine[0] : null), sure: true };
    if (it.ref) return { row: null, sure: false }; // a different order number is a different copy
    // not one that came before they asked, and the best news first
    const rank = { delivered: 0, shipped: 1, ordered: 2, stopped: 3, cancelled: 4 };
    const row = rows
      .filter(
        r =>
          alike(r) &&
          !(r.arrivedOn && it.asked && r.arrivedOn < it.asked) &&
          !(it.asked && r.state === 'cancelled' && r.date < it.asked),
      )
      .sort((a, b) => rank[a.state] - rank[b.state] || String(b.date).localeCompare(String(a.date)))[0];
    return { row: row || null, sure: false };
  }

  // Everything, joined. data: {customers, wants, lists, groups, receiving, today}
  function gather(data) {
    const today = data.today || (A && A.isoDay ? A.isoDay(new Date()) : new Date().toISOString().slice(0, 10));
    const rows = boxLines(data.groups, data.receiving, today);
    const special = fromPeople(data.customers),
      came = fromWants(data.wants).filter(w => ['here', 'told', 'done'].includes(w.stage)),
      // approved but never bought, and the book came anyway: it is here, not "never ordered"
      lists = fromLists(data.lists).filter(l => !came.some(w => w.id === l.want));
    // a want that became a special order is one order, not two
    const wants = fromWants(data.wants).filter(
      w =>
        !lists.some(l => l.want === w.id) &&
        !(
          w.who &&
          special.some(
            s =>
              s.stage !== 'closed' &&
              norm(s.who) === norm(w.who) &&
              sameTitle(s.what, w.what) &&
              Math.abs(Date.parse(s.asked) - Date.parse(w.asked)) < 14 * DAY,
          )
        ),
    );
    const items = special.concat(lists, wants).filter(x => x.what);
    items.forEach(it => {
      const l = link(it, rows);
      it.row = l.row;
      it.sure = l.sure;
    });
    rows.forEach(r => {
      r.people = items.filter(it => it.row === r && !['done', 'closed'].includes(it.stage));
    });
    const keep = W.SSCustomerOrder && W.SSCustomerOrder.keepPromise;
    items.forEach(it => {
      it.verdict = verdict(it, today);
      if (keep) it.verdict = keep(it, it.verdict, today);
    });
    return { items, rows, today };
  }

  // ---------- the answer ----------
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const nice = d => (/^\d{4}-\d\d-\d\d$/.test(d) ? MON[+d.slice(5, 7) - 1] + ' ' + +d.slice(8) : String(d || ''));
  const CHECKING =
    'I want to be sure before I promise you anything, so I am checking on it now. Can I call you back today?';
  // {level: red | amber | good | grey, now: the one sentence, say: safe to tell the customer, todo: next step}
  function verdict(it, today) {
    const r = it.row,
      from = r ? r.ven + (r.order ? ' order ' + r.order : '') : it.ven,
      on = d => (d ? ' on ' + nice(d) : ''),
      gap = d => (d ? Math.round((Date.parse(today) - Date.parse(d)) / DAY) : 0),
      ago = d => (gap(d) > 0 ? ', ' + gap(d) + ' day' + (gap(d) === 1 ? '' : 's') + ' ago' : ''),
      paid = it.paid > 0,
      v = (level, now, say, todo) => ({ level, now, say: say || '', todo: todo || '' });
    if (it.stage === 'done') return v('grey', 'Picked up' + on(it.doneOn) + '.');
    if (it.stage === 'closed') return v('grey', 'Closed. Nobody is waiting for it.');
    if (it.stage === 'told')
      return v(
        'good',
        'Here on hold. They were told' + on(it.toldOn) + '.',
        'It is here at the counter, ready when you are.',
      );
    if (it.stage === 'here')
      return v(
        'amber',
        it.hold
          ? 'Here, on hold for them.'
          : 'It is here' + (it.hereOn ? ' since ' + nice(it.hereOn) : '') + ', and nobody has told them yet.',
        'It is here at the counter, ready when you are.',
        it.hold ? '' : 'Tell them it is in.',
      );
    // What Receiving saw when the box was opened (receive.js): a short or damaged copy is never "On track"
    const rs = A && A.shipOrderSay ? A.shipOrderSay(it.kind === 'want' ? 'w:' + it.id : it.id) : null;
    if (rs && (rs.k === 'short' || rs.k === 'late'))
      return v(
        'amber',
        rs.k === 'short'
          ? 'The box came short. Their copy is on the next shipment.'
          : 'Their copy came ' + (rs.why === 'missing' ? 'missing' : 'damaged') + '. A claim is open with the vendor.',
        rs.k === 'short'
          ? "Not enough copies came in. Yours is on the next shipment, and we'll tell you the day it's in."
          : "Your copy had a problem. We're sorting it out with the publisher and will call you.",
        rs.told ? '' : 'Tell them.',
      );
    if (rs && rs.k === 'in')
      return v(
        'amber',
        'It came in, and is not marked as here yet.',
        'It looks like it came in. Let me find it and call you back today.',
        'Find the book, put their name on it, then tell them.',
      );
    if (r) {
      const many = r.people.length > r.qty ? ' ' + r.people.length + ' people are waiting for ' + r.qty + '.' : '';
      const maybe = it.sure ? '' : ' It matches by title only, so check that this copy is theirs.' + many;
      if (r.state === 'delivered') {
        return v(
          'amber',
          (r.qty > 1 ? r.qty + ' copies' : 'A copy') +
            ' came from ' +
            from +
            on(r.arrivedOn) +
            ', but their order is still open.' +
            maybe,
          it.sure ? 'It looks like it came in. Let me find it and call you back today.' : CHECKING,
          'Find the book, put their name on it, then tell them.',
        );
      }
      if (r.state === 'shipped') {
        const late = /^\d{4}-/.test(r.eta) && r.eta < today;
        return v(
          late ? 'amber' : 'good',
          'On the way from ' +
            from +
            (r.shippedOn ? ', shipped ' + nice(r.shippedOn) : '') +
            '. ' +
            (r.eta ? (late ? 'It was due ' : 'Due ') + nice(r.eta) + '.' : 'No arrival date given.') +
            maybe,
          !it.sure
            ? CHECKING
            : late
              ? 'It shipped, but it is running late. I will check the tracking and call you.'
              : 'It shipped' + (r.eta ? ' and is due ' + nice(r.eta) : '') + '. We will tell you the day it is in.',
          late ? 'Check the tracking.' : '',
        );
      }
      if (r.state === 'cancelled')
        return v(
          'red',
          r.ven +
            ' cancelled it' +
            (r.order ? ' (order ' + r.order + ')' : '') +
            '. It is not coming from them.' +
            maybe,
          CHECKING,
          'Order it somewhere else, then tell them the new date.',
        );
      if (r.state === 'stopped')
        return v(
          'red',
          (r.past
            ? r.ven +
              ' said order ' +
              r.order +
              ' would cancel on ' +
              nice(r.cancelOn) +
              ' unless it was paid. Nothing here shows it was paid or shipped.'
            : r.ven +
              ' stopped order ' +
              r.order +
              ' until it is paid' +
              (r.cancelOn ? '. It cancels on ' + nice(r.cancelOn) : '') +
              '.') + maybe,
          CHECKING,
          r.past
            ? 'Call the vendor, or order it somewhere else.'
            : 'The owner needs to pay the vendor or order it somewhere else.',
        );
      return v(
        'good',
        'Ordered from ' +
          from +
          on(r.date) +
          '. No shipping email yet.' +
          (r.eta ? ' Due ' + nice(r.eta) + '.' : '') +
          maybe,
        it.sure ? 'It is ordered. We will tell you the day it is in.' : CHECKING,
      );
    }
    if (it.stage === 'ordered') {
      const late = it.due && it.due < today,
        quiet = !it.due && gap(it.orderedOn || it.asked) > 14;
      return v(
        late || quiet ? 'amber' : 'good',
        'Marked as ordered' +
          (it.ven ? ' from ' + it.ven : '') +
          on(it.orderedOn) +
          '. No vendor email about it here.' +
          (it.due ? (late ? ' It was due ' : ' Due ') + nice(it.due) + '.' : ''),
        late || quiet ? CHECKING : 'It is ordered. We will tell you the day it is in.',
        late || quiet
          ? 'Look it up with the vendor' + (it.ref ? ' (order ' + it.ref + ')' : '') + '.'
          : it.ref
            ? ''
            : "Add the vendor's order number so this can follow it.",
      );
    }
    if (paid)
      return v(
        'red',
        'They paid' + ago(it.asked) + ', and nothing shows it was ordered.',
        CHECKING,
        'Order it today, or find the order and mark it.',
      );
    return v(
      'amber',
      'Asked for' + on(it.asked) + '. Not ordered yet.',
      'It is on our list. I will find out when it can be ordered and call you.',
      'Order it, or tell them no.',
    );
  }
  // Asked, paid, ordered, shipped, arrived, told, picked up: done or not, with the day when it is known
  function steps(it) {
    const r = it.row && it.sure ? it.row : null,
      at = ['asked', 'ordered', 'here', 'told', 'done'].indexOf(it.stage),
      moving = r && (r.state === 'shipped' || r.state === 'delivered');
    return [
      ['Asked', true, it.asked],
      ['Paid', it.paid > 0, ''],
      ['Ordered', !it.hold && (at >= 1 || !!r), it.orderedOn || (r && r.date) || ''],
      ['Shipped', !it.hold && (at >= 2 || !!moving), (moving && r.shippedOn) || ''],
      ['Arrived', at >= 2 || !!(r && r.state === 'delivered'), it.hereOn || (r && r.arrivedOn) || ''],
      ['Told', at >= 3, it.toldOn],
      ['Picked up', at >= 4, it.doneOn],
    ].filter(s => !((it.hold || (it.o && it.o.fromShelf)) && (s[0] === 'Ordered' || s[0] === 'Shipped'))); // online-p14: pulled from our shelf
  }
  // The whole story of one order, oldest first: what happened, the day, and who. An owner with an angry review could not
  // see that a late notice had been given, or by whom.
  function story(it) {
    const x = it.rec || {},
      w = (it.o && it.o.when) || {},
      L = [];
    const add = (at, say, by, n) => at && L.push({ at: String(at), d: day(at), say, by: by || '', n });
    const A2 = A || {},
      date = d => nice(day(d));
    if (it.kind === 'list')
      return [{ at: it.asked, d: it.asked, say: 'Asked for, on a customer list', by: x.by || '' }];
    add(x.at, 'Asked for' + (it.needBy ? ', needed by ' + date(it.needBy) : ''), x.by, 0);
    if (!it.hold)
      add(
        w.Ordered || x.orderedAt,
        'Ordered' +
          (it.ven ? ' from ' + it.ven : '') +
          (it.ref ? ', order ' + it.ref : x.phoned ? ', by phone with ' + x.phoned : '') +
          (it.due ? ', due ' + date(it.due) : ''),
        '',
        1,
      );
    add(x.arrivedAt || w.Arrived, x.fromShelf ? 'Pulled from our shelf' : 'Arrived', '', 3);
    const tolds =
      it.o && A2.orderTolds
        ? A2.orderTolds(it.o)
        : x.toldAt
          ? [{ at: x.toldAt, by: x.toldBy, say: 'told them it is in' }]
          : [];
    tolds.forEach(t => add(t.at, t.say.charAt(0).toUpperCase() + t.say.slice(1), t.by, 4));
    if (x.told && x.told.at) add(x.told.at, 'Told them', x.told.by, 4);
    add(x.pickedAt || w['Picked up'], 'Picked up', x.pickedBy, 6);
    ['Back to stock', 'Not coming'].forEach(k => add(w[k], k, '', 6));
    if (x.owe) {
      add(x.owe.at, 'We owe them ' + '$' + (+x.owe.amt || 0).toFixed(2) + ': ' + x.owe.why, '', 7);
      add(x.owe.doneAt, 'Refund of $' + (+x.owe.amt || 0).toFixed(2) + ' given', x.owe.by, 8);
    }
    return L.sort(
      (a, b) => a.d.localeCompare(b.d) || (/T/.test(a.at) && /T/.test(b.at) ? a.at.localeCompare(b.at) : a.n - b.n),
    );
  }
  // "What won't make it by Christmas?" Open orders that will miss a day: due after it, not ordered yet, or no day known.
  // by: the day asked about; each order's own needed-by day wins when it is sooner. A book already here is safe.
  function willMiss(items, by, today) {
    const out = [];
    waiting({ items }).forEach(it => {
      if (['here', 'told', 'done', 'closed'].includes(it.stage) || it.hold) return;
      if (it.kind === 'want' && !(it.paid > 0) && !it.needBy) return; // a note that somebody asked, not an order
      const need = it.needBy && (!by || it.needBy < by) ? it.needBy : by || '';
      if (!need || (it.needBy && it.needBy > need)) return;
      if (it.needBy && it.needBy < today && by && by >= today) return out.push({ it, need: it.needBy, k: 'past' });
      const due = it.due || (it.row && it.row.eta) || '';
      if (it.stage === 'asked') out.push({ it, need, k: 'notordered' });
      else if (!due) out.push({ it, need, k: 'noday' });
      else if (due > need) out.push({ it, need, k: 'late', due });
      else if (due < today) out.push({ it, need, k: 'overdue', due });
    });
    const rank = { past: 0, late: 1, overdue: 2, notordered: 3, noday: 4 };
    return out.sort((a, b) => rank[a.k] - rank[b.k] || a.need.localeCompare(b.need));
  }
  const storyText = it =>
    it.what +
    (it.who ? ', for ' + it.who : '') +
    '\n' +
    story(it)
      .map(x => nice(x.d) + ': ' + x.say + (x.by ? ' (' + x.by + ')' : ''))
      .join('\n');
  // One order of several books, at a glance: "did we order all four?" gets one line, then every book and where it is.
  function glance(xs) {
    const got = it => {
      const r = it.row && it.sure ? it.row : null;
      if (it.stage === 'closed') return ['closed', 'Not coming'];
      if (it.stage === 'done') return ['ordered', 'Picked up' + (it.doneOn ? ' ' + nice(it.doneOn) : '')];
      if (it.stage === 'told') return ['ordered', 'Here, and they know'];
      if (it.stage === 'here') return ['ordered', 'Here'];
      if (r && ['cancelled', 'stopped'].includes(r.state))
        return ['no', r.state === 'cancelled' ? 'The seller cancelled it' : 'Stopped until it is paid'];
      if (r)
        return [
          'ordered',
          r.state === 'delivered'
            ? 'Came in, not put aside yet'
            : (r.state === 'shipped' ? 'On the way' : 'Ordered') + (r.eta ? ', due ' + nice(r.eta) : ''),
        ];
      if (it.stage === 'ordered')
        return it.ref || it.phoned
          ? ['ordered', 'Ordered' + (it.due ? ', due ' + nice(it.due) : '')]
          : ['no', 'Marked as ordered, but no order number'];
      return [
        'no',
        it.basket ? (it.basket.mail ? 'Emailed, no order number yet' : 'In a basket, not paid for') : 'Not ordered',
      ];
    };
    const lines = xs.map(it => {
        const [k, say] = got(it);
        return { what: it.what, ok: k === 'ordered', off: k === 'closed', say };
      }),
      live = lines.filter(l => !l.off),
      n = live.filter(l => l.ok).length;
    return {
      lines,
      all: n === live.length,
      say: !live.length
        ? 'Nothing left on this order.'
        : n === live.length
          ? 'Yes, all ' + n + ' are ordered.'
          : n
            ? n + ' of ' + live.length + ' ordered. ' + (live.length - n) + ' still to order.'
            : 'None of the ' + live.length + ' are ordered yet.',
    };
  }
  function boxSays(r) {
    const n = r.qty > 1 ? r.qty + ' copies' : '1 copy',
      from = r.ven + (r.order ? ' (order ' + r.order + ')' : ''),
      whose = r.people.length
        ? ' Waiting for it: ' + r.people.map(p => p.who || 'someone with no name written down').join(', ') + '.'
        : " No customer's name is on it.";
    return (
      {
        delivered: n + ' came from ' + from + (r.arrivedOn ? ' on ' + nice(r.arrivedOn) : '') + '.',
        shipped: n + ' on the way from ' + from + (r.eta ? ', due ' + nice(r.eta) : '') + '.',
        cancelled: from + ' cancelled it.',
        stopped:
          from +
          (r.past
            ? ' was going to cancel on ' + nice(r.cancelOn) + ' unless paid. No sign it was paid or shipped.'
            : ' is stopped until it is paid' + (r.cancelOn ? ', and cancels on ' + nice(r.cancelOn) : '') + '.'),
        ordered: n + ' ordered from ' + from + (r.date ? ' on ' + nice(r.date) : '') + '. No shipping email yet.',
      }[r.state] + whose
    );
  }

  // ---------- search ----------
  // {items, rows, maybe}: customer orders, vendor rows, and when nothing fits, the closest titles ("Did you mean")
  function search(q, all) {
    const ts = terms(q),
      none = { items: [], rows: [], maybe: [] };
    if (!ts.length || (ts.length === 1 && ts[0].length < 2)) return none;
    // a phone, ISBN or order number, not words: looked for inside the numbers
    const typed = ts.join(' ');
    const digits =
      /^[\d ]+x?$/.test(typed) || (ts.length === 1 && typed.length >= 6 && /\d/.test(typed)) ? plainCode(typed) : '';
    const score = (texts, codes) => {
      if (digits.length >= 4 && codes.some(c => plainCode(c).includes(digits))) return { n: 99, part: 1 };
      const ws = norm(texts.join(' ')).split(' ').filter(Boolean),
        hits = ts.map(t => Math.max(0, ...ws.map(w => near(t, w))));
      const found = hits.filter(Boolean).length;
      return { n: found === ts.length ? hits.reduce((a, b) => a + b, 0) / ts.length : 0, part: found / ts.length };
    };
    const rate = { good: 1, amber: 2, red: 3, grey: 0 };
    const people = all.items.map(it => ({
      it,
      s: score([it.what, it.who], [it.ref, it.isbn, it.what, it.contact, it.row && it.sure ? it.row.order : '']),
    }));
    const boxes = all.rows.map(r => ({ r, s: score([r.t], [r.order, r.code, r.tracking]) }));
    const items = people
      .filter(x => x.s.n)
      .sort(
        (a, b) =>
          rate[b.it.verdict.level] - rate[a.it.verdict.level] ||
          b.s.n - a.s.n ||
          String(b.it.asked).localeCompare(String(a.it.asked)),
      )
      .map(x => x.it);
    const rows = boxes
      .filter(x => x.s.n && !items.includes(x.r.people[0]))
      .sort((a, b) => b.s.n - a.s.n || String(b.r.date).localeCompare(String(a.r.date)))
      .map(x => x.r);
    if (items.length || rows.length) return { items, rows, maybe: [] };
    // nothing fits: part of what was typed, else a title or name that starts the same way (Kirby, Kiki)
    const seen = new Set(),
      maybe = [];
    const start = text =>
      Math.max(
        0,
        ...norm(text)
          .split(' ')
          .filter(w => !ASKING.has(w))
          .map(w =>
            Math.max(
              ...ts.map(t => {
                let n = 0;
                while (n < t.length && t[n] === w[n]) n++;
                return n >= 2 ? n / t.length : 0;
              }),
            ),
          ),
      );
    people
      .filter(x => x.it.stage !== 'closed')
      .map(x => ({ t: x.it.what, n: x.s.part * 2 + start(x.it.what + ' ' + x.it.who) }))
      .concat(boxes.map(x => ({ t: x.r.t, n: x.s.part * 2 + start(x.r.t) })))
      .filter(x => x.n > 0)
      .sort((a, b) => b.n - a.n)
      .forEach(x => {
        const k = titleWords(x.t).join(' ');
        if (seen.has(k) || maybe.length >= 5) return;
        seen.add(k);
        maybe.push(x.t);
      });
    return { items, rows, maybe };
  }

  const isOpen = it =>
    it.verdict.code === 'owed' || (!['done', 'closed'].includes(it.stage) && !!(it.who || it.contact || it.paid));
  const ORDER = { red: 0, amber: 1, good: 2, grey: 3 };
  const waiting = all =>
    all.items
      .filter(isOpen)
      .sort(
        (a, b) => ORDER[a.verdict.level] - ORDER[b.verdict.level] || String(a.asked).localeCompare(String(b.asked)),
      );

  // A book is here and nobody knows whose it is. Sales typed in by hand (no product) before it came, near its price,
  // are the best lead. sales: [{at, net, title, name, customer}]. A guess, and the screen says so.
  function whose(row, price, sales) {
    const end = row.arrivedOn || row.eta || '9999';
    return (sales || [])
      .filter(s => day(s.at) <= end && Math.abs(s.net - price) <= Math.max(0.05, price * 0.03))
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .slice(0, 5);
  }

  W.SSTrace = {
    terms,
    near,
    sameTitle,
    boxLines,
    gather,
    search,
    steps,
    boxSays,
    waiting,
    whose,
    everyOrder,
    glance,
    story,
    storyText,
    willMiss,
  };

  // ==================== the screen ====================
  const A = W.SSApp;
  if (!A) return;
  const { h, head, money, isoDay } = A;
  const S = () => A.state();
  const isMgr = () => ['manager', 'owner'].includes(S().tier);
  A.willMiss = by => willMiss(all().items, by, isoDay(new Date()));
  const all = () =>
    gather({
      customers: ((S().people || {}).customers || {})[S().site],
      wants: ((S().wants || {}).list || []).filter(x => x.site === S().site),
      lists: ((S().listorders || {})[S().site] || {}).lists,
      groups: W.SSAllIn ? SSAllIn.check().groups : [],
      receiving: (S().receiving || []).filter(x => x.site === S().site),
      today: isoDay(new Date()),
    });
  W.SSTrace.all = all; // customer-order.js asks what someone already has coming
  const CHIP = {
    red: ['red', 'Needs help now'],
    amber: ['amber', 'Do this next'],
    good: ['calm', 'On track'],
    grey: ['grey', 'Finished'],
  };
  const trackLink = r => {
    const u = r && r.tracking && W.SSAllIn && SSAllIn.trackUrl(r.tracking);
    return u ? h('a', { class: 'btn ghost sm', href: u, target: '_blank', rel: 'noopener' }, 'Track it') : null;
  };
  function itemCard(it, plain) {
    const v = it.verdict,
      [cls, word] = CHIP[v.level];
    return h(
      'div',
      { class: 'item trace' },
      h(
        'div',
        { class: 'row' },
        plain ? null : h('span', { class: 'chip ' + cls }, word),
        it.paid > 0 ? h('span', { class: 'chip grey' }, 'Paid ' + money(it.paid)) : null,
        W.SSPayLink && W.SSPayLink.isOpen(it.o)
          ? h(
              'button',
              { class: 'chip', type: 'button', onclick: e => A.copy(it.o.pay.url, e.currentTarget) },
              (it.o.pay.short != null ? 'Paid too little by link. ' : 'Pay link not paid yet. ') + 'Copy it',
            )
          : null,
        it.needBy ? h('span', { class: 'chip grey' }, 'Needed by ' + A.fmtDate(it.needBy)) : null,
        it.o && it.o.cond && !/^new$/i.test(it.o.cond)
          ? h('span', { class: 'chip grey' }, 'They OK’d used: ' + it.o.cond.toLowerCase())
          : null,
      ),
      h('b', null, it.what),
      h('div', { class: 'small' }, it.who ? 'For ' + it.who : 'No name written down'),
      h('p', { class: 'tracenow' }, v.now),
      v.todo ? h('p', null, h('b', null, 'Next: '), v.todo) : null,
      v.say && it.stage !== 'done' ? h('p', { class: 'small' }, h('b', null, 'Tell them: '), '“' + v.say + '”') : null,
      h(
        'details',
        { class: 'small' },
        h('summary', null, 'Every step'),
        h(
          'ul',
          { class: 'tracesteps' },
          steps(it).map(([t, done, d]) =>
            h(
              'li',
              { class: done ? 'done' : '' },
              (done ? '✓ ' : '○ ') + t + (done && d ? ', ' + nice(d) : '') + (done ? '' : ': not yet'),
            ),
          ),
        ),
        h('p', null, h('b', null, 'What happened')),
        h(
          'ul',
          { class: 'tracestory' },
          story(it).map(x => h('li', null, nice(x.d) + ': ' + x.say + (x.by ? ' (' + x.by + ')' : ''))),
        ),
        h(
          'button',
          { class: 'btn ghost sm copystory', type: 'button', onclick: e => A.copy(storyText(it), e.currentTarget) },
          'Copy what happened',
        ),
      ),
      h(
        'div',
        { class: 'row' },
        it.kind === 'special' || it.stage === 'done' || it.stage === 'closed'
          ? null
          : h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: () => {
                  if (it.kind === 'list' && A.viewOn && A.viewOn('listorder')) return A.go('listorder/' + it.list);
                  A.pickupFind = it.who || it.what;
                  A.go('pickup');
                },
              },
              'Open their order',
            ),
        it.kind === 'want' && it.stage === 'asked' && A.viewOn && A.viewOn('wantbook')
          ? h('a', { class: 'btn ghost sm', href: '#/wantbook' }, 'Order it')
          : null,
        trackLink(it.row),
      ),
      it.kind === 'want' && it.owe && !it.owe.doneAt
        ? h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                it.rec.owe = Object.assign({}, it.rec.owe, { doneAt: isoDay(new Date()), by: A.me() });
                A.save();
                A.route();
                A.undoToast(money(it.rec.owe.amt) + ' refund marked as given', () => {
                  delete it.rec.owe.doneAt;
                  A.save();
                  A.route();
                });
              },
            },
            'Refund given',
          )
        : null,
      it.o && it.o.note ? h('p', { class: 'small muted' }, 'Staff note: ' + it.o.note) : null,
      W.SSCustomerOrder && W.SSCustomerOrder.actions ? W.SSCustomerOrder.actions(it) : null,
    );
  }
  // Books ordered together are shown together: the count and every book first, then the ones that need a hand.
  function orderCard(xs, everything) {
    const mates = everything.filter(x => x.group === xs[0].group),
      g = glance(mates),
      fine = xs.filter(x => x.verdict.level === 'good'),
      act = xs.filter(x => x.verdict.level !== 'good');
    return h(
      'div',
      { class: 'item traceorder' },
      h('b', null, (xs[0].who || 'No name written down') + ': ' + mates.length + ' ' + A.words().thing + 's'),
      h('p', { class: 'tracenow' }, g.say),
      h(
        'ul',
        { class: 'tracesteps' },
        g.lines.map(l =>
          h('li', { class: l.ok ? 'done' : '' }, (l.ok ? '✓ ' : l.off ? '– ' : '○ ') + l.what + ': ' + l.say),
        ),
      ),
      act.map(it => itemCard(it, true)),
      fine.length
        ? h(
            'details',
            null,
            h('summary', null, 'On track (' + fine.length + ')'),
            fine.map(it => itemCard(it, true)),
          )
        : null,
    );
  }
  // One entry per order, placed where its first (most urgent) book was.
  function byOrder(xs, everything) {
    const seen = new Set();
    return xs
      .map(it => {
        const mates = it.group ? xs.filter(x => x.group === it.group) : [it],
          many = it.group && everything.filter(x => x.group === it.group).length > 1;
        if (it.group && seen.has(it.group)) return null;
        if (it.group) seen.add(it.group);
        return { it, level: it.verdict.level, card: () => (many ? orderCard(mates, everything) : itemCard(it, true)) };
      })
      .filter(Boolean);
  }
  function rowCard(r) {
    const cls = { delivered: 'amber', shipped: 'calm', ordered: 'grey', stopped: 'red', cancelled: 'red' }[r.state],
      word = {
        delivered: 'Came in',
        shipped: 'On the way',
        ordered: 'Ordered',
        stopped: 'Stopped',
        cancelled: 'Cancelled',
      }[r.state],
      out = h('div', { class: 'list', 'aria-live': 'polite' });
    const canAsk = isMgr() && A.sb && !A.demo && !r.people.length && r.state === 'delivered';
    return h(
      'div',
      { class: 'item trace' },
      h('div', { class: 'row' }, h('span', { class: 'chip ' + cls }, word)),
      h('b', null, r.t),
      h('p', { class: 'tracenow' }, boxSays(r)),
      h(
        'div',
        { class: 'row' },
        trackLink(r),
        r.state === 'delivered' && !r.checkedIn && A.viewOn && A.viewOn('checkin')
          ? h('a', { class: 'btn ghost sm', href: '#/checkin' }, 'Check in the box')
          : null,
        canAsk
          ? h(
              'button',
              { class: 'btn ghost sm', type: 'button', onclick: e => askWhose(r, out, e.target) },
              'Who might it be for?',
            )
          : null,
      ),
      out,
    );
  }
  // Hand-typed register sales in the 45 days before the book came, at the shelf price. Managers only (so is the sales table).
  async function askWhose(r, out, btn) {
    btn.disabled = true;
    const say = t => out.replaceChildren(h('p', { class: 'small' }, t));
    try {
      const shelf = A.haveLive ? await A.haveLive(r.code || r.t) : null,
        price = ((shelf || []).find(x => x.price > 0) || {}).price;
      if (!price)
        return say(
          'Shopify has no price for this book yet, so there is nothing to match a sale to. Check the hold slips and ask who took the order.',
        );
      const end = r.arrivedOn || isoDay(new Date());
      const l = await A.sb
        .from('shopify_order_lines')
        .select('order_id,order_name,title,net,at')
        .is('variant_id', null)
        .eq('cancelled', false)
        .gt('qty', 0)
        .gte('day', A.addDays(end, -45))
        .lte('day', end)
        .order('at', { ascending: false })
        .limit(500);
      if (l.error) throw l.error;
      const hits = whose(
        r,
        price,
        (l.data || []).map(x => ({ at: x.at, net: +x.net || 0, title: x.title, name: x.order_name, id: x.order_id })),
      );
      if (!hits.length)
        return say(
          'No hand-typed sale near ' +
            money(price) +
            ' in the 45 days before it came. Check the hold slips and ask who took the order.',
        );
      const o = await A.sb
        .from('shopify_orders')
        .select('order_id,customer')
        .in(
          'order_id',
          hits.map(x => x.id),
        );
      const by = {};
      ((o && o.data) || []).forEach(x => (by[x.order_id] = x.customer));
      out.replaceChildren(
        h(
          'p',
          { class: 'small' },
          h('b', null, 'A guess, not proof. '),
          'These sales were typed in by hand near ' + money(price) + ' before it came:',
        ),
        h(
          'ul',
          { class: 'small' },
          hits.map(x =>
            h(
              'li',
              null,
              new Date(x.at).toLocaleString([], {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              }) +
                ' · ' +
                money(x.net) +
                ' · order ' +
                x.name +
                ' · ' +
                (by[x.id] || 'no name on the sale'),
            ),
          ),
        ),
      );
    } catch (e) {
      console.error(e);
      say('Could not read the register sales just now. Try again when you are online.');
    } finally {
      btn.disabled = false;
    }
  }
  function talkButton(inp, go) {
    const Rec = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Rec) return null;
    const b = h('button', { class: 'btn ghost', type: 'button', 'aria-label': 'Say what you are looking for' }, '🎤');
    b.addEventListener('click', () => {
      const r = new Rec();
      r.lang = navigator.language || 'en-US';
      b.disabled = true;
      r.onresult = e => {
        inp.value = e.results[0][0].transcript;
        go();
      };
      r.onend = r.onerror = () => {
        b.disabled = false;
      };
      try {
        r.start();
      } catch (e) {
        r.onend();
      }
    });
    return b;
  }
  let last = ''; // what was typed, kept when they open an order and come back
  document.addEventListener('ss-lock', () => {
    last = ''; // w29 (security): the tapped-in person's only; the next person starts empty
  });
  function view(v) {
    v.append(
      head(
        'Ordering',
        'Where is it?',
        'Type any scrap: a title, a name, a phone or order number. A misspelling is fine.',
      ),
    );
    v.append(h('p', null, h('a', { class: 'btn', href: '#/neworder' }, '+ Take a customer order')));
    const data = all(),
      open = waiting(data),
      out = h('div', { class: 'grid', 'aria-live': 'polite' }),
      shelf = h('div', { role: 'status' });
    const inp = h('input', {
      type: 'search',
      autocomplete: 'off',
      maxlength: '80',
      'aria-label': 'What are you looking for?',
      placeholder: 'Title or name',
      style: 'font-size:1.2rem;flex:1;min-width:0',
    });
    let timer = 0;
    const list = (t, xs, card) =>
      xs.length ? h('div', { class: 'grid' }, h('h2', null, t), h('div', { class: 'list' }, xs.map(card))) : null;
    // The year run: 190 notes about books someone once asked for, with nothing paid, buried the orders people wait for.
    // After 60 days they are folded under their own line. A day they need it by, or money, keeps one in the list.
    const oldAsk = it =>
      it.kind === 'want' &&
      it.stage === 'asked' &&
      !(it.paid > 0) &&
      !(it.needBy && it.needBy >= data.today) &&
      it.verdict.code !== 'owed' &&
      it.asked &&
      it.asked < A.addDays(data.today, -60);
    const some = (t, xs, card, n) => {
      if (!xs.length) return null;
      const box = h('div', { class: 'list' }, xs.slice(0, n).map(card));
      return h(
        'div',
        { class: 'grid' },
        h('h2', null, t + (xs.length > n ? ' (' + xs.length + ')' : '')),
        box,
        xs.length > n
          ? h(
              'button',
              {
                class: 'btn ghost tracemore',
                type: 'button',
                onclick: e => {
                  e.currentTarget.remove();
                  box.append(...xs.slice(n).map(card));
                },
              },
              'Show the other ' + (xs.length - n),
            )
          : null,
      );
    };
    function resting() {
      const old = open.filter(oldAsk),
        units = byOrder(
          open.filter(x => !old.includes(x)),
          data.items,
        ),
        now = units.filter(x => x.level === 'red'),
        next = units.filter(x => x.level === 'amber'),
        fine = units.filter(x => x.level === 'good');
      out.replaceChildren(
        ...[
          open.length
            ? null
            : h(
                'div',
                { class: 'card soft' },
                h(
                  'p',
                  null,
                  'No customer is waiting for anything right now. Orders show up here once they are saved with a name or a payment.',
                ),
              ),
          some('Needs help now', now, u => u.card(), 15),
          W.SSSaleAsk ? W.SSSaleAsk.section() : null,
          some('Do these next', next, u => u.card(), 15),
          fine.length
            ? h(
                'details',
                null,
                h('summary', null, 'On track (' + fine.length + ')'),
                h(
                  'div',
                  { class: 'list' },
                  fine.map(u => u.card()),
                ),
              )
            : null,
          old.length
            ? h(
                'details',
                { class: 'oldasks' },
                h('summary', null, 'Asked for over 60 days ago, nothing paid (' + old.length + ')'),
                h(
                  'p',
                  { class: 'small' },
                  'They may not want it any more. ',
                  A.viewOn('jot') ? h('a', { href: '#/jot' }, 'Clear old ones on Customer wants ›') : null,
                ),
                h(
                  'ul',
                  { class: 'small' },
                  old
                    .slice()
                    .reverse()
                    .slice(0, 40)
                    .map(x => h('li', null, x.what + (x.who ? ', for ' + x.who : '') + ' (' + nice(x.asked) + ')')),
                ),
              )
            : null,
        ].filter(Boolean),
      );
    }
    function showShelf(q) {
      shelf.replaceChildren();
      const ask = terms(q).join(' ');
      const show = (xs, note) => {
        if (inp.value.trim() !== q || !xs || !xs.length) return;
        shelf.replaceChildren(
          h(
            'div',
            { class: 'card soft' },
            h('b', null, 'On our shelf' + note),
            h(
              'ul',
              { class: 'small' },
              xs
                .slice(0, 4)
                .map(x => h('li', null, x.t + ': ' + ((+x.have || 0) > 0 ? +x.have + ' in stock' : 'none in stock'))),
            ),
          ),
        );
      };
      const local = () => A.haveIt && show(A.haveIt(ask), " (this device's list, so check the shelf)");
      if (!A.haveLive) return local();
      A.haveLive(ask)
        .then(xs => (xs ? show(xs, A.haveAsOf ? A.haveAsOf(xs) : '') : local()))
        .catch(local);
    }
    // "Did we order all four?" asked by name or by one of the titles: the whole order in one line, above the books
    function glances(items) {
      const ids = [...new Set(items.map(x => x.group).filter(Boolean))]
        .map(g => data.items.filter(x => x.group === g))
        .filter(xs => xs.length > 1)
        .slice(0, 3);
      return ids.length
        ? h(
            'div',
            { class: 'grid' },
            ids.map(xs => {
              const g = glance(xs);
              return h(
                'div',
                { class: 'card soft' },
                h('b', null, (xs[0].who || 'No name written down') + ': ' + g.say),
                h(
                  'ul',
                  { class: 'tracesteps' },
                  g.lines.map(l =>
                    h('li', { class: l.ok ? 'done' : '' }, (l.ok ? '✓ ' : l.off ? '– ' : '○ ') + l.what + ': ' + l.say),
                  ),
                ),
              );
            }),
          )
        : null;
    }
    function draw() {
      const q = (last = inp.value.trim());
      clearTimeout(timer);
      if (!q) {
        shelf.replaceChildren();
        return resting();
      }
      const r = search(q, data);
      timer = setTimeout(() => showShelf(q), 300);
      if (r.items.length || r.rows.length)
        return out.replaceChildren(
          ...[
            glances(r.items),
            some(
              r.items.length === 1 ? 'One order fits' : r.items.length + ' orders fit',
              r.items,
              it => itemCard(it),
              12,
            ),
            list('From the vendors', r.rows.slice(0, 8), rowCard),
          ].filter(Boolean),
        );
      out.replaceChildren(
        h(
          'div',
          { class: 'card soft' },
          h('p', null, h('b', null, 'No order here fits “' + q + '”.')),
          r.maybe.length
            ? h(
                'div',
                null,
                h('p', null, 'Did they mean one of these?'),
                h(
                  'div',
                  { class: 'row' },
                  r.maybe.map(t =>
                    h(
                      'button',
                      {
                        class: 'btn ghost sm',
                        type: 'button',
                        onclick: () => {
                          inp.value = t;
                          draw();
                        },
                      },
                      t,
                    ),
                  ),
                ),
              )
            : null,
          h(
            'p',
            { class: 'small' },
            "If they say they ordered it, don't tell them it is coming. Take their name and number, and say you will call today.",
          ),
        ),
        ...(open.length
          ? [
              h(
                'details',
                null,
                h('summary', null, 'Everyone still waiting (' + open.length + ')'),
                h(
                  'div',
                  { class: 'list' },
                  open.map(it => itemCard(it)),
                ),
              ),
            ]
          : []),
      );
    }
    inp.addEventListener('input', draw);
    v.append(
      h('div', { class: 'card' }, h('div', { class: 'row', style: 'flex-wrap:nowrap' }, inp, talkButton(inp, draw))),
      out,
      shelf,
    );
    inp.value = last;
    draw();
    if (isMgr())
      v.append(
        h(
          'p',
          { class: 'small muted' },
          'Orders are followed from the vendor emails in ',
          h('a', { href: '#/allin' }, 'Orders all in?'),
          '. If one is missing here, paste its email there.',
        ),
      );
  }

  A.register({
    id: 'trace',
    name: 'Where is it?',
    what: 'One search for any customer order: who it is for, whether it was paid, ordered, shipped, in, and told, and what is safe to tell the customer.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: {
      trace: { t: 'Where is it?', ic: '🔎', render: view, area: 'stock', group: 'Ordering' },
      neworder: {
        t: 'Take a customer order',
        ic: '📝',
        render: v => W.SSCustomerOrder.form(v),
        area: 'stock',
        group: 'Ordering',
      },
    },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      trace:
        'Type a title, a name or a number. Read the one sentence, do the Next line, and tell the customer only what is in quotes.',
      neworder:
        'One line per book, with a name, a way to reach them and the day they need it. Ring up the price before tax; the register adds the tax.',
    });
  // "Orders all in?" already warns about paid-not-ordered and cancelled orders, so this adds the other broken promises.
  const elsewhere = x => ['paid', 'cancelled'].includes(x.verdict.code);
  const trouble = () => waiting(all()).filter(x => x.verdict.level === 'red');
  W.SSTrace.open = () => waiting(all());
  W.SSTrace.card = itemCard;
  A.closeWant = closeWant; // jot.js, wantbook.js: a request stopped with money on it
  W.SSTrace.trouble = trouble; // notify.js: an alert on this device
  if (W.SSAreas && SSAreas.needs)
    SSAreas.needs.push(() => {
      if (!isMgr()) return [];
      const sales = W.SSSaleAsk ? W.SSSaleAsk.waiting().length : 0;
      const n = trouble().filter(x => !elsewhere(x) && (x.kind === 'special' || x.row)).length;
      const need = t => ({ t, href: '#/trace', area: 'stock' });
      return [
        n
          ? need(
              n +
                ' customer order' +
                (n === 1 ? '' : 's') +
                ' in trouble: late, stopped, owed money or nobody told them',
            )
          : null,
        sales
          ? need(
              sales +
                ' register sale' +
                (sales === 1 ? '' : 's') +
                ' with no order behind ' +
                (sales === 1 ? 'it' : 'them') +
                ': was a customer waiting for something?',
            )
          : null,
      ].filter(Boolean);
    });
})();
