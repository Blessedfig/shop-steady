// Buying budget (#/buybudget): this month's money for stock, restock first. Christian, Dec 10 2026: "give me back a
// reorder list based on what gets scanned out or a budget for rebuying"; his rule: secure the common restock first
// (keep-in-stock numbers and what keeps selling, minus what's already ordered), then show what's left for new stock.
//   1. What sold     : every item rung up at the register in the last 30 days (Shopify order lines, supabase/buybudget.sql)
//   2. Put it back   : keep-in-stock series back to their number; anything that sold 2+ back to a month's pace; things
//                      that sold once wait for a yes. Copies already ordered (order-log guard) or on the running order
//                      list are taken off. Used books are left out: they come from buying used, not from a vendor.
//   3. The money     : what the sold copies cost (that money goes back into stock), plus a share of what the store kept
//                      (sales minus cost) for growing. The growth share never goes past the cash forecast's room above
//                      the cushion. Restock is reserved first; what's left is free for new stock (Reorder and reinvest).
//   4. Hidden effects: break-even, what's tied up if it doesn't sell, the cash low point, and why stock isn't a write-off
//                      until it sells. Moving a slider changes nothing saved but the slider.
// Margin rule: books 50%, games 40% (owner sets both on Reorder and reinvest). No AI. Nothing is ordered here.
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const r2 = n => Math.round(n * 100) / 100;
  const isGame = l => /\bgames?\b|board game|card game|puzzle|dice|tabletop|miniature|warhammer/i.test([l.type, l.cat, l.title].join(' '));
  const isUsed = l => l.cond === 'used' || /\bused\b/i.test([l.type, l.cat].join(' ')) || /\(used\b/i.test(l.title || '');
  const TIER = { keep: { n: 1, t: 'Keep in stock' }, pace: { n: 2, t: 'Selling steady (2 or more sold)' }, once: { n: 3, t: 'Sold once: put it back?' } };

  // input: {sold:[{key, isbn, title, vendor, type, cat, cond, qty, net, available, cost, price}], days, targetFor(title) ->
  //   {keep, core} | null, onOrder(line), queued(line), margins:{book, game}, growPct (0-100), salesAdj (percent),
  //   cashRoom (null = unknown), planned (dollars already on the running order list that aren't restock)}
  function plan(input) {
    const days = Math.max(1, +input.days || 30), k30 = 30 / days, adj = 1 + (+input.salesAdj || 0) / 100;
    const m = Object.assign({ book: 0.5, game: 0.4 }, input.margins || {});
    const targetFor = input.targetFor || (() => null), onOrder = input.onOrder || (() => 0), queued = input.queued || (() => 0);
    let sales = 0, cogsAll = 0, cogsNew = 0, usedSold = 0, full = 0, est = 0;
    const lines = [];
    (input.sold || []).forEach(s => {
      const qty = Math.max(0, +s.qty || 0); if (!qty) return;
      const net = +s.net || 0, min = isGame(s) ? m.game : m.book;
      const costKnown = +s.cost > 0, cost = costKnown ? +s.cost : r2((net / qty) * (1 - min));
      sales += net; cogsAll += cost * qty;
      if (isUsed(s)) { usedSold += qty; return; }
      cogsNew += cost * qty; if (!costKnown) est++;
      const t = targetFor(s.title), have = Math.max(0, +s.available || 0);
      const tier = t && t.keep > 0 ? 'keep' : qty >= 2 ? 'pace' : 'once';
      const level = tier === 'keep' ? +t.keep : tier === 'pace' ? Math.max(2, Math.round(qty * k30)) : 1;
      const need = Math.max(0, level - have);
      if (!need) { full++; return; }
      const l = { key: s.key || s.isbn || s.title, isbn: s.isbn || '', title: s.title, vendor: s.vendor || '', tier, core: !!(t && t.core),
        sold: qty, have, level, need, cost, costEst: !costKnown, price: +s.price > 0 ? +s.price : null, min };
      l.onOrder = Math.max(0, +onOrder(l) || 0); l.queued = Math.max(0, +queued(l) || 0);
      l.reserveQty = Math.max(0, need - l.onOrder);           // what this line needs, counting copies already on the list
      l.qty = Math.max(0, l.reserveQty - l.queued);            // what's still to add to the list
      l.margin = l.price && costKnown ? Math.round((1 - cost / l.price) * 1000) / 1000 : null;
      l.state = !l.reserveQty ? 'ordered' : !l.qty ? 'listed' : l.margin != null && l.margin < min - 0.0005 ? 'margin' : 'ok';
      l.why = tier === 'keep' ? 'Keep ' + l.level + ', ' + have + ' left' + (l.core ? ' (Core)' : '')
        : tier === 'pace' ? 'Sold ' + qty + ' in ' + days + ' days, ' + have + ' left: back to a month\'s worth (' + l.level + ')'
        : 'Sold 1, none left';
      l.reserve = tier !== 'once' && l.state !== 'margin' ? r2(l.reserveQty * cost) : 0;
      lines.push(l);
    });
    lines.sort((a, b) => TIER[a.tier].n - TIER[b.tier].n || (b.core ? 1 : 0) - (a.core ? 1 : 0) || b.sold - a.sold || String(a.title).localeCompare(String(b.title)));
    const sales30 = r2(sales * k30 * adj), putBack = r2(cogsNew * k30 * adj), gross = r2((sales - cogsAll) * k30 * adj);
    const grow = r2(Math.max(0, gross) * Math.max(0, Math.min(100, +input.growPct || 0)) / 100);
    const room = input.cashRoom == null ? null : Math.max(0, +input.cashRoom || 0);
    const growUse = room == null ? grow : Math.min(grow, room);
    const budget = r2(putBack + growUse);
    // restock is reserved first, top down: Keep in stock (Core first), then steady sellers
    let reserved = 0, listedCost = 0;
    // strict order: the first line that doesn't fit whole takes the copies that fit, and every line after it waits
    let stopped = false;
    lines.forEach(l => { l.inReserve = false; if (!l.reserve) return;
      if (l.queued) listedCost += r2(Math.min(l.queued, l.reserveQty) * l.cost);
      if (!stopped && reserved + l.reserve <= budget + 0.005) l.inReserve = true;
      else if (!stopped) { stopped = true; const fit = Math.floor((budget - reserved + 1e-9) / l.cost);
        if (fit > 0) { l.inReserve = true; l.cut = l.reserveQty - fit; l.qty = Math.max(0, fit - l.queued); } }
      reserved += l.reserve; });
    reserved = r2(reserved);
    const planned = Math.max(0, +input.planned || 0);
    const free = r2(Math.max(0, budget - reserved - planned));
    return { lines, days, sales30, putBack, gross, grow, growUse: r2(growUse), cashCapped: room != null && room < grow, cashRoom: room, budget, reserved,
      listedCost: r2(listedCost), planned: r2(planned), short: r2(Math.max(0, reserved - budget)), free, usedSold, full, est,
      onceCost: r2(lines.filter(l => l.tier === 'once' && l.state === 'ok').reduce((a, l) => a + l.qty * l.cost, 0)),
      avgCost: (() => { const ls = lines.filter(l => l.cost > 0); return ls.length ? r2(ls.reduce((a, l) => a + l.cost, 0) / ls.length) : 0; })() };
  }
  // the hidden effects of spending `amt` on new stock at margin m: break-even, what's tied up, holding cost
  function effects(amt, o) {
    o = o || {}; const m = o.margin == null ? 0.5 : o.margin, cost = o.avgCost > 0 ? o.avgCost : 0;
    const retail = m < 1 ? r2(amt / (1 - m)) : 0, copies = cost ? Math.floor(amt / cost) : null;
    const slow = o.slowShare == null ? null : Math.max(0, Math.min(1, o.slowShare));
    return { retail, profitIfAll: r2(retail - amt), breakEvenShare: Math.round((1 - m) * 100), copies, breakEvenCopies: copies == null ? null : Math.ceil(copies * (1 - m)),
      holdMonth: r2(amt * 0.25 / 12), atRisk: slow == null ? null : r2(amt * slow) };
  }
  // Fill each vendor's box: reach the order minimum (or the order can't go at all), then the free-shipping line, with
  // top-ups from that same vendor, paid from the free money. groups: [{ch, t, cost, min, ship, open}];
  // cands: [{ch, key, title, cost, qty, why}] best first. Below-minimum vendors are filled first.
  function fillBoxes(groups, cands, free) {
    let left = Math.max(0, +free || 0);
    const used = new Set();
    const gs = (groups || []).filter(g => g.open !== false && (g.min > 0 || g.ship > 0) && g.cost > 0).map(g => Object.assign({}, g, { adds: [], added: 0 }));
    gs.forEach(g => { g.toMin = g.min ? Math.max(0, r2(g.min - g.cost)) : 0; g.toShip = g.ship ? Math.max(0, r2(g.ship - g.cost)) : 0; });
    gs.sort((a, b) => (b.toMin > 0) - (a.toMin > 0) || a.toMin + a.toShip - (b.toMin + b.toShip));
    gs.forEach(g => {
      const target = Math.max(g.min || 0, g.ship || 0); let gap = r2(target - g.cost);
      (cands || []).filter(c => c.ch === g.ch && !used.has(c.key) && c.cost > 0).forEach(c => {
        if (gap <= 0) return;
        const n = Math.min(Math.max(1, +c.qty || 1), Math.ceil(gap / c.cost));
        const n2 = Math.min(n, Math.floor((left + 1e-9) / c.cost)); if (n2 < 1) return;
        used.add(c.key); const amt = r2(n2 * c.cost);
        g.adds.push(Object.assign({}, c, { qty: n2, total: amt })); g.added = r2(g.added + amt); gap = r2(gap - amt); left = r2(left - amt);
      });
      g.after = r2(g.cost + g.added);
      g.reachMin = !g.min || g.after >= g.min - 0.005; g.reachShip = !g.ship || g.after >= g.ship - 0.005;
    });
    return { groups: gs, spent: r2((free || 0) - left), left };
  }
  const PURE = { plan, effects, fillBoxes, isGame, isUsed, TIER };

  const A = W.SSApp;
  if (!A || !A.h) { W.SSBuyBudget = PURE; return; }

  // ---------- in the app ----------
  const { h, head, toast } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const site = () => S().site;
  const money = n => (A.money ? A.money(n) : '$' + (+n).toFixed(2));
  const whole = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString();
  const today = () => A.isoDay(new Date());
  const LO = () => W.SSListOrder, U = () => LO() && LO().ui;
  const put = (el, ...k) => el.replaceChildren(...k.flat().filter(x => x != null && x !== false)); // the DOM would print a null as "null"
  const add = (el, ...k) => el.append(...k.flat().filter(x => x != null && x !== false));
  function B() { const s = S(); s.buybudget = s.buybudget || {}; const x = (s.buybudget[site()] = s.buybudget[site()] || {});
    return Object.assign(x, Object.assign({ grow: 25, adj: 0, days: 30, spend: null }, x)); }
  const rules = () => { const r = (((S().bookmix || {}).sites || {})[site()] || {}).reinvest || {}; return { book: (r.book != null ? +r.book : 50) / 100, game: (r.game != null ? +r.game : 40) / 100 }; };
  const isbnOf = b => (/^97[89]\d{10}$/.test(String(b || '').replace(/-/g, '')) ? String(b).replace(/-/g, '') : '');

  // what sold: Shopify's order lines (live), or the sample shelf's 30-day sales in the demo
  let soldCache = null;
  async function soldRows(days) {
    const key = site() + '|' + days;
    if (soldCache && soldCache.key === key && Date.now() - soldCache.at < 5 * 60e3) return soldCache;
    let rows = [], src = 'none';
    const inv = ((S().inv || {})[site()] || []).filter(x => x && x.t);
    if (A.demo || !A.sb) {
      rows = inv.filter(x => +x.sold30 > 0 && x.src !== 'supply').map(x => ({ key: x.isbn || x.sku || x.t, isbn: x.isbn || '', title: x.t, vendor: x.vendor || '', cat: x.cat || '', cond: x.cond || 'new',
        qty: Math.round((+x.sold30 * days) / 30), net: r2(((+x.sold30 * days) / 30) * (+x.price || 0)), available: +x.have || 0, cost: x.src === 'consign' ? (+x.price || 0) * (1 - (+x.split || 0.6)) : +x.cost || 0, price: +x.price || 0 }));
      src = A.demo ? 'sample' : 'none';
    } else {
      try {
        const r = await A.sb.rpc('buying_sold', { p_days: days });
        if (!r.error && Array.isArray(r.data)) { src = 'shopify';
          rows = r.data.map(x => ({ key: String(x.variant_id), isbn: isbnOf(x.barcode), code: x.barcode || x.sku || '', title: x.title || '', vendor: x.vendor || '', type: x.product_type || '',
            qty: +x.qty || 0, net: +x.net || 0, available: x.available == null ? 0 : +x.available, cost: x.cost == null ? null : +x.cost, price: x.price == null ? null : +x.price }));
        } else src = 'missing';
      } catch (e) { src = 'missing'; }
    }
    soldCache = { key, at: Date.now(), rows, src }; return soldCache;
  }
  let slow = null;
  async function slowShare() {
    if (slow !== null || A.demo || !A.sb) return slow;
    slow = undefined;
    try { const r = await A.sb.rpc('shopify_stock_summary'); const s = r.data; if (s && +s.value_cost > 0) slow = Math.min(1, (+s.unsold_60_cost || 0) / +s.value_cost); } catch (e) {}
    return slow;
  }
  const targetFor = t => { const K = W.SSKeep; if (!K || !K.targetFor) return null; const x = K.targetFor(t); return x && x.keep > 0 ? { keep: x.keep, core: !!(x.row && x.row.tier === 'Core') } : null; };
  const guard = l => (W.SSKeep && W.SSKeep.alreadyFor ? W.SSKeep.alreadyFor({ code: l.isbn, title: l.title }).reduce((a, x) => a + (+x.qty || 0), 0) : 0);
  const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const sameLine = (x, l) => (l.isbn && x.isbn === l.isbn) || norm(x.title) === norm(l.title);
  const openQ = () => (U() ? U().Q().filter(x => !x.placed && !x.gone) : []);
  const queuedFor = l => openQ().filter(x => sameLine(x, l)).reduce((a, x) => a + (+x.qty || 1), 0);
  function cashRoom() {
    const c = ((S().cashflow || {})[site()]) || null;
    if (!c || c.bank == null || !A.cashLowest) return null;
    const low = A.cashLowest(0, today()); if (!low) return null;
    return Math.max(0, low.bal - (c.cushion != null ? +c.cushion : 1000));
  }

  async function view(v) {
    v.append(head('Stock · ' + A.site().name, 'Buying budget', 'What sold comes back first. Then you see what is left to spend on new stock, and what that spending really does.'));
    if (!isMgr()) { v.append(h('div', { class: 'card' }, 'A manager or the owner plans the buying money.')); return; }
    const set = B();
    const out = h('div', null, h('p', { class: 'small muted' }, 'Adding up what sold…')); v.append(out);
    const [sd] = await Promise.all([soldRows(+set.days || 30), slowShare()]);
    const listed = openQ();
    const base = { sold: sd.rows, days: +set.days || 30, targetFor, onOrder: guard, queued: queuedFor, margins: rules(), cashRoom: cashRoom() };
    const calc = () => { const p0 = plan(Object.assign({}, base, { growPct: +set.grow, salesAdj: +set.adj, planned: 0 }));
      // money already on the running order list that isn't one of the restock lines (new volumes, test buys, special orders)
      const planned = r2(listed.filter(x => !p0.lines.some(l => sameLine(x, l))).reduce((a, x) => a + (+x.cost > 0 ? +x.cost * (+x.qty || 1) : 0), 0));
      return plan(Object.assign({}, base, { growPct: +set.grow, salesAdj: +set.adj, planned })); };
    out.replaceChildren();
    if (sd.src === 'missing') out.append(h('div', { class: 'card warn why' }, h('h2', null, 'Sales aren\'t reaching this screen yet'),
      h('p', null, 'This screen reads what rang up in Shopify. It needs supabase/buybudget.sql (part of the one-paste database file) and Shopify connected.'),
      h('p', { class: 'small' }, h('a', { href: '#/shopify' }, 'Open Shopify'), ' · ', h('a', { href: '#/golive' }, 'Finish setup'))));
    if (sd.src === 'sample') out.append(h('p', { class: 'small muted' }, 'Sample store: the sales are made up. Signed in, this reads every item rung up in Shopify.'));

    // ---------- 1. the money ----------
    const money1 = h('div', { class: 'card' }), sliders = h('div', { class: 'card' });
    const rest = h('div'), boxes = h('div', { class: 'card' }), freeBox = h('div', { class: 'card' });
    out.append(money1, sliders, rest, boxes, freeBox);
    // top-up candidates: new volumes in series you carry and refills from Reorder and reinvest (vendor title lists)
    let extra = [];
    try { const X = W.SSReinvest; if (X && X.releases && X.settings) { const rs = X.settings(), rel = await X.releases(rs);
      extra = X.plan({ refill: X.refillLines(), releases: rel.rows, carried: X.carried(), grow: [], onOrder: X.guard, queued: X.queuedFor, mixDir: X.mixDir,
        margins: rules(), budget: null, now: today() }).lines.filter(l => l.state === 'ok' && l.qty > 0); } } catch (e) { extra = []; }
    const range = (label, k, min, max, step, fmt) => { const o = h('output', null, fmt(set[k]));
      const r = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(set[k]), 'aria-label': label });
      r.addEventListener('input', () => { set[k] = +r.value; o.textContent = fmt(set[k]); draw(); });
      r.addEventListener('change', () => A.save());
      return h('label', { class: 'f' }, label + ': ', o, r); };
    const daysSel = h('select', { 'aria-label': 'Sales to count' }, [[14, 'Last 2 weeks'], [30, 'Last 30 days'], [60, 'Last 60 days'], [90, 'Last 90 days']].map(([d, t]) => h('option', { value: String(d), selected: +set.days === d }, t)));
    daysSel.addEventListener('change', () => { set.days = +daysSel.value; A.save(); A.route(); });
    sliders.append(h('h2', null, 'Move it and watch'),
      range('Share of what you kept that goes into growing', 'grow', 0, 60, 5, n => n + '%'),
      range('Next month\'s sales compared with this one', 'adj', -40, 40, 5, n => (n > 0 ? '+' : '') + n + '%'),
      h('label', { class: 'f' }, 'Sales to count ', daysSel),
      h('p', { class: 'small muted' }, 'Sliders only change this plan. Nothing is ordered, paid or sent.'));

    function draw() {
      const p = calc(); view.p = p;
      const pct = n => (p.budget > 0 ? Math.max(0, Math.min(100, (n / p.budget) * 100)) : 0);
      put(money1, h('h2', null, 'This month\'s buying money: ' + whole(p.budget)),
        h('div', { class: 'grid g3' }, h('div', { class: 'stat' }, h('b', null, whole(Math.min(p.reserved, p.budget))), h('span', null, 'restock first (what sold)')),
          h('div', { class: 'stat' + (p.planned ? ' warnc' : '') }, h('b', null, whole(p.planned)), h('span', null, 'already on the running order list')),
          h('div', { class: 'stat good' }, h('b', null, whole(p.free)), h('span', null, 'free for new stock'))),
        h('div', { class: 'bbbar', role: 'img', 'aria-label': 'Restock ' + whole(p.reserved) + ', already listed ' + whole(p.planned) + ', free ' + whole(p.free) + ' of ' + whole(p.budget) },
          h('span', { class: 'bb-r', style: 'width:' + pct(p.reserved) + '%' }), h('span', { class: 'bb-p', style: 'width:' + pct(p.planned) + '%' }), h('span', { class: 'bb-f', style: 'width:' + pct(p.free) + '%' })),
        h('p', { class: 'small' }, 'Where it comes from: ' + whole(p.sales30) + ' in sales a month' + (set.adj ? ' (with your ' + (set.adj > 0 ? '+' : '') + set.adj + '%)' : '') + '. ',
          h('b', null, whole(p.putBack)), ' is what the copies you sold cost: that goes back into stock. ',
          h('b', null, whole(p.growUse)), ' is ' + set.grow + '% of the ' + whole(p.gross) + ' you kept after cost, for growing.'),
        p.cashCapped ? h('p', { class: 'small guard-line' }, '⚠ Your cash forecast only has ' + whole(p.cashRoom) + ' above your cushion in the next 90 days, so growth money stops there (it would be ' + whole(p.grow) + ').') :
          p.cashRoom == null ? h('p', { class: 'small muted' }, 'Type today\'s bank balance on ', h('a', { href: '#/cashflow' }, 'Can I pay my bills?'), ' and this checks the growth money against your cash cushion too.') : null,
        p.short ? h('p', { class: 'small guard-line' }, '⚠ Putting back what sold needs ' + whole(p.short) + ' more than this month\'s money. Lines are kept in order (Keep in stock, Core first); the last ones say "Next month".') : null,
        p.est ? h('p', { class: 'small muted' }, p.est + ' sold item' + (p.est === 1 ? ' has' : 's have') + ' no cost in Shopify, so their cost is estimated from your margin rule. Receiving fills real costs in.') : null);
      drawRestock(p); drawBoxes(p); drawFree(p);
    }

    // ---------- 2. restock first ----------
    const ticks = [];
    function drawRestock(p) {
      rest.replaceChildren(); ticks.length = 0;
      const card = h('div', { class: 'card' }, h('h2', null, '1. Put back what sold'),
        h('p', { class: 'small muted' }, 'From every item rung up in the last ' + p.days + ' days. Already-ordered copies and copies already on the running order list are taken off.' +
          (p.full ? ' ' + p.full + ' item' + (p.full === 1 ? '' : 's') + ' sold but still ha' + (p.full === 1 ? 's' : 've') + ' enough on the shelf.' : '') +
          (p.usedSold ? ' ' + p.usedSold + ' used book' + (p.usedSold === 1 ? '' : 's') + ' sold: those come from buying used, not a reorder.' : '')));
      rest.append(card);
      if (!p.lines.length) { add(card, h('p', null, sd.rows.length ? 'Everything that sold still has enough on the shelf. 🎉' : 'No sales in this window yet.')); return; }
      Object.keys(TIER).forEach(k => {
        const ls = p.lines.filter(l => l.tier === k); if (!ls.length) return;
        add(card, h('h3', null, TIER[k].t + (k === 'once' ? '' : ' · ' + whole(ls.reduce((a, l) => a + l.reserve, 0)))));
        if (k === 'once') add(card, h('p', { class: 'small muted' }, 'Sold one, none left. Not counted in the restock money: tick the ones worth carrying; they come out of the free money.'));
        ls.forEach(l => {
          const can = l.state === 'ok' || l.state === 'margin';
          const tick = h('input', { type: 'checkbox', checked: can && l.state === 'ok' && l.tier !== 'once' && l.inReserve, disabled: !can, 'aria-label': 'Put ' + l.title + ' on the running order list' });
          const qty = h('input', { type: 'number', min: '1', max: '99', value: String(Math.max(1, l.qty)), style: 'width:4em', disabled: !can, 'aria-label': 'Copies of ' + l.title });
          if (can) ticks.push({ l, tick, qty });
          add(card, h('div', { class: 'item' },
            h('div', { class: 'row' }, can ? tick : null, h('b', null, l.title),
              l.state === 'ordered' ? h('span', { class: 'chip calm' }, 'Already ordered') : l.state === 'listed' ? h('span', { class: 'chip calm' }, 'On the running order list') :
                l.state === 'margin' ? h('span', { class: 'chip amber' }, 'Under your margin') : null,
              l.tier !== 'once' && l.reserve && !l.inReserve ? h('span', { class: 'chip grey' }, 'Next month') : null,
              l.inReserve && l.cut ? h('span', { class: 'chip amber' }, l.cut + ' more next month') : null),
            h('span', { class: 'small muted' }, l.why),
            h('span', { class: 'small' }, [l.isbn, (l.costEst ? 'about ' : '') + money(l.cost) + ' each', l.price ? 'sells for ' + money(l.price) : '',
              l.margin != null ? Math.round(l.margin * 100) + '% margin' + (l.state === 'margin' ? ' (under ' + Math.round(l.min * 100) + '%: ask for a better discount, change the price, or skip)' : '') : '', l.vendor].filter(Boolean).join(' · ')),
            l.onOrder || l.queued ? h('p', { class: 'small guard-line' }, '⚠ ' + [l.onOrder ? l.onOrder + ' already ordered' : '', l.queued ? l.queued + ' already on the running order list' : ''].filter(Boolean).join(', ') + ': taken off.') : null,
            can ? h('label', { class: 'small' }, 'Copies ', qty) : null));
        });
      });
      if (ticks.length && U()) add(card, h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => {
        const pick = ticks.filter(t => t.tick.checked && +t.qty.value > 0); if (!pick.length) return toast('Tick at least one line');
        const q = U().Q(), st = U().set();
        pick.forEach(({ l, qty }) => q.push({ id: A.uid(), at: today(), isbn: l.isbn, title: l.title, qty: Math.min(99, Math.round(+qty.value)), ch: LO().preferred(l.isbn, '', st), src: 'Restock', status: 'Order',
          note: 'Buying budget, ' + TIER[l.tier].t.toLowerCase() + ': ' + l.why, cost: l.cost }));
        A.save(); toast(pick.length + ' line' + (pick.length === 1 ? '' : 's') + ' on the running order list'); location.hash = '#/tobuy'; } }, 'Put ticked restock on the running order list'),
        h('a', { class: 'btn ghost', href: '#/tobuy' }, 'Open the running order list')));
    }

    // ---------- 3. fill each vendor's box: minimum, then free shipping ----------
    const boxTicks = [];
    function drawBoxes(p) {
      boxes.replaceChildren(); boxTicks.length = 0; view.top = 0;
      if (!U()) { boxes.hidden = true; return; }
      const st = U().set(), chOf = l => LO().preferred(l.isbn, '', st);
      const restock = p.lines.filter(l => l.tier !== 'once' && l.state === 'ok' && l.inReserve && l.qty > 0);
      const items = openQ().map(x => ({ ch: x.ch, qty: +x.qty || 1, cost: x.cost })).concat(restock.map(l => ({ ch: chOf(l), qty: l.qty, cost: l.cost })));
      const groups = LO().queueGroups(items, st).map(g => ({ ch: g.ch, t: g.t, cost: g.cost, min: g.min, ship: g.ship || 0, open: g.open }));
      const taken = new Set(p.lines.map(l => l.isbn || norm(l.title)));
      const cands = p.lines.filter(l => l.tier === 'once' && l.state === 'ok').map(l => ({ ch: chOf(l), key: 'o:' + (l.isbn || norm(l.title)), isbn: l.isbn, title: l.title, cost: l.cost, qty: 1, why: 'Sold once, none left' }))
        .concat(extra.filter(l => !taken.has(l.isbn || norm(l.title))).map(l => ({ ch: chOf(l), key: 'r:' + (l.isbn || norm(l.title)), isbn: l.isbn, title: l.title, cost: l.cost, qty: l.qty, why: l.why })));
      const f = fillBoxes(groups, cands, p.free); view.top = f.spent;
      const noLines = groups.filter(g => g.open && g.cost > 0 && !g.min && !g.ship);
      boxes.hidden = false;
      add(boxes, h('h2', null, '3. Fill each vendor\'s box'),
        h('p', { class: 'small muted' }, 'Restock you ticked, plus what\'s already on the running order list, by vendor. A box under the vendor\'s minimum can\'t be ordered; a box under the free-shipping line pays shipping. Top-ups come from that same vendor and are paid from the free money.'));
      if (!f.groups.length) add(boxes, h('p', { class: 'small' }, groups.length ? 'No vendor box has a minimum or free-shipping line set yet. ' : 'Nothing waiting for any vendor yet. ',
        h('a', { href: '#/tobuy' }, 'Set them under Vendors on the running order list'), ' (each vendor\'s terms page says both).'));
      f.groups.forEach(g => {
        add(boxes, h('div', { class: 'item' },
          h('div', { class: 'row' }, h('b', null, g.t), g.min ? h('span', { class: 'chip ' + (g.reachMin ? 'calm' : 'amber') }, g.reachMin ? 'Minimum reached' : 'Under the minimum') : null,
            g.ship ? h('span', { class: 'chip ' + (g.reachShip ? 'calm' : 'grey') }, g.reachShip ? 'Free shipping' : 'Pays shipping') : null),
          h('span', { class: 'small' }, 'In the box: ' + money(g.cost) + (g.min ? ' · minimum ' + money(g.min) : '') + (g.ship ? ' · free shipping at ' + money(g.ship) : '') + (g.added ? ' · with top-ups ' + money(g.after) : '')),
          ...g.adds.map(a => { const t = h('input', { type: 'checkbox', checked: true, 'aria-label': 'Add ' + a.title + ' to ' + g.t }); boxTicks.push({ a, t });
            return h('label', { class: 'checkrow small' }, t, ' ' + (a.qty > 1 ? a.qty + ' × ' : '') + a.title + ' · ' + money(a.total) + ' · ' + a.why); }),
          !g.adds.length && (!g.reachMin || !g.reachShip) ? h('p', { class: 'small muted' }, p.free > 0 ? 'Nothing else from this vendor to suggest. Add a must-stock title by hand, or let it wait for next week\'s sales.' : 'No free money left to top it up this month.') : null));
      });
      if (noLines.length) add(boxes, h('p', { class: 'small muted' }, noLines.map(g => g.t).join(', ') + ': no minimum or free-shipping line typed yet.'));
      if (boxTicks.length) add(boxes, h('p', { class: 'small' }, 'Top-ups: ' + money(f.spent) + ' of the free money.'), h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => {
        const pick = boxTicks.filter(b => b.t.checked); if (!pick.length) return toast('Tick at least one top-up');
        const q = U().Q();
        pick.forEach(({ a }) => q.push({ id: A.uid(), at: today(), isbn: a.isbn || '', title: a.title, qty: a.qty, ch: a.ch, src: 'Top-up', status: 'Order', note: 'Buying budget, to reach the vendor\'s minimum or free shipping: ' + a.why, cost: a.cost }));
        A.save(); toast(pick.length + ' top-up' + (pick.length === 1 ? '' : 's') + ' on the running order list'); A.route(); } }, 'Put ticked top-ups on the running order list')));
    }

    // ---------- 4. what's left, and what spending it does ----------
    function drawFree(p) {
      const m = rules().book, top = view.top || 0, freeNow = r2(Math.max(0, p.free - top)), spendMax = Math.max(0, Math.round(freeNow));
      const cf = (S().cashflow || {})[site()] || {}, cushion = cf.cushion != null ? +cf.cushion : 1000;
      let spend = set.spend == null || set.spend > spendMax ? spendMax : Math.max(0, Math.round(+set.spend));
      const sOut = h('output', null, whole(spend)), fx = h('ul', { class: 'small' }), go = h('button', { class: 'btn', type: 'button' });
      const fill = () => {
        const e = effects(spend, { margin: m, avgCost: p.avgCost, slowShare: typeof slow === 'number' ? slow : null });
        const low = A.cashLowest && cf.bank != null ? A.cashLowest(spend, today()) : null;
        sOut.textContent = whole(spend); go.textContent = 'Spend ' + whole(spend) + ' in Reorder and reinvest';
        fx.replaceChildren(
          h('li', null, h('b', null, 'Break-even: '), 'at your ' + Math.round(m * 100) + '% margin, ' + whole(spend) + ' of books sells for about ' + whole(e.retail) + '. Sell ' + e.breakEvenShare + '% of it' +
            (e.copies ? ' (about ' + e.breakEvenCopies + ' of ' + e.copies + ' copies)' : '') + ' and the money is back; every copy after that adds to the ' + whole(e.profitIfAll) + ' you keep if all of it sells.'),
          h('li', null, h('b', null, 'If it doesn\'t sell: '), whole(spend) + ' sits on the shelf as stock, not cash. Holding stock costs roughly 20% to 30% of its cost a year (space, damage, money tied up): about ' + whole(e.holdMonth) + ' a month.' +
            (e.atRisk != null ? ' Right now ' + Math.round((slow || 0) * 100) + '% of your stock at cost hasn\'t sold in 60 days; at that rate about ' + whole(e.atRisk) + ' of this buy would still be sitting there in two months.' : '')),
          h('li', null, h('b', null, 'Cash: '), low ? 'your lowest point in the next 90 days would be ' + whole(low.bal) + ' (' + A.fmtDate(low.d) + ')' + (low.bal < cushion ? ', under your ' + whole(cushion) + ' cushion. Spend less, or wait.' : ', still above your ' + whole(cushion) + ' cushion.') :
            'type today\'s bank balance on Can I pay my bills? to see your lowest point after this buy.'),
          h('li', null, h('b', null, 'Taxes: '), 'stock isn\'t a write-off the day you buy it. It counts against profit when it sells (cost of goods sold), so a big December buy doesn\'t lower this year\'s tax unless it sells.'));
      };
      const r = h('input', { type: 'range', min: '0', max: String(Math.max(1, spendMax)), step: String(spendMax > 500 ? 10 : 5), value: String(spend), 'aria-label': 'Spend on new stock, dollars' });
      r.addEventListener('input', () => { spend = set.spend = +r.value; fill(); });
      r.addEventListener('change', () => A.save());
      go.onclick = () => { const s = S(); s.bookmix = s.bookmix || {}; s.bookmix.sites = s.bookmix.sites || {}; const x = (s.bookmix.sites[site()] = s.bookmix.sites[site()] || {});
        x.reinvest = Object.assign({}, x.reinvest || {}, { budget: spend }); A.save(); location.hash = '#/reinvest'; };
      put(freeBox, h('h2', null, '4. What\'s left for new stock: ' + whole(freeNow)),
        top ? h('p', { class: 'small muted' }, whole(p.free) + ' free, minus ' + whole(top) + ' of suggested vendor top-ups above.') : null);
      if (!spendMax) { add(freeBox, h('p', null, p.short ? 'Restock takes all of this month\'s money. New stock waits until sales catch up, or lower the restock with smaller keep numbers.' : 'Nothing free this month at these settings. Move the growth slider, or put back only what sold.')); return; }
      fill();
      add(freeBox, h('label', { class: 'f' }, 'Spend on new stock: ', sOut, r), fx,
        h('div', { class: 'row' }, go, h('a', { class: 'btn ghost', href: '#/testbuys' }, 'Try a new series (Test buys)')),
        h('p', { class: 'small muted' }, 'Reorder and reinvest fills the money top down: manga vol 1 and 2, new volumes in series you carry, then categories you want to grow. The margin rule (books ' + Math.round(m * 100) + '%, games ' + Math.round(rules().game * 100) + '%) holds on every line.'));
    }
    draw();
  }

  A.register({ id: 'buybudget', name: 'Buying budget', what: 'This month\'s money for stock from real sales: put back what sold first, then see what is free for new stock, with break-even and cash effects.', tiers: ['manager', 'owner'],
    views: { buybudget: { t: 'Buying budget', ic: '🧮', render: view } } });
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && t.modules.includes('reinvest') && !t.modules.includes('buybudget')) t.modules.push('buybudget'); });
  if (A.addScreenTips) A.addScreenTips({ buybudget: 'Top: this month\'s buying money from real sales. Restock what sold comes first; the rest is free for new stock. Move the sliders to see break-even and cash.' });
  W.SSBuyBudget = Object.assign({}, PURE, { soldRows });
})();
