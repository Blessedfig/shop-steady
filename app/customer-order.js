// Take a customer order (#/neworder) and the buttons that move each book along (used on "Where is it?", trace.js).
// Christian, Dec 24 2026: "I ordered it in, it's going to go through, it's going to be good."
// The order that taught this: a customer paid for used books as one nameless "custom sale" with the tax added twice,
// the books then sat in a seller's basket, one copy sold to someone else, and nobody told the customer it was late.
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
    if (it.stage === 'done' || it.stage === 'closed' || it.hold) return v;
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
        ? 'The balance is ' + usd(due / 100) + ' plus tax. '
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

  W.SSCustomerOrder = { payLink, checkCharge, spread, keepPromise, receiptText, hereText, lateText, isOut };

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
    if (it.stage === 'asked') {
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
    if (it.stage === 'asked' || it.stage === 'ordered')
      row.push(btn('Can’t get it', () => open(cantForm(o)), 'quiet sm'));
    return row.length ? h('div', { class: 'grid' }, h('div', { class: 'row' }, row), box) : null;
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
      change([o].concat(others.filter(x => also.includes(x.id))), 'Ordered. We’ll watch for it.', x => {
        const on = (x.when || {}).Ordered;
        setStatus(x, 'Ordered');
        if (on) x.when.Ordered = on;
        x.basket = null;
        x.ven = String(d.get('ven')).trim();
        x.orderRef = ref;
        x.phoned = phoned;
        x.expected = d.get('due');
      });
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
  // The customer (found or added) and one record per book.
  // x: {who, ct, xs: [{item, price, found}], pay, dep, charged, sale, at, needBy, usedOk, why} -> {c, orders}
  function record(x) {
    const all = people().customers[S().site],
      ct = x.ct || '',
      mail = /@/.test(ct),
      tel = t =>
        String(t || '')
          .replace(/\D/g, '')
          .slice(-10);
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
            'order ' + (orders.length > 1 ? 'them' : 'it') + '. ',
            h('a', { href: '#/trace' }, 'Go to the list'),
          ),
        ),
      );
      if (W.SSSellers) v.append(...W.SSSellers.placeCards(orders, () => A.go('trace')));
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
    f.addEventListener('input', draw);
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
        why: val('staffnote'),
      });
      A.route();
    });
    draw();
    v.append(f);
  }

  Object.assign(W.SSCustomerOrder, {
    form,
    start,
    save,
    orderedForm,
    tell,
    receiptText,
    startFromSale,
    actions,
    taxPct,
  });
})();
