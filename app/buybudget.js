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
    // fixp16 (p36): no Shopify: the sales typed on Today's sales, at the store's cost share (Can I pay my bills?'s).
    // input.typed = {net, pct}: no titles, so nothing to put back line by line; the money is still there.
    const ty = input.typed;
    let tyCost = 0;
    if (ty && +ty.net > 0) { tyCost = r2(+ty.net * Math.max(0, Math.min(100, +ty.pct || 0)) / 100); sales += +ty.net; cogsAll += tyCost; cogsNew += tyCost; }
    const lines = [];
    (input.sold || []).forEach(s => {
      const qty = Math.max(0, +s.qty || 0);
      if (!qty && !(s.idle && (targetFor(s.title) || {}).keep > 0)) return; // idle: on the keep list, no sale lately (restock.js)
      const net = +s.net || 0, min = isGame(s) ? m.game : m.book;
      const costKnown = +s.cost > 0, cost = costKnown ? +s.cost : r2((qty ? net / qty : +s.price || 0) * (1 - min));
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
    // debt first: the loan's automatic share of sales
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
    // typed sales: what sold at cost is kept for restocking, though no title list comes with it
    if (tyCost) reserved += Math.min(putBack, tyCost * k30 * adj);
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
  // fixp16 (p36 #2): "last year's sales by section" from any register's CSV (Square, Lightspeed, Shopify, a sheet).
  // Forgiving: comma, tab or semicolon; a header row anywhere in the first 10 lines; $ and commas in numbers; item rows
  // with a section column are added up by section; "Total" rows are left out. -> {rows:[{n, u, s}], skipped, cols} or null.
  function parseSections(text) {
    const raw = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    if (!raw.length) return null;
    const sep = [',', '\t', ';'].map(c => [c, raw.slice(0, 10).reduce((a, l) => a + l.split(c).length - 1, 0)]).sort((a, b) => b[1] - a[1])[0][0];
    const cells = l => { const out = []; let cur = '', q = false;
      for (let i = 0; i < l.length; i++) { const ch = l[i];
        if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
        else if (ch === '"') q = true; else if (ch === sep) { out.push(cur.trim()); cur = ''; } else cur += ch; }
      out.push(cur.trim()); return out; };
    const rows = raw.map(cells);
    const num = v => { const t = String(v == null ? '' : v).replace(/[$,\s]/g, '').replace(/^\((.*)\)$/, '-$1'); return /^-?\d+(\.\d+)?$/.test(t) ? +t : null; };
    const NAME = /^(section|sections|category|categories|department|dept|collection|genre|type|product type|group|reporting category)$/i;
    const UNITS = /^(units?( sold)?|qty|quantity( sold)?|items?( sold)?|count|sold|copies)$/i;
    const SALES = /^(net sales|sales|gross sales|total sales|revenue|amount|total|net|sales \$|net revenue|gross)$/i;
    const clean = t => String(t || '').toLowerCase().replace(/[^a-z$ ]+/g, ' ').replace(/\s+/g, ' ').trim();
    let hi = -1, ci = { n: -1, u: -1, s: -1 };
    for (let i = 0; i < Math.min(10, rows.length) && hi < 0; i++) {
      const hs = rows[i].map(clean), n = hs.findIndex(x => NAME.test(x)), sl = hs.findIndex(x => SALES.test(x));
      if (n >= 0 && sl >= 0) { hi = i; ci = { n, u: hs.findIndex(x => UNITS.test(x)), s: sl };
        const better = hs.findIndex(x => /^net sales$/.test(x)); if (better >= 0) ci.s = better; }
    }
    const body = hi >= 0 ? rows.slice(hi + 1) : rows;
    const by = {}; let skipped = 0;
    body.forEach(r => {
      let n, u, s2;
      // "$3,100" written without quotes splits in two: the last column takes what runs past the header
      if (hi >= 0) { const w = rows[hi].length, sv = ci.s === w - 1 && r.length > w ? r.slice(ci.s).join('') : r[ci.s];
        n = r[ci.n]; u = ci.u >= 0 ? num(r[ci.u]) : null; s2 = num(sv); }
      else { const nums = r.map(num), k = nums.map((x, i) => (x == null ? -1 : i)).filter(i => i >= 0);
        n = r.find((x, i) => num(x) == null && x); s2 = k.length ? nums[k[k.length - 1]] : null; u = k.length > 1 ? nums[k[0]] : null; }
      n = String(n || '').trim();
      if (!n || s2 == null || /^(grand )?totals?\b|^all\b/i.test(n)) { skipped++; return; }
      const x = (by[n.toLowerCase()] = by[n.toLowerCase()] || { n, u: 0, s: 0 });
      x.s = r2(x.s + s2); if (u != null) x.u += u;
    });
    const out = Object.values(by).filter(x => x.s !== 0 || x.u).sort((a, b) => b.s - a.s);
    return out.length ? { rows: out, skipped, cols: hi >= 0 } : null;
  }
  // best and worst by sales, with each one's share: {total, best:[], worst:[]} (worst never repeats a best one)
  function sectionRank(rows, n) {
    n = n || 3; const rs = (rows || []).slice().sort((a, b) => b.s - a.s), total = r2(rs.reduce((a, x) => a + x.s, 0));
    const share = x => (total > 0 ? Math.round((x.s / total) * 1000) / 10 : 0);
    const best = rs.slice(0, n).map(x => Object.assign({ share: share(x) }, x));
    const worst = rs.slice(Math.max(n, rs.length - n)).reverse().map(x => Object.assign({ share: share(x) }, x));
    return { total, best, worst };
  }
  const PURE = { plan, effects, fillBoxes, debtFree, isGame, isUsed, TIER, parseSections, sectionRank };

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
    // The year run: $7,410 of stock was in Expenses this month and this said "$0 spent". An order listed here and then
    // paid in Expenses is one purchase: the larger of the two counts, plus what is still on terms.
    const bought = stockBought(month() + '-01', A.addDays(today(), 1)).amt,
      here = placed + typed.filter(c => c.pay !== 'terms').reduce((a, c) => a + (+c.amt || 0), 0), terms = typed.filter(c => c.pay === 'terms').reduce((a, c) => a + (+c.amt || 0), 0);
    return { placed: r2(placed), typed, bought, total: r2(Math.max(here, bought) + terms), payNow: r2(typed.filter(c => c.pay === 'now').reduce((a, c) => a + (+c.amt || 0), 0)) };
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

  // fixp16 (p36 #1): Shopify isn't connected: the sales typed (or rung up here) on Today's sales for the same days, at
  // the restocking share Can I pay my bills? uses (55% for a bookstore until the owner types their own). {net, n, pct}
  function typedSales(days) {
    const D = A.daySales; if (!D || !D.typed) return { net: 0, n: 0, pct: 0 };
    const t = today(), list = D.typed(A.addDays(t, 1 - days), A.addDays(t, 1), site()), c = A.cashNumbers ? A.cashNumbers() : null;
    return { net: r2(list.reduce((a, x) => a + (+x.net || 0), 0)), n: new Set(list.map(x => x.d)).size, pct: c && +c.restockPct > 0 ? +c.restockPct : 0 };
  }
  async function shopLive() { if (!A.daySales || !A.daySales.shopOn) return true; try { return !!(await A.daySales.shopOn()); } catch (e) { return false; } }
  // stock bought, typed in Expenses (Inventory purchases), from `from` up to (not including) `to`: {amt, n}
  const STOCK_CATS = ['Inventory purchases', 'Food and ingredients'];
  function stockBought(from, to) {
    const ex = (S().exp || []).filter(x => x.site === site() && !x.notStore && !/\(sample\)/.test(x.note || '') && STOCK_CATS.includes(x.cat) && x.date >= from && x.date < to);
    return { amt: r2(ex.reduce((a, x) => a + (+x.amt || 0), 0)), n: ex.length };
  }
  // fixp16 (p36 #1, #5): the owner's or manager's saved "Spring buying budget: $X", kept in the cash forecast's area
  // (cashflow.<location>.spring: managers and the owner only, as the forecast is). {amt, at, by, on}
  const spring = () => { const c = ((S().cashflow || {})[site()]) || {}; return c.spring && +c.spring.amt > 0 ? c.spring : null; };
  // one big buy a season: July to December it is for the holidays (in October the button still said "spring")
  const buyName = () => (today().slice(5, 7) >= '07' ? 'holiday' : 'spring'), cap = t => t[0].toUpperCase() + t.slice(1);
  A.bigBuyName = buyName;
  function saveSpring(amt, on) { const c = CF(); c.spring = { amt: Math.round(+amt), at: today(), by: A.me(), on: on || '' }; A.save(); }
  // fixp16 (p36 #3): the running order list in dollars, per vendor: each line's cost, or list price x the vendor's
  // discount when the list price is known. Reads the list; changes nothing.
  function orderTotals() {
    if (!U() || !LO().queueGroups || !U().gather) return null;
    const st = U().set(); let viaList = 0;
    const items = U().gather().map(it => { if (+it.cost > 0) return it;
      const k = LO().costOf ? LO().costOf({ costTyped: null, ch: it.ch, list: it.list, checks: it.checks }, st) : {};
      if (+k.cost > 0) { viaList++; return Object.assign({}, it, { cost: k.cost }); } return it; });
    const groups = LO().queueGroups(items, st);
    return { groups, lines: items.length, viaList, total: r2(groups.reduce((a, g) => a + g.cost, 0)), unpriced: groups.reduce((a, g) => a + g.unpriced, 0) };
  }
  // the 60-day "how is it selling?" reminder: the owner's own to-do (Owner duties, owner-only area), on Today that day
  const canRemind = () => isOwner() && !!(W.SSDuties && W.SSDuties.addTodo) && A.viewOn('duties');
  function remindIn(days, t) {
    const due = A.addDays(today(), days);
    if (!confirm('Remind you on ' + A.fmtDate(due) + ': "' + t + '"? Only you see it. It shows on your Today that day.')) return;
    W.SSDuties.addTodo(t, due, 'From Buying budget'); toast('Reminder set for ' + A.fmtDate(due) + ' ✓ Only you see it.');
  }
  const SAT_T = 'Books that sat: what to do';

  // Faire is one site but every publisher is its own shop with its own minimum and free-shipping line
  const SHOP = { viz: 'ss', ss: 'ss', yen: 'hachette', hachette: 'hachette', harper: 'harper', scholastic: 'scholastic', macmillan: 'macmillan', sourcebooks: 'sourcebooks', prh: 'prh' };
  const SHOPNAME = { ss: 'Simon & Schuster shop (VIZ)', hachette: 'Hachette shop (Yen)', harper: 'HarperCollins shop', scholastic: 'Scholastic shop', macmillan: 'Macmillan shop', sourcebooks: 'Sourcebooks shop', prh: 'Penguin Random House shop', other: 'other shop' };
  const faireShop = isbn => { const r = LO() && LO().groupOf ? LO().groupOf(isbn || '') : null, g = r && typeof r === 'object' ? r.g : r; return SHOP[g] || 'other'; };
  const boxName = (key, st) => (/^faire:/.test(key) ? 'Faire: ' + SHOPNAME[key.slice(6)] : LO().ui.chan(key).t || key);
  // Known lines (checked Dec 11 2026). PRH: free freight to trade accounts; reorders under $200 at retail wait to combine
  // (penguinrandomhouse.biz/booksellers/shipment; 2025 Retail Terms of Sale). Faire: each brand sets its minimum; with
  // Insider, free shipping is none, $150-$250 or $300 per brand (faire.com Insider help). Scholastic's Faire shop: $150 minimum.
  const KNOWN = { prh: { min: 100, freeAlways: true, note: 'PRH ships free to trade accounts. A reorder under $200 at list price (about $100 at your cost) waits to combine with the next one.' },
    'faire:scholastic': { min: 150, note: 'Scholastic\'s Faire shop: $150 minimum.' } };
  const FAIRE_NOTE = 'Each Faire shop sets its own minimum. With Faire Insider, free shipping is either always on or starts at $150 to $300; the shop page shows it. Type both here once.';
  function lineOf(key, base, st) {
    const own = (B().boxes || {})[key] || {}, k = KNOWN[key] || {}, c = LO().ui.chan(base);
    return { min: own.min != null ? +own.min : k.min != null ? k.min : +c.min || 0, ship: own.ship != null ? +own.ship : k.ship != null ? k.ship : +c.ship || 0,
      freeAlways: !!k.freeAlways, note: k.note || (/^faire:/.test(key) && !own.min && !own.ship ? FAIRE_NOTE : '') };
  }
  // ---------- fixp16 (p36 #2): last year's sales by section, from any register's CSV ----------
  function sectionsView(v) {
    v.append(head('Stock · ' + A.site().name, 'Last year\'s sales by section', 'Your best and worst sections from your register\'s report, for spring buying. Works with any register.'));
    if (!isMgr()) { v.append(h('div', { class: 'card' }, 'A manager or the owner loads this.')); return; }
    v.append(h('p', { class: 'small' }, h('a', { href: '#/buybudget' }, '← Buying budget')));
    const c = CF(), sx = c.secs && (c.secs.rows || []).length ? c.secs : null;
    const li = x => h('li', null, h('b', null, x.n), ': ' + whole(x.s) + ' (' + x.share + '%)' + (x.u ? ', ' + x.u.toLocaleString() + ' sold' : ''));
    if (sx) { const k = sectionRank(sx.rows, 3);
      v.append(h('div', { class: 'card secsales' }, h('h2', null, (sx.y ? sx.y + ' ' : '') + 'by section: ' + whole(k.total)),
        h('p', { class: 'small muted' }, 'Loaded ' + A.fmtDate(sx.at) + (sx.by ? ' by ' + sx.by : '') + (sx.file ? ' from ' + sx.file : '') + '. Managers and the owner see this.'),
        h('h3', null, 'Best'), h('ul', { class: 'small' }, k.best.map(li)),
        k.worst.length ? [h('h3', null, 'Worst'), h('ul', { class: 'small' }, k.worst.map(li))] : null,
        h('details', null, h('summary', null, 'All ' + sx.rows.length + ' sections'),
          h('table', { class: 'tbl small' }, h('thead', null, h('tr', null, h('th', null, 'Section'), h('th', null, 'Sold'), h('th', null, 'Sales'))),
            h('tbody', null, sx.rows.map(x => h('tr', null, h('td', null, x.n), h('td', null, x.u ? x.u.toLocaleString() : ''), h('td', null, whole(x.s))))))),
        h('p', { class: 'small' }, 'For the worst ones: buy fewer this spring, test new titles with 1 or 2 copies, and see ', h('a', { href: '#/buybudget/sat' }, SAT_T.toLowerCase() + ' ›')),
        h('button', { class: 'linkbtn small', type: 'button', onclick: () => { if (!confirm('Remove the loaded sales by section?')) return; delete c.secs; A.save(); A.route(); } }, 'Remove it')));
    }
    const yr = h('input', { type: 'number', min: '2000', max: '2100', value: String((sx && sx.y) || +today().slice(0, 4) - 1), style: 'width:6em', 'aria-label': 'Year of the report' });
    const file = h('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv', 'aria-label': 'Sales by section file (CSV)' });
    const paste = h('textarea', { rows: '4', placeholder: 'Or paste it here, one section a line:\nSection, Units, Sales', 'aria-label': 'Paste sales by section' });
    const say = h('p', { class: 'small', role: 'status' });
    const load = (text, name) => { const r = parseSections(text);
      if (!r) { say.textContent = 'Couldn\'t find a section and a sales amount. Each row needs a section (or category) name and a sales number.'; return; }
      c.secs = { y: +yr.value || null, at: today(), by: A.me(), file: String(name || '').slice(0, 60), rows: r.rows.slice(0, 200).map(x => ({ n: String(x.n).slice(0, 60), u: x.u, s: x.s })) };
      paste.value = ''; A.save(); toast('Loaded ' + r.rows.length + ' section' + (r.rows.length === 1 ? '' : 's') + ' ✓'); A.route(); };
    file.addEventListener('change', async () => { const f = file.files && file.files[0]; if (f) load(await f.text(), f.name); });
    v.append(h('div', { class: 'card' }, h('h2', null, sx ? 'Load a new report' : 'Load last year\'s sales by section'),
      h('ol', { class: 'small' }, h('li', null, 'On your register, open the sales report by category (or department) for last year, Jan 1 to Dec 31.'),
        h('li', null, 'Download it as a CSV file (Export or Download).'), h('li', null, 'Choose the file here, or paste the rows.')),
      h('p', { class: 'small muted' }, 'Any register works: Square, Lightspeed, Clover, Shopify or a sheet you typed. It needs a section (or category) column and a sales column. Units are optional. Total rows are left out.'),
      h('label', { class: 'f' }, 'Year ', yr), h('label', { class: 'f' }, 'File ', file), paste,
      h('div', { class: 'row' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => load(paste.value, '') }, 'Load what I pasted')), say));
  }
  // ---------- fixp16 (p36 #2): a short lesson on books that didn't sell (trade practice, kept general) ----------
  function satView(v) {
    v.append(head('Stock · ' + A.site().name, SAT_T, 'Books that sat for months are money on a shelf. Get some of it back, then buy fewer like them.'));
    v.append(h('p', { class: 'small' }, h('a', { href: '#/buybudget' }, '← Buying budget'), ' · ', h('a', { href: '#/inventory' }, 'Inventory')));
    v.append(h('div', { class: 'card booksat' }, h('h2', null, 'In this order'),
      h('ol', null,
        h('li', null, h('b', null, 'Find them. '), 'Walk each section and pull books you have seen on the shelf since last season (6 months or more, no sale). With Shopify, Inventory lists them.'),
        h('li', null, h('b', null, 'Return what you can. '), 'Most publishers and wholesalers take back new books for credit, inside their return window. Check each vendor\'s terms for the window and whether you need a return number first. Credit back is usually better than a markdown.'),
        h('li', null, h('b', null, 'Mark down the rest. '), 'Start small, then cut more if it still sits. Put a sticker on it, and change the price on the register too.'),
        h('li', null, h('b', null, 'Use a sale table. '), 'A bargain cart or table near the door sells what the shelf didn\'t.'),
        h('li', null, h('b', null, 'Remainder it. '), 'Some dealers buy leftover stock in bulk for a small share of the price. Little money, but the shelf space comes back.'),
        h('li', null, h('b', null, 'Donate what\'s left. '), 'A library, school or shelter. Keep a receipt with the count and date, and ask your tax preparer how to record it.'),
        h('li', null, h('b', null, 'Buy fewer next time. '), 'For the sections that sat, order 1 or 2 copies to test, and reorder only what sells.')),
      h('p', { class: 'small muted' }, 'This is common trade practice, not research. Return rules differ by vendor: your terms sheet says what counts.'),
      h('p', { class: 'small' }, h('a', { href: '#/buybudget/sections' }, 'Your best and worst sections ›'))));
  }

  async function view(v) {
    // fixp16 (p36 #2): the two pages that go with buying, under this screen
    if (A.param && A.param() === 'sections') return sectionsView(v);
    if (A.param && A.param() === 'sat') return satView(v);
    v.append(head('Stock · ' + A.site().name, 'Buying budget', 'What sold comes back first. Then you see what is left to spend on new stock, and what that spending really does.'));
    if (!isMgr()) { v.append(h('div', { class: 'card' }, 'A manager or the owner plans the buying money.')); return; }
    v.append(h('p', { class: 'small bblinks' }, h('a', { href: '#/buybudget/sections' }, 'Last year\'s sales by section ›'), ' · ', h('a', { href: '#/buybudget/sat' }, SAT_T + ' ›')));
    // The owner's set amount for the month (moneymap.js) leads: it is a limit, the rest of this screen is a suggestion.
    const sm = A.stockMoney && A.stockMoney();
    if (sm && sm.set) v.append(h('p', { class: sm.left < 0 ? 'msg warn' : 'msg' }, h('b', null, sm.left < 0 ? whole(-sm.left) + ' over your stock money this month. ' : whole(sm.left) + ' of your stock money left this month. '),
      'The owner set ' + whole(sm.given) + '. ', h('a', { href: '#/moneymap' }, 'See it ›')));
    // fixp13 (p30): this screen's budget is a suggestion; what a manager may order without asking is the owner's box
    else if (sm && A.VIEWS.moneymap) v.append(h('p', { class: 'msg' }, S().tier === 'owner'
      ? ['Want your manager to order without calling you? ', h('a', { href: '#/moneymap' }, 'Set how much they may order each month ›')]
      : 'The owner hasn’t set how much you may order each month without asking. Ask before placing an order.'));
    const set = B();
    const out = h('div', null, h('p', { class: 'small muted' }, 'Adding up what sold…')); v.append(out);
    const [sd, live] = await Promise.all([soldRows(+set.days || 30), shopLive(), slowShare()]);
    // fixp16 (p36 #1): no Shopify: the typed sales, at the store's cost share, instead of $0
    const ty = live ? null : typedSales(+set.days || 30);
    const listed = openQ();
    const base = { sold: ty ? [] : sd.rows, days: +set.days || 30, targetFor, onOrder: guard, queued: queuedFor, margins: rules(), cashRoom: cashRoom(),
      typed: ty && ty.pct ? { net: ty.net, pct: ty.pct } : null };
    const debtMonthly = () => (set.debtEvery === 'week' ? Math.round(+set.debtPay * 52 / 12) : +set.debtPay);
    const knobs = () => ({ growPct: +set.grow, salesAdj: +set.adj, holdPct: +set.hold, debtPay: debtMonthly(), committed: committedNow().total, margins: rules() });
    const calc = () => { const p0 = plan(Object.assign({}, base, knobs(), { planned: 0 }));
      // money already on the running order list that isn't one of the restock lines (new volumes, test buys, special orders)
      // fixp17 (p36 #1): with a spring budget saved, the running order list counts against it only, not this month's money too
      const planned = spring() ? 0 : r2(listed.filter(x => !p0.lines.some(l => sameLine(x, l))).reduce((a, x) => a + (+x.cost > 0 ? +x.cost * (+x.qty || 1) : 0), 0));
      return plan(Object.assign({}, base, knobs(), { planned })); };
    out.replaceChildren();
    const cfLink = t => h('a', { href: '#/cashflow' }, t || 'Can I pay my bills?');
    if (ty && !(ty.net > 0)) out.append(h('div', { class: 'card warn why bbnosales' }, h('h2', null, 'No sales reach this screen yet'),
      h('p', null, 'Shopify isn\'t connected and no sales are typed for the last ' + (+set.days || 30) + ' days, so the buying money below is $0. Type each day\'s total from your register\'s end-of-day report on Today\'s sales, or connect Shopify.'),
      h('p', { class: 'small' }, h('a', { href: '#/sales' }, 'Today\'s sales'), ' · ', h('a', { href: '#/shopify' }, 'Connect Shopify'), ' · ', cfLink())));
    else if (ty) out.append(h('p', { class: 'msg bbtyped' }, h('b', null, 'From the sales you typed: '),
      whole(ty.net) + ' in the last ' + (+set.days || 30) + ' days (' + ty.n + ' day' + (ty.n === 1 ? '' : 's') + ' typed on Today\'s sales). Shopify isn\'t connected. ',
      ty.pct ? 'Stock costs you ' + ty.pct + '% of sales, the same share ' : 'Type what stock costs you per $1 of sales on ', cfLink(), ty.pct ? ' uses.' : ' and the money shows here.',
      ' No titles come in this way, so there is no list of books to put back.'));
    else if (sd.src === 'missing') out.append(h('div', { class: 'card warn why' }, h('h2', null, 'Sales aren\'t reaching this screen yet'),
      h('p', null, 'This screen reads what rang up in Shopify. It needs supabase/buybudget.sql (part of the one-paste database file) and Shopify connected.'),
      h('p', { class: 'small' }, h('a', { href: '#/shopify' }, 'Open Shopify'), ' · ', h('a', { href: '#/golive' }, 'Finish setup'))));
    if (sd.src === 'sample' && !ty) out.append(h('p', { class: 'small muted' }, 'Sample store: the sales are made up. Signed in, this reads every item rung up in Shopify.'));

    // ---------- 1. the money ----------
    const money1 = h('div', { class: 'card' }), springBox = h('div', { class: 'card bbspring' }), sliders = h('div', { class: 'card' });
    const rest = h('div'), boxes = h('div', { class: 'card' }), freeBox = h('div', { class: 'card' });
    const debtBox = h('div', { class: 'card' }), cashBox = h('div', { class: 'card' });
    out.append(money1, springBox, sliders, debtBox, cashBox, rest, boxes, freeBox);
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
      const when = n => { if (n == null) return 'needs extra paydown'; if (!n) return 'now'; const d = new Date(A.addMonths(today(), n) + 'T12:00:00'); return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); };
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
      drawSpring(p); drawDebt(p, df, when); drawRestock(p); drawBoxes(p); drawFree(p);
    }

    // ---------- fixp16 (p36 #1, #3, #5, #6): the spring buying budget and the order against it ----------
    function drawSpring(p) {
      const sp = spring(), ot = orderTotals();
      const amt = h('input', { type: 'number', min: '0', step: '100', value: sp ? String(sp.amt) : '', placeholder: 'e.g. 6000', style: 'width:8em', 'aria-label': cap(buyName()) + ' buying budget, dollars' });
      const saveB = h('button', { class: 'btn sm', type: 'button', onclick: () => {
        if (!(+amt.value > 0)) return toast('Type the amount first');
        saveSpring(+amt.value); toast(cap(buyName()) + ' buying budget saved: ' + whole(+amt.value) + ' ✓'); draw(); } }, sp ? 'Save the change' : 'Save as my ' + buyName() + ' budget');
      const left = sp && ot ? r2(sp.amt - ot.total) : null;
      put(springBox, h('h2', null, sp ? cap(buyName()) + ' buying budget: ' + whole(sp.amt) : cap(buyName()) + ' buying budget'),
        sp ? h('p', { class: 'small muted' }, 'Saved ' + A.fmtDate(sp.at) + (sp.by ? ' by ' + sp.by : '') + '. A one-time amount. The running order list counts against this budget, not against this month\'s money above.')
          : h('p', { class: 'small' }, 'For one big buy (spring, the holidays). Check the amount first: on ', h('a', { href: '#/cashflow', onclick: () => { A.cfBuyPre = +amt.value || null; } }, 'Can I pay my bills?'),
            ', type it as a one-time purchase and see your lowest cash point. Then save it here.'),
        ot && ot.lines ? [h('p', { class: 'bbspring-sum' }, h('b', null, 'On the running order list: ' + whole(ot.total) + (sp ? ' of ' + whole(sp.amt) : '')),
            left == null ? '' : left < 0 ? ' · ' + whole(-left) + ' over' : ' · ' + whole(left) + ' left',
            sp ? '' : h('span', { class: 'small muted' }, ' (counted in this month\'s new-book money above until you save a ' + buyName() + ' budget)')),
          h('ul', { class: 'small' }, ot.groups.map(g => h('li', null, g.t + ': ' + money(g.cost) + (g.unpriced ? ' (+ ' + g.unpriced + ' not priced yet)' : '') + (g.open ? '' : ' · waiting: ' + g.why)))),
          ot.unpriced ? h('p', { class: 'small guard-line' }, '⚠ ' + ot.unpriced + ' line' + (ot.unpriced === 1 ? ' has' : 's have') + ' no cost yet, so the real total is higher.') : null,
          ot.viaList ? h('p', { class: 'small muted' }, ot.viaList + ' priced from the list price and the vendor\'s discount.') : null]
          : h('p', { class: 'small muted' }, 'Nothing on the running order list yet.'),
        h('div', { class: 'row' }, h('label', { class: 'small' }, 'Amount $ ', amt), saveB,
          sp ? h('button', { class: 'linkbtn small', type: 'button', onclick: () => { const c = CF(), was = c.spring; delete c.spring; A.save(); draw();
            if (A.undoToast) A.undoToast(cap(buyName()) + ' budget cleared.', () => { CF().spring = was; A.save(); A.route(); }); } }, 'Clear it') : null),
        h('p', { class: 'small' }, h('a', { href: '#/tobuy' }, 'Open the running order list ›'), sp ? [' · ', h('a', { href: '#/cashflow', onclick: () => { A.cfBuyPre = sp.amt; } }, 'See it on Can I pay my bills? ›')] : null,
          canRemind() ? [' · ', h('button', { class: 'linkbtn small', type: 'button', onclick: () => remindIn(60, 'Check how the spring order is selling: mark down or return what sat') }, 'Remind me in 60 days')] : null));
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
        c.bought ? h('p', { class: 'small bbbought' }, whole(c.bought) + ' of stock is in ', h('a', { href: '#/expenses/m.' + month() }, 'Expenses'), ' this month.' + (c.placed || c.typed.length ? ' An order below that is also in Expenses counts once.' : '')) : null,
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
      if (!p.lines.length) { add(card, h('p', null, ty && ty.net > 0 ? 'Your sales come in as day totals, so there are no titles to list. ' + whole(p.reserved) + ' is kept to put back what sold: walk the shelves and reorder what is gone.'
        : sd.rows.length && !ty ? 'Everything that sold still has enough on the shelf. 🎉' : 'No sales in this window yet.')); return; }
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
      items.forEach(it => { const g = (by[it.key] = by[it.key] || { ch: it.key, base: it.ch, t: boxName(it.key, st), cost: 0, open: !!LO().ui.chan(it.ch).open });
        if (+it.cost > 0) g.cost = r2(g.cost + it.cost * (+it.qty || 1)); });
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

    // ---------- 4. what's left, and what spending it does ----------
    function drawFree(p) {
      // fixp17 (p36 #2): one cost share. With typed sales the store's own share (stock costs 55% of sales = 45% margin) is
      // used and named; otherwise the margin rule, named as the rule
      const own = ty && ty.pct > 0 && ty.pct < 100, m = own ? r2(1 - ty.pct / 100) : rules().book, top = view.top || 0, freeNow = r2(Math.max(0, p.free - top)), spendMax = Math.max(0, Math.round(freeNow));
      const cf = (S().cashflow || {})[site()] || {}, cushion = cf.cushion != null ? +cf.cushion : 1000;
      let spend = set.spend == null || set.spend > spendMax ? spendMax : Math.max(0, Math.round(+set.spend));
      const sOut = h('output', null, whole(spend)), fx = h('ul', { class: 'small' }), go = h('button', { class: 'btn', type: 'button' });
      const fill = () => {
        const e = effects(spend, { margin: m, avgCost: p.avgCost, slowShare: typeof slow === 'number' ? slow : null });
        const low = A.cashLowest && cf.bank != null ? A.cashLowest(spend, today()) : null;
        sOut.textContent = whole(spend); go.textContent = 'Spend ' + whole(spend) + ' in Reorder and reinvest';
        fx.replaceChildren(
          h('li', null, h('b', null, 'Break-even: '), (own ? 'at your store\'s ' + Math.round(m * 100) + '% margin (stock costs ' + ty.pct + '% of sales), ' : 'at your ' + Math.round(m * 100) + '% lowest-margin rule, ') + whole(spend) + ' of books sells for about ' + whole(e.retail) + '. Sell ' + e.breakEvenShare + '% of it' +
            (e.copies ? ' (about ' + e.breakEvenCopies + ' of ' + e.copies + ' copies)' : '') + ' and the money is back; every copy after that adds to the ' + whole(e.profitIfAll) + ' you keep if all of it sells.'),
          h('li', null, h('b', null, 'If it doesn\'t sell: '), whole(spend) + ' sits on the shelf as stock, not cash. Holding stock costs roughly 20% to 30% of its cost a year (space, damage, money tied up): about ' + whole(e.holdMonth) + ' a month.' +
            (e.atRisk != null ? ' Right now ' + Math.round((slow || 0) * 100) + '% of your stock at cost hasn\'t sold in 60 days; at that rate about ' + whole(e.atRisk) + ' of this buy would still be sitting there in two months.' : '')),
          h('li', null, h('b', null, 'Cash: '), low ? ('your lowest point in the next 90 days would be ' + whole(low.bal) + ' (' + A.fmtDate(low.d) + ')' + (low.bal < cushion ? ', under your ' + whole(cushion) + ' cushion. Spend less, or wait.' : ', still above your ' + whole(cushion) + ' cushion.') + (A.bankOld && A.bankOld() ? ' That starts from a bank balance typed ' + A.bankOld() + ' days ago: update it on Can I pay my bills? first.' : '')) :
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
  // The month's money rules as set on this screen, and the already-ordered checks, for the one-list Restock screen (restock.js)
  const money30 = () => { const b = B(); return { margins: rules(), cashRoom: cashRoom(), growPct: +b.grow, salesAdj: +b.adj, holdPct: +b.hold, committed: committedNow().total,
    debtPay: b.debtEvery === 'week' ? Math.round(+b.debtPay * 52 / 12) : +b.debtPay }; };
  W.SSBuyBudget = Object.assign({}, PURE, { soldRows, money30, targetFor, guard, queuedFor, typedSales, orderTotals, spring });
  // fixp16 (p36): for Can I pay my bills? (save the what-if as the spring budget), Purchase history and Ask
  A.springBudget = spring;
  A.saveSpring = saveSpring;
  A.stockBought = stockBought;
  A.sectionSales = () => { const c = ((S().cashflow || {})[site()]) || {}; return isMgr() && c.secs && (c.secs.rows || []).length ? Object.assign({ rank: sectionRank(c.secs.rows, 3) }, c.secs) : null; };
})();
