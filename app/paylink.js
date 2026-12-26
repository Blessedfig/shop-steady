// "Pay on their phone" for an order taken in the app (Listen for an order, fastscreen.js).
// Christian, Dec 26 2026: "everything in-app ... that then puts the final thing into the Shopify order."
// One tap makes the finished order in Shopify, still unpaid (a draft order), and shows a code the customer points their
// own phone at. They pay on Shopify's page, so Shopify keeps the card, the tax and the receipt. Once it is paid Shopify
// turns it into a real order, and the books here are marked paid with that order's number, with nobody typing anything.
//   bill()    the lines Shopify gets: each book in full, or its deposit (no tax on a deposit, like the register)
//   settle()  what a payment means for the books: paid, or too little and a person has to look
//   make()    asks our server (shopify-sync "paylink") for the order and its link
//   check()   asks which open links were paid; cancel() takes an unpaid one back
// Only books being ordered: a copy off the shelf needs Shopify's stock count to drop, and the register does that.
// The link sits on each book of the order as pay = {id, url, name, full, amt, sum, total, at}, and short = what came in
// when it was too little.
(function () {
  'use strict';
  const cents = n => Math.round((+n || 0) * 100);

  // items: [{item, price, qty, dep, due, shelf}] as fastscreen's draft() makes them
  function bill(items, full, day) {
    const lines = items
      .filter(x => x && x.item && !x.shelf)
      .map(x => ({
        title:
          (full ? 'Special order (paid in full): ' : 'Special order deposit: ') +
          x.item +
          (x.due ? ', about ' + day(x.due) : ''),
        qty: Math.min(20, Math.max(1, Math.round(+x.qty || 1))),
        price: cents(full ? x.price : x.dep) / 100,
        taxable: !!full,
      }));
    return { lines, sum: lines.reduce((a, l) => a + cents(l.price) * l.qty, 0) / 100 };
  }
  // What each saved book gets of the payment, in the order the books were saved (one record per copy)
  const shares = b => b.lines.flatMap(l => Array.from({ length: l.qty }, () => l.price));

  // hit: {order, at, paid} from the server; paid has the tax in it. Less than the bill is never "paid".
  function settle(orders, hit) {
    const sum = orders.length ? orders[0].pay.sum : 0;
    if (!hit || !orders.length) return '';
    if (hit.paid == null || cents(hit.paid) < cents(sum)) {
      const was = orders[0].pay.short;
      orders.forEach(o => (o.pay.short = +hit.paid || 0));
      return was === orders[0].pay.short ? '' : 'short';
    }
    orders.forEach(o => {
      o.paid = o.pay.amt;
      o.sale = String(hit.order || '').slice(0, 30);
      o.pay.paidAt = hit.at || new Date().toISOString();
      delete o.pay.short;
    });
    return 'paid';
  }
  const isOpen = o => !!(o && o.pay && o.pay.id && !o.pay.paidAt && !o.pay.off);
  function openLinks(customers) {
    const by = new Map();
    (customers || []).forEach(c =>
      (c.orders || []).filter(isOpen).forEach(o => {
        if (!by.has(o.pay.id)) by.set(o.pay.id, { c, orders: [] });
        by.get(o.pay.id).orders.push(o);
      }),
    );
    return by;
  }

  const api = { bill, shares, settle, isOpen, openLinks };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }
  window.SSPayLink = api;

  // ==================== the app ====================
  const A = window.SSApp;
  const { h, money, toast } = A;
  const customers = () => A.peopleData().customers[A.state().site] || [];
  const WHY = {
    scope: 'Shopify needs one more permission for pay links. The owner taps Connect again once in Stock > Shopify.',
    'not-connected': 'Shopify isn’t connected to the app yet.',
    paid: 'They already paid it.',
  };
  async function ask(body) {
    try {
      const { data, error } = await A.sb.functions.invoke('shopify-sync', { body });
      if (data && !data.error) return data;
      let x = data;
      // supabase-js hands back an error status without its words: they are in the answer itself
      if (!x && error && error.context && error.context.json) x = await error.context.json().catch(() => null);
      return { error: WHY[x && x.error] || 'Shopify didn’t answer.' };
    } catch (e) {
      console.warn('pay link', e.message || e);
      return { error: 'Shopify didn’t answer.' };
    }
  }
  api.make = async (d, full) => {
    if (d.items.some(x => x.qty > 20))
      return { error: 'That is too many for a pay link. Use the register for this one.' };
    const b = bill(d.items, full, A.fmtDate);
    if (!(b.sum > 0)) return { error: 'There is nothing to pay on this order.' };
    if (b.sum >= 1000) return { error: 'A pay link stops at $1,000. Use the register for this one.' };
    if (A.demo)
      return { b, full, id: 'demo-' + Date.now(), name: '#D-demo', url: 'https://shop.example/pay/demo', total: b.sum };
    if (!A.sb) return { error: 'Sign in to the store first.' };
    if (navigator.onLine === false) return { error: 'A pay link needs the internet. Use the register for now.' };
    const r = await ask({ action: 'paylink', lines: b.lines, note: 'Special order for ' + d.n });
    return r.error ? r : { b, full, id: r.id, name: r.name, url: r.url, total: r.total };
  };
  // The books just saved (customer-order.js save) get the link they are paid with
  api.attach = (orders, link) => {
    const each = shares(link.b);
    orders.forEach((o, i) => {
      o.pay = {
        id: link.id,
        url: link.url,
        name: link.name,
        full: link.full,
        amt: each[i] || 0,
        sum: link.b.sum,
        total: link.total,
        at: new Date().toISOString(),
      };
    });
    A.save();
  };

  // The same books as they are now: a sync swaps the whole list for a newer copy
  api.fresh = orders => {
    const all = customers().flatMap(c => c.orders || []);
    return orders.map(o => all.find(x => x.id === o.id) || o);
  };

  let last = 0,
    busy = false;
  // now: someone is looking at the code. Otherwise at most every 5 minutes, shortly after the app opens.
  api.check = async now => {
    if (busy || !A.state() || (!now && Date.now() - last < 3e5)) return false;
    const ids = [...openLinks(customers()).keys()].filter(id => !/^demo-/.test(id));
    if (!ids.length || !A.sb || A.demo || navigator.onLine === false) return false;
    busy = true;
    last = Date.now();
    const r = await ask({ action: 'paylink-check', ids: ids.slice(-50) });
    busy = false;
    // read again: the list may have been synced while Shopify was answering
    const open = openLinks(customers());
    let any = false;
    Object.entries(r.paid || {}).forEach(([id, hit]) => {
      const x = open.get(id);
      if (x) any = land(x, hit) || any;
    });
    return any;
  };
  function land(x, hit) {
    const what = settle(x.orders, hit);
    if (!what) return false;
    A.save();
    toast(
      what === 'paid'
        ? x.c.n + ' paid. Shopify order ' + hit.order + '.'
        : 'Less came in than ' + x.c.n + '’s order costs. Look at it in Shopify first.',
      what === 'paid' ? { mood: 'celebrating' } : {},
    );
    return true;
  }
  async function cancel(orders) {
    if (!A.demo) {
      const r = await ask({ action: 'paylink-cancel', id: orders[0].pay.id });
      if (r.error) {
        if (r.error === WHY.paid) {
          if (await api.check(true)) return true;
          toast('They already checked out, and Shopify is still working on the payment. Don’t take the money twice.');
          return false;
        }
        toast(r.error + ' The link still works, so don’t take the money twice.');
        return false;
      }
    }
    api.fresh(orders).forEach(o => (o.pay.off = new Date().toISOString()));
    A.save();
    toast('The link is off. The order is saved, with nothing paid.');
    return true;
  }

  // a link nobody was shown
  api.drop = id => (A.demo ? null : ask({ action: 'paylink-cancel', id }));

  let lib = null;
  const loadLib = () =>
    (lib =
      lib ||
      new Promise((yes, no) => {
        const s = document.createElement('script');
        s.src = 'vendor/qrcode.js';
        s.onload = () => yes(window.qrcode);
        s.onerror = () => ((lib = null), no(new Error('no code')));
        document.head.append(s);
      }));
  async function code(url) {
    const q = (await loadLib())(0, 'M');
    q.addData(url);
    q.make();
    return h('img', { class: 'paycode', src: q.createDataURL(8, 32), alt: 'Code to pay with a phone' });
  }

  // What the customer sees and what we wait for. again() draws the screen once more when something changed.
  api.card = (c, orders, again) => {
    const p = orders[0].pay;
    if (!p || p.off) return null;
    if (p.paidAt)
      return h(
        'div',
        { class: 'card calm', role: 'status' },
        h('h3', null, p.full ? 'Paid' : 'Deposit paid'),
        h('p', null, 'It is in Shopify as order ' + orders[0].sale + '.'),
      );
    const pic = h('div', { class: 'paybox' }, h('p', { class: 'small muted' }, 'Making the code…')),
      text = A.site().name + ': pay for your order here: ' + p.url,
      phone = String(c.phone || '').replace(/\D/g, ''),
      tap = (t, on) => h('button', { class: 'btn quiet sm', type: 'button', onclick: on }, t),
      box = h(
        'div',
        { class: 'card grid' },
        h('h3', null, (p.full ? 'To pay: ' : 'Deposit to pay: ') + money(p.total)),
        p.short != null
          ? h(
              'p',
              { class: 'msg' },
              'Only ' + money(p.short) + ' came in. Look at this order in Shopify before you order the books.',
            )
          : h('p', null, 'They point their phone’s camera at this and pay on Shopify’s page.'),
        pic,
        h(
          'div',
          { class: 'row' },
          phone.length >= 10
            ? h('a', { class: 'btn quiet sm', href: 'sms:' + phone + '?&body=' + encodeURIComponent(text) }, 'Text it')
            : null,
          tap('Copy the link', e => A.copy(p.url, e.target)),
          A.demo
            ? tap(
                'Pretend they paid',
                () => (land({ c, orders: api.fresh(orders) }, { order: '#1001', paid: p.sum }), again()),
              )
            : null,
          tap('Not paying this way', async () => {
            if (await cancel(orders)) again();
          }),
        ),
        h('p', { class: 'small muted' }, 'This turns to Paid by itself. You can leave this screen.'),
      );
    code(p.url).then(
      x => pic.replaceChildren(x),
      () => pic.replaceChildren(h('p', { class: 'small' }, 'No code this time. Text them the link or copy it.')),
    );
    // Every 4 seconds while the code is on the screen, for 10 minutes; after that the 5-minute check finds it
    let n = 0;
    const tick = async () => {
      if (!box.isConnected || n++ > 150) return;
      if (!document.hidden && (await api.check(true)) && box.isConnected) return again();
      setTimeout(tick, 4000);
    };
    setTimeout(tick, 4000);
    return box;
  };
  setTimeout(() => api.check(false), 9000); // shortly after the app opens, on any device at the store
})();
