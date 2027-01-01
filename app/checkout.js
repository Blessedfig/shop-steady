// Checkout (store manager and owner): every Shopify sale as it rings up, read live from Shopify.
//   - The day at a glance: money taken, sales before tax, tax collected, discounts, tips, refunds, orders, items.
//   - How it was paid (cash, card, gift card, ...), with cash next to the drawer count.
//   - Sales by hour, and every receipt with its items, customer and payment.
//   - "Ring it up": opens Shopify POS (or a new order in Shopify admin) to take the payment.
// Payments stay in Shopify: this screen never charges a card. Data comes from shopify_orders (supabase/checkout.sql),
// filled by the shopify-sync function every 5 minutes, and every 2 minutes while this screen is open.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, isoDay, addDays } = A;
  const n = x => Number(x) || 0;
  const r2 = x => Math.round(x * 100) / 100;
  const clock = s => A.clockAt(s);
  const SRC = { pos: 'In store', web: 'Online', shopify_draft_order: 'Admin order' };
  let timers = [];
  const stop = () => {
    timers.forEach(clearInterval);
    timers = [];
  };
  window.addEventListener('hashchange', () => {
    if (!/^#\/checkout/.test(location.hash)) stop();
  });

  async function quickSync() {
    const { data, error } = await A.sb.functions.invoke('shopify-sync', { body: { action: 'orders' } });
    if (error) {
      let m = error.message;
      try {
        const j = await error.context.json();
        m = j.error || m;
      } catch (e) {}
      throw new Error(m);
    }
    return data;
  }

  // Ring it up: Shopify POS on Android opens straight from here; on an iPad, switch to the POS app.
  // Either way, a new order in Shopify admin works from any browser (take cash, or enter a card there).
  function ringCard(shop) {
    const c = h('div', { class: 'card' }, h('h2', null, 'Ring up a sale'));
    const android = /Android/i.test(navigator.userAgent);
    const handle = String(shop || '').replace(/\.myshopify\.com$/, '');
    const row = h('div', { class: 'row' });
    if (android)
      row.append(
        h(
          'a',
          {
            class: 'btn',
            href: 'intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.shopify.pos;end',
          },
          'Open Shopify POS',
        ),
      );
    if (handle)
      row.append(
        h(
          'a',
          {
            class: android ? 'btn quiet' : 'btn',
            href: 'https://admin.shopify.com/store/' + encodeURIComponent(handle) + '/draft_orders/new',
            target: '_blank',
            rel: 'noopener',
          },
          'New order in Shopify',
        ),
      );
    c.append(
      row,
      h(
        'p',
        { class: 'small muted' },
        android
          ? 'Take the payment in Shopify POS as always. The sale shows up here within 2 minutes.'
          : 'Take the payment in the Shopify POS app as always (on an iPad, swipe up and switch apps). The sale shows up here within 2 minutes.',
      ),
    );
    return c;
  }

  function totals(list) {
    const live = list.filter(o => !o.cancelled);
    const t = {
      orders: live.length,
      items: 0,
      sales: 0,
      tax: 0,
      discounts: 0,
      tips: 0,
      refunded: 0,
      taken: 0,
      pay: {},
    };
    live.forEach(o => {
      t.items += n(o.items);
      t.sales += n(o.sales);
      t.tax += n(o.tax);
      t.discounts += n(o.discounts);
      t.tips += n(o.tips);
      t.refunded += n(o.refunded);
      (o.payments || []).forEach(p => {
        t.pay[p.method] = r2((t.pay[p.method] || 0) + n(p.amount));
        t.taken += n(p.amount);
      });
    });
    list
      .filter(o => o.cancelled)
      .forEach(o =>
        (o.payments || []).forEach(p => {
          t.pay[p.method] = r2((t.pay[p.method] || 0) + n(p.amount));
          t.taken += n(p.amount);
        }),
      );
    return t;
  }
  const stat = (label, value, sub) =>
    h(
      'div',
      { class: 'stat' },
      h('span', { class: 'small muted' }, label),
      h('b', { style: 'display:block;font-size:1.5rem' }, value),
      sub ? h('span', { class: 'small muted' }, sub) : null,
    );

  function dayCard(t) {
    const c = h('div', { class: 'card' }, h('h2', null, 'The day'));
    c.append(
      h(
        'div',
        { class: 'grid g3' },
        stat('Money taken', money(r2(t.taken)), 'all payments, after change and refunds'),
        stat('Sales', money(r2(t.sales)), 'after discounts, before tax'),
        stat(
          'Orders',
          String(t.orders),
          t.items + ' items · ' + (t.orders ? money(r2(t.sales / t.orders)) : '$0.00') + ' a sale',
        ),
        stat('Sales tax collected', money(r2(t.tax)), 'owed to the state, not yours to spend'),
        stat('Discounts given', money(r2(t.discounts))),
        stat('Refunds', money(r2(t.refunded)), t.tips ? 'tips ' + money(r2(t.tips)) : null),
      ),
    );
    return c;
  }
  function payCard(t) {
    const c = h('div', { class: 'card' }, h('h2', null, 'How people paid'));
    const ks = Object.keys(t.pay).sort((a, b) => t.pay[b] - t.pay[a]);
    if (!ks.length) return (c.append(h('p', { class: 'muted' }, 'No payments yet.')), c);
    c.append(
      h(
        'table',
        { class: 'tbl' },
        h(
          'tbody',
          null,
          ks.map(k =>
            h(
              'tr',
              null,
              h('td', null, k),
              h('td', null, h('b', null, money(t.pay[k]))),
              h(
                'td',
                { class: 'small muted' },
                k === 'Cash'
                  ? A.viewOn('till')
                    ? h('a', { href: '#/till' }, 'Should be in the drawer')
                    : 'Cash you took in'
                  : k === 'Card'
                    ? 'Shopify pays this out to the bank'
                    : '',
              ),
            ),
          ),
        ),
      ),
    );
    return c;
  }
  function hourCard(list) {
    const by = {};
    list
      .filter(o => !o.cancelled)
      .forEach(o => {
        const hr = new Date(o.at).getHours();
        by[hr] = (by[hr] || 0) + n(o.sales);
      });
    const hrs = Object.keys(by)
      .map(Number)
      .sort((a, b) => a - b);
    const c = h('div', { class: 'card' }, h('h2', null, 'By hour'));
    if (!hrs.length) return (c.append(h('p', { class: 'muted' }, 'Nothing yet.')), c);
    const max = Math.max(...hrs.map(x => by[x]), 1);
    const lab = x => new Date(2000, 0, 1, x).toLocaleTimeString(undefined, { hour: 'numeric' });
    c.append(
      h(
        'table',
        { class: 'tbl' },
        h(
          'tbody',
          null,
          hrs.map(x =>
            h(
              'tr',
              null,
              h('td', null, lab(x)),
              h('td', null, money(r2(by[x]))),
              h(
                'td',
                null,
                h('span', {
                  style:
                    'display:inline-block;height:.6rem;border-radius:3px;background:var(--accent,#c9a227);width:' +
                    Math.round((120 * by[x]) / max) +
                    'px',
                }),
              ),
            ),
          ),
        ),
      ),
    );
    return c;
  }
  function receiptsCard(list) {
    const c = h('div', { class: 'card' }, h('h2', null, 'Receipts (' + list.length + ')'));
    if (!list.length) return (c.append(h('p', { class: 'muted' }, 'No sales on this day yet.')), c);
    c.append(
      h(
        'div',
        { class: 'list' },
        list.map(o => {
          const lines = h('div', { class: 'small muted' }, 'Loading items…');
          let loaded = false;
          const d = h(
            'details',
            { class: 'item' },
            h(
              'summary',
              null,
              h('b', null, clock(o.at) + ' · ' + money(n(o.total))),
              ' ' + (o.name || '') + ' · ' + n(o.items) + ' item' + (n(o.items) === 1 ? '' : 's'),
              o.customer ? ' · ' + o.customer : '',
              ' ',
              (o.payments || []).map(p => h('span', { class: 'chip calm' }, p.method)),
              o.cancelled
                ? h('span', { class: 'chip red' }, 'Cancelled')
                : n(o.refunded) > 0
                  ? h('span', { class: 'chip red' }, 'Refunded ' + money(n(o.refunded)))
                  : null,
            ),
            lines,
          );
          d.addEventListener('toggle', async () => {
            if (!d.open || loaded) return;
            loaded = true;
            const r = await A.sb
              .from('shopify_order_lines')
              .select('title,qty,gross,net')
              .eq('order_id', o.order_id)
              .order('line_id');
            lines.textContent = '';
            if (r.error) return lines.append(r.error.message);
            lines.append(
              h(
                'table',
                { class: 'tbl' },
                h(
                  'tbody',
                  null,
                  (r.data || []).map(l =>
                    h(
                      'tr',
                      null,
                      h('td', null, l.title),
                      h('td', null, '×' + l.qty),
                      h(
                        'td',
                        null,
                        money(n(l.net)),
                        n(l.gross) > n(l.net)
                          ? h('span', { class: 'small muted' }, ' (was ' + money(n(l.gross)) + ')')
                          : null,
                      ),
                    ),
                  ),
                ),
              ),
            );
            lines.append(
              h(
                'p',
                { class: 'small muted' },
                'Sales ' +
                  money(n(o.sales)) +
                  ' · tax ' +
                  money(n(o.tax)) +
                  (n(o.discounts) ? ' · discounts ' + money(n(o.discounts)) : '') +
                  (n(o.tips) ? ' · tip ' + money(n(o.tips)) : '') +
                  ' · ' +
                  (SRC[o.source] || o.source || '') +
                  (o.location ? ' · ' + o.location : '') +
                  ((o.codes || []).length ? ' · code ' + o.codes.join(', ') : ''),
              ),
            );
          });
          return d;
        }),
      ),
    );
    return c;
  }

  // First time here with no connection: nothing was kept to show
  const noNet = retry =>
    A.offCard({
      what: 'Live sales from Shopify',
      many: true,
      by: 'the register has every sale. In Shopify POS tap Orders. Count the drawer the usual way; the card total is on the POS day report.',
      hand: [['Count the drawer', '#/till']],
      retry,
    });
  async function render(v) {
    stop();
    v.append(
      head(
        'Store manager and owner',
        'Checkout',
        'Every Shopify sale as it rings up: money taken, tax, how people paid and each receipt. Payments stay in Shopify POS.',
      ),
    );
    if (A.demo || !A.sb) {
      v.append(
        h(
          'div',
          { class: 'card' },
          h('p', null, 'Checkout reads your real Shopify sales, so it works in the signed-in app, not the demo.'),
        ),
      );
      return;
    }
    // with no connection this read as "Shopify is not connected yet"
    let st;
    try {
      st = (
        await A.outbox.seen('shopify-status', () =>
          A.sb.rpc('shopify_status').then(r => (r.error ? Promise.reject(r.error) : r.data)),
        )
      ).data;
    } catch (e) {
      if (e.offline || A.netFail(e)) return v.append(noNet());
      st = null;
    }
    if (!st || !st.connected) {
      v.append(
        h(
          'div',
          { class: 'card' },
          h('p', null, 'Shopify is not connected yet. ', h('a', { href: '#/shopify' }, 'Connect Shopify')),
        ),
      );
      return;
    }
    let day = /^\d{4}-\d{2}-\d{2}$/.test(A.param()) ? A.param() : isoDay(new Date());
    const today = () => isoDay(new Date());
    v.append(ringCard(st.shop));
    const when = h('span', { class: 'small muted' });
    const picker = h('input', {
      type: 'date',
      value: day,
      max: today(),
      'aria-label': 'Day',
      style: 'width:auto;max-width:11rem;flex:0 0 auto',
    });
    const refresh = h('button', { class: 'btn quiet sm', type: 'button' }, 'Refresh now');
    const nav = h(
      'div',
      { class: 'row' },
      h(
        'button',
        {
          class: 'btn quiet sm',
          type: 'button',
          'aria-label': 'Day before',
          onclick: () => {
            day = addDays(day, -1);
            picker.value = day;
            load();
          },
        },
        '‹',
      ),
      picker,
      h(
        'button',
        {
          class: 'btn quiet sm',
          type: 'button',
          'aria-label': 'Next day',
          onclick: () => {
            if (day < today()) {
              day = addDays(day, 1);
              picker.value = day;
              load();
            }
          },
        },
        '›',
      ),
      refresh,
      when,
    );
    picker.onchange = () => {
      if (picker.value) {
        day = picker.value;
        load();
      }
    };
    const box = h('div', null, h('p', { class: 'muted' }, 'Loading…'));
    v.append(h('div', { class: 'card' }, nav), box);

    let lastSync = st.orders_at;
    async function load() {
      const asked = day;
      const r = await A.outbox
        .seen('checkout-' + day, () =>
          A.sb
            .from('shopify_orders')
            .select('*')
            .eq('day', asked)
            .order('at', { ascending: false })
            .limit(1000)
            .then(x => (x.error ? Promise.reject(x.error) : x.data)),
        )
        .catch(error => ({ error }));
      if (asked !== day) return; // another day was picked meanwhile
      box.textContent = '';
      if (r.error && (r.error.offline || A.netFail(r.error))) return box.append(noNet(load));
      if (r.error) {
        box.append(
          h(
            'div',
            { class: 'card' },
            h(
              'p',
              null,
              /shopify_orders/.test(r.error.message)
                ? 'One step left: run supabase/checkout.sql in Supabase (SQL Editor), then tap Refresh now.'
                : 'Could not load sales: ' + r.error.message,
            ),
          ),
        );
        return;
      }
      const list = r.data || [],
        t = totals(list);
      when.textContent = 'Sales checked ' + (lastSync ? clock(lastSync) : 'not yet');
      if (r.old) box.append(A.outbox.asOf(r));
      box.append(dayCard(t), payCard(t), hourCard(list), receiptsCard(list));
    }
    async function pull(quiet) {
      try {
        const x = await quickSync();
        lastSync = new Date().toISOString();
        if (!quiet) toast((x.notes || []).join(' · ') || 'Up to date');
      } catch (e) {
        if (!quiet)
          toast(
            A.netFail(e)
              ? 'Checking Shopify needs the internet. These are the sales read before.'
              : 'Did not work: ' + e.message,
          );
      }
      await load();
    }
    refresh.onclick = async () => {
      refresh.disabled = true;
      refresh.textContent = 'Checking Shopify…';
      await pull(false);
      refresh.disabled = false;
      refresh.textContent = 'Refresh now';
    };
    await load();
    // near live while this screen is open: ask Shopify every 2 minutes (only for today), and if the last
    // check is over 2 minutes old, once right away
    const isToday = () => day === today() && !document.hidden;
    if (!lastSync || Date.now() - new Date(lastSync) > 120000) pull(true);
    timers.push(
      setInterval(() => {
        if (isToday()) pull(true);
      }, 120000),
    );
  }

  // Part of the Shopify module (on wherever Shopify is), so no extra switch to find.
  A.register({
    id: 'shopify',
    name: 'Shopify live sync',
    what: '',
    tiers: ['manager', 'owner'],
    views: { checkout: { t: 'Checkout', ic: '🧾', render, min: 'manager', area: 'money', group: "How it's going" } },
  });

  // Owner home: today at the register in one line.
  A.ownerHooks.push(v => {
    if (A.demo || !A.sb || (A.registerKind && A.registerKind() !== 'shopify')) return;
    const c = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Today at the register'),
      h('p', { class: 'muted small' }, 'Checking…'),
    );
    v.append(c);
    A.sb
      .from('shopify_orders')
      .select('total,sales,payments,cancelled')
      .eq('day', isoDay(new Date()))
      .limit(1000)
      .then(
        x => x,
        error => ({ error }),
      )
      .then(({ data, error }) => {
        c.lastChild.remove();
        if (error) return c.remove();
        const t = totals(data || []);
        // zv299 #4: no Shopify sales today but a day typed in on Today's sales: show that, like Money does
        const typed =
          !t.orders && A.daySales
            ? A.daySales.typed(isoDay(new Date()), addDays(isoDay(new Date()), 1), A.state().site)
            : [];
        if (typed.length)
          return c.append(
            h(
              'p',
              null,
              h('b', null, money(r2(typed.reduce((a, x) => a + x.net, 0)))),
              " typed in on Today's sales. ",
              h('a', { href: '#/sales' }, "Open Today's sales"),
            ),
          );
        c.append(
          h(
            'p',
            null,
            h('b', null, money(r2(t.taken))),
            ' taken from ' +
              t.orders +
              ' sale' +
              (t.orders === 1 ? '' : 's') +
              (t.pay.Cash ? ', ' + money(t.pay.Cash) + ' in cash' : '') +
              '. ',
            h('a', { href: '#/checkout' }, 'Open checkout'),
          ),
        );
      });
  });
})();
