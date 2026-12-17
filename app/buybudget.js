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
    const sales30 = r2(sales * k30 * adj), cogs30 = r2(cogsNew * k30 * adj), gross = r2((sales - cogsAll) * k30 * adj);
    // debt first (Christian, Dec 11: "with this order still paying down my debt"): the loan's automatic share of sales
    // (Shopify Capital) and the extra paydown come out of what the store kept; only past that does it eat into restock
    const holdback = r2(sales30 * Math.max(0, Math.min(100, +input.holdPct || 0)) / 100), paydown = r2(Math.max(0, +input.debtPay || 0));
    const debtOut = r2(holdback + paydown), keptAfterDebt = r2(gross - debtOut);
    const putBack = r2(Math.max(0, cogs30 + Math.min(0, keptAfterDebt)));
    const grow = r2(Math.max(0, keptAfterDebt) * Math.max(0, Math.min(100, +input.growPct || 0)) / 100);
    const room = input.cashRoom == null ? null : Math.max(0, +input.cashRoom || 0);
    const growUse = room == null ? grow : Math.min(grow, room);
    const budget = r2(putBack + growUse);
    // restock is reserved first, top down: Keep in stock (Core first), then steady sellers
    let reserved = 0, listedCost = 0;
    // strict order: the first line that doesn't fit whole takes the copies that fit, and every line after it waits
    let stopped = false; const room2 = Math.max(0, budget - Math.max(0, +input.committed || 0));
    lines.forEach(l => { l.inReserve = false; if (!l.reserve) return;
      if (l.queued) listedCost += r2(Math.min(l.queued, l.reserveQty) * l.cost);
      if (!stopped && reserved + l.reserve <= room2 + 0.005) l.inReserve = true;
      else if (!stopped) { stopped = true; const fit = Math.floor((room2 - reserved + 1e-9) / l.cost);
        if (fit > 0) { l.inReserve = true; l.cut = l.reserveQty - fit; l.qty = Math.max(0, fit - l.queued); } }
      reserved += l.reserve; });
    reserved = r2(reserved);
    const planned = Math.max(0, +input.planned || 0), committed = Math.max(0, +input.committed || 0);
    const free = r2(Math.max(0, budget - reserved - planned - committed));
    return { lines, days, sales30, cogs30, putBack, gross, holdback, paydown, debtOut, keptAfterDebt, debtEats: r2(Math.max(0, -keptAfterDebt)), committed: r2(committed), grow, growUse: r2(growUse), cashCapped: room != null && room < grow, cashRoom: room, budget, reserved,
      listedCost: r2(listedCost), planned: r2(planned), short: r2(Math.max(0, reserved + Math.max(0, +input.committed || 0) - budget)), free, usedSold, full, est,
      onceCost: r2(lines.filter(l => l.tier === 'once' && l.state === 'ok').reduce((a, l) => a + l.qty * l.cost, 0)),
      avgCost: (() => { const ls = lines.filter(l => l.cost > 0); return ls.length ? r2(ls.reduce((a, l) => a + l.cost, 0) / ls.length) : 0; })() };
  }
  // when each debt is gone: loans paid by a share of sales use the holdback, the rest share the extra paydown in order of
  // highest rate first (or smallest balance when no rate is known). debts: [{t, bal, rate, auto}]; per month.
  function debtFree(debts, o) {
    o = o || {}; const out = [], hold = Math.max(0, +o.holdback || 0); let extra = Math.max(0, +o.paydown || 0);
    // vendor terms (Faire net 60) are paid as each invoice comes due, so they are gone in about 2 months without extra
    (debts || []).filter(d => d.sched && !d.auto && d.bal > 0).forEach(d => out.push({ t: d.t, bal: d.bal, months: 2, how: 'invoices as they come due' }));
    // month by month: a loan paid from sales gets its share; the extra goes to the highest rate (or smallest) first,
    // and keeps going to the next debt, the sales-paid loan last, once one is gone
    const live = (debts || []).filter(d => !d.sched && d.bal > 0).map(d => ({ d, left: d.bal, months: null }))
      .sort((x, y) => (x.d.auto ? 1 : 0) - (y.d.auto ? 1 : 0) || (+y.d.rate || 0) - (+x.d.rate || 0) || x.left - y.left);
    for (let m = 1; m <= 240 && live.some(x => x.months == null) && (hold > 0 || extra > 0); m++) {
      live.filter(x => x.d.auto && x.months == null).forEach(x => { x.left -= hold; });
      let e = extra; live.filter(x => x.months == null && x.left > 0).forEach(x => { const pay = Math.min(e, x.left); x.left -= pay; e -= pay; });
      live.forEach(x => { if (x.months == null && x.left <= 0.005) x.months = m; });
    }
    live.forEach(x => out.push({ t: x.d.t, bal: x.d.bal, months: x.months, how: x.d.auto ? 'share of sales' + (extra ? ' + extra' : '') : 'extra paydown' }));
    const all = out.every(d => d.months != null) ? Math.max(0, ...out.map(d => d.months)) : null;
    return { list: out, total: r2((debts || []).reduce((a, d) => a + (d.bal > 0 ? d.bal : 0), 0)), months: out.length ? all : 0 };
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
  // Can this vendor's order go now? v: a vendor-terms-data.js entry (min/ship may be overridden by what the store typed),
  // box: {cost, units} already waiting for it, free: this month's new-book money. ->
  //   {state: 'go' | 'group' | 'closed' | 'unknown', toMin, toUnits, toShip, fits, text}
  function canGo(v, box, free) {
    box = box || {}; const cost = r2(+box.cost || 0), units = +box.units || 0;
    if (!v) return { state: 'unknown', toMin: 0, toUnits: 0, toShip: 0, fits: true, text: 'No ordering facts for this vendor yet.' };
    if (v.status && v.status !== 'open') return { state: 'closed', toMin: 0, toUnits: 0, toShip: 0, fits: false, text: 'Account not open yet. ' + (v.statusText || '') };
    if (v.min == null && !v.minUnits) return { state: 'unknown', toMin: 0, toUnits: 0, toShip: 0, fits: true, text: 'Its minimum isn\'t written down yet: the cart or the rep will say. Type it on the vendor\'s box once you know.' };
    const toUnits = v.minUnits ? Math.max(0, v.minUnits - units) : 0;
    const toMin = v.min > 0 ? Math.max(0, r2(v.min - cost)) : 0;
    const toShip = !v.freeAlways && v.ship > 0 ? Math.max(0, r2(v.ship - cost)) : 0;
    const money = n => '$' + (+n).toFixed(2).replace(/\.00$/, '');
    if (toMin > 0 || toUnits > 0) {
      const fits = free == null || toMin <= Math.max(0, +free || 0);
      const need = toMin > 0 ? money(toMin) + ' more to reach the ' + money(v.min) + ' minimum' : toUnits + ' more cop' + (toUnits === 1 ? 'y' : 'ies') + ' to reach ' + v.minUnits;
      const budget = free == null || toMin === 0 ? '' : fits ? ' Topping it up fits in this month\'s ' + money(free) + ' of new-book money.' : ' That\'s more than this month\'s ' + money(Math.max(0, +free || 0)) + ' of new-book money: let it wait for the next order.';
      return { state: 'group', toMin, toUnits, toShip, fits, text: 'Group it: ' + need + '.' + budget };
    }
    return { state: 'go', toMin: 0, toUnits: 0, toShip, fits: true,
      text: 'Can go now' + (toShip > 0 ? ', but it pays shipping: ' + money(toShip) + ' more ships free.' : v.freeAlways || (v.freeAtUnits && units >= v.freeAtUnits) ? ', and it ships free.' : '.') };
  }
  const PURE = { plan, effects, fillBoxes, debtFree, canGo, isGame, isUsed, TIER };

  const A = W.SSApp;
  if (!A || !A.h) { W.SSBuyBudget = PURE; return; }

  // ---------- in the app ----------
  const { h, head, toast } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const isOwner = () => (RANK[S().tier] || 0) >= 4;
  const site = () => S().site;
  const money = n => (A.money ? A.money(n) : '$' + (+n).toFixed(2));
  const whole = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString();
  const today = () => A.isoDay(new Date());
  const LO = () => W.SSListOrder, U = () => LO() && LO().ui;
  const put = (el, ...k) => el.replaceChildren(...k.flat().filter(x => x != null && x !== false)); // the DOM would print a null as "null"
  const add = (el, ...k) => el.append(...k.flat().filter(x => x != null && x !== false));
  function B() { const s = S(); s.buybudget = s.buybudget || {}; const x = (s.buybudget[site()] = s.buybudget[site()] || {});
    if (x.hold == null) x.hold = accts().some(a => a.preset === 'shopify-capital' && +a.balance > 0) ? 25 : 0;
    return Object.assign(x, Object.assign({ grow: 25, adj: 0, days: 30, spend: null, debtPay: 0, debtEvery: 'month', committed: [] }, x)); }
  const CF = () => { const s = S(); s.cashflow = s.cashflow || {}; return (s.cashflow[site()] = s.cashflow[site()] || {}); };
  const accts = () => (((S().cashflow || {})[site()] || {}).accounts || []);
  // what the store owes, from Bills and accounts: cards, vendor credit (Faire), loans (Shopify Capital pays itself from sales)
  const debts = () => accts().filter(a => ['card', 'credit', 'loan', 'vendor'].includes(a.kind) && +a.balance > 0)
    .map(a => ({ t: a.name || a.who || 'Account', bal: +a.balance, rate: a.apr != null && a.apr !== '' ? +a.apr : null, auto: a.preset === 'shopify-capital', sched: a.kind === 'credit' || a.preset === 'faire' }));
  const month = () => today().slice(0, 7);
  // money already spent or promised on stock this month: orders placed from the running order list, plus any you type
  function committedNow() {
    const placed = (U() ? U().Q() : []).filter(x => x.placed && String(x.on || '').slice(0, 7) === month() && +x.cost > 0).reduce((a, x) => a + +x.cost * (+x.qty || 1), 0);
    const typed = (B().committed || []).filter(c => String(c.on || '').slice(0, 7) === month());
    return { placed: r2(placed), typed, total: r2(placed + typed.reduce((a, c) => a + (+c.amt || 0), 0)), payNow: r2(typed.filter(c => c.pay === 'now').reduce((a, c) => a + (+c.amt || 0), 0)) };
  }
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

  // Faire is one site but every publisher is its own shop with its own minimum and free-shipping line
  const SHOP = { viz: 'ss', ss: 'ss', yen: 'hachette', hachette: 'hachette', harper: 'harper', scholastic: 'scholastic', macmillan: 'macmillan', sourcebooks: 'sourcebooks', prh: 'prh' };
  const SHOPNAME = { ss: 'Simon & Schuster shop (VIZ)', hachette: 'Hachette shop (Yen)', harper: 'HarperCollins shop', scholastic: 'Scholastic shop', macmillan: 'Macmillan shop', sourcebooks: 'Sourcebooks shop', prh: 'Penguin Random House shop', other: 'other shop' };
  const faireShop = isbn => { const r = LO() && LO().groupOf ? LO().groupOf(isbn || '') : null, g = r && typeof r === 'object' ? r.g : r; return SHOP[g] || 'other'; };
  const boxName = (key, st) => (/^faire:/.test(key) ? 'Faire: ' + SHOPNAME[key.slice(6)] : LO().ui.chan(key).t || key);
  // Each vendor's checked ordering facts (minimum, free shipping, discount, terms, lead time, how to check stock) live in
  // vendor-terms-data.js, with sources and the date checked. What the store types on a box wins.
  const VT = () => W.SSVendorTerms;
  const termsOf = key => (VT() ? VT().get(key) : null);
  const FAIRE_NOTE = 'Each Faire shop sets its own minimum. With Faire Insider, free shipping is either always on or starts at $150 to $300; the shop page shows it. Type both here once.';
  function lineOf(key, base, st) {
    const own = (B().boxes || {})[key] || {}, k = termsOf(key) || {}, c = LO().ui.chan(base);
    return { min: own.min != null ? +own.min : k.min > 0 ? k.min : +c.min || 0, ship: own.ship != null ? +own.ship : k.ship > 0 ? k.ship : +c.ship || 0,
      freeAlways: !!k.freeAlways, note: k.minText ? k.minText + (k.under ? ' ' + k.under : '') : /^faire:/.test(key) && !own.min && !own.ship ? FAIRE_NOTE : '' };
  }
  const fmtDay = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const STATUS = { open: ['calm', 'Open'], pending: ['amber', 'Waiting on them'], todo: ['amber', 'Waiting on you'], none: ['grey', 'No account'] };
  // the full facts for one vendor, folded: discount, terms, lead time, what happens under the minimum, stock, sources
  function factsOf(v) {
    if (!v) return null;
    const li = (b, t) => (t ? h('li', null, h('b', null, b + ': '), t) : null);
    return h('details', { class: 'small' }, h('summary', null, 'Discount, terms, how long, how to check stock'),
      h('ul', null, li('Account', v.statusText), li('Minimum', v.minText), li('Under the minimum', v.under), li('Shipping', v.shipText), li('Discount', v.offText),
        li('Paying', v.terms), li('How long', v.leadText), li('Check stock', v.stock), li('Ask them', v.ask), li('Routing', v.routing)),
      h('p', { class: 'muted' }, 'Checked ' + fmtDay(v.checked) + '. ', ...(v.src || []).map(([t, u], i) => [i ? ' · ' : 'Sources: ', u ? h('a', { href: u, target: '_blank', rel: 'noopener' }, t) : t]).flat(),
        '. Terms change: re-check about once a month.'));
  }
  async function view(v) {
    v.append(head('Stock · ' + A.site().name, 'Buying budget', 'What sold comes back first. Then you see what is left to spend on new stock, and what that spending really does.'));
    if (!isMgr()) { v.append(h('div', { class: 'card' }, 'A manager or the owner plans the buying money.')); return; }
    const set = B();
    const out = h('div', null, h('p', { class: 'small muted' }, 'Adding up what sold…')); v.append(out);
    const [sd] = await Promise.all([soldRows(+set.days || 30), slowShare()]);
    const listed = openQ();
    const base = { sold: sd.rows, days: +set.days || 30, targetFor, onOrder: guard, queued: queuedFor, margins: rules(), cashRoom: cashRoom() };
    const debtMonthly = () => (set.debtEvery === 'week' ? Math.round(+set.debtPay * 52 / 12) : +set.debtPay);
    const knobs = () => ({ growPct: +set.grow, salesAdj: +set.adj, holdPct: +set.hold, debtPay: debtMonthly(), committed: committedNow().total, margins: rules() });
    const calc = () => { const p0 = plan(Object.assign({}, base, knobs(), { planned: 0 }));
      // money already on the running order list that isn't one of the restock lines (new volumes, test buys, special orders)
      const planned = r2(listed.filter(x => !p0.lines.some(l => sameLine(x, l))).reduce((a, x) => a + (+x.cost > 0 ? +x.cost * (+x.qty || 1) : 0), 0));
      return plan(Object.assign({}, base, knobs(), { planned })); };
    out.replaceChildren();
    if (sd.src === 'missing') out.append(h('div', { class: 'card warn why' }, h('h2', null, 'Sales aren\'t reaching this screen yet'),
      h('p', null, 'This screen reads what rang up in Shopify. It needs supabase/buybudget.sql (part of the one-paste database file) and Shopify connected.'),
      h('p', { class: 'small' }, h('a', { href: '#/shopify' }, 'Open Shopify'), ' · ', h('a', { href: '#/golive' }, 'Finish setup'))));
    if (sd.src === 'sample') out.append(h('p', { class: 'small muted' }, 'Sample store: the sales are made up. Signed in, this reads every item rung up in Shopify.'));

    // ---------- 1. the money ----------
    const money1 = h('div', { class: 'card' }), sliders = h('div', { class: 'card' });
    const rest = h('div'), boxes = h('div', { class: 'card' }), freeBox = h('div', { class: 'card' }), glance = h('div', { class: 'card', id: 'vendor-glance' });
    const debtBox = h('div', { class: 'card' }), cashBox = h('div', { class: 'card' });
    out.append(money1, sliders, debtBox, cashBox, rest, glance, boxes, freeBox);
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
    const debtMax = Math.max(1000, Math.ceil(debts().reduce((a, d) => a + (d.auto ? 0 : d.bal), 0) / 6 / 100) * 100);
    const every = h('select', { 'aria-label': 'Debt paydown per week or per month' }, [['week', 'a week'], ['month', 'a month']].map(([k, t]) => h('option', { value: k, selected: set.debtEvery === k }, t)));
    every.addEventListener('change', () => { set.debtPay = every.value === 'week' ? Math.round(+set.debtPay * 12 / 52 / 5) * 5 : Math.round(+set.debtPay * 52 / 12 / 25) * 25; set.debtEvery = every.value; A.save(); A.route(); });
    const cf = CF(); if (cf.cushion == null) cf.cushion = 1000;
    const cushR = (() => { const o = h('output', null, whole(cf.cushion));
      const r = h('input', { type: 'range', min: '0', max: '10000', step: '250', value: String(cf.cushion), 'aria-label': 'Cash cushion' });
      r.addEventListener('input', () => { cf.cushion = +r.value; o.textContent = whole(cf.cushion); base.cashRoom = cashRoom(); draw(); });
      r.addEventListener('change', () => A.save());
      return h('label', { class: 'f' }, 'Cash cushion you never spend below: ', o, r); })();
    const marginR = (() => { const rs = W.SSReinvest && W.SSReinvest.settings ? W.SSReinvest.settings() : null; if (!rs) return null;
      const o = h('output', null, (+rs.book || 50) + '%');
      const r = h('input', { type: 'range', min: '30', max: '70', step: '1', value: String(+rs.book || 50), disabled: !isOwner(), 'aria-label': 'Lowest margin for books' });
      r.addEventListener('input', () => { rs.book = +r.value; o.textContent = rs.book + '%'; draw(); });
      r.addEventListener('change', () => A.save());
      return h('label', { class: 'f' }, 'Margin floor for books' + (isOwner() ? '' : ' (the owner sets it)') + ': ', o, r); })();
    add(sliders, h('h2', null, 'Move it and watch'),
      h('h3', null, 'Debt first'),
      range('Extra paid toward debt', 'debtPay', 0, set.debtEvery === 'week' ? Math.round(debtMax * 12 / 52) : debtMax, set.debtEvery === 'week' ? 5 : 25, n => whole(n)),
      h('label', { class: 'f small' }, 'Per ', every),
      range('Loan paid from sales automatically (Shopify Capital)', 'hold', 0, 30, 1, n => n + '% of sales'),
      h('h3', null, 'Growing'),
      range('Share of what you kept that goes into growing', 'grow', 0, 60, 5, n => n + '%'),
      marginR,
      h('h3', null, 'Cash and sales'),
      cushR,
      range('Next month\'s sales compared with this one', 'adj', -40, 40, 5, n => (n > 0 ? '+' : '') + n + '%'),
      h('label', { class: 'f' }, 'Sales to count ', daysSel),
      h('p', { class: 'small muted' }, 'Sliders only change this plan and its settings. Nothing is ordered, paid or sent.'));

    function draw() {
      const p = calc(); view.p = p;
      const pct = n => (p.budget > 0 ? Math.max(0, Math.min(100, (n / p.budget) * 100)) : 0);
      const df = debtFree(debts(), { holdback: p.holdback, paydown: p.paydown });
      const when = n => { if (n == null) return 'needs extra paydown'; if (!n) return 'now'; const d = new Date(today() + 'T12:00:00'); d.setMonth(d.getMonth() + n); return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); };
      view.df = df; view.when = when;
      put(money1, h('h2', null, 'This month\'s buying money: ' + whole(p.budget)),
        h('div', { class: 'grid g2' }, h('div', { class: 'stat' }, h('b', null, whole(Math.min(p.reserved, p.budget))), h('span', null, 'restock money')),
          h('div', { class: 'stat good' }, h('b', null, whole(p.free)), h('span', null, 'new-book money')),
          h('div', { class: 'stat' + (p.debtOut ? '' : ' warnc') }, h('b', null, whole(p.debtOut)), h('span', null, 'to debt this month')),
          h('div', { class: 'stat' + (df.total && df.months == null ? ' warnc' : '') }, h('b', null, df.total ? when(df.months) : 'No debt'), h('span', null, df.total ? 'debt gone (' + whole(df.total) + ' now)' : 'typed in Bills and accounts'))),
        h('div', { class: 'bbbar', role: 'img', 'aria-label': 'Restock ' + whole(p.reserved) + ', already listed ' + whole(p.planned) + ', free ' + whole(p.free) + ' of ' + whole(p.budget) },
          h('span', { class: 'bb-r', style: 'width:' + pct(p.reserved) + '%' }), h('span', { class: 'bb-p', style: 'width:' + pct(p.planned) + '%' }), h('span', { class: 'bb-f', style: 'width:' + pct(p.free) + '%' })),
        h('p', { class: 'small' }, 'Where it comes from: ' + whole(p.sales30) + ' in sales a month' + (set.adj ? ' (with your ' + (set.adj > 0 ? '+' : '') + set.adj + '%)' : '') + '. ',
          h('b', null, whole(p.cogs30)), ' is what the copies you sold cost. Of the ', h('b', null, whole(p.gross)), ' you kept after cost, ',
          h('b', null, whole(p.debtOut)), ' goes to debt first' + (p.holdback ? ' (' + whole(p.holdback) + ' taken from sales by the loan, ' + whole(p.paydown) + ' extra)' : '') + ', then ',
          h('b', null, whole(p.growUse)), ' (' + set.grow + '% of what\'s left) is for growing.' + (p.committed ? ' ' + whole(p.committed) + ' is already spent or promised on stock this month.' : '')),
        p.debtEats ? h('p', { class: 'small guard-line' }, '⚠ Paying debt this fast takes ' + whole(p.debtEats) + ' out of the restock money too: fewer of the books people come in for get put back. Slow the extra paydown, or accept a thinner shelf for a month.') : null,
        p.cashCapped ? h('p', { class: 'small guard-line' }, '⚠ Your cash forecast only has ' + whole(p.cashRoom) + ' above your cushion in the next 90 days, so growth money stops there (it would be ' + whole(p.grow) + ').') :
          p.cashRoom == null ? h('p', { class: 'small muted' }, 'Type today\'s bank balance on ', h('a', { href: '#/cashflow' }, 'Can I pay my bills?'), ' and this checks the growth money against your cash cushion too.') : null,
        p.short ? h('p', { class: 'small guard-line' }, '⚠ Putting back what sold needs ' + whole(p.short) + ' more than this month\'s money. Lines are kept in order (Keep in stock, Core first); the last ones say "Next month".') : null,
        p.est ? h('p', { class: 'small muted' }, p.est + ' sold item' + (p.est === 1 ? ' has' : 's have') + ' no cost in Shopify, so their cost is estimated from your margin rule. Receiving fills real costs in.') : null);
      drawDebt(p, df, when); drawRestock(p); drawBoxes(p); drawGlance(p); drawFree(p);
    }

    // ---------- debt and money already spent ----------
    function drawDebt(p, df, when) {
      const c = committedNow();
      const what = h('input', { type: 'text', maxlength: '60', placeholder: 'What (e.g. Manga order, Faire + PRH)', 'aria-label': 'What the order was' });
      const amt = h('input', { type: 'number', min: '0', step: '1', placeholder: '$', style: 'width:7em', 'aria-label': 'Order amount, dollars' });
      const pay = h('select', { 'aria-label': 'Paid now or on terms' }, h('option', { value: 'now' }, 'paid now'), h('option', { value: 'terms' }, 'on terms (Faire net 60, PRH)'));
      put(debtBox, h('h2', null, 'Debt and what\'s already spent'),
        df.total ? h('ul', { class: 'small' }, df.list.map(d => h('li', null, h('b', null, d.t), ' ' + whole(d.bal) + ': gone ' + when(d.months) + ' (' + d.how + ')'))) :
          h('p', { class: 'small' }, 'No balances yet. Type each card, Faire and loan balance on ', h('a', { href: '#/bills' }, 'Bills and accounts'), ' and the debt-free date shows here.'),
        h('p', { class: 'small muted' }, 'Faire invoices already show in the cash forecast on their due dates. Extra paydown here is on top of what\'s due.'),
        h('h3', null, 'Spent or promised on stock this month: ' + whole(c.total)),
        c.placed ? h('p', { class: 'small' }, whole(c.placed) + ' placed from the running order list this month.') : null,
        c.typed.length ? h('ul', { class: 'small' }, c.typed.map(x => h('li', null, x.t + ': ' + whole(+x.amt) + ' (' + (x.pay === 'now' ? 'paid now' : 'on terms') + ', ' + A.fmtDate(x.on) + ') ',
          h('button', { class: 'linkbtn small', type: 'button', onclick: () => { set.committed = set.committed.filter(y => y.id !== x.id); A.save(); draw(); } }, 'Remove')))) : null,
        h('div', { class: 'row' }, what, amt, pay, h('button', { class: 'btn ghost', type: 'button', onclick: () => {
          if (!(+amt.value > 0)) return toast('Type the amount');
          set.committed.push({ id: A.uid(), t: what.value.trim() || 'Stock order', amt: r2(+amt.value), pay: pay.value, on: today() }); A.save(); draw(); } }, 'Add an order')),
        h('p', { class: 'small muted' }, 'Add an order you placed outside the running order list (on Faire or PRH directly) so the month\'s money knows it\'s gone.'));
      // cash on hand by bill dates, with the extra paydown, money paid now and the new-book spend taken out today
      const spend = set.spend == null ? p.free : Math.min(+set.spend, p.free);
      const f = A.cashForecast ? A.cashForecast({ salesAdj: +set.adj, buy: r2(p.paydown + c.payNow + spend), buyOn: today() }) : null;
      const cush = +CF().cushion || 0;
      if (!f) { put(cashBox, h('h2', null, 'Cash on hand by bill dates'), h('p', { class: 'small' }, 'Type today\'s bank balance on ', h('a', { href: '#/cashflow' }, 'Can I pay my bills?'), ' and this shows your cash on each bill date as you move the sliders.')); return; }
      const t45 = A.addDays(today(), 45), bal = d => (f.days.find(x => x.d === d) || f.days[f.days.length - 1]).bal;
      const ev = f.events.filter(e => e.d <= t45).slice(0, 12);
      put(cashBox, h('h2', null, 'Cash on hand by bill dates'),
        h('p', { class: 'small' }, 'Lowest point in 30 days: ', h('b', null, whole(f.low30.bal)), ' on ' + A.fmtDate(f.low30.d) + (f.low30.bal < cush ? ': under your ' + whole(cush) + ' cushion.' : '.')),
        h('table', { class: 'tbl small' }, h('thead', null, h('tr', null, h('th', null, 'Date'), h('th', null, 'Bill'), h('th', null, 'Amount'), h('th', null, 'Cash after'))),
          h('tbody', null, ev.map(e => { const b = bal(e.d); return h('tr', { class: b < 0 ? 'short' : b < cush ? 'thin' : '' }, h('td', null, A.fmtDate(e.d)), h('td', null, e.t === 'The purchase you\'re thinking about' ? 'Today: extra debt paydown, orders paid now, new books' : e.t), h('td', null, whole(e.amt)),
            h('td', null, h('b', null, whole(b)), b < cush ? ' ⚠' : '')); }))),
        h('p', { class: 'small muted' }, 'Counts sales coming in, restocking at the forecast\'s share of sales, payroll, every bill with a due date, sales tax, and today: the extra debt paydown, orders paid now, and the new-book spend below.'));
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
      const keyOf = (ch, isbn) => (ch === 'faire' ? 'faire:' + faireShop(isbn) : ch);
      const restock = p.lines.filter(l => l.tier !== 'once' && l.state === 'ok' && l.inReserve && l.qty > 0);
      const items = openQ().map(x => ({ key: keyOf(x.ch, x.isbn), ch: x.ch, qty: +x.qty || 1, cost: x.cost })).concat(restock.map(l => ({ key: keyOf(chOf(l), l.isbn), ch: chOf(l), qty: l.qty, cost: l.cost })));
      const by = {};
      items.forEach(it => { const g = (by[it.key] = by[it.key] || { ch: it.key, base: it.ch, t: boxName(it.key, st), cost: 0, units: 0, open: !!LO().ui.chan(it.ch).open });
        g.units += +it.qty || 1; if (+it.cost > 0) g.cost = r2(g.cost + it.cost * (+it.qty || 1)); });
      view.boxAt = {}; Object.values(by).forEach(g => { view.boxAt[g.ch] = { cost: g.cost, units: g.units, base: g.base }; });
      const groups = Object.values(by).map(g => Object.assign(g, lineOf(g.ch, g.base, st))).sort((x, y) => y.cost - x.cost);
      const taken = new Set(p.lines.map(l => l.isbn || norm(l.title)));
      const cands = p.lines.filter(l => l.tier === 'once' && l.state === 'ok').map(l => ({ ch: keyOf(chOf(l), l.isbn), key: 'o:' + (l.isbn || norm(l.title)), isbn: l.isbn, title: l.title, cost: l.cost, qty: 1, why: 'Sold once, none left', base: chOf(l) }))
        .concat(extra.filter(l => !taken.has(l.isbn || norm(l.title))).map(l => ({ ch: keyOf(chOf(l), l.isbn), key: 'r:' + (l.isbn || norm(l.title)), isbn: l.isbn, title: l.title, cost: l.cost, qty: l.qty, why: l.why, base: chOf(l) })));
      const f = fillBoxes(groups, cands, p.free); view.top = f.spent;
      const filled = new Map(f.groups.map(g => [g.ch, g]));
      boxes.hidden = false;
      add(boxes, h('h2', null, '3. Fill each vendor\'s box'),
        h('p', { class: 'small muted' }, 'Restock you ticked, plus what\'s already on the running order list, by vendor (Faire by publisher shop). Under the minimum, a box can\'t be ordered; under the free-shipping line, it pays shipping. Top-ups come from the same shop and are paid from the new-book money.'));
      if (!groups.length) add(boxes, h('p', { class: 'small' }, 'Nothing waiting for any vendor yet.'));
      groups.forEach(g0 => {
        const g = filled.get(g0.ch) || Object.assign({ adds: [], added: 0, after: g0.cost, reachMin: !g0.min || g0.cost >= g0.min, reachShip: !g0.ship || g0.cost >= g0.ship }, g0);
        const num = (k, label) => { const i = h('input', { type: 'number', min: '0', step: '1', value: g0[k] ? String(g0[k]) : '', placeholder: 'none', style: 'width:6em', 'aria-label': g0.t + ' ' + label });
          i.addEventListener('change', () => { set.boxes = set.boxes || {}; const b = (set.boxes[g0.ch] = set.boxes[g0.ch] || {}); b[k] = +i.value || 0; A.save(); draw(); }); return h('label', { class: 'small' }, label + ' $', i); };
        add(boxes, h('div', { class: 'item' },
          h('div', { class: 'row' }, h('b', null, g.t), g.min ? h('span', { class: 'chip ' + (g.reachMin ? 'calm' : 'amber') }, g.reachMin ? 'Minimum reached' : 'Under the minimum') : null,
            g0.freeAlways ? h('span', { class: 'chip calm' }, 'Ships free') : g.ship ? h('span', { class: 'chip ' + (g.reachShip ? 'calm' : 'grey') }, g.reachShip ? 'Free shipping' : 'Pays shipping') : null),
          h('span', { class: 'small' }, 'In the box: ' + money(g0.cost) + (g.added ? ' · with top-ups ' + money(g.after) : '')),
          h('div', { class: 'row' }, num('min', 'Minimum'), g0.freeAlways ? null : num('ship', 'Free shipping at')),
          g0.note ? h('p', { class: 'small muted' }, g0.note) : null,
          factsOf(termsOf(g0.ch)),
          ...g.adds.map(a => { const t = h('input', { type: 'checkbox', checked: true, 'aria-label': 'Add ' + a.title + ' to ' + g.t }); boxTicks.push({ a, t });
            return h('label', { class: 'checkrow small' }, t, ' ' + (a.qty > 1 ? a.qty + ' × ' : '') + a.title + ' · ' + money(a.total) + ' · ' + a.why); }),
          !g.adds.length && (!g.reachMin || !g.reachShip) && (g.min || g.ship) ? h('p', { class: 'small muted' }, p.free > 0 ? 'Nothing else from this shop to suggest. Add a must-stock title by hand, or let it wait for next week\'s sales.' : 'No new-book money left to top it up this month.') : null));
      });
      if (boxTicks.length) add(boxes, h('p', { class: 'small' }, 'Top-ups: ' + money(f.spent) + ' of the new-book money.'), h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => {
        const pick = boxTicks.filter(b => b.t.checked); if (!pick.length) return toast('Tick at least one top-up');
        const q = U().Q();
        pick.forEach(({ a }) => q.push({ id: A.uid(), at: today(), isbn: a.isbn || '', title: a.title, qty: a.qty, ch: a.base, src: 'Top-up', status: 'Order', note: 'Buying budget, to reach the shop\'s minimum or free shipping: ' + a.why, cost: a.cost }));
        A.save(); toast(pick.length + ' top-up' + (pick.length === 1 ? '' : 's') + ' on the running order list'); A.route(); } }, 'Put ticked top-ups on the running order list')));
    }

    // ---------- vendors at a glance: how big an order each one needs, and can it go now ----------
    // Christian, Dec 17 2026: "how big an order do I need ... so we can see it as a read on our budget"
    let pick = null, pickAmt = '';
    function drawGlance(p) {
      glance.replaceChildren();
      if (!VT() || !U()) { glance.hidden = true; return; }
      glance.hidden = false;
      const free = r2(Math.max(0, p.free - (view.top || 0))), at = view.boxAt || {};
      const rowOf = v => {
        const box = at[v.id] || { cost: 0, units: 0 }, base = /^faire:/.test(v.id) ? 'faire' : v.id;
        const ln = lineOf(v.id, base), eff = Object.assign({}, v, { min: ln.min || v.min, ship: ln.ship || v.ship });
        return { v, box, eff, can: canGo(eff, box, free) };
      };
      const rows = VT().LIST.filter(v => v.id !== 'faire').map(rowOf);
      const CH = { go: ['calm', 'Can go now'], group: ['amber', 'Group it'], closed: ['grey', 'Not open'], unknown: ['grey', 'Check the minimum'] };
      const usd = n => (n % 1 ? money(n) : whole(n));
      const minLine = e => (e.minUnits ? e.minUnits + ' copies' : e.min > 0 ? usd(e.min) + (e.id === 'prh' ? ' at cost ($200 list)' : '') : e.min === 0 ? 'none' : 'not known yet');
      const shipLine = e => (e.freeAlways ? 'always free' : e.freeAtUnits ? 'free at ' + e.freeAtUnits + ' copies' : e.ship > 0 ? 'free at ' + usd(e.ship) : 'see cart');
      const row = r => { const [cls, t] = r.v.status === 'open' ? CH[r.box.cost || r.box.units ? r.can.state : 'go'] : STATUS[r.v.status] || STATUS.none;
        return h('div', { class: 'item' },
          h('div', { class: 'row' }, h('b', null, r.v.name), h('span', { class: 'chip ' + cls }, r.v.status === 'open' && !(r.box.cost || r.box.units) ? 'Open' : t)),
          h('span', { class: 'small' }, 'Minimum ' + minLine(r.eff) + ' · shipping ' + shipLine(r.eff) + (r.box.cost || r.box.units ? ' · in the box now ' + money(r.box.cost) + (r.eff.minUnits ? ' (' + r.box.units + ' copies)' : '') : '')),
          r.box.cost || r.box.units ? h('p', { class: 'small' }, r.can.text) : r.v.status !== 'open' ? h('p', { class: 'small muted' }, r.v.statusText) : null,
          factsOf(r.v)); };
      const open = rows.filter(r => r.v.status === 'open'), later = rows.filter(r => r.v.status !== 'open');
      const waiting = open.filter(r => r.box.cost > 0 && r.can.state === 'group');
      add(glance, h('h2', null, 'Your vendors: how big an order, and can it go?'),
        h('p', { class: 'small muted' }, 'Each vendor\'s minimum and free-shipping line next to what\'s already waiting for it on the running order list, read against this month\'s ' + whole(free) + ' of new-book money. Facts checked ' + fmtDay(VT().CHECKED) + ' from each vendor\'s published terms and your own orders; tap a vendor for the sources.'),
        waiting.length ? h('p', { class: 'small' }, '⏳ ' + waiting.map(r => r.v.name.replace(/^Faire: /, 'Faire ') + ' (' + money(r.can.toMin) + ' to go)').join(', ') + ' wait' + (waiting.length === 1 ? 's' : '') + ' for more before it can go.') : null);

      // will this order go? one vendor, one amount
      const sel = h('select', { 'aria-label': 'Vendor' }, h('option', { value: '' }, 'Pick a vendor'), rows.map(r => h('option', { value: r.v.id, selected: pick === r.v.id }, r.v.name + (r.v.status === 'open' ? '' : ' (not open)'))));
      const amt = h('input', { type: 'number', min: '0', step: '0.01', value: pickAmt, placeholder: '0.00', style: 'max-width:7rem', 'aria-label': 'This order at your cost, dollars' });
      const ans = h('p', { class: 'small', role: 'status' });
      const answer = () => {
        pick = sel.value; pickAmt = amt.value; ans.replaceChildren(); const r = rows.find(x => x.v.id === pick); if (!r) return;
        const n = Math.max(0, +amt.value || 0), unitV = !!r.eff.minUnits;
        const box = unitV ? { cost: r.box.cost, units: r.box.units + Math.round(n) } : { cost: r2(r.box.cost + n), units: r.box.units + 1 };
        const c = canGo(r.eff, box, free);
        ans.append(h('b', null, c.state === 'unknown' ? 'Check the minimum. ' : c.state === 'closed' ? 'Not open. ' : ''), c.state === 'closed' ? c.text : (r.box.cost && !unitV ? 'With the ' + money(r.box.cost) + ' already waiting, that makes ' + money(box.cost) + '. ' : '') + c.text,
          c.state === 'group' && r.v.under ? ' ' + r.v.under : '', c.state === 'closed' && r.v.stock ? ' Meanwhile: ' + r.v.stock : '');
      };
      sel.addEventListener('change', () => { amt.placeholder = (termsOf(sel.value) || {}).minUnits ? 'copies' : '0.00'; answer(); }); amt.addEventListener('input', answer);
      add(glance, h('div', { class: 'item' }, h('b', null, 'Will this order go?'),
        h('div', { class: 'row' }, sel, h('label', { class: 'small' }, 'At your cost $ (or copies) ', amt)), ans,
        h('p', { class: 'small muted' }, 'Example: one Re:Zero volume from Hachette direct is about $8 at cost. Hachette\'s free-freight line is $150, so it waits to group with other Yen and Hachette books.')));
      if (pick) answer();
      add(glance, h('h3', null, 'Open accounts'), open.map(row),
        h('details', null, h('summary', null, 'Not open yet (' + later.length + '): what each is waiting on'), later.map(row)));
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
      r.addEventListener('input', () => { spend = set.spend = +r.value; fill(); drawDebt(view.p, view.df, view.when); });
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
