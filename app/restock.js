// Restock (#/restock): one list to approve. Christian, Dec 2026: the jobs he kept handing to an assistant should be in
// the app and clearly better there. Restocking was spread over Buying budget, Keep in stock, Reorder and reinvest and
// Refill as it sells. This screen puts their answers on one list and does the checking a person forgets:
//   - what sold, and what fell under its Keep in stock number, from Shopify's synced counts (15 minutes old at most;
//     older than 2 hours and it asks for a refresh first)
//   - the same book listed twice in Shopify is counted together, so a full twin is not reordered
//   - copies already ordered, on a draft order or on the running order list are taken off
//   - a count below zero is wrong, so it asks for a look at the shelf instead of an order
//   - margin rule and this month's restock money, both from Buying budget (its plan() does the math)
// OK puts the ticked lines on the running order list. Nothing is bought here. No AI.
// The first part has no page code, so tests/restock-test.js can run it on its own.
(function () {
  const W = window;
  const HOUR = 36e5;
  const norm = t =>
    String(t || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f'’]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const isbnIn = (...xs) =>
    xs.map(x => String(x || '').replace(/[\s-]/g, '')).find(x => /^97[89]\d{10}$/.test(x)) || '';
  const keyOf = x => x.isbn || norm(x.title);

  // Two Shopify listings of one book become one, with the copies on both. A minus count is kept as a warning.
  // sold: rows from SSBuyBudget.soldRows; shelf: live Shopify listings [{isbn, title, available, price, vendor, type}]
  function oneRowPerBook(sold, shelf) {
    const rows = {},
      counts = {};
    (shelf || []).forEach(x => {
      const c = (counts[keyOf(x)] = counts[keyOf(x)] || { have: 0, minus: 0, listings: 0, x });
      c.listings++;
      if (x.available < 0) c.minus += x.available;
      else c.have += +x.available || 0;
    });
    (sold || []).forEach(s => {
      const k = keyOf(s),
        r = rows[k];
      if (!r) rows[k] = Object.assign({}, s);
      else {
        r.qty += s.qty;
        r.net += s.net;
        r.available = (+r.available || 0) + (+s.available || 0);
        if (!(r.cost > 0)) r.cost = s.cost;
      }
    });
    Object.entries(counts).forEach(([k, c]) => {
      const r = (rows[k] = rows[k] || {
        key: k,
        isbn: c.x.isbn || '',
        title: c.x.title,
        vendor: c.x.vendor || '',
        type: c.x.type || '',
        cat: c.x.cat || '',
        cond: c.x.cond || '',
        qty: 0,
        net: 0,
        cost: c.x.cost,
        price: c.x.price,
        idle: true,
      });
      r.available = c.have;
      r.minus = c.have ? 0 : c.minus;
      r.listings = c.listings;
    });
    return Object.values(rows).map(r => {
      if (r.available < 0) r.minus = r.available;
      return r;
    });
  }

  // The list. input: {plan (SSBuyBudget.plan), sold, shelf, needIsbn, skip: {key: until}, today, and what plan() takes}
  // -> {ready, look, off, money, plan}. ready: ticked. look: a person decides, with the reason. off: left off, with the reason.
  function build(input) {
    const rows = oneRowPerBook(input.sold, input.shelf),
      by = new Map(rows.map(r => [keyOf(r), r])),
      skip = input.skip || {};
    const p = input.plan(Object.assign({}, input, { sold: rows }));
    const ready = [],
      look = [],
      off = [];
    p.lines.forEach(l => {
      const r = by.get(keyOf(l)) || {},
        until = skip[keyOf(l)],
        put = (list, note) =>
          list.push(Object.assign(l, { k: keyOf(l), note, twins: r.listings > 1 ? r.listings : 0 }));
      if (until && until >= input.today)
        return put(off, until > '9000' ? 'You said stop restocking this.' : 'You skipped it for now.');
      if (l.state === 'ordered') return put(off, l.onOrder + ' already ordered.');
      if (l.state === 'listed') return put(off, 'Already on the order list.');
      if (r.minus < 0) return put(look, 'Shopify says ' + r.minus + ", which can't be right. Count the shelf first.");
      if (/consign/i.test(l.vendor)) return put(look, 'On consignment. Ask the person who brings it in.');
      if (l.state === 'margin')
        return put(
          look,
          'Only ' + Math.round(l.margin * 100) + '% margin. Your floor is ' + Math.round(l.min * 100) + '%.',
        );
      if (input.needIsbn && !l.isbn) return put(look, 'No ISBN in Shopify, so check which vendor sells it.');
      if (l.tier === 'once') return put(look, 'Sold one and none are left. Worth carrying again?');
      if (!l.inReserve) return put(look, "Past this month's restock money.");
      put(ready, l.cut ? l.cut + ' more would fit next month.' : '');
    });
    return { ready, look, off, enough: p.full, money: Math.max(0, p.budget - p.committed), plan: p };
  }
  const total = lines => Math.round(lines.reduce((a, l) => a + l.qty * l.cost, 0) * 100) / 100;
  // Shopify's counts are good for 2 hours; the sync runs every 15 minutes, so older means it stopped
  const stale = (at, now) => !at || now - Date.parse(at) > 2 * HOUR;

  W.SSRestock = { oneRowPerBook, build, total, stale, keyOf };

  // ==================== the screen ====================
  const A = W.SSApp;
  if (!A) return;
  const { h, head, money, toast, isoDay, uid } = A;
  const S = () => A.state();
  const isMgr = () => ['manager', 'owner'].includes(S().tier);
  const today = () => isoDay(new Date());
  const books = n => n + (n === 1 ? ' copy' : ' copies');
  const settings = () => W.SSListOrder.ui.set();

  // Shopify's listings for every book that sold and every series on the keep list, read now
  async function liveShelf(sold) {
    const cols = 'product_title,variant_title,vendor,product_type,barcode,sku,price,available',
      seen = new Map();
    const read = async or => {
      for (let from = 0; ; from += 1000) {
        const r = await A.sb
          .from('shopify_variants')
          .select('variant_id,' + cols)
          .neq('status', 'ARCHIVED')
          .or(or)
          .order('variant_id')
          .range(from, from + 999);
        if (r.error) throw r.error;
        (r.data || []).forEach(x => seen.set(x.variant_id, x));
        if ((r.data || []).length < 1000) return;
      }
    };
    const codes = [...new Set(sold.map(x => x.isbn).filter(Boolean))],
      series = [
        ...new Set(
          (S().keep || [])
            .filter(x => x.site === S().site && (+x.v1 || +x.other))
            .map(x => norm(x.series).split(' ').join('%')),
        ),
      ].filter(Boolean);
    const chunk = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
    await Promise.all(
      chunk(codes, 80)
        .map(c => read('barcode.in.(' + c.join(',') + '),sku.in.(' + c.join(',') + ')'))
        .concat(chunk(series, 15).map(c => read(c.map(s => 'product_title.ilike.%' + s + '%').join(',')))),
    );
    return [...seen.values()].map(x => ({
      isbn: isbnIn(x.barcode, x.sku),
      title:
        x.product_title + (x.variant_title && !/default/i.test(x.variant_title) ? ' (' + x.variant_title + ')' : ''),
      vendor: x.vendor || '',
      type: x.product_type || '',
      cond: /\bused\b/i.test(x.variant_title || '') ? 'used' : '',
      price: +x.price || 0,
      available: +x.available || 0,
    }));
  }
  const localShelf = () =>
    ((S().inv || {})[S().site] || [])
      .filter(x => x && x.t && x.src !== 'supply')
      .map(x => ({
        isbn: x.isbn || '',
        title: x.t,
        vendor: x.vendor || '',
        cat: x.cat || '',
        cond: x.cond || '',
        price: +x.price || 0,
        cost: +x.cost || 0,
        available: +x.have || 0,
      }));
  // Orders kept in the catalog (drafts and sent ones), so a book on one of those is not listed again
  async function onDrafts() {
    // The tables are closed to every login on purpose (catalog.sql); list_orders is the way in. Reading them directly
    // was refused, so this screen never opened (stress test, Dec 24).
    const out = {},
      o = await A.sb.rpc('list_orders', { p_status: null });
    if (o.error) {
      if (/42P01|42883|PGRST202|PGRST205/.test(o.error.code || '')) return out; // this store has no catalog orders
      throw o.error;
    }
    (o.data || [])
      .filter(x => ['draft', 'sent', 'confirmed'].includes(x.status))
      .forEach(x => (x.lines || []).forEach(l => (out[l.item_key] = (out[l.item_key] || 0) + (+l.qty || 0))));
    return out;
  }
  async function load() {
    const B = W.SSBuyBudget,
      live = !A.demo && !!A.sb,
      sd = await B.soldRows(30);
    if (live && sd.src === 'offline') throw new Error('Failed to fetch');
    if (live && sd.src !== 'shopify') return { missing: true };
    const [shelf, drafts, log] = live
      ? await Promise.all([
          liveShelf(sd.rows),
          onDrafts(),
          A.sb
            .from('shopify_sync_log')
            .select('at')
            .in('kind', ['auto', 'sync'])
            .eq('ok', true)
            .order('id', { ascending: false })
            .limit(1),
        ])
      : [localShelf(), {}, null];
    const at = log && log.data && log.data[0] ? log.data[0].at : '';
    const list = build(
      Object.assign({}, B.money30(), {
        plan: B.plan,
        sold: sd.rows,
        shelf,
        days: 30,
        needIsbn: !!(A.btype && A.btype().usesIsbn),
        targetFor: B.targetFor,
        onOrder: l => Math.max(B.guard(l), drafts[l.isbn] || 0), // the same order seen in both places counts once
        queued: B.queuedFor,
        skip: settings().restockSkip || {},
        today: today(),
      }),
    );
    // fixw42 (b01): how much the list could see, so an empty list never reads as "all good" with no data
    return Object.assign(list, {
      at,
      live,
      stale: live && stale(at, Date.now()),
      soldN: sd.rows.length,
      shelfN: (shelf || []).length,
    });
  }

  function view(v) {
    v.append(
      head(
        'Ordering · ' + A.site().name,
        'Restock',
        "What sold and what ran low, already checked. Untick what you don't want, then OK it.",
      ),
    );
    if (!isMgr())
      return v.append(
        h(
          'div',
          { class: 'card' },
          h(
            'p',
            null,
            'A manager or the owner approves restocking. Ran out of something? ',
            h('a', { href: '#/out' }, 'Tell them here'),
            '.',
          ),
        ),
      );
    const out = h('div', { class: 'grid' }, h('p', { class: 'muted', role: 'status' }, 'Checking Shopify…'));
    v.append(out);
    const start = () =>
      load()
        .then(d => draw(out, d, start))
        .catch(e => {
          // Never from old counts: that orders the wrong books. Writing the order by hand still works.
          if (A.netFail(e))
            return out.replaceChildren(
              A.offCard({
                what: 'The restock list',
                by: 'walk the shelves and put what ran low on the order list. It works with no internet.',
                hand: [
                  ['Open the order list', '#/tobuy'],
                  ['Ran out of something', '#/out'],
                ].filter(x => A.viewOn(x[1].slice(2))),
                retry: start,
              }),
            );
          console.error(e);
          out.replaceChildren(
            h(
              'div',
              { class: 'card warn' },
              h(
                'p',
                null,
                h('b', null, "Could not read Shopify's counts just now."),
                ' A restock list from old numbers orders the wrong books, so there is no list until they load.',
              ),
              h('button', { class: 'btn', type: 'button', onclick: start }, 'Try again'),
            ),
          );
        });
    start();
  }
  function draw(out, d, reload) {
    if (d.missing)
      return out.replaceChildren(
        h(
          'div',
          { class: 'card warn' },
          h('h2', null, "Sales aren't reaching this screen yet"),
          h('p', null, 'It needs Shopify connected and the one-paste database file run once.'),
          h(
            'p',
            null,
            h('a', { href: '#/shopify' }, 'Open Shopify'),
            ' · ',
            h('a', { href: '#/golive' }, 'Finish setup'),
          ),
        ),
      );
    const LO = W.SSListOrder,
      st = settings(),
      picks = d.ready.concat(d.look).map(l => ({ l, on: d.ready.includes(l), qty: Math.max(1, l.qty) })),
      chosen = () => picks.filter(p => p.on && p.qty > 0).map(p => Object.assign({}, p.l, { qty: p.qty })),
      chOf = l => LO.preferred(l.isbn, '', st);
    const sum = h('div', { role: 'status' }),
      oks = [0, 1].map(() => h('button', { class: 'btn restockok', type: 'button', onclick: approve })), // above and below the list
      heads = [];
    const waitingCost = {};
    LO.ui
      .gather()
      .forEach(x => (waitingCost[x.ch] = (waitingCost[x.ch] || 0) + (+x.cost > 0 ? x.cost * (+x.qty || 1) : 0)));
    function refresh() {
      const c = chosen(),
        n = c.reduce((a, l) => a + l.qty, 0),
        t = total(c);
      sum.replaceChildren(
        h('h2', null, n ? books(n) + ', about ' + money(t) : 'Nothing ticked'),
        t > d.money + 0.005
          ? h(
              'p',
              { class: 'small guard-line' },
              '⚠ That is ' + money(t - d.money) + " past this month's restock money (" + money(d.money) + ').',
            )
          : h(
              'p',
              { class: 'small' },
              "This month's restock money: " + money(d.money) + '. ',
              h('a', { href: '#/buybudget' }, "How it's worked out"),
            ),
      );
      oks.forEach(b => {
        b.textContent = n ? 'OK, put ' + books(n) + ' on the order list' : 'Tick at least one';
        b.disabled = !n;
      });
      heads.forEach(f => f(c));
    }
    function skip(p, until, said) {
      st.restockSkip = st.restockSkip || {};
      st.restockSkip[p.l.k] = until;
      A.save();
      toast(said);
      reload();
    }
    function row(p) {
      const l = p.l,
        tick = h('input', { type: 'checkbox', checked: p.on, 'aria-label': 'Restock ' + l.title }),
        qty = h('input', {
          type: 'number',
          min: '1',
          max: '99',
          value: String(p.qty),
          style: 'width:4.5em',
          'aria-label': 'Copies of ' + l.title,
        });
      tick.addEventListener('change', () => {
        p.on = tick.checked;
        refresh();
      });
      qty.addEventListener('input', () => {
        p.qty = Math.min(99, Math.max(0, Math.round(+qty.value || 0)));
        refresh();
      });
      return h(
        'div',
        { class: 'item' },
        h('label', { class: 'checkrow' }, tick, h('b', null, l.title)),
        l.note ? h('p', { class: 'small guard-line' }, l.note) : null,
        h(
          'div',
          { class: 'small' },
          l.why +
            '.' +
            (l.twins ? ' Counted across ' + l.twins + ' Shopify listings.' : '') +
            (l.onOrder || l.queued ? ' ' + (l.onOrder + l.queued) + ' already coming, taken off.' : ''),
        ),
        h(
          'div',
          { class: 'row small' },
          h('label', null, 'Copies ', qty),
          (l.costEst ? 'about ' : '') + money(l.cost) + ' each',
        ),
        h(
          'details',
          { class: 'small' },
          h('summary', null, 'Not this one'),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => skip(p, A.addDays(today(), 30), 'Skipped for 30 days'),
              },
              'Skip for 30 days',
            ),
            h(
              'button',
              { class: 'btn ghost sm', type: 'button', onclick: () => skip(p, '9999-12-31', "It won't come up again") },
              'Stop restocking it',
            ),
          ),
        ),
      );
    }
    function group(ch, ps) {
      const c = LO.ui.chan(ch),
        note = h('p', { class: 'small' });
      heads.push(all => {
        const t = total(all.filter(l => chOf(l) === ch)),
          w = waitingCost[ch] || 0,
          short = Math.max(0, (+c.min || 0) - t - w);
        note.textContent =
          money(t) +
          (w ? ' here, plus ' + money(w) + ' already waiting' : '') +
          '.' +
          (!c.open
            ? " This account isn't ready to order yet, so these will wait."
            : short
              ? ' ' + money(short) + " short of the vendor's minimum."
              : '');
      });
      return h('div', { class: 'card' }, h('h3', null, c.t || ch), note, h('div', { class: 'list' }, ps.map(row)));
    }
    function approve() {
      const c = chosen(),
        q = LO.ui.Q(),
        ids = c.map(() => uid());
      if (!c.length) return;
      c.forEach((l, i) =>
        q.push({
          id: ids[i],
          at: today(),
          isbn: l.isbn,
          title: l.title,
          qty: l.qty,
          ch: chOf(l),
          src: 'Restock',
          status: 'Order',
          note: l.why,
          cost: l.cost,
        }),
      );
      A.save();
      out.replaceChildren(
        h(
          'div',
          { class: 'card calm', role: 'status' },
          h('h2', null, '✓ ' + books(c.reduce((a, l) => a + l.qty, 0)) + ' on the order list'),
          h('p', null, "Nothing is bought yet. Send each vendor's order from the order list when you're ready."),
          h(
            'div',
            { class: 'row' },
            h('a', { class: 'btn', href: '#/tobuy' }, 'Open the order list'),
            h(
              'button',
              {
                class: 'btn ghost',
                type: 'button',
                onclick: () => {
                  // only the lines still waiting; one that was ordered since stays
                  LO.ui.Q().forEach(x => {
                    if (ids.includes(x.id) && !x.placed) x.gone = true;
                  });
                  A.save();
                  toast('Taken back off the list');
                  reload();
                },
              },
              'Undo',
            ),
          ),
        ),
      );
      out.scrollIntoView({ block: 'start' });
    }
    const by = {};
    picks.filter(p => p.on).forEach(p => (by[chOf(p.l)] = by[chOf(p.l)] || []).push(p));
    const looks = picks.filter(p => !p.on);
    const refreshNow = async e => {
      const b = e.target;
      b.disabled = true;
      b.textContent = 'Refreshing…';
      const { data, error } = await A.sb.functions.invoke('shopify-sync', { body: { action: 'sync' } });
      if (error || (data && data.error)) {
        b.disabled = false;
        b.textContent = 'Refresh Shopify';
        return A.fnToast('shopify-sync', error, data);
      }
      reload();
    };
    if (d.stale)
      return out.replaceChildren(
        h(
          'div',
          { class: 'card warn' },
          h('h2', null, "Shopify's counts are old"),
          h(
            'p',
            null,
            (d.at ? 'The last update was ' + A.fmtTime(d.at) + '.' : 'There is no update on record.') +
              " Refresh first, so you don't order books you already have.",
          ),
          h('button', { class: 'btn', type: 'button', onclick: refreshNow }, 'Refresh Shopify'),
        ),
      );
    out.replaceChildren(
      ...[
        h(
          'div',
          { class: 'card' },
          sum,
          picks.length ? h('div', { class: 'row' }, oks[0]) : null,
          d.live
            ? h(
                'p',
                { class: 'small muted' },
                "Shopify's counts from " + A.fmtTime(d.at) + '. ' + d.enough + ' that sold still have enough.',
              )
            : h(
                'p',
                { class: 'small muted' },
                A.demo ? 'Sample store: the sales are made up.' : "From this device's stock list.",
              ),
        ),
        !picks.length
          ? h(
              'div',
              { class: 'card soft' },
              ...(!d.live && !A.demo && !d.shelfN
                ? [
                    h('h2', null, "I can't see your stock yet"),
                    A.usesShopify && !A.usesShopify()
                      ? h(
                          'p',
                          null,
                          'So there is nothing to check. Count a shelf, or add what you sell on Inventory. ',
                          h('a', { href: '#/inventory' }, 'Open Inventory'),
                          ' · ',
                          h('a', { href: '#/count' }, 'Count a shelf'),
                        )
                      : h(
                          'p',
                          null,
                          'So there is nothing to check. Connect Shopify and your counts come in by themselves, or count a shelf. ',
                          h('a', { href: '#/shopify' }, 'Connect Shopify'),
                          ' · ',
                          h('a', { href: '#/count' }, 'Count a shelf'),
                        ),
                  ]
                : [
                    h(
                      'p',
                      null,
                      !d.soldN
                        ? 'Nothing sold in the last 30 days, so nothing to restock yet.'
                        : 'Nothing to restock. Everything that sold still has enough on the shelf or is already on its way.',
                    ),
                  ]),
            )
          : null,
        ...Object.keys(by).map(ch => group(ch, by[ch])),
        looks.length
          ? h(
              'details',
              { class: 'card' },
              h('summary', null, h('b', null, 'Your call (' + looks.length + ')'), ' not ticked, each with the reason'),
              h('div', { class: 'list' }, looks.map(row)),
            )
          : null,
        d.off.length
          ? h(
              'details',
              { class: 'card' },
              h('summary', null, h('b', null, 'Left off (' + d.off.length + ')'), ' already ordered or skipped'),
              h(
                'ul',
                { class: 'small' },
                d.off.map(l =>
                  h(
                    'li',
                    null,
                    h('b', null, l.title),
                    ': ' + l.note + ' ',
                    (st.restockSkip || {})[l.k]
                      ? h(
                          'button',
                          {
                            class: 'linkbtn small',
                            type: 'button',
                            onclick: () => {
                              delete st.restockSkip[l.k];
                              A.save();
                              reload();
                            },
                          },
                          'Put it back',
                        )
                      : null,
                  ),
                ),
              ),
            )
          : null,
        picks.length ? h('div', { class: 'row' }, oks[1]) : null,
        h(
          'p',
          { class: 'small muted' },
          'Change how many you keep of a series on ',
          h('a', { href: '#/keepstock' }, 'Keep in stock'),
          '. New titles and new volumes are on ',
          h('a', { href: '#/reinvest' }, 'Reorder and reinvest'),
          '.',
        ),
      ].filter(Boolean),
    );
    refresh();
  }

  A.register({
    id: 'restock',
    name: 'Restock',
    what: "One list to approve: what sold and what ran low, checked against Shopify's counts, what is already ordered, your margin and this month's money.",
    tiers: ['manager', 'owner'],
    views: { restock: { t: 'Restock', ic: '🔁', render: view, area: 'stock', group: 'Ordering' } },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      restock:
        "Read the ticked list, untick what you don't want, tap OK. It goes on the order list; nothing is bought until you send each vendor's order.",
    });
})();
