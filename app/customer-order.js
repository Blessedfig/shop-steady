// Take a customer order (#/neworder) and the buttons that move each book along (used on "Where is it?", trace.js).
// Christian, Dec 24 2026: "I ordered it in, it's going to go through, it's going to be good."
// What this prevents: books paid for with no name on the sale, or left in a seller's basket and never ordered.
// So every book on an order is its own line, and each line always has one next step until it is in their hands:
//   - an order can't be saved without a name, a way to reach them, the books and a needed-by answer
//   - "I ordered it" needs the seller's order number (or who took the phone order); a basket is not an order
//   - a date we can't keep, a book we can't get and money we owe back stay red until someone deals with them
// Data: the shared special orders (people.js: customers[].orders), one record per book. Books taken together share `grp`.
// The first part has no page code: tests/customer-order-test.js and the morning alert (push-send) run it on its own.
(function () {
  const W = window;
  const DAY = 864e5;
  const cents = n => Math.round((+n || 0) * 100);
  const isDay = d => /^\d{4}-\d\d-\d\d$/.test(String(d || ''));
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const nice = d => (isDay(d) ? MON[+d.slice(5, 7) - 1] + ' ' + +d.slice(8) : '');
  const gap = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
  const usd = n => '$' + (cents(n) / 100).toFixed(2);

  // ---------- money ----------
  // What the register should show, and what it means when it shows something else.
  function checkCharge(prices, taxPct, charged) {
    const sub = prices.reduce((a, p) => a + cents(p), 0),
      rate = 1 + (+taxPct || 0) / 100,
      due = Math.round(sub * rate),
      got = cents(charged),
      out = { sub: sub / 100, tax: (due - sub) / 100, due: due / 100, owed: 0, short: 0, why: '' };
    if (!got) return out;
    if (got > due) {
      out.owed = (got - due) / 100;
      out.why =
        due > sub && Math.abs(got - Math.round(due * rate)) <= 1
          ? 'the tax was added twice'
          : 'the register charged too much';
    } else if (got < due) out.short = (due - got) / 100;
    return out;
  }
  // A deposit spread over the books by price, to the cent, so each one knows what is left to collect.
  function spread(prices, amount) {
    const c = prices.map(cents),
      sum = c.reduce((a, b) => a + b, 0);
    let left = Math.min(cents(amount), sum || cents(amount));
    if (!sum) return c.map((_, i) => (i ? 0 : left / 100));
    const total = left;
    return c.map((p, i) => {
      const part = i === c.length - 1 ? left : Math.min(left, Math.round((total * p) / sum));
      left -= part;
      return part / 100;
    });
  }

  // ---------- changing an order they already paid for ----------
  // The store owes the difference or the customer does, and the store takes the loss on copies it already bought.
  // olds: the orders that go; rest: the others on the same sale, handed over or not; prices: one per new copy, before tax.
  // The money paid moves to the new books. Full price paid has tax in it, a deposit has none (Ring up a sale).
  function swapPlan(olds, rest, prices, taxPct) {
    const full = olds.length > 0 && olds.every(o => cents(o.price) > 0 && cents(o.paid) >= cents(o.price)),
      had = olds.reduce((a, o) => a + cents(o.paid), 0) / 100,
      due = xs => checkCharge(xs, taxPct, 0).due,
      others = rest.map(o => o.price),
      before = due(others.concat(olds.map(o => o.price))),
      after = due(others.concat(prices)),
      sum = prices.reduce((a, p) => a + cents(p), 0) / 100,
      owed = olds.reduce((a, o) => a + (o.owe && !o.owe.doneAt ? cents(o.owe.amt) : 0), 0) / 100,
      diff = full ? cents(before) - cents(after) : Math.max(0, cents(had) - cents(sum));
    return {
      full,
      paid: had,
      before,
      after,
      back: Math.max(0, diff) / 100, // what we owe them for the change
      more: full ? Math.max(0, -diff) / 100 : 0, // what they still owe, with tax
      owed, // owed to them from before, which moves along
      each: spread(prices, had),
      // what the copies already bought cost us. Nothing is lost on ones never ordered.
      loss: olds.filter(bought).reduce((a, o) => a + cents(o.cost), 0) / 100,
      bought: olds.filter(bought).length,
    };
  }
  // The open orders someone at the counter is talking about: whose, and a word from the title
  function findOrders(customers, name, about) {
    const norm = t =>
        String(t || '')
          .toLowerCase()
          .replace(/['’]/g, '')
          .replace(/[^a-z0-9]+/g, ' ')
          .trim(),
      stem = w => w.replace(/s$/, ''),
      who = norm(name).split(' ').filter(Boolean),
      say = norm(about)
        .split(' ')
        .filter(w => w && !/^(?:the|a|an|book|books|of|and)$/.test(w))
        .map(stem);
    return customers
      .map(c => {
        const n = norm(c.n).split(' ');
        const hit = who.filter(w => n.includes(w)).length;
        // a first name alone is enough to show them, but a different last name is a different person
        const same = who.length > 0 && (hit === who.length || (hit > 0 && n.length === 1));
        const open = (c.orders || []).filter(o => !isOver(o));
        const orders = say.length
          ? open.filter(o => {
              const t = norm(o.item).split(' ').map(stem);
              return say.every(w => t.includes(w));
            })
          : [];
        return { c, open, orders, s: (same ? 2 : 0) + (orders.length ? 1 : 0), same };
      })
      .filter(x => x.open.length && (who.length ? x.same : x.orders.length))
      .sort((a, b) => b.s - a.s);
  }

  // ---------- the promise ----------
  // it: one book from trace.js gather(); v: what trace.js knows about where it is. Returns v, made louder when a
  // promise to the customer is about to break, with a code the alerts use. Nothing here ever makes an order quieter.
  const NAMELESS = /^(walk-?in|no name|unknown|customer|counter customer)?\s*(\(no name\))?$/i;
  function keepPromise(it, v, today) {
    const r = it.row && it.sure ? it.row : null,
      red = (code, now, say, todo) => ({ level: 'red', code, now, say, todo }),
      paid = it.paid > 0,
      owe = it.owe;
    if (owe && owe.amt > 0 && !owe.doneAt)
      return red(
        'owed',
        'We owe them ' + usd(owe.amt) + ' back: ' + owe.why + '.' + (it.stage === 'closed' ? '' : ' ' + v.now),
        'We owe you ' + usd(owe.amt) + '. I can give it back right now.',
        'Give it back on the register, then tap Refund given.',
      );
    if (it.stage === 'done' || it.stage === 'closed' || it.hold || (it.make && it.stage === 'asked')) return v;
    if (paid && NAMELESS.test(String(it.who || '').trim()))
      return red(
        'noname',
        'Someone paid for this and there is no name on it. ' + v.now,
        v.say,
        'Find out who it is for while the sale is fresh, then put the name on the order.',
      );
    if (it.stage === 'told') {
      const n = it.toldOn ? gap(it.toldOn, today) : 0;
      return n >= 7
        ? {
            level: 'amber',
            code: 'remind',
            now: 'Here on hold. They were told ' + n + ' days ago and have not come in.',
            say: v.say,
            todo: 'Remind them.',
          }
        : v;
    }
    if (it.stage === 'here') {
      const n = it.hereOn ? gap(it.hereOn, today) : 0;
      return n >= 1
        ? red(
            'untold',
            'It has been here ' + n + ' day' + (n === 1 ? '' : 's') + ' and nobody has told them.',
            v.say,
            v.todo,
          )
        : v;
    }
    if (r && r.state === 'delivered') {
      const n = r.arrivedOn ? gap(r.arrivedOn, today) : 0;
      return n >= 1 ? red('unfound', v.now, v.say, v.todo) : v;
    }
    // Not here yet. The date that counts is the last one the customer agreed to.
    const promise = (it.lateTold && it.lateTold.eta) || it.needBy || '',
      seller = r && isDay(r.eta) ? r.eta : isDay(it.due) ? it.due : '',
      missed = isDay(promise) && (today > promise || (seller && seller > promise));
    const late = missed
      ? ' They were promised it by ' +
        nice(promise) +
        (seller && seller > promise ? ', and it is due ' + nice(seller) : '') +
        '.'
      : '';
    if (r && (r.state === 'cancelled' || r.state === 'stopped'))
      return Object.assign({}, v, { code: r.state, now: v.now + late });
    if (it.stage === 'asked' && it.basket)
      return red(
        'basket',
        it.basket.mail
          ? 'Emailed to ' +
              (it.basket.ven || 'the seller') +
              (isDay(it.basket.at) ? ' on ' + nice(it.basket.at) : '') +
              ', and no order number yet, so it is not ordered for sure.' +
              late
          : 'In the ' +
              (it.basket.ven || 'seller’s') +
              ' basket' +
              (isDay(it.basket.at) ? ' since ' + nice(it.basket.at) : '') +
              ' and not paid for, so it is not ordered. Someone else can still buy it.' +
              late,
        'I am finishing your order today, and I will tell you when it is on its way.',
        it.basket.mail
          ? 'Look for their answer or call them, then add the order number.'
          : 'Pay for it, then add the order number.',
      );
    if (it.stage === 'asked') {
      if (paid) return Object.assign({}, v, { code: 'paid', now: v.now + late });
      const n = isDay(it.needBy) ? gap(today, it.needBy) : 99;
      if (n <= 7)
        return red(
          'soon',
          n < 0
            ? 'They needed it by ' + nice(it.needBy) + ', and it was never ordered.'
            : 'They need it ' +
                (n === 0 ? 'today' : 'in ' + n + ' day' + (n === 1 ? '' : 's')) +
                ', and it is not ordered.',
          'Let me find out if it can still get here in time. I will call you today.',
          n < 0 ? 'Call them: do they still want it?' : 'Order it today, or tell them it can’t make it.',
        );
      return v;
    }
    if (missed)
      return red(
        'late',
        (today > promise ? 'It is not here. ' : 'It won’t make it. ') + late.trim() + ' ' + v.now,
        "I'm sorry, it won't be here by " +
          nice(promise) +
          '. ' +
          (seller && seller > today ? 'It is due ' + nice(seller) + '. ' : '') +
          'You can wait for it, or I can give you your money back.',
        'Tell them today, before they have to ask.',
      );
    if (it.stage === 'ordered' && !it.ref && !it.phoned && !r && it.orderedOn) {
      const n = gap(it.orderedOn, today);
      if (n >= 1)
        return {
          level: paid && n >= 2 ? 'red' : 'amber',
          code: 'noref',
          now:
            'Marked as ordered ' +
            nice(it.orderedOn) +
            ', but with no order number. It could still be sitting in a basket.',
          say: 'I want to be sure before I promise you anything, so I am checking on it now. Can I call you back today?',
          todo: 'Find the order email and add its number. No email? Then it was not ordered.',
        };
    }
    return v;
  }

  // ---------- what we send them ----------
  const first = n =>
    String(n || '')
      .trim()
      .split(/\s+/)[0] || 'there';
  const list = xs => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
  const what = o =>
    String(o.item || '')
      .replace(/\s*\(?97[89][\d-]{10,14}\)?/, '')
      .trim();
  const statusOf = o => (o.status === 'Arrived, customer told' ? 'Customer told' : o.status);
  const isOut = o => ['To order', 'Ordered'].includes(statusOf(o)); // not here yet
  const isOver = o => ['Picked up', 'Back to stock', 'Not coming'].includes(statusOf(o));
  const bought = o => ['Ordered', 'Arrived', 'Customer told'].includes(statusOf(o));
  // The receipt: exactly which books, what was paid, and when. This is what settles "did they buy two or four?"
  function receiptText(store, c, orders, taxPct) {
    const paid = orders.reduce((a, o) => a + cents(o.paid), 0),
      sub = orders.reduce((a, o) => a + cents(o.price), 0),
      full = paid > 0 && paid >= sub,
      need = orders
        .map(o => o.needBy)
        .filter(isDay)
        .sort()[0];
    return (
      'Hi ' +
      first(c.n) +
      ", it's " +
      store +
      '. Your order: ' +
      orders.map(o => what(o) + (cents(o.price) ? ' ' + usd(o.price) : '')).join('; ') +
      '. ' +
      (full
        ? 'Paid in full, ' +
          usd(
            checkCharge(
              orders.map(o => o.price),
              taxPct,
              0,
            ).due,
          ) +
          ' with tax. '
        : paid
          ? 'Deposit paid ' + usd(paid / 100) + '. '
          : 'Nothing paid yet. ') +
      (need
        ? 'You need ' +
          (orders.length > 1 ? 'them' : 'it') +
          ' by ' +
          nice(need) +
          ". If that changes, we'll tell you right away. "
        : '') +
      "We'll text you when " +
      (orders.length > 1 ? 'they are' : 'it is') +
      ' in.'
    );
  }
  // Round 3 (priya 026): one balance everywhere, with the tax in it, so the text, the customer's card and the pickup screen
  // say the same. A basket at $60.00 with 8% tax is $64.80; $32.40 paid leaves $32.40. Cents in, cents out.
  function dueCents(orders, taxPct) {
    return orders.reduce((a, o) => {
      const p = cents(o.price),
        got = cents(o.paid);
      if (p <= got) return a; // paid in full; the tax went on with it
      return a + Math.max(0, Math.round(p * (1 + (+taxPct || 0) / 100)) - got);
    }, 0);
  }
  // no rate set yet: say "plus tax" and never a made-up total
  const left = orders => {
    const pct = W.SSApp && W.SSApp.salesTax ? W.SSApp.salesTax() : null;
    return usd(dueCents(orders, pct) / 100) + (pct == null ? ' plus tax' : pct ? ' with tax' : '');
  };
  function hereText(store, c, here, coming) {
    const due = here.reduce((a, o) => a + Math.max(0, cents(o.price) - cents(o.paid)), 0);
    return (
      'Hi ' +
      first(c.n) +
      ", it's " +
      store +
      '. ' +
      list(here.map(what)) +
      (here.length > 1 ? ' are' : ' is') +
      ' in and waiting for you at the counter. ' +
      (due
        ? 'The balance is ' + left(here) + '. '
        : here.every(o => cents(o.paid) && cents(o.price))
          ? 'Already paid for. '
          : '') +
      (coming.length ? 'Still on the way: ' + list(coming.map(what)) + '. ' : '') +
      'See you soon!'
    );
  }
  function lateText(store, c, orders, eta) {
    const many = orders.length > 1;
    return (
      'Hi ' +
      first(c.n) +
      ", it's " +
      store +
      ". I'm sorry, " +
      list(orders.map(what)) +
      (many ? ' are' : ' is') +
      ' running late. ' +
      (isDay(eta)
        ? (many ? 'They' : 'It') + ' should be here by ' + nice(eta) + '. '
        : "I don't have a new date yet. ") +
      (orders.some(o => cents(o.paid))
        ? 'Is that okay, or would you rather have your money back?'
        : 'Do you still want ' + (many ? 'them' : 'it') + '?')
    );
  }

  // Before anything changes: is this the right one, and is the new total okay? x: swapPlan(); to: {title, author, used, n}
  function swapAsk(store, c, from, to, x) {
    return (
      'Hi ' +
      first(c.n) +
      ", it's " +
      store +
      '. Quick check: is ' +
      to.title +
      (to.author ? ' by ' + to.author : '') +
      ' the one you want' +
      (from ? ', instead of ' + from : '') +
      '? ' +
      (to.cover ? 'Here is the cover: ' + to.cover + ' ' : '') +
      (to.used ? 'These would be good used copies. ' : '') +
      (x.full
        ? 'Your total would be ' +
          usd(x.after) +
          ' with tax instead of ' +
          usd(x.before) +
          (x.back
            ? ', so I would owe you ' + usd(x.back) + ' back. '
            : x.more
              ? ', so ' + usd(x.more) + ' more. '
              : '. ')
        : x.back
          ? 'It costs less than you put down, so I would owe you ' + usd(x.back) + ' back. '
          : 'It would be ' + usd(to.price) + (to.n > 1 ? ' each' : '') + ' before tax. ') +
      'Does that work for you?'
    );
  }

  // ---------- the page to pay on ----------
  // Where each seller keeps the basket (checked Dec 24 2026). A link to the exact copy, when there is one, wins.
  const BASKETS = {
    AbeBooks: 'https://www.abebooks.com/checkout/basket',
    eBay: 'https://cart.ebay.com/',
    Amazon: 'https://www.amazon.com/gp/cart/view.html',
    ThriftBooks: 'https://www.thriftbooks.com/shopping-cart/',
  };
  const isLink = u => /^https:\/\/[^\s/]+\.[^\s]+$/i.test(String(u || ''));
  const payLink = b => (b ? (isLink(b.url) ? b.url : BASKETS[b.ven] || '') : '');

  W.SSCustomerOrder = {
    payLink,
    checkCharge,
    spread,
    swapPlan,
    swapAsk,
    dueCents,
    left,
    findOrders,
    keepPromise,
    receiptText,
    hereText,
    lateText,
    isOut,
  };

  // ==================== the screens ====================
  const A = W.SSApp;
  if (!A) return;
  const { h, head, money, isoDay, toast, uid } = A;
  const S = () => A.state();
  const today = () => isoDay(new Date());
  const people = () => A.peopleData();
  const taxPct = () => A.salesTax() || 0;
  const store = () => A.site().name;
  const setStatus = (o, s) => {
    o.status = s;
    (o.when = o.when || {})[s] = today();
  };
  const contacted = (o, k) =>
    (o.contacts = o.contacts || []).push({ id: uid(), at: new Date().toISOString(), k, by: A.me() });
  // Every button can be taken back: the whole record as it was.
  function change(orders, say, fn) {
    const was = orders.map(o => JSON.stringify(o));
    orders.forEach(fn);
    A.save();
    A.route();
    const undo = () => {
      orders.forEach((o, i) => {
        Object.keys(o).forEach(k => delete o[k]);
        Object.assign(o, JSON.parse(was[i]));
      });
      A.save();
      A.route();
    };
    if (A.undoToast) A.undoToast(say, undo);
    else toast(say);
  }
  const smsTo = (c, text) =>
    c.phone && c.updates !== false
      ? 'sms:' + String(c.phone).replace(/[^\d+]/g, '') + '?&body=' + encodeURIComponent(text)
      : '';
  const btn = (t, onclick, cls) => h('button', { class: 'btn ' + (cls || 'ghost sm'), type: 'button', onclick }, t);
  // The words to send, with the two ways to say you did it.
  function tell(c, text, done) {
    const sms = smsTo(c, text);
    return h(
      'div',
      { class: 'card soft grid' },
      h('p', { class: 'small' }, '“' + text + '”'),
      h(
        'div',
        { class: 'row' },
        sms ? h('a', { class: 'btn sm', href: sms, onclick: () => setTimeout(done, 300) }, 'Text it') : null,
        btn('Copy it', e => A.copy(text, e.target)),
        btn('I told them', done),
      ),
      c.updates === false
        ? h('p', { class: 'small muted' }, 'They asked not to get messages. Call, or tell them in person.')
        : null,
    );
  }

  // The next-step buttons for one book. box is where a step that needs more than a tap opens.
  function actions(it) {
    const o = it.o,
      c = it.c;
    if (!o || !c) return null;
    const box = h('div', { 'aria-live': 'polite' }),
      open = node => {
        box.replaceChildren(node);
        const f = box.querySelector('input');
        if (f) f.focus();
      },
      mates = o.grp ? c.orders.filter(x => x.grp === o.grp) : [o],
      row = [];

    if (o.owe && !o.owe.doneAt)
      row.push(
        btn(
          'Refund given',
          () =>
            change([o], money(o.owe.amt) + ' refund marked as given', x => {
              x.owe = Object.assign({}, x.owe, { doneAt: today(), by: A.me() });
            }),
          'sm',
        ),
      );
    const made = on => () =>
      change([o], on ? 'Saved: you make it here. Nothing to order.' : 'Saved: to order from a vendor.', x => {
        if (on) x.make = true;
        else delete x.make;
      });
    // priya 027: a gift basket the shop puts together was a thing to order, with AbeBooks and eBay beside it
    if (it.stage === 'asked' && o.make)
      row.push(
        btn('It’s ready', () => change([o], 'Ready. Tell them next.', x => setStatus(x, 'Arrived')), 'sm'),
        btn('We’re ordering it instead', made(false)),
      );
    else if (it.stage === 'asked') {
      const pay = payLink(o.basket);
      if (pay)
        row.push(
          h(
            'a',
            {
              class: 'btn sm',
              href: pay,
              target: '_blank',
              rel: 'noopener',
              // the page opens beside the app, and the order number box is waiting when they come back
              onclick: () => open(orderedForm(o, mates)),
            },
            'Pay for this',
          ),
        );
      else if (!o.basket && o.usedOk)
        row.push(
          h(
            'a',
            {
              class: 'btn ghost sm',
              href: 'https://www.abebooks.com/servlet/SearchResults?kn=' + encodeURIComponent(o.item),
              target: '_blank',
              rel: 'noopener',
            },
            'Find a used copy',
          ),
        );
      row.push(btn('I ordered it', () => open(orderedForm(o, mates)), pay ? '' : 'sm'));
      row.push(btn(o.basket ? 'Change the basket' : 'It’s in a basket', () => open(basketForm(o, mates))));
      if (!o.basket) row.push(btn('We make it or set it aside here', made(true)));
    }
    if (it.stage === 'ordered') {
      if (!o.orderRef && !o.phoned) row.push(btn('Add the order number', () => open(orderedForm(o, mates)), 'sm'));
      if (it.verdict.code === 'late') row.push(btn('Tell them it’s late', () => open(lateForm(c, o, it, mates)), 'sm'));
      row.push(btn('It’s here', () => change([o], 'Marked as here. Tell them next.', x => setStatus(x, 'Arrived'))));
    }
    if (it.stage === 'here' || it.stage === 'told') {
      row.push(
        btn(
          it.stage === 'here' ? 'Tell them it’s in' : 'Remind them',
          () => {
            const here = it.stage === 'here' ? mates.filter(x => statusOf(x) === 'Arrived') : [o],
              coming = mates.filter(isOut);
            open(
              tell(c, hereText(store(), c, here, coming), () =>
                change(here, 'Marked as told', x => {
                  contacted(x, 'sent');
                  setStatus(x, 'Customer told');
                }),
              ),
            );
          },
          it.stage === 'here' ? 'sm' : '',
        ),
        btn(
          'Picked up',
          () =>
            change([o], 'Picked up', x => {
              setStatus(x, 'Picked up');
              x.pickedAt = new Date().toISOString();
              x.pickedBy = A.me();
            }),
          it.stage === 'told' ? 'sm' : '',
        ),
      );
    }
    if (['asked', 'ordered', 'here', 'told'].includes(it.stage) && W.SSFindIt)
      row.push(btn('Wrong one: swap it', () => open(swapForm(c, [o])), 'quiet sm'));
    if (it.stage === 'asked' || it.stage === 'ordered')
      row.push(btn('Can’t get it', () => open(cantForm(o)), 'quiet sm'));
    // round 4 (lena 058): the register in this app, with the right amount, for a store that has no other
    const ring =
      it.stage !== 'done' &&
      A.orderRing &&
      A.orderRing(
        c,
        mates.filter(x => !isOver(x)),
      );
    if (ring) row.unshift(ring);
    return row.length ? h('div', { class: 'grid' }, h('div', { class: 'row' }, row), box) : null;
  }

  // Swap books on an order for a different one: which copies go, which book comes, the new total, their OK, then the change.
  // olds: the copies already ticked. hint: what was heard (listen.js changing()). after(orders): when it is done.
  function swapForm(c, olds, hint, after) {
    const F = W.SSFindIt,
      mgr = /^(manager|owner)$/.test(A.tierHere ? A.tierHere() : S().tier),
      grp = olds[0].grp,
      mine = c.orders.filter(o => !isOver(o) && (olds.includes(o) || (grp && o.grp === grp))),
      same = o => what(o) === what(olds[0]);
    let gone = olds.length > 1 ? olds.slice() : mine.filter(same),
      to = null,
      said = false,
      typed = false;
    const n = () => gone.length,
      box = h('div', { class: 'card soft grid' }),
      rows = h('div', { class: 'grid' }),
      find = h('div'),
      price = h('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', style: 'max-width:8rem' }),
      cost = h('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', style: 'max-width:8rem' }),
      ven = h('input', { type: 'text', maxlength: '60', placeholder: 'Who from, if you know' }),
      used = h('input', { type: 'checkbox', checked: olds.some(o => /\bused\b/i.test(o.item)) }),
      sum = h('div', { class: 'grid', 'aria-live': 'polite' });
    // one row per title, so ten copies of a book are one number and not ten ticks
    const titles = [...new Set(mine.map(what))];
    const pick = () =>
      rows.replaceChildren(
        ...titles.map(t => {
          const all = mine.filter(o => what(o) === t),
            i = h('input', {
              type: 'number',
              min: '0',
              max: String(all.length),
              step: '1',
              value: String(gone.filter(o => what(o) === t).length),
              'aria-label': 'How many copies of ' + t + ' to swap',
            });
          i.addEventListener('change', () => {
            const k = Math.max(0, Math.min(all.length, Math.round(+i.value || 0)));
            // copies not ordered yet go first: those cost nothing to drop
            const order = all.slice().sort((a, b) => bought(a) - bought(b));
            gone = gone.filter(o => what(o) !== t).concat(order.slice(0, k));
            i.value = String(k);
            draw();
          });
          return h('label', { class: 'checkrow swaprow' }, i, h('span', null, 'of ' + all.length + ' × ' + t));
        }),
      );
    const label = () => to.title + (to.isbn ? ' (' + to.isbn + ')' : '') + (used.checked ? ', used' : '');
    function draw() {
      if (!to || !n())
        return sum.replaceChildren(!n() ? h('p', { class: 'small' }, 'Say how many copies to swap.') : '');
      const p = cents(price.value) / 100;
      if (!p) return sum.replaceChildren(h('p', { class: 'small' }, 'Type the price for each one.'));
      const x = swapPlan(
          gone,
          c.orders.filter(
            o => !gone.includes(o) && (mine.includes(o) || (grp && o.grp === grp && statusOf(o) === 'Picked up')),
          ),
          gone.map(() => p),
          taxPct(),
        ),
        from = list([...new Set(gone.map(o => what(o).replace(/, used$/, '')))]),
        k = cents(cost.value) / 100,
        text = swapAsk(
          store(),
          c,
          F.bare(from) === F.bare(to.title) ? 'the other one' : from,
          {
            title: to.title,
            author: to.author,
            used: used.checked,
            n: n(),
            price: p,
            cover: to.cover ? 'https://covers.openlibrary.org/b/id/' + to.cover + '-L.jpg' : '',
          },
          x,
        );
      sum.replaceChildren(
        h(
          'h3',
          null,
          x.full
            ? 'New total ' + money(x.after) + ' with tax'
            : n() + ' at ' + money(p) + ' = ' + money(n() * p) + ' before tax',
        ),
        h(
          'p',
          null,
          x.back
            ? h('b', null, 'You owe them ' + money(x.back) + ' back')
            : x.more
              ? h('b', null, 'They owe ' + money(x.more) + ' more')
              : h('b', null, x.paid ? 'Nothing to pay or give back now' : 'Nothing paid yet'),
          x.full ? '. It was ' + money(x.before) + '.' : '.',
        ),
        ...(mgr && (x.bought || k)
          ? [
              h(
                'p',
                { class: 'small muted' },
                (k
                  ? 'The new ones cost us ' + money(k * n()) + ', ' + Math.round(((p - k) / p) * 100) + '% margin. '
                  : '') +
                  (x.bought
                    ? 'The ' +
                      (x.bought > 1 ? x.bought + ' copies' : 'copy') +
                      ' already bought' +
                      (x.loss ? ' cost us ' + money(x.loss) : '') +
                      '. ' +
                      (x.bought > 1 ? 'They go' : 'It goes') +
                      ' on the shelf to sell.'
                    : ''),
              ),
            ]
          : []),
        h('p', null, h('b', null, 'Ask them first')),
        tell(c, text, () => {
          said = true;
          gone.forEach(o => contacted(o, 'asked about a swap'));
          A.save();
          toast('Noted. When they say yes, tap the button below.');
          draw();
        }),
        h(
          'div',
          { class: 'row' },
          btn(
            said ? 'They said yes: change the order' : 'They’re here and said yes: change the order',
            () => swap(x, p, k),
            'sm',
          ),
        ),
      );
    }
    function swap(x, p, k) {
      const old = gone.slice(),
        item = label(),
        by = A.me();
      let fresh = [];
      change([c], 'Order changed' + (x.back ? '. ' + money(x.back) + ' to give back' : ''), y => {
        fresh = old.map((o, i) => ({
          id: uid(),
          grp: o.grp || '',
          at: today(),
          by,
          item,
          ven: ven.value.trim(),
          cost: k,
          ship: 0,
          cond: used.checked ? 'Good' : 'New',
          expect: isDay(to.due) ? to.due : '',
          note: 'Swapped for ' + what(o),
          price: p,
          paid: x.each[i],
          status: 'To order',
          when: { 'To order': today() },
          contacts: [],
          orderRef: '',
          needBy: o.needBy || '',
          usedOk: used.checked || !!o.usedOk,
          sale: o.sale || '',
        }));
        const back = (cents(x.back) + cents(x.owed)) / 100;
        if (back)
          fresh[0].owe = {
            amt: back,
            why: x.back ? 'the books on their order changed and cost less' : (old.find(o => o.owe) || {}).owe.why,
            at: today(),
          };
        y.orders
          .filter(o => old.some(z => z.id === o.id))
          .forEach(o => {
            const had = bought(o);
            o.swap = { to: item, paid: o.paid || 0, at: today(), by };
            o.paid = 0; // the money moved to the new book
            if (o.owe && !o.owe.doneAt) delete o.owe;
            if (had) o.note = (o.note ? o.note + '. ' : '') + 'Not theirs any more: put it on the shelf to sell.';
            setStatus(o, 'Not coming');
          });
        y.orders = y.orders.concat(fresh);
      });
      if (after) after(fresh);
    }
    const chosen = async b => {
      to = b;
      find.replaceChildren(
        h(
          'div',
          { class: 'row' },
          b.cover
            ? h('img', {
                src: 'https://covers.openlibrary.org/b/id/' + b.cover + '-M.jpg',
                alt: '',
                class: 'coverthumb',
              })
            : null,
          h(
            'p',
            null,
            h('b', null, b.title || b.isbn),
            b.author ? ' by ' + b.author : '',
            b.isbn ? h('span', { class: 'small muted' }, ' ' + b.isbn) : null,
          ),
          btn('Not this one', () => {
            to = null;
            finder();
            draw();
          }),
        ),
        h('div', { class: 'row' }, h('label', { class: 'checkrow' }, used, 'Used copies')),
        h(
          'div',
          { class: 'row' },
          h('label', { class: 'f small' }, 'Price for each, before tax $', price),
          mgr ? h('label', { class: 'f small' }, 'Our cost for each, with shipping $', cost) : null,
          h('label', { class: 'f small' }, 'Ordering from', ven),
        ),
        h(
          'p',
          { class: 'small' },
          h(
            'a',
            {
              href: 'https://www.abebooks.com/servlet/SearchResults?kn=' + encodeURIComponent(b.isbn || b.title),
              target: '_blank',
              rel: 'noopener',
            },
            'See used copies on AbeBooks',
          ),
        ),
      );
      draw();
      // what a new copy would cost and sell for, from the store's own prices and lookups
      const l = W.SSFast && W.SSFast.quote && !used.checked ? await W.SSFast.quote(b, n()).catch(() => null) : null;
      if (!l || to !== b || typed) return;
      if (!to.title && l.title) to.title = l.title;
      if (l.price) price.value = l.price.toFixed(2);
      if (l.pick && l.pick.cost != null) cost.value = l.pick.cost.toFixed(2);
      if (l.pick) {
        ven.value = l.pick.t;
        to.due = l.pick.at;
      }
      draw();
    };
    const finder = () =>
      find.replaceChildren(
        F.bookCard(
          Object.assign({ about: (hint && hint.about) || what(olds[0]).replace(/[,(].*$/, '') }, hint, {
            // the book they have now, and with "a different author" everything else by that author
            notIsbn: olds.map(o => (/97[89][\d-]{10,14}/.exec(o.item) || [''])[0].replace(/-/g, '')).filter(Boolean),
          }),
          chosen,
        ),
      );
    // half the price is the most a copy may cost, so a typed cost says what to charge
    cost.addEventListener('input', () => {
      if (!typed && +cost.value > 0) {
        const t = (((S().listorders || {})[S().site] || {}).set || {}).target || 0.5;
        price.value = (Math.ceil((+cost.value / (1 - t)) * 2) / 2).toFixed(2);
      }
      draw();
    });
    price.addEventListener('input', () => {
      typed = true;
      draw();
    });
    used.addEventListener('change', draw);
    pick();
    finder();
    box.append(
      h('h3', null, 'Swap books on ' + c.n + '’s order'),
      h('p', { class: 'small' }, 'How many are wrong?'),
      rows,
      h('p', { class: 'small' }, 'Which one do they want?'),
      find,
      sum,
    );
    return box;
  }

  // Not ordered yet, but found: remember where, so whoever has the card can pay in one tap from any computer.
  function basketForm(o, mates) {
    const b = o.basket || {},
      others = mates.filter(x => x !== o && statusOf(x) === 'To order'),
      other = b.ven && !BASKETS[b.ven];
    const f = h(
      'form',
      { class: 'card soft grid' },
      h(
        'label',
        { class: 'f' },
        'Whose basket is it in?',
        h(
          'select',
          { name: 'ven' },
          Object.keys(BASKETS).map(n => h('option', { selected: n === b.ven }, n)),
          h('option', { value: '', selected: !!other }, 'Another seller'),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Link to this copy (if you have it)',
        h('input', { type: 'url', name: 'url', maxlength: '500', placeholder: 'https://', value: b.url || '' }),
      ),
      h(
        'p',
        { class: 'small muted' },
        'A basket only shows on a computer signed in to the same account. A link to the copy opens anywhere.',
      ),
      others.length
        ? h(
            'fieldset',
            { class: 'grid' },
            h('legend', null, 'Also in that basket'),
            others.map(x =>
              h('label', { class: 'checkrow' }, h('input', { type: 'checkbox', name: 'also', value: x.id }), x.item),
            ),
          )
        : null,
      h('button', { class: 'btn', type: 'submit' }, 'Save'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        ven = String(d.get('ven')),
        url = String(d.get('url')).trim(),
        also = d.getAll('also');
      if ((url && !isLink(url)) || (!url && !ven)) {
        f.querySelector('[name=url]').focus();
        return toast('Paste the page’s whole address. It starts with https://');
      }
      change([o].concat(others.filter(x => also.includes(x.id))), 'Saved. It stays red until it is paid for.', x => {
        x.basket = {
          ven: ven || new URL(url).hostname.replace(/^www\./, ''),
          url: x === o || !ven ? url : (x.basket || {}).url || '',
          at: (x.basket || {}).at || today(),
          by: A.me(),
        };
      });
    });
    return f;
  }

  // again: draws the screen that asked, when that isn't the list
  function orderedForm(o, mates, again) {
    const others = mates.filter(x => x !== o && isOut(x) && !x.orderRef && !x.phoned);
    const f = h(
      'form',
      { class: 'card soft grid' },
      h(
        'p',
        { class: 'small' },
        h('b', null, 'In the basket is not ordered. '),
        'It counts once you have paid the seller and have their order number.',
      ),
      h(
        'label',
        { class: 'f' },
        'Ordered from',
        h('input', {
          type: 'text',
          name: 'ven',
          value: o.ven || (o.basket || {}).ven || '',
          maxlength: '60',
          required: true,
        }),
      ),
      h(
        'label',
        { class: 'f' },
        'Order number',
        h('input', { type: 'text', name: 'ref', maxlength: '40', autocomplete: 'off', value: o.orderRef || '' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Or ordered by phone, with (their name)',
        h('input', { type: 'text', name: 'phoned', maxlength: '60' }),
      ),
      h(
        'label',
        { class: 'f' },
        'The latest day it should be here',
        h('input', { type: 'date', name: 'due', value: o.expected || o.expect || '', required: true }),
      ),
      others.length
        ? h(
            'fieldset',
            { class: 'grid' },
            h('legend', null, 'Also on that order'),
            others.map(x =>
              h('label', { class: 'checkrow' }, h('input', { type: 'checkbox', name: 'also', value: x.id }), x.item),
            ),
          )
        : null,
      h('button', { class: 'btn', type: 'submit' }, 'Save: it’s ordered'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        ref = String(d.get('ref')).trim(),
        phoned = String(d.get('phoned')).trim(),
        also = d.getAll('also');
      if (!ref && !phoned) {
        f.querySelector('[name=ref]').focus();
        return toast(
          'Add the order number, or who took the order by phone. Without one it may still be in the basket.',
        );
      }
      // our own copies that went on the same order (fastscreen.js) are ordered with it
      const LO = W.SSListOrder,
        shelf =
          o.grp && LO && LO.ui && LO.ui.Q
            ? LO.ui.Q().filter(q => q.with === o.grp && q.ven === o.ven && !q.placed && !q.gone)
            : [];
      change(
        [o].concat(
          others.filter(x => also.includes(x.id)),
          shelf,
        ),
        'Ordered. We’ll watch for it.',
        x => {
          if (x.with) return Object.assign(x, { placed: true, ref: ref || phoned, on: today() });
          const on = (x.when || {}).Ordered;
          setStatus(x, 'Ordered');
          if (on) x.when.Ordered = on;
          x.basket = null;
          x.ven = String(d.get('ven')).trim();
          x.orderRef = ref;
          x.phoned = phoned;
          x.expected = d.get('due');
        },
      );
      if (again) again();
    });
    return f;
  }

  // One text covers every book on the same seller order: they are late together.
  function lateForm(c, o, it, mates) {
    const late = [o].concat(mates.filter(x => x !== o && isOut(x) && o.orderRef && x.orderRef === o.orderRef));
    const from = it.row && it.sure && isDay(it.row.eta) ? it.row.eta : it.due,
      date = h('input', { type: 'date', value: from > today() ? from : '', min: today() }),
      out = h('div');
    const draw = () =>
      out.replaceChildren(
        tell(c, lateText(store(), c, late, date.value), () => {
          if (!date.value) {
            date.focus();
            return toast('Pick the day you told them, so this can warn you if it slips again.');
          }
          change(late, 'Marked as told', x => {
            contacted(x, 'told it is late');
            x.lateTold = { at: today(), eta: date.value, by: A.me() };
          });
        }),
      );
    date.addEventListener('input', draw);
    draw();
    return h('div', { class: 'grid' }, h('label', { class: 'f' }, 'The new day to promise', date), out);
  }

  function cantForm(o) {
    // Deposits are rung with tax off (Ring up a sale), so only a fully paid order gets its tax back.
    const full = +o.price > 0 && +o.paid >= +o.price,
      back = checkCharge([o.paid || 0], full ? taxPct() : 0, 0).due,
      stop = (say, owe) =>
        change([o], say, x => {
          setStatus(x, 'Not coming');
          if (owe) x.owe = { amt: owe, why: 'we could not get ' + what(x), at: today() };
        });
    return h(
      'div',
      { class: 'card soft grid' },
      h('p', null, 'Sold out or cancelled? Pick one, so they are never left waiting.'),
      h(
        'div',
        { class: 'row' },
        btn(
          'Order another copy',
          () =>
            change([o], 'Back to not ordered. It stays red until you order one.', x => {
              setStatus(x, 'To order');
              x.orderRef = x.phoned = x.expected = '';
              x.basket = null;
            }),
          'sm',
        ),
        back > 0
          ? btn('Give back ' + money(back), () =>
              stop('Stopped. The refund stays on the list until it is given.', back),
            )
          : btn('Stop the order', () => stop('Order stopped')),
      ),
      back > 0
        ? h(
            'p',
            { class: 'small muted' },
            full
              ? money(o.paid) + ' paid plus ' + taxPct() + '% tax.'
              : 'Their ' + money(o.paid) + ' deposit (no tax was charged on it).',
          )
        : null,
    );
  }

  // ---------- taking the order ----------
  let from = null; // the register sale this order was paid with (sale-ask.js), already rung up
  function startFromSale(sale) {
    from = sale;
    draft = null;
  }
  // An order another screen has already worked out (the counter listener). Opens the form filled in, not saved, so a
  // person still reads it back. d: {n, contact, nocontact, needBy, norush, usedOk, why, pay, dep,
  //   items: [{item, price, qty, ven, cost, ship, due, cond, shelf}]}
  let draft = null;
  function start(d) {
    draft = d;
    from = null;
    if (location.hash === '#/neworder') A.route();
    else A.go('neworder');
  }
  const tel = t =>
    String(t || '')
      .replace(/\D/g, '')
      .slice(-10);

  // ---------- do they already have this one coming? ----------
  // Same person: the phone or email matches, or the full name does and the phone or email doesn't say otherwise.
  function sameBuyer(it, who, ct) {
    const name = t =>
        String(t || '')
          .trim()
          .replace(/\s+/g, ' ')
          .toLowerCase(),
      mail = t => ((/\S+@\S+/.exec(t || '') || [])[0] || '').toLowerCase(),
      num = t =>
        tel(String(t || '').replace(/\S+@\S+/g, '')).length >= 7 ? tel(String(t).replace(/\S+@\S+/g, '')) : '',
      [a, b] = /@/.test(ct) ? [mail(ct), mail(it.contact)] : [num(ct), num(it.contact)];
    if (a && b) return a === b;
    return !!name(who) && name(who) === name(it.who);
  }
  // Same book: the ISBN when both have one. Otherwise the title, its volume (0 is a real one, none means the first) and
  // the author when both say. "Dune Messiah" is not "Dune"; "Dune: Deluxe Edition" is.
  const isbnOf = (t, i) => (/97[89]\d{10}/.exec(String(i || t || '').replace(/(\d)[ -](?=\d)/g, '$1')) || [''])[0];
  function sameBook(a, b) {
    const ia = isbnOf(a.item, a.isbn),
      ib = isbnOf(b.what, b.isbn);
    if (ia && ib) return ia === ib;
    const plain = t => what({ item: t }).replace(/,?\s+used$/i, ''),
      cut = t => plain(t).split(/\s+by\s+(?=\S)/i),
      [ta, wa] = cut(a.item),
      [tb, wb] = cut(b.what),
      vol = t => {
        const n = W.SSKeep ? W.SSKeep.volOf(t) : null;
        return n == null ? 1 : n;
      },
      core = t =>
        t
          .split(/[:(,]/)[0]
          .normalize('NFD')
          .replace(/[\u0300-\u036f'’]/g, '')
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter(w => w && !/^(the|a|an|and|vols?|volumes?|no)$/.test(w))
          .join(' ')
          .replace(/( book)? \d{1,3}$/, '');
    if (!core(ta) || core(ta) !== core(tb) || vol(ta) !== vol(tb)) return false;
    if (wa && wb && !W.SSTrace.sameTitle(wa, wb)) return false;
    // "Saga: Part One" and "Saga: Part Two" start alike and are two books
    const rest = t =>
      t
        .split(/[:(,]/)
        .slice(1)
        .join(' ')
        .replace(/\bvol(ume)?s?\b\.?|[\d)]/gi, ' ')
        .trim();
    return !rest(ta) || !rest(tb) || W.SSTrace.sameTitle(rest(ta), rest(tb));
  }
  // What this customer already has open, for each of these books, wherever it was written down (here, Order a book,
  // a customer's list, a hold). Finished ones don't count. d: {n, contact, items: [{item, isbn}]} -> [{it, line}]
  function already(d) {
    const T = W.SSTrace;
    if (!T || !T.all) return [];
    const open = T.all().items.filter(
      it => !['done', 'closed'].includes(it.stage) && sameBuyer(it, d.n, String(d.contact || '')),
    );
    return open.length
      ? (d.items || []).flatMap((x, line) =>
          x.shelf ? [] : open.filter(it => sameBook(x, it)).map(it => ({ it, line })),
        ) // a copy they take home today is not a second order
      : [];
  }
  function whereItIs(it) {
    return (
      (it.hold
        ? 'on hold on our shelf since ' + nice(it.asked)
        : it.stage === 'asked'
          ? (it.asked ? 'asked for on ' + nice(it.asked) + ', ' : '') + 'not ordered yet'
          : it.stage === 'ordered'
            ? 'ordered' +
              (it.ven ? ' from ' + it.ven : '') +
              (it.orderedOn ? ' on ' + nice(it.orderedOn) : '') +
              (it.ref ? ', order ' + it.ref : '') +
              (it.due ? ', due ' + nice(it.due) : '')
            : it.stage === 'here'
              ? 'here' + (it.hereOn ? ' since ' + nice(it.hereOn) : '') + ', and they have not been told yet'
              : 'here, waiting for them to pick it up') + (cents(it.paid) ? '. ' + usd(it.paid) + ' paid' : '')
    );
  }

  // The question itself. dup: from already(); total: how many lines the order has; yes(): add it anyway;
  // off(lines): take those lines off the order and redraw. When that is all of them, nothing is left to save.
  function askTwice(dup, total, yes, off) {
    const its = [...new Set(dup.map(x => x.it))],
      bad = [...new Set(dup.map(x => x.line))],
      all = bad.length >= total;
    return h(
      'div',
      { class: 'card warn grid', tabindex: '-1' },
      h('h2', null, (its[0].who || 'This customer') + ' already has ' + (bad.length > 1 ? 'these' : 'this one')),
      h(
        'ul',
        null,
        its.map(it => h('li', null, h('b', null, what({ item: it.what })), ': ' + whereItIs(it) + '.')),
      ),
      h('p', null, 'Do they want another copy as well?'),
      h(
        'div',
        { class: 'row' },
        btn(bad.length > 1 ? 'Yes, add more copies' : 'Yes, add another copy', yes, 'sm'),
        btn(all ? 'No, don’t save it' : bad.length > 1 ? 'No, take those off' : 'No, take that one off', () => {
          if (all) {
            toast('Nothing saved. Their first order is on this list.');
            return A.go('trace');
          }
          off(bad);
          toast('Taken off. Check the rest, then save.');
        }),
      ),
    );
  }

  // The customer (found or added) and one record per book.
  // x: {who, ct, xs: [{item, price, found}], pay, dep, charged, sale, at, needBy, usedOk, why} -> {c, orders}
  function record(x) {
    const all = people().customers[S().site],
      ct = x.ct || '',
      mail = /@/.test(ct);
    // Same name but a different number is a different person (two Sarahs), never a merge.
    let c = all.find(
      y =>
        y.n.trim().toLowerCase() === x.who.toLowerCase() &&
        (!ct || (mail ? !y.email || y.email.toLowerCase() === ct.toLowerCase() : !y.phone || tel(y.phone) === tel(ct))),
    );
    if (!c) {
      c = {
        id: uid(),
        n: x.who,
        email: '',
        phone: '',
        bday: '',
        likes: '',
        consent: false,
        notes: '',
        orders: [],
        since: today(),
      };
      all.push(c);
    }
    if (ct) c[mail ? 'email' : 'phone'] = ct;
    const prices = x.xs.map(y => y.price),
      paid = x.pay === 'full' ? prices : spread(prices, x.pay === 'part' ? x.dep : 0),
      m = checkCharge(prices, taxPct(), x.pay === 'full' ? x.charged : 0),
      grp = uid();
    const orders = x.xs.map((y, i) => ({
      id: uid(),
      grp,
      at: x.at,
      by: A.me(),
      item: y.item,
      ven: String(y.found.ven || ''),
      cost: +y.found.cost || 0,
      ship: +y.found.ship || 0,
      cond: String(y.found.cond || '').slice(0, 30), // of a used copy, as the customer agreed to it
      expect: isDay(y.found.due) ? y.found.due : '',
      note: String(x.why || '').slice(0, 200),
      price: y.price,
      paid: paid[i],
      status: 'To order',
      when: { 'To order': today() },
      contacts: [],
      orderRef: '',
      needBy: x.needBy || '',
      usedOk: !!x.usedOk,
      sale: x.sale || '',
      ...(x.make ? { make: true } : {}),
    }));
    if (m.owed) orders[0].owe = { amt: m.owed, why: m.why, at: today() };
    c.orders = (c.orders || []).concat(orders);
    A.save();
    return { c, orders };
  }
  // The counter listener already has it all and nothing is paid yet: saved in one tap, no second form.
  // d: the same as start(). A copy taken home from the shelf is a sale, not something to follow.
  function save(d) {
    const xs = d.items
      .filter(x => x && x.item && !x.shelf)
      .flatMap(x =>
        Array.from({ length: Math.min(Math.max(1, Math.round(+x.qty || 1)), 20) }, () => ({
          item: String(x.item).slice(0, 120),
          price: Math.max(0, cents(x.price) / 100),
          found: x,
        })),
      );
    return record({
      who: d.n,
      ct: d.contact,
      xs,
      pay: '',
      at: today(),
      needBy: d.needBy,
      usedOk: d.usedOk,
      why: d.why,
    });
  }

  let saved = null; // {c, orders}: the order just saved, shown with its receipt text
  function form(v) {
    v.append(
      head(
        'Ordering',
        'Take a customer order',
        'One line per ' + A.words().thing + '. The app follows each one until it is in their hands.',
      ),
    );
    if (saved) {
      const { c, orders } = saved,
        text = receiptText(store(), c, orders, taxPct());
      saved = null;
      v.append(
        h(
          'div',
          { class: 'card calm', role: 'status' },
          h('h2', null, 'Saved for ' + c.n),
          h('p', null, 'Send them the list now, so you both have the same one.'),
          tell(c, text, () => {
            orders.forEach(o => contacted(o, 'sent the order list'));
            A.save();
            toast('Noted');
            A.go('trace');
          }),
          h(
            'p',
            null,
            h('b', null, 'Next: '),
            (orders[0].make
              ? 'get ' + (orders.length > 1 ? 'them' : 'it') + ' ready'
              : 'order ' + (orders.length > 1 ? 'them' : 'it')) + '. ',
            h('a', { href: '#/trace' }, 'Go to the list'),
          ),
          (A.orderRing && A.orderRing(c, orders)) || '',
        ),
      );
      if (W.SSSellers && !orders[0].make) v.append(...W.SSSellers.placeCards(orders, () => A.go('trace')));
    }
    if (A.salesTax() == null)
      v.append(
        h(
          'p',
          { class: 'msg small', role: 'note' },
          'This store has no sales tax rate yet, so totals here leave tax out. ',
          S().tier === 'owner'
            ? h('a', { href: '#/easysetup' }, 'Set the rate')
            : 'Go by the register, and ask the owner to set the rate.',
        ),
      );
    const paidBy = from,
      d0 = draft || {},
      // a copy taken home from the shelf is a sale, not something to follow
      heard = (d0.items || []).filter(x => x && x.item && !x.shelf),
      taking = (d0.items || []).filter(x => x && x.item && x.shelf);
    from = draft = null;
    const lines = h('div', { class: 'grid' }),
      sum = h('div', { class: 'card soft', 'aria-live': 'polite' });
    const addLine = (title, price, found) => {
      const n = lines.children.length + 1,
        r = h(
          'div',
          { class: 'orderline' },
          h(
            'label',
            { class: 'f' },
            (A.words().isBook ? 'Book ' : 'Item ') + n,
            h('input', { type: 'text', name: 'item', maxlength: '120', autocomplete: 'off', value: title || '' }),
          ),
          h(
            'label',
            { class: 'f' },
            'Price $',
            h('input', {
              type: 'number',
              name: 'price',
              step: '0.01',
              min: '0',
              inputmode: 'decimal',
              value: price || '',
            }),
          ),
        );
      r.found = found || null; // where it is coming from, when that is already known
      lines.append(r);
      return r;
    };
    // A title typed at the register is a line already; a blank "Custom sale" could be any number of books, so ask.
    const paidByDeposit = !!paidBy && paidBy.lines.some(l => /deposit/i.test(l.t));
    const known = paidBy ? paidBy.lines.filter(l => l.t) : [];
    known.forEach(l =>
      Array.from({ length: Math.min(l.qty, 20) }, () =>
        addLine(l.t.replace(/^special order[^:]*:\s*/i, ''), /deposit/i.test(l.t) ? '' : (l.net / l.qty).toFixed(2)),
      ),
    );
    heard.forEach(x =>
      Array.from({ length: Math.min(Math.max(1, Math.round(+x.qty || 1)), 20) }, () =>
        addLine(String(x.item).slice(0, 120), +x.price > 0 ? (+x.price).toFixed(2) : '', x),
      ),
    );
    if (!heard.length && known.length < (paidBy ? paidBy.lines.length : 1)) addLine('');
    if (taking.length)
      v.append(
        h(
          'p',
          { class: 'card soft' },
          h('b', null, 'Taking home today: '),
          list(taking.map(x => x.item)) + '. Ring ' + (taking.length > 1 ? 'those' : 'that') + ' up as usual.',
        ),
      );
    if (paidBy)
      v.append(
        h(
          'div',
          { class: 'card soft', role: 'status' },
          h(
            'p',
            null,
            h('b', null, money(paidBy.net) + ' already paid, receipt ' + (paidBy.name || 'with no number') + '. '),
            'Write down who it was and each ' + A.words().thing + ' it was for.',
          ),
          paidBy.who ? null : h('p', { class: 'small' }, 'Not sure who? Ask whoever was on the register that day.'),
        ),
      );
    const twice = h('div', { role: 'alert' }); // "they already have this one", filled in by warn()
    const f = h(
      'form',
      // data-keepopen: sync.js leaves the screen alone while an order is being typed
      { class: 'card grid', 'data-keepopen': '' },
      h(
        'label',
        { class: 'f' },
        'Their name',
        h('input', {
          type: 'text',
          name: 'n',
          required: true,
          maxlength: '60',
          autocomplete: 'off',
          list: 'co-names',
          value: (paidBy && paidBy.who) || '',
        }),
      ),
      h(
        'datalist',
        { id: 'co-names' },
        people()
          .customers[S().site].slice(0, 500)
          .map(c => h('option', { value: c.n })),
      ),
      h(
        'label',
        { class: 'f' },
        'Phone or email',
        h('input', { type: 'text', name: 'contact', maxlength: '80', autocomplete: 'off' }),
      ),
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'nocontact' }),
        'They have neither. They’ll stop in.',
      ),
      lines,
      h(
        'div',
        null,
        btn('+ Another ' + A.words().thing, () => addLine('').querySelector('input').focus()),
      ),
      h('label', { class: 'f' }, 'Needed by', h('input', { type: 'date', name: 'need', min: today() })),
      h('label', { class: 'checkrow' }, h('input', { type: 'checkbox', name: 'norush' }), 'No rush'),
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'make' }),
        'We make it or set it aside here. Nothing to order.',
      ),
      A.words().isBook
        ? h('label', { class: 'checkrow' }, h('input', { type: 'checkbox', name: 'used' }), 'Used copies are OK')
        : null,
      // A note typed into the item's name went out in the customer's text (Dec 24).
      h(
        'label',
        { class: 'f' },
        'Note for staff (optional, never sent to them)',
        h('input', { type: 'text', name: 'staffnote', maxlength: '200', autocomplete: 'off' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Paying today',
        h(
          'select',
          { name: 'pay' },
          h('option', { value: '' }, 'Nothing yet'),
          h('option', { value: 'full', selected: !!paidBy && !paidByDeposit }, 'In full'),
          h('option', { value: 'part', selected: paidByDeposit }, 'A deposit'),
        ),
      ),
      sum,
      twice,
      h('button', { class: 'btn', type: 'submit' }, 'Save the order'),
    );
    const val = k => String(new FormData(f).get(k) || '').trim();
    const rows = () => {
      return [...lines.children]
        .map(r => ({
          item: r.querySelector('[name=item]').value.trim(),
          price: Math.max(0, cents(r.querySelector('[name=price]').value) / 100),
          found: r.found || {},
        }))
        .filter(x => x.item);
    };
    // The register part is only drawn when the kind of payment changes, so typing in it is never interrupted.
    const ring = h('p'),
      note = h('p', { class: 'small', role: 'status' }),
      charged = h('input', { type: 'number', name: 'charged', step: '0.01', min: '0', inputmode: 'decimal' }),
      sale = h('input', { type: 'text', name: 'sale', maxlength: '30', autocomplete: 'off' }),
      dep = h('input', { type: 'number', name: 'dep', step: '0.01', min: '0', inputmode: 'decimal' });
    if (paidBy) {
      sale.value = paidBy.name;
      dep.value = paidBy.net.toFixed(2);
      if (paidBy.total) charged.value = paidBy.total.toFixed(2);
    }
    const fill = (name, val) => {
      const i = f.querySelector('[name=' + name + ']');
      if (i && val) i[i.type === 'checkbox' ? 'checked' : 'value'] = val;
    };
    fill('n', d0.n);
    fill('contact', d0.contact);
    fill('nocontact', !!d0.nocontact);
    if (isDay(d0.needBy)) fill('need', d0.needBy);
    fill('norush', !!d0.norush);
    fill('used', !!d0.usedOk);
    fill('staffnote', String(d0.why || '').slice(0, 200));
    fill('pay', d0.pay);
    if (d0.pay === 'part' && +d0.dep > 0) dep.value = (+d0.dep).toFixed(2);
    let mode = null;
    function draw() {
      const prices = rows().map(x => x.price),
        k = val('pay'),
        m = checkCharge(prices, taxPct(), k === 'full' ? charged.value : 0);
      if (k !== mode) {
        mode = k;
        sum.replaceChildren(
          ...[
            ring,
            k === 'part' ? h('label', { class: 'f' }, 'Deposit $', dep) : null,
            k === 'part'
              ? h(
                  'p',
                  { class: 'small depositsay' },
                  A.registerKind && A.registerKind() === 'none'
                    ? "Save the order, then tap Ring up the deposit. It counts in today's sales once it is rung up."
                    : "Ring it up too. It counts in today's sales, and cash in the drawer, only once it is rung up. Writing it here doesn't add it.",
                )
              : null,
            k === 'full' ? h('label', { class: 'f' }, 'Total the register charged $', charged) : null,
            k ? h('label', { class: 'f' }, 'Receipt number (if you have it)', sale) : null,
            note,
          ].filter(Boolean),
        );
      }
      ring.textContent =
        k && paidBy && m.sub
          ? 'These come to ' + money(m.sub) + ' + ' + money(m.tax) + ' tax = ' + money(m.due) + '.'
          : k === 'full'
            ? 'Ring up ' +
              money(m.sub) +
              ' before tax, with their name and each title. The register adds the tax. The total should be ' +
              money(m.due) +
              '.'
            : !m.sub
              ? 'The total with tax shows here.'
              : 'Total ' + money(m.sub) + ' + ' + money(m.tax) + ' tax = ' + money(m.due) + '.';
      note.textContent = m.owed
        ? 'That is ' +
          money(m.owed) +
          ' too much: ' +
          m.why +
          (paidBy
            ? '. Save, and the app will keep reminding you until they have it back.'
            : '. Fix it before they leave, or save and the app will keep reminding you.')
        : m.short
          ? 'That is ' + money(m.short) + ' less than it should be. Is a ' + A.words().thing + ' missing from the sale?'
          : '';
    }
    // Saving the same book for the same person twice ordered it twice (playtest, Jan 1). Say what they have, and let a
    // second copy through only on purpose.
    const filled = () => [...lines.children].filter(r => r.querySelector('[name=item]').value.trim());
    let meant = false; // they said yes, another copy
    function warn() {
      const xs = rows(),
        dup = already({
          n: val('n'),
          contact: val('contact'),
          items: xs.map(x => ({ item: x.item, isbn: x.found.isbn })),
        });
      twice.replaceChildren();
      if (!dup.length) return false;
      twice.append(
        askTwice(
          dup,
          xs.length,
          () => {
            meant = true;
            f.requestSubmit();
            meant = false;
          },
          bad => {
            const r = filled();
            bad.forEach(i => r[i].remove());
            twice.replaceChildren();
            draw();
          },
        ),
      );
      return true;
    }
    f.addEventListener('input', () => {
      draw();
      twice.replaceChildren(); // something changed: asked again on save
    });
    f.addEventListener('change', draw);
    f.addEventListener('submit', e => {
      e.preventDefault();
      const xs = rows(),
        who = val('n'),
        ct = val('contact'),
        k = val('pay'),
        stop = (name, t) => {
          const i = f.querySelector('[name=' + name + ']');
          if (i) i.focus();
          toast(t);
        };
      if (NAMELESS.test(who)) return stop('n', 'Add their name. An order with no name can’t be handed to anyone.');
      if (!val('nocontact') && !(/@/.test(ct) || ct.replace(/\D/g, '').length >= 7))
        return stop('contact', 'Add a phone or email, so we can tell them when it’s in.');
      if (!xs.length) return stop('item', 'Write down what they want.');
      if (!val('need') && !val('norush')) return stop('need', 'Ask when they need it by, or tick No rush.');
      if (k && xs.some(x => !x.price)) return stop('price', 'Add a price for each one, so the payment is clear.');
      if (k === 'part' && !(+dep.value > 0)) return stop('dep', 'Type the deposit they paid.');
      if (!meant && warn()) {
        twice.scrollIntoView({ block: 'center' });
        return twice.firstChild.focus({ preventScroll: true }); // not a button: a second Enter must not answer it
      }
      saved = record({
        who,
        ct,
        xs,
        pay: k,
        dep: dep.value,
        charged: charged.value,
        sale: k ? sale.value.trim() : '',
        at: paidBy ? paidBy.day : today(),
        needBy: val('need'),
        usedOk: !!val('used'),
        make: !!val('make'),
        why: val('staffnote'),
      });
      A.route();
    });
    draw();
    v.append(f);
    if (heard.length) warn(); // heard at the counter: say it before they read the order back
  }

  Object.assign(W.SSCustomerOrder, {
    form,
    start,
    save,
    already,
    askTwice,
    orderedForm,
    swapForm,
    tell,
    receiptText,
    startFromSale,
    actions,
    taxPct,
  });
})();
