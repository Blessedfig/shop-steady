// Ripple effects (store manager and owner): every money decision shows its hidden effects right away, with sliders:
// payroll taxes, the write-off, gross vs net cost, cash tied up, the sales it takes to cover it, the risk, and the
// proof to keep (with what skipping it could cost in an audit). The math and drawing live in lib/ripple.js (shared
// with the website demo, ripple.html). This file:
//   - gives lib/ripple.js the store's own numbers once (Ripple.use): average pay and head count from the Team pay
//     rates, average day and average sale from Shopify, margin from Shopify sales and costs (owner only)
//   - adds the Ripple effects screen (#/ripple, every kind in tabs, #/ripple/<kind> opens one)
//   - gives other screens A.ripplePanel(el, kind, values, onValues) to drop one decision's hidden effects in place
//     (Decision planner, Loans, Equipment, Tax year)
//   - records "stock that isn't selling" choices straight into the write-offs (Tax records), so the books and the
//     Tax year are right the same day, not at year end
// The owner's tax picture (brackets, self-employment, QBI, itemizing) stays on this device: 'ripple' is not a shared area.
// Estimates for learning, not tax advice.
(function () {
  const A = window.SSApp;
  if (!A || !window.Ripple) return;
  const { h, head, toast, uid, isoDay } = A;
  const S = () => A.state();
  const MGR = ['manager', 'owner'];
  const isMgr = () => MGR.includes(S().tier) && (A.demo || MGR.includes(A.myRole));
  const isOwner = () => S().tier === 'owner' && (A.demo || A.myRole === 'owner');

  function teamPay() {
    const pay = (S().pay && S().pay.people) || {},
      rates = Object.values(pay)
        .map(x => +x.rate)
        .filter(x => x > 0);
    return rates.length ? { rate: rates.reduce((a, b) => a + b, 0) / rates.length, people: rates.length } : {};
  }
  let shop = null,
    shopP = null; // {avgDay, avgSale, margin}
  function loadShop() {
    if (shop) return Promise.resolve(shop);
    if (A.demo || !A.sb) return Promise.resolve((shop = {}));
    return (
      shopP ||
      (shopP = (async () => {
        const o = {};
        let missed = false;
        // the answer now, or the one this device last read (outbox.js)
        const last = (key, ask) =>
          A.outbox
            .seen(key, async () => {
              const r = await ask();
              if (r.error) throw r.error;
              return r.data;
            })
            .then(r => ((missed = missed || r.old), r.data))
            .catch(e => {
              missed = missed || A.netFail(e);
              throw e;
            });
        try {
          const r = await last('ripple-days', () =>
            A.sb.from('shopify_sales_day').select('orders,net').order('day', { ascending: false }).limit(30),
          );
          const d = (r || []).filter(x => +x.net > 0);
          if (d.length) {
            const net = d.reduce((a, x) => a + +x.net, 0),
              orders = d.reduce((a, x) => a + (+x.orders || 0), 0);
            o.avgDay = net / d.length;
            if (orders) o.avgSale = net / orders;
          }
        } catch (e) {}
        if (isOwner())
          try {
            const m =
                (await last('books-sales' + new Date().getFullYear(), () =>
                  A.sb.rpc('books_sales_year', { p_year: new Date().getFullYear() }),
                )) || [],
              cost = m.reduce((a, x) => a + +x.cost, 0),
              covered = m.reduce((a, x) => a + +x.net_with_cost, 0);
            if (covered > 500 && cost > 0) o.margin = (100 * (covered - cost)) / covered;
          } catch (e) {}
        if (missed)
          shopP = null; // no connection: ask again next time, don't keep an empty answer
        else shop = o;
        return o;
      })())
    );
  }

  // a choice for stock that isn't selling goes straight into the write-offs list the Tax year reads
  function record(kind, x) {
    const ws = (S().writeoffs = S().writeoffs || []);
    ws.push({
      id: uid(),
      site: S().site,
      date: isoDay(new Date()),
      why: x.why,
      item: x.label + ' (from Ripple effects)',
      qty: x.qty,
      cost: x.cost,
      retail: x.retail || 0,
      face: 0,
      to: '',
      c501: false,
      stock: true,
      photo: null,
      redeemed: 0,
      by: A.me(),
      status: MGR.includes(S().tier) ? 'ok' : 'pending',
    });
    A.save();
    toast('Recorded in your write-offs. Add the photo or letter there, and lower the count in Shopify.');
    if (A.VIEWS.taxlog && A.viewOn('taxlog')) setTimeout(() => A.go('taxlog'), 400);
  }
  // Wave 10 (zv333 #4): margin and sales a month from the Tax year books (this year once 3 months are in, else last
  // year), so the sliders start where Get loan-ready does. Owner only; Shopify's figures are used when the books have none.
  async function booksNums() {
    if (!isOwner() || !A.books || !A.books.compute) return {};
    const y = new Date().getFullYear(),
      n = c => (c ? c.months.filter(m => m.sales != null).length : 0);
    try {
      let c = await A.books.compute(y, 'all');
      if (n(c) < 3) {
        const last = await A.books.compute(y - 1, 'all');
        if (n(last) > n(c)) c = last;
      }
      if (!n(c) || !(c.salesTotal > 0)) return {};
      const o = { monthSales: c.salesTotal / n(c) };
      if (c.cogs > 0 && !(A.books.cogsLow && A.books.cogsLow(c))) o.margin = 100 * (1 - c.cogs / c.salesTotal);
      return o;
    } catch (e) {
      return {};
    }
  }
  async function setup() {
    const sh = Object.assign({}, await loadShop(), await booksNums()),
      tp = teamPay();
    // A rate the owner typed on Tax year is the one rate everywhere (wave 4, zv280: 29% here, 28% there).
    let combined = null;
    try {
      const Y = A.books && A.books.DB ? await A.books.DB.year(new Date().getFullYear()) : null;
      if (Y && Y.rate != null) combined = +Y.rate;
    } catch (e) {}
    // fixp4 (p11): a store not open yet gets no one-time write-off figure (opening costs aren't one write-off)
    const notOpen = !!(A.openShop && A.openShop.notSelling && A.openShop.notSelling());
    const withRate = s => Object.assign({}, s || {}, { combined, notOpen });
    Ripple.use({
      store: Object.assign({}, tp, sh),
      settings: withRate(S().ripple),
      firstHire: !tp.people,
      onRecord: record,
      onSettings: s => {
        S().ripple = Object.assign({}, s);
        delete S().ripple.combined;
        delete S().ripple.notOpen;
        A.save(true);
        Ripple.use({ settings: withRate(s) });
      },
    });
    return { sh, tp };
  }
  // for other screens: one decision's hidden effects, in place
  A.ripplePanel = (el, kind, values, onValues, title) => {
    el.append(h('p', { class: 'small muted' }, 'Working out the hidden effects…'));
    setup()
      .then(() => Ripple.panel(el, kind, { values, onValues, title }))
      .catch(e => {
        el.textContent = '';
        console.error(e);
      });
  };

  function view(v) {
    v.append(
      head(
        'Learn the business',
        'Ripple effects',
        'Move a slider and see how one change ripples out: cost each week, month and year, payroll taxes, write-offs, the real cost after tax, the risk, and the proof to keep.',
      ),
    );
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'This screen'));
      return;
    }
    const box = h('div', null, h('p', { class: 'muted' }, 'Loading your numbers…'));
    v.append(
      box,
      h(
        'p',
        { class: 'small muted' },
        'Estimates for learning and planning, not tax advice. Uses ' +
          Ripple.RATES.year +
          (A.taxState().wi ? ' federal and Wisconsin figures.' : ' federal figures and the state rate you type.') +
          ' Deciding for real? ',
        h('a', { href: '#/decide' }, 'Plan it in Decisions'),
        ' and check the final numbers with your accountant.',
      ),
    );
    setup().then(({ sh, tp }) => {
      box.textContent = '';
      Ripple.mount(box, {
        start: A.param() || 'raise',
        fromNote: tp.rate
          ? 'Starting from your average pay, ' +
            A.money(tp.rate) +
            ' an hour for ' +
            tp.people +
            (tp.people === 1 ? ' person' : ' people') +
            ' (Team).'
          : null,
      });
      if (sh.avgDay || sh.margin)
        box.append(
          h(
            'p',
            { class: 'small muted' },
            'From your books and Shopify: ' +
              [
                sh.avgDay ? 'average day ' + A.money(sh.avgDay) : '',
                sh.avgSale ? 'average sale ' + A.money(sh.avgSale) : '',
                sh.margin ? 'margin ' + Math.round(sh.margin) + '%' : '',
              ]
                .filter(Boolean)
                .join(', ') +
              '.',
          ),
        );
    });
  }

  A.register({
    id: 'ripple',
    name: 'Ripple effects',
    what: "Every money decision with its hidden effects: a raise, a hire, an order, stock that isn't selling, a price change, hours, equipment, a loan, an event. Sliders, write-offs, risk, the sales it takes to cover it, and the proof to keep. Uses your own numbers.",
    tiers: ['manager', 'owner'],
    views: { ripple: { t: 'Ripple effects', ic: '🌊', render: view, min: 'manager' } },
  });
})();
