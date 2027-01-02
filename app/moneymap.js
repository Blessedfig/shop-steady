// Where your money is (#/moneymap): what the store has to work with, and where it moves each month.
// Christian, Dec 24 2026: "we need a section for ... a movable fund of what we're working with for capital ... show where
// money's moving from different accounts every month", then "a map of where that money is coming from Shopify, where it's
// coming in and out from different bank accounts for different reasons, for inventory or payment of staff", with less for
// the manager ("capital to order more inventory from") and cash from the till followed "all the way down".
//
// Three levels, each sees its own layer:
//   Owner    the whole map: money in, each account, money out by reason; what is free to use; cash not in the bank yet
//   Manager  the stock money the owner handed over this month and what is left of it, and cash waiting for the bank
//   Staff    not this screen: their own day is on My day (myday.js)
//
// Where the numbers come from, in this order for each month:
//   1. the file your bank lets you download (lib/bankfile.js): what really happened, sorted by plain rules, no AI
//   2. no bank file for that month: what the app already knows (sales, Expenses, card and loan payments, rental payouts)
//   plus the moves you type (moved to savings, paid yourself). A typed move that is also in a file counts once.
// RULES: no bank sign-in, password or full account number is ever asked for or kept. Nothing here moves money.
// Data: owner only, state.household.money[site] = {accts, moves, rules, cash} (area 'household', supabase/household.sql).
//   acct {id, t, use, bal, at, last4, tx:[{id, d, amt, t, c}], cov:{from, to}}   move {id, d, amt, from, to, note}
// The manager's stock money: cashflow[site].stockMoney = {amt, by, at} (manager and owner area).
(function () {
  const A = window.SSApp;
  const B = window.SSBankFile;
  if (!A || !B) return;
  const { h, head, toast, isoDay, addDays, uid, fmtDate } = A;
  const S = () => A.state();
  const today = () => isoDay(new Date());
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  const cents = n => Math.round((+n || 0) * 100);
  const usd = n => (n < -0.5 ? '-$' : '$') + Math.round(Math.abs(+n || 0)).toLocaleString();
  const apart = (a, b) => Math.abs(new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5;
  const total = list => r2(list.reduce((a, x) => a + (+x.amt || 0), 0));

  const USE = {
    spend: { t: 'Everyday store money', what: 'The checking account bills are paid from' },
    save: { t: 'Savings or cushion', what: 'Yours to use, kept apart' },
    tax: { t: 'Set aside for taxes', what: 'Sales tax and income tax: not yours to spend' },
    coming: { t: 'On its way', what: 'Card sales not paid out to the bank yet' },
    mine: { t: 'Personal account', what: 'Kept out of the store’s numbers' },
  };
  const IN = {
    sales: 'Sales',
    cash: 'Cash you deposited',
    rent: 'Rentals',
    loan: 'Borrowed money',
    mine: 'Your own money put in',
    refund: 'Refunds to you',
    ask: 'Not sorted yet',
  };
  const OUT = {
    stock: 'Inventory',
    payroll: 'Staff pay',
    bills: 'Bills and running costs',
    debt: 'Cards and loans',
    tax: 'Taxes',
    you: 'Paid to you',
    ask: 'Not sorted yet',
  };
  const EXPENSE = {
    'Inventory purchases': 'stock',
    Payroll: 'payroll',
    'Payroll taxes': 'payroll',
    'Contract labor': 'payroll',
    'Loan payment (principal)': 'debt',
    'Mortgage interest': 'debt',
    'Owner draw or personal': 'you',
  };
  const inName = k => (k === 'sales' && A.usesShopify && A.usesShopify() ? 'Shopify sales' : IN[k] || IN.ask);

  // ---------- the records ----------
  let example = null; // made-up numbers behind a labelled tap; never saved
  function M() {
    if (example) return example;
    const s = S();
    s.household = s.household || {};
    const all = (s.household.money = s.household.money || {});
    const m = (all[s.site] = all[s.site] || {});
    m.accts = m.accts || [];
    m.moves = m.moves || [];
    m.rules = m.rules || {};
    return m;
  }
  const save = () => {
    if (example) return;
    shareBank();
    A.save();
  };
  const cashDoc = () => {
    const s = S();
    s.cashflow = s.cashflow || {};
    return (s.cashflow[s.site] = s.cashflow[s.site] || {});
  };
  const acct = id => M().accts.find(a => a.id === id);
  const sumOf = use => r2(M().accts.reduce((a, x) => a + (x.use === use ? +x.bal || 0 : 0), 0));
  // One number for one fact: the forecast on "Can I pay my bills?" starts from the same everyday money as this screen.
  function shareBank() {
    const list = M().accts.filter(a => (a.use === 'spend' || a.use === 'coming') && a.bal != null);
    if (!list.some(a => a.use === 'spend')) return;
    const c = cashDoc(),
      at = list.map(a => a.at || '').sort()[0];
    if (c.bankAt && at < c.bankAt && !c.bankFromMap) return; // a newer number was typed on the forecast itself
    c.bank = r2(list.reduce((a, x) => a + +x.bal, 0));
    c.bankAt = at;
    c.bankFromMap = true;
  }

  // ---------- sorting one line of a bank file ----------
  const ruleKey = x =>
    (x.amt > 0 ? '+' : '-') +
    String(x.t)
      .toLowerCase()
      .replace(/[^a-z ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 28);
  const vendors = () => {
    const v = ((S().people || {}).vendors || {})[S().site];
    return (Array.isArray(v) ? v : []).map(x => String(x.n || x.name || x.t || '')).filter(Boolean);
  };
  const kindOf = (x, names) => {
    const key = ruleKey(x);
    return x.c || (key.length > 3 && M().rules[key]) || B.sort(x.t, x.amt, names);
  };

  // ---------- every movement, each counted once ----------
  // {d, amt, from, to, t, tx}: from and to are an account id, 'cash', 'in:<kind>' or 'out:<kind>'
  function movements() {
    const m = M(),
      names = vendors(),
      store = m.accts.filter(a => a.use !== 'mine'),
      tx = store.flatMap(a => (a.tx || []).map(x => ({ a: a.id, x, d: x.d, amt: x.amt, c: kindOf(x, names) }))),
      used = new Set(),
      out = [];
    const find = (id, amt, d) =>
      tx
        .filter(t => !used.has(t) && t.a === id && cents(t.amt) === cents(amt) && apart(t.d, d) <= 4)
        .sort((p, q) => apart(p.d, d) - apart(q.d, d))[0];
    m.moves.forEach(v => {
      const hits = [find(v.from, -v.amt, v.d), find(v.to, v.amt, v.d)].filter(Boolean);
      hits.forEach(t => used.add(t));
      out.push({ d: hits.length ? hits[0].d : v.d, amt: v.amt, from: v.from, to: v.to, t: v.note || '', move: v });
    });
    tx.filter(t => t.amt < 0).forEach(t => {
      if (used.has(t)) return;
      const pair = tx
        .filter(p => {
          if (used.has(p) || p.a === t.a || cents(p.amt) !== -cents(t.amt) || apart(p.d, t.d) > 4) return false;
          if (t.c === 'to:' + p.a || p.c === 'from:' + t.a) return true;
          return (t.c === 'ask' || p.c === 'ask') && (B.looksMoved(t.x.t) || B.looksMoved(p.x.t));
        })
        .sort((p, q) => apart(p.d, t.d) - apart(q.d, t.d))[0];
      used.add(t);
      if (pair) used.add(pair);
      const to = pair ? pair.a : t.c.startsWith('to:') ? t.c.slice(3) : 'out:' + t.c;
      out.push({ d: t.d, amt: -t.amt, from: t.a, to, t: t.x.t, tx: t.x });
    });
    tx.filter(t => t.amt > 0 && !used.has(t)).forEach(t =>
      out.push({
        d: t.d,
        amt: t.amt,
        from: t.c.startsWith('from:') ? t.c.slice(5) : 'in:' + t.c,
        to: t.a,
        t: t.x.t,
        tx: t.x,
      }),
    );
    const personal = new Set(m.accts.filter(a => a.use === 'mine').map(a => a.id));
    return out
      .filter(f => !(personal.has(f.from) && (personal.has(f.to) || f.to.startsWith('out:'))))
      .map(f =>
        Object.assign(f, {
          from: personal.has(f.from) ? 'in:mine' : f.from,
          to: personal.has(f.to) ? 'out:you' : f.to,
        }),
      );
  }

  // ---------- a month with no bank file: what the app already knows ----------
  const years = {}; // year -> months from Tax year (sales come from Shopify, so they load after the screen)
  function loadYear(y) {
    if (example || years[y] || !A.books || !A.books.compute || !A.books.isOwner()) return;
    years[y] = { months: [] };
    A.books
      .compute(+y)
      .then(c => {
        years[y] = { months: c.months || [], done: true };
        if (/^#\/moneymap/.test(location.hash) && !document.activeElement.closest('main form')) A.route();
      })
      .catch(() => {
        years[y] = { months: [], failed: true };
      });
  }
  function known(ym, main) {
    if (example) return [];
    const s = S(),
      out = [],
      book = ((years[ym.slice(0, 4)] || {}).months || []).find(x => x.k === ym);
    const add = (d, amt, from, to, t, lab) => amt > 0 && out.push({ d, amt: r2(amt), from, to, t, app: true, lab });
    // fixp1 (p03): "Shopify sales" only when the month's sales all came from Shopify (typed ones are just "Sales")
    const shopOnly = book && book.synced > 0 && !book.days && book.typed == null;
    if (book && book.sales)
      add(
        ym + '-01',
        book.sales,
        'in:sales',
        main,
        'Sales this month, before sales tax',
        shopOnly ? 'Shopify sales' : IN.sales,
      );
    const typed = M().moves.filter(v => v.d.startsWith(ym));
    const twice = (k, amt, d) =>
      typed.some(v => v.to === 'out:' + k && cents(v.amt) === cents(amt) && apart(v.d, d) <= 4);
    (s.exp || [])
      // fixp1 (p03 #13): owner draws only for the owner
      .filter(
        x => x.site === s.site && String(x.date).startsWith(ym) && (s.tier === 'owner' || EXPENSE[x.cat] !== 'you'),
      )
      .forEach(x => {
        const k = EXPENSE[x.cat] || 'bills';
        if (!twice(k, x.amt, x.date)) add(x.date, +x.amt, main, 'out:' + k, x.payee || x.cat);
      });
    let loans = 0;
    ((s.cashflow || {})[s.site] || { accounts: [] }).accounts?.forEach(a =>
      (a.history || [])
        .filter(
          p => !p.exp && ['card', 'loan'].includes(a.kind) && String(p.d).startsWith(ym) && !twice('debt', p.amt, p.d),
        )
        .forEach(p => {
          if (a.kind === 'loan') loans += +p.amt;
          add(p.d, +p.amt, main, 'out:debt', a.name);
        }),
    );
    // fixp1 (p03): staff pay from the time clock that no pay run in Expenses covers yet (Money and Tax year count it)
    if (book && book.pay > 0)
      add(
        ym + '-01',
        book.pay,
        main,
        'out:payroll',
        'Staff pay from the time clock (wages and employer taxes, not in Expenses yet)',
      );
    if (book && book.loanPaid && !loans)
      add(ym + '-01', book.loanPaid, main, 'out:debt', 'Loan payments (Loans and capital)');
    (((s.stays || {})[s.site] || {}).inc || [])
      .filter(x => String(x.paidOn).startsWith(ym))
      .forEach(x => add(x.paidOn, +x.payout, 'in:rent', main, x.guest || 'Rental payout'));
    return out;
  }

  const MAIN = 'store';
  // The month as the map draws it: money in by reason, accounts, money out by reason, and moves between accounts.
  function month(ym, all) {
    let list = (all || movements()).filter(f => f.d.startsWith(ym));
    const bank = list.some(f => f.tx);
    if (!bank) {
      const first = M().accts.find(a => a.use === 'spend');
      list = known(ym, first ? first.id : MAIN).concat(list);
    }
    const side = (key, other) => {
      const by = {};
      list
        .filter(f => f[key].startsWith(key === 'from' ? 'in:' : 'out:'))
        .forEach(f => {
          const k = f[key].split(':')[1],
            g = (by[k] = by[k] || { k, amt: 0, by: {}, list: [] });
          g.amt = r2(g.amt + f.amt);
          g.by[f[other]] = r2((g.by[f[other]] || 0) + f.amt);
          g.list.push(f);
          if (f.lab) g.label = f.lab;
        });
      return Object.values(by).sort((a, b) => (a.k === 'ask') - (b.k === 'ask') || b.amt - a.amt);
    };
    const inside = list.filter(f => !f.from.includes(':') && !f.to.includes(':'));
    // Cash carried to the bank is money in on a bank file (cash:… never was in the bank); in the app's own records the
    // sale already counted, so there it is only a move.
    const cashIn = bank ? inside.filter(f => f.from === 'cash') : [];
    const ins = side('from', 'to'),
      outs = side('to', 'from');
    if (cashIn.length) {
      const g = ins.find(x => x.k === 'cash') || { k: 'cash', amt: 0, by: {}, list: [] };
      if (!ins.includes(g)) ins.push(g);
      cashIn.forEach(f => {
        g.amt = r2(g.amt + f.amt);
        g.by[f.to] = r2((g.by[f.to] || 0) + f.amt);
        g.list.push(f);
      });
    }
    return {
      ym,
      bank,
      ins,
      outs,
      between: inside.filter(f => !cashIn.includes(f)),
      inn: total(ins),
      out: total(outs),
      waiting:
        !bank &&
        (years[ym.slice(0, 4)] || {}).done !== true &&
        !example &&
        !!(A.books && A.books.isOwner && A.books.isOwner()),
    };
  }
  const monthsWith = () => {
    const set = new Set([today().slice(0, 7)]);
    M().accts.forEach(a => (a.tx || []).forEach(x => set.add(x.d.slice(0, 7))));
    M().moves.forEach(v => set.add(v.d.slice(0, 7)));
    if (!example) for (let i = 1; i < 6; i++) set.add(monthBack(today().slice(0, 7), i));
    return [...set].sort().reverse().slice(0, 13);
  };
  const monthBack = (ym, n) => {
    const d = new Date(+ym.slice(0, 4), +ym.slice(5) - 1 - n, 1, 12);
    return isoDay(d).slice(0, 7);
  };
  const monthName = ym =>
    new Date(ym + '-15T12:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const nameOf = id =>
    id === MAIN ? 'Store money' : id === 'cash' ? 'Cash on hand' : (acct(id) || { t: 'An old account' }).t;

  // ---------- cash that isn't in the bank yet ----------
  // With drawer counts on, the Safe log knows the envelopes; without them, the owner types what is waiting.
  function cashOnHand() {
    if (example) return { waiting: example.cash.amt, last: example.cash.last, float: 100, counted: true };
    const t = A.drawerOn && A.drawerOn() && A.tillTrail ? A.tillTrail() : null,
      c = M().cash || {};
    if (t && (t.waiting > 0 || !c.amt)) return Object.assign({ counted: true }, t);
    return { waiting: +c.amt || 0, last: c.last || '', at: c.at, counted: false };
  }
  // What the register took in cash since a day: [total, complete]. Orders are read a page at a time (the owner may).
  async function registerCash(from) {
    // The year run: a store that types its sales each evening read "the register took $0.00 in cash" with $22,201 counted
    const D = A.daySales,
      days = D && D.typed ? D.typed(from, addDays(today(), 1), S().site).filter(x => +x.cash > 0) : [];
    if (days.length && !(A.usesShopify && A.usesShopify() && A.sb && (await D.shopOn().catch(() => false))))
      return total(days.map(x => ({ amt: +x.cash || 0 })));
    if (A.registerKind && A.registerKind() === 'none')
      return A.registerCash(from + 'T00:00:00', new Date().toISOString()).sales;
    if (A.demo || !A.sb || !A.usesShopify || !A.usesShopify()) return null;
    let sum = 0;
    for (let page = 0; page < 20; page++) {
      const r = await A.sb
        .from('shopify_orders')
        .select('order_id,at,payments')
        .gte('at', new Date(from + 'T00:00:00').toISOString())
        .eq('cancelled', false)
        .eq('source', 'pos')
        .order('order_id')
        .range(page * 1000, page * 1000 + 999);
      if (r.error || !r.data) return null;
      r.data.forEach(o => (o.payments || []).forEach(p => p.method === 'Cash' && (sum += +p.amount || 0)));
      if (r.data.length < 1000) return r2(sum);
    }
    return null;
  }

  // ---------- free to use: the smaller of two honest answers ----------
  function free() {
    const spend = sumOf('spend'),
      coming = sumOf('coming'),
      saved = sumOf('save'),
      taxes = sumOf('tax'),
      cash = cashOnHand().waiting,
      have = r2(spend + coming + saved + cash);
    if (example) return { have, spend, coming, saved, taxes, cash, ...example.free, now: example.free.calm };
    if (!M().accts.some(a => a.use === 'spend' && a.bal != null) || !A.cashForecast) return { have, taxes, now: null };
    const n = A.cashNumbers(),
      cushion = n.cushion,
      f = A.cashForecast({ bank: have });
    if (!f) return { have, taxes, now: null };
    // fixp1 (p03): every tax event (sales tax "Sales tax, Q4 2026", income tax "(rough)" too), by its own mark
    const isTax = e => !!e.tax,
      soon = f.events.filter(e => e.d < addDays(today(), 30)),
      dueTax = total(soon.filter(isTax)),
      due = total(soon.filter(e => !isTax(e))),
      taxGap = Math.max(0, dueTax - taxes);
    const still = r2(have - due - taxGap - cushion); // not one more sale this month
    const taxLater = total(f.events.filter(isTax)),
      sales = n.sales > 0 ? A.cashForecast({ bank: have + Math.min(taxes, taxLater) }).low90 : null,
      calm = sales ? r2(sales.bal - cushion) : null, // sales as usual, 90 days, restocking included
      seasonMos = f.seasonMos || [];
    return {
      have,
      spend,
      coming,
      saved,
      taxes,
      cash,
      cushion,
      due,
      dueTax,
      taxGap,
      still,
      soon,
      seasonMos,
      calm,
      low: sales,
      now: calm == null ? still : Math.min(calm, have),
      bills: ((S().cashflow || {})[S().site] || {}).bills?.length || 0,
      list: soon,
    };
  }

  // ---------- the map ----------
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, at, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (text != null) e.textContent = text;
    return e;
  };
  // Three columns: where it came from, the account it went through, why it left. Widths are dollars, one scale for all.
  function map(m) {
    const W = 360,
      GAP = 8,
      ROW = 32,
      TOP = 22;
    const fold = (list, name) => {
      const rows = list.map(x => ({ label: x.label || name(x.k), amt: x.amt, by: x.by }));
      if (rows.length <= 7) return rows;
      const rest = rows.slice(6),
        by = {};
      rest.forEach(x => Object.entries(x.by).forEach(([k, v]) => (by[k] = (by[k] || 0) + v)));
      return rows.slice(0, 6).concat([{ label: 'Everything else', amt: total(rest), by }]);
    };
    const L = fold(m.ins, inName),
      R = fold(m.outs, k => OUT[k] || OUT.ask);
    const ids = [...new Set(L.concat(R).flatMap(x => Object.keys(x.by)))];
    const mid = ids.map(id => {
      const through = side => side.reduce((a, x) => a + (x.by[id] || 0), 0);
      return { id, inn: through(L), out: through(R) };
    });
    const scale = 170 / Math.max(m.inn, m.out, 1),
      tall = v => Math.max(2, v * scale);
    const place = list => {
      let y = TOP;
      list.forEach(x => {
        x.h = tall(x.amt);
        x.y = y;
        x.at = y;
        y += Math.max(x.h, ROW) + GAP;
      });
      return y - GAP;
    };
    let y = TOP;
    mid.forEach(a => {
      a.h = tall(Math.max(a.inn, a.out));
      a.y = a.l = a.r = y + 14;
      y += Math.max(a.h, 12) + 14 + GAP;
    });
    const H = Math.max(place(L), place(R), y) + 6;
    const svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      class: 'mmap',
      role: 'img',
      'aria-label':
        monthName(m.ym) +
        ': ' +
        usd(m.inn) +
        ' came in (' +
        L.map(x => x.label + ' ' + usd(x.amt)).join(', ') +
        ') and ' +
        usd(m.out) +
        ' went out (' +
        R.map(x => x.label + ' ' + usd(x.amt)).join(', ') +
        '). The lists below have every line.',
    });
    const X = { l: 0, m: 176, r: 352 },
      band = (x0, y0, x1, y1, v, cls, t) => {
        const c = (x0 + x1) / 2,
          p = svgEl('path', {
            d: `M${x0} ${y0}C${c} ${y0} ${c} ${y1} ${x1} ${y1}V${y1 + v}C${c} ${y1 + v} ${c} ${y0 + v} ${x0} ${y0 + v}Z`,
            class: 'mband ' + cls,
          });
        p.append(svgEl('title', {}, t));
        svg.append(p);
      };
    [
      ['Came in', X.l, 'start'],
      ['Your accounts', W / 2, 'middle'],
      ['Went out', W, 'end'],
    ].forEach(([t, x, a]) => svg.append(svgEl('text', { x, y: 11, 'text-anchor': a, class: 'mcol' }, t)));
    mid.forEach(a => {
      L.filter(x => x.by[a.id]).forEach(x => {
        const v = x.by[a.id] * scale;
        band(X.l + 8, x.at, X.m, a.l, v, 'in', x.label + ' to ' + nameOf(a.id) + ': ' + usd(x.by[a.id]));
        x.at += v;
        a.l += v;
      });
      R.filter(x => x.by[a.id]).forEach(x => {
        const v = x.by[a.id] * scale;
        band(X.m + 8, a.r, X.r, x.at, v, 'out', nameOf(a.id) + ' to ' + x.label + ': ' + usd(x.by[a.id]));
        x.at += v;
        a.r += v;
      });
    });
    const node = (x, n, cls) =>
      svg.append(svgEl('rect', { x, y: n.y, width: 8, height: n.h, rx: 2, class: 'mnode ' + cls }));
    const label = (x, n, anchor) =>
      svg.append(
        svgEl('text', { x, y: n.y + 11, 'text-anchor': anchor, class: 'mname' }, n.label),
        svgEl('text', { x, y: n.y + 25, 'text-anchor': anchor, class: 'mamt' }, usd(n.amt)),
      );
    L.forEach(x => (node(X.l, x, 'in'), label(X.l + 13, x, 'start')));
    R.forEach(x => (node(X.r, x, 'out'), label(X.r - 5, x, 'end')));
    mid.forEach(a => {
      node(X.m, a, 'own');
      const t = nameOf(a.id);
      svg.append(
        svgEl(
          'text',
          { x: W / 2, y: a.y - 4, 'text-anchor': 'middle', class: 'mname' },
          t.length > 20 ? t.slice(0, 19) + '…' : t,
        ),
      );
    });
    return svg;
  }

  // One reason, opened: every line in it. A line from a bank file can be sorted again, and the app remembers.
  function reason(g, name, all, isIn) {
    const choices = x => {
      const own = M().accts.filter(a => a.use !== 'mine' && !(a.tx || []).includes(x));
      return Object.entries(isIn ? IN : OUT)
        .map(([k, t]) => [k, k === 'sales' ? inName(k) : t])
        .concat(own.map(a => [(isIn ? 'from:' : 'to:') + a.id, (isIn ? 'Moved from ' : 'Moved to ') + a.t]));
    };
    const row = f => {
      let sel = null;
      if (f.tx) {
        const cur = kindOf(f.tx, vendors());
        sel = h(
          'select',
          { 'aria-label': 'What was this? ' + (f.t || 'No description') + ' ' + usd(f.amt) },
          choices(f.tx).map(([k, t]) => h('option', { value: k, selected: k === cur }, t)),
        );
        sel.addEventListener('change', () => sortLine(f.tx, sel.value));
      }
      return h(
        'li',
        null,
        h('span', null, h('span', { class: 'small muted' }, fmtDate(f.d) + ' '), f.t || 'No description'),
        h('b', null, A.money(f.amt)),
        sel,
      );
    };
    const list = g.list.slice().sort((a, b) => (a.d < b.d ? 1 : -1));
    const box = h('ul', { class: 'mlines' });
    let shown = 0;
    const more = h('button', { class: 'linkbtn small', type: 'button' }, 'Show more');
    const fill = () => {
      list.slice(shown, shown + 25).forEach(f => box.append(row(f)));
      shown += 25;
      more.hidden = shown >= list.length;
    };
    more.addEventListener('click', fill);
    fill();
    const key = m0 + (isIn ? 'in' : 'out') + g.k;
    const d = h(
      'details',
      { class: 'mreason', open: opened.has(key) },
      h(
        'summary',
        null,
        h('span', { class: 'mdot ' + (isIn ? 'mi' : 'mo'), 'aria-hidden': 'true' }),
        h('span', { class: 'mwhat' }, name),
        h('span', { class: 'small muted' }, all ? Math.round((g.amt / all) * 100) + '%' : ''),
        h('b', null, usd(g.amt)),
      ),
      box,
      more,
    );
    d.addEventListener('toggle', () => (d.open ? opened.add(key) : opened.delete(key)));
    return d;
  }
  const opened = new Set();
  let m0 = ''; // the month on screen
  function sortLine(x, c) {
    const m = M(),
      key = ruleKey(x),
      was = { c: x.c, rule: m.rules[key] };
    x.c = c;
    let same = 0;
    if (key.length > 3) {
      same = m.accts.flatMap(a => a.tx || []).filter(y => y !== x && !y.c && ruleKey(y) === key).length;
      m.rules[key] = c;
    }
    save();
    A.route();
    A.undoToast(
      same ? 'Sorted, and ' + same + ' other line' + (same > 1 ? 's' : '') + ' with the same wording.' : 'Sorted.',
      () => {
        if (was.c) x.c = was.c;
        else delete x.c;
        if (was.rule) m.rules[key] = was.rule;
        else delete m.rules[key];
        save();
        A.route();
      },
    );
  }

  function mapCard(m) {
    const pick = h(
      'select',
      { 'aria-label': 'Month' },
      monthsWith().map(k => h('option', { value: k, selected: k === m.ym }, monthName(k))),
    );
    pick.addEventListener('change', () => {
      m0 = pick.value;
      A.route();
    });
    const left = r2(m.inn - m.out),
      cov = M()
        .accts.filter(a => a.cov && a.use !== 'mine')
        .map(a => a.t + ' ' + fmtDate(a.cov.from) + ' to ' + fmtDate(a.cov.to));
    const card = h(
      'div',
      { class: 'card mmapcard' },
      h('div', { class: 'row mmaptop' }, h('h2', null, 'Where the money moved'), pick),
    );
    if (!m.ins.length && !m.outs.length) {
      card.append(
        h(
          'p',
          null,
          m.waiting
            ? 'Getting this month’s sales…'
            : 'Nothing on file for this month yet. Load your bank’s file below, or log Expenses, and the map draws itself.',
        ),
      );
      return card;
    }
    A.add(
      card,
      h(
        'p',
        { class: 'cfbig' },
        usd(m.inn) + ' in, ' + usd(m.out) + ' out. ',
        left >= 0 ? usd(left) + ' more came in than went out.' : usd(-left) + ' more went out than came in.',
      ),
      map(m),
      h(
        'p',
        { class: 'small muted' },
        m.bank
          ? 'From your bank files' +
              (cov.length ? ' (' + cov.join('; ') + ')' : '') +
              '. Card sales arrive after fees, with the sales tax you collected still in them.'
          : 'From the app’s own records: sales before sales tax, Expenses, card and loan payments, and moves you typed. Load your bank’s file to see what really went through each account.' +
              (m.waiting ? ' Sales are still loading.' : ''),
      ),
    );
    const ask = m.ins.concat(m.outs).filter(g => g.k === 'ask');
    if (ask.length)
      card.append(
        h(
          'p',
          { class: 'msg warn' },
          h('b', null, usd(total(ask)) + ' is not sorted yet. '),
          'Open "Not sorted yet" and pick what each line was. The app remembers the wording for next time.',
        ),
      );
    const block = (t, list, sum, isIn) =>
      h(
        'section',
        null,
        h('h3', null, t),
        list.length
          ? list.map(g => reason(g, isIn ? g.label || inName(g.k) : OUT[g.k] || OUT.ask, sum, isIn))
          : h('p', { class: 'small muted' }, 'Nothing on file.'),
      );
    card.append(
      h('div', { class: 'grid g2' }, block('Came in', m.ins, m.inn, true), block('Went out', m.outs, m.out, false)),
    );
    if (m.between.length)
      card.append(
        h('h3', null, 'Moved between your own accounts'),
        h('p', { class: 'small muted' }, 'Not money earned or spent, so it is left out of the totals above.'),
        h(
          'ul',
          { class: 'mlines' },
          m.between.map(f =>
            h(
              'li',
              null,
              h(
                'span',
                null,
                h('span', { class: 'small muted' }, fmtDate(f.d) + ' '),
                nameOf(f.from) + ' to ' + nameOf(f.to),
              ),
              h('b', null, A.money(f.amt)),
            ),
          ),
        ),
      );
    return card;
  }

  // fixp1 (p03): what is behind "Bills and pay due in 30 days" (and the taxes), each with its day
  function dueList(soon, tax, held) {
    const l = (soon || []).filter(e => !!e.tax === tax);
    if (!l.length) return null;
    const md = d => (d === today() ? 'today' : A.fmtDate(d).replace(/, \d{4}$/, ''));
    return h(
      'li',
      { class: 'cfdue' + (tax ? ' cftax' : '') },
      h(
        'ul',
        { class: 'small' },
        l.map(e =>
          h('li', null, md(e.d) + ' · ' + (e.pay ? 'Staff pay (with employer taxes)' : e.t) + ': ' + usd(e.amt)),
        ),
        tax && held > 0
          ? h('li', { class: 'muted' }, usd(held) + ' already set aside in a tax account comes off.')
          : null,
      ),
    );
  }
  // ---------- the other cards ----------
  function freeCard() {
    const f = free();
    const line = (t, n, sign) => h('li', null, h('span', null, t), h('b', null, (sign || '') + usd(n)));
    if (f.now == null)
      return h(
        'div',
        { class: 'card' },
        h('h2', null, 'Free to use'),
        h(
          'p',
          null,
          'Add your everyday store account below, with today’s balance. This then shows how much you could move or spend and still pay what is coming.',
        ),
      );
    const tight = f.now < 0;
    return h(
      'div',
      { class: 'card cfhead ' + (tight ? 'short' : f.bills || example ? 'ok' : 'thin') },
      h('h2', null, 'Free to use'),
      h('p', { class: 'mbig' }, tight ? 'Nothing right now' : usd(f.now)),
      h(
        'p',
        null,
        tight
          ? 'You are ' +
              usd(-f.now) +
              ' under the ' +
              usd(f.cushion) +
              ' cushion once what is coming is paid. Hold new stock and draws until sales catch up.'
          : f.calm == null
            ? 'What you could move or spend today and still pay the next 30 days, even with no sales.'
            : 'What you could move or spend today and stay above your ' +
              usd(f.cushion) +
              ' cushion for 90 days, if sales ' +
              (f.seasonMos && f.seasonMos.length
                ? 'match last year\u2019s ' + f.seasonMos.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.'
                : 'stay as usual.'),
      ),
      !f.bills && !example
        ? h(
            'p',
            { class: 'msg warn' },
            'No bills are written down yet, so this is too high. ',
            h('a', { href: '#/bills' }, 'Add your bills, cards and loans'),
          )
        : null,
      f.calm != null
        ? h(
            'p',
            null,
            h('b', null, 'If sales stopped today: '),
            f.still >= 0
              ? usd(f.still) + ' would still be free after the next 30 days of bills.'
              : 'you would be ' + usd(-f.still) + ' under your cushion after the next 30 days of bills.',
          )
        : null,
      h(
        'details',
        null,
        h('summary', null, 'How this is worked out'),
        h(
          'ul',
          { class: 'cfevents' },
          line('Everyday accounts', f.spend),
          f.coming ? line('Card sales on the way', f.coming) : null,
          f.saved ? line('Savings', f.saved) : null,
          f.cash ? line('Cash not in the bank yet', f.cash) : null,
          line('Bills and pay due in 30 days', f.due, '-'),
          dueList(f.soon, false),
          f.taxGap || f.dueTax ? line('Taxes due in 30 days not set aside', f.taxGap, '-') : null,
          f.dueTax ? dueList(f.soon, true, f.taxes) : null,
          line('Your cushion', f.cushion, '-'),
          h('li', null, h('b', null, 'Left if sales stopped'), h('b', null, usd(f.still))),
        ),
        h(
          'p',
          { class: 'small muted' },
          'The big number runs the 90-day forecast on ',
          h('a', { href: '#/cashflow' }, 'Can I pay my bills?'),
          ' from this money: usual sales in, restocking, pay, bills and taxes out. ',
          f.taxes
            ? usd(f.taxes) + ' set aside for taxes is never counted as free.'
            : 'No tax money is set aside in an account of its own yet.',
        ),
      ),
    );
  }

  let cashAsk = null; // the register's cash since the last deposit, loaded once per day asked
  function cashCard() {
    const c = cashOnHand(),
      banks = M().accts.filter(a => a.use === 'spend'),
      since = c.last ? A.dayOf(c.last) : c.first ? A.dayOf(c.first) : '';
    const amt = h('input', {
        type: 'number',
        name: 'amt',
        min: '0.01',
        step: '0.01',
        inputmode: 'decimal',
        required: true,
        value: c.waiting > 0 ? String(c.waiting) : '',
      }),
      from = h('input', { type: 'date', name: 'since', max: today(), value: since || addDays(today(), -7) }),
      note = h('input', { type: 'text', name: 'note', maxlength: '160', placeholder: 'e.g. $200 was change money' }),
      say = h('p', { class: 'small', 'aria-live': 'polite' });
    const compare = async () => {
      const day = from.value;
      if (!day) return;
      if (!cashAsk || cashAsk.day !== day)
        cashAsk = { day, got: example ? Promise.resolve(example.cash.rung) : registerCash(day).catch(() => null) };
      const got = await cashAsk.got,
        a = +amt.value || 0;
      if (from.value !== day) return;
      if (got == null) {
        say.textContent =
          'The register’s cash for those days isn’t available here, so check the amount against its own report.';
        return;
      }
      const d = r2(a - got);
      say.className = Math.abs(d) > Math.max(5, got * 0.02) ? 'small msg warn' : 'small';
      say.textContent =
        'The register took ' +
        A.money(got) +
        ' in cash since ' +
        fmtDate(day) +
        '. ' +
        (!a
          ? ''
          : Math.abs(d) < 0.01
            ? 'It matches.'
            : d > 0
              ? 'You have ' +
                A.money(d) +
                ' more. That can be sales not rung up, change money, or your own cash: write which, because the IRS can ask about deposits that aren’t sales.'
              : 'You have ' +
                A.money(-d) +
                ' less. Paid-outs, cash kept for change or a missing envelope can explain it: write which.');
    };
    [amt, from].forEach(i => i.addEventListener('change', compare));
    const f = h(
      'form',
      { class: 'grid cfadd' },
      h('label', { class: 'f' }, 'Cash going to the bank ($)', amt),
      h('label', { class: 'f' }, 'Taken in since', from),
      banks.length > 1
        ? h(
            'label',
            { class: 'f' },
            'Into',
            h(
              'select',
              { name: 'to' },
              banks.map(a => h('option', { value: a.id }, a.t)),
            ),
          )
        : null,
      h('label', { class: 'f' }, 'Note', note),
      h('button', { class: 'btn', type: 'submit', disabled: !banks.length }, 'I deposited it'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      if (example) return toast('This is the example. Nothing is saved.');
      const d = new FormData(f),
        x = r2(d.get('amt')),
        text = String(d.get('note') || '').trim();
      addMove({ d: today(), amt: x, from: 'cash', to: d.get('to') || banks[0].id, note: text });
      if (c.counted) A.tillDeposit(x, text);
      M().cash = { amt: 0, at: today(), last: today() };
      cashAsk = null;
      save();
      toast('Logged: ' + A.money(x) + ' to the bank.');
      A.route();
    });
    const box = h(
      'div',
      { class: 'card', id: 'mm-cash' },
      h('h2', null, 'Cash not in the bank yet: ' + usd(c.waiting)),
      !c.last && c.first && c.waiting > 0 && Date.now() - new Date(c.first) > 21 * 864e5
        ? h(
            'p',
            { class: 'msg small warn nodeposit' },
            'No trip to the bank is written down, so this adds every envelope since ' +
              fmtDate(A.dayOf(c.first)) +
              '. Already took some? Type what you deposited below and it comes off.',
          )
        : null,
      h(
        'p',
        null,
        c.counted
          ? 'From the drawer closes and the Safe log. ' +
              (c.float ? usd(c.float) + ' stays in the drawer for change and is not counted here. ' : '')
          : 'No drawer counts are kept at this store, so type what is waiting. ',
        c.last ? 'Last deposit: ' + fmtDate(since) + '. ' : '',
        c.counted ? h('a', { href: '#/safe' }, 'Envelopes in the Safe log ›') : null,
      ),
      c.counted
        ? null
        : (() => {
            const i = h('input', {
              type: 'number',
              min: '0',
              step: '0.01',
              value: c.waiting || '',
              'aria-label': 'Cash waiting to go to the bank',
            });
            i.addEventListener('change', () => {
              M().cash = Object.assign({}, M().cash, { amt: r2(i.value), at: today() });
              save();
              A.route();
            });
            return h('label', { class: 'f' }, 'Cash waiting now ($)', i);
          })(),
      h('details', { open: c.waiting > 0 }, h('summary', null, 'Taking it to the bank'), f, say),
      !banks.length ? h('p', { class: 'small muted' }, 'Add your everyday store account below first.') : null,
    );
    if (c.waiting > 0) compare();
    return box;
  }

  // From a file, the balance already has that whole day in it; typed today, a move made later today still counts.
  function setBalance(a, bal, at, fromFile) {
    a.bal = r2(bal);
    a.whole = !!fromFile;
    a.at = at || today();
    a.rev = (a.rev || 0) + 1;
  }
  // A typed move shifts the balances it is newer than. Undo puts them back, unless a newer balance was set since.
  function addMove(v) {
    const m = M(),
      rec = Object.assign({ id: uid(), adj: {} }, v);
    [
      [v.from, -v.amt],
      [v.to, v.amt],
    ].forEach(([id, n]) => {
      const a = acct(id);
      if (!a || a.bal == null || v.d < (a.at || '') || (a.whole && v.d === a.at)) return;
      a.bal = r2(a.bal + n);
      rec.adj[id] = a.rev || 0;
    });
    m.moves.push(rec);
    return rec;
  }
  function dropMove(rec) {
    const m = M();
    m.moves = m.moves.filter(x => x !== rec);
    [
      [rec.from, rec.amt],
      [rec.to, -rec.amt],
    ].forEach(([id, n]) => {
      const a = acct(id);
      if (a && rec.adj && rec.adj[id] === (a.rev || 0)) a.bal = r2(a.bal + n);
    });
  }

  // The same bank line is never added twice, whichever kind of file it came in: per day and amount, keep the larger count.
  function takeFile(a, got) {
    const key = x => x.d + '|' + cents(x.amt),
      have = {},
      seen = {};
    a.tx = a.tx || [];
    a.tx.forEach(x => (have[key(x)] = (have[key(x)] || 0) + 1));
    let added = 0;
    got.rows.forEach(x => {
      const k = key(x);
      seen[k] = (seen[k] || 0) + 1;
      if (seen[k] <= (have[k] || 0)) return;
      a.tx.push({ id: uid(), d: x.d, amt: x.amt, t: x.t });
      added++;
    });
    // Thirteen months are kept: enough to compare with last year, small enough to sync to every device you use.
    const oldest = monthBack(today().slice(0, 7), 12) + '-01';
    a.tx = a.tx.filter(x => x.d >= oldest).sort((p, q) => (p.d < q.d ? -1 : 1));
    const from = got.from < oldest ? oldest : got.from;
    a.cov = {
      from: a.cov && a.cov.from < from ? a.cov.from : from,
      to: a.cov && a.cov.to > got.to ? a.cov.to : got.to,
    };
    if (a.cov.from < oldest) a.cov.from = oldest;
    if (got.last4) a.last4 = got.last4;
    if (got.balance != null && (!a.at || got.balanceAt >= a.at)) setBalance(a, got.balance, got.balanceAt, true);
    return added;
  }
  async function loadFile(a, input) {
    const file = input.files && input.files[0];
    if (!file) return;
    input.value = '';
    if (example) return toast('This is the example. Nothing is saved.');
    if (file.size > 5e6) return toast('That file is too big for a bank download. Pick a shorter time, like 3 months.');
    const got = B.read(await file.text());
    if (got.error) return toast(got.error);
    if (got.last4 && a.last4 && got.last4 !== a.last4)
      return toast(
        'This file is for the account ending ' +
          got.last4 +
          ', not ' +
          a.t +
          ' (ending ' +
          a.last4 +
          '). Nothing was added.',
      );
    const added = takeFile(a, got);
    m0 = got.to.slice(0, 7);
    save();
    toast(
      (added ? added + ' line' + (added === 1 ? '' : 's') + ' added' : 'Nothing new: those lines were already here') +
        ', ' +
        fmtDate(got.from) +
        ' to ' +
        fmtDate(got.to) +
        '.' +
        (got.skipped ? ' ' + got.skipped + ' without an amount were left out.' : ''),
    );
    A.route();
  }

  function accountsCard() {
    const list = M().accts;
    const row = a => {
      const bal = h('input', {
        type: 'number',
        step: '0.01',
        inputmode: 'decimal',
        value: a.bal != null ? String(a.bal) : '',
        'aria-label': 'Balance of ' + a.t,
      });
      bal.addEventListener('change', () => {
        if (bal.value === '') return;
        setBalance(a, bal.value);
        save();
        A.route();
      });
      const file = h('input', {
        type: 'file',
        accept: '.csv,.ofx,.qfx,.qbo,.txt',
        class: 'sr',
        tabindex: '-1',
        'aria-hidden': 'true',
      });
      file.addEventListener('change', () => loadFile(a, file));
      const canLoad = ['spend', 'save', 'tax'].includes(a.use);
      return h(
        'li',
        { class: 'macct' },
        h(
          'div',
          { class: 'macctop' },
          h(
            'span',
            { class: 'mwhat' },
            h('b', null, a.t),
            h('br'),
            h('span', { class: 'small muted' }, USE[a.use].t + (a.last4 ? ' · ends ' + a.last4 : '')),
          ),
          h('label', { class: 'mbal' }, '$', bal),
        ),
        h(
          'div',
          { class: 'row small muted' },
          a.at
            ? 'As of ' + fmtDate(a.at) + (apart(a.at, today()) > 14 ? ' · getting old, check it' : '')
            : 'No balance yet',
          canLoad
            ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => file.click() }, 'Load bank file')
            : null,
          file,
          h(
            'button',
            {
              class: 'linkbtn small',
              type: 'button',
              onclick: () => {
                const m = M(),
                  at = m.accts.indexOf(a),
                  wasMoves = m.moves;
                m.accts = m.accts.filter(x => x !== a);
                save();
                A.route();
                A.undoToast('Removed ' + a.t + '.', () => {
                  M().accts.splice(at, 0, a);
                  M().moves = wasMoves;
                  save();
                  A.route();
                });
              },
            },
            'Remove',
          ),
        ),
      );
    };
    const f = h(
      'form',
      { class: 'grid cfadd' },
      h(
        'label',
        { class: 'f' },
        'What you call it',
        h('input', { type: 'text', name: 't', required: true, maxlength: '40', placeholder: 'Store checking' }),
      ),
      h(
        'label',
        { class: 'f' },
        'What it’s for',
        h(
          'select',
          { name: 'use' },
          Object.entries(USE).map(([k, u]) => h('option', { value: k }, u.t + ': ' + u.what)),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Balance today ($)',
        h('input', { name: 'bal', type: 'number', step: '0.01', inputmode: 'decimal' }),
      ),
      h('button', { class: 'btn', type: 'submit' }, 'Add account'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      if (example) return toast('This is the example. Nothing is saved.');
      const d = new FormData(f),
        a = { id: uid(), t: String(d.get('t')).trim(), use: String(d.get('use')), bal: null, tx: [] };
      if (!a.t) return;
      if (String(d.get('bal')) !== '') setBalance(a, d.get('bal'));
      M().accts.push(a);
      save();
      A.route();
    });
    return h(
      'div',
      { class: 'card', id: 'mm-accounts' },
      h('h2', null, 'Your accounts'),
      list.length
        ? h('ul', { class: 'mlist' }, list.map(row))
        : h(
            'p',
            null,
            'Start with the account your bills are paid from. Cards and loans stay on ',
            h('a', { href: '#/bills' }, 'Bills and accounts'),
            '.',
          ),
      h('details', { open: !list.length }, h('summary', null, 'Add an account'), f),
      h(
        'details',
        null,
        h('summary', null, 'Getting the file from your bank'),
        h(
          'ol',
          { class: 'small' },
          h('li', null, 'Sign in on your bank’s own website, as you always do, and open the account.'),
          h(
            'li',
            null,
            'Look for Download, Export, or "Download transactions". Pick QFX, OFX or CSV, and the dates you want.',
          ),
          h(
            'li',
            null,
            'Come back here and tap Load bank file on that account. Load it again next month: lines already here are not added twice.',
          ),
        ),
        h(
          'p',
          { class: 'small muted' },
          'The app never signs in to your bank and never asks for a bank password. Only you, the owner, can see this screen: managers and staff can’t. Managers do see one number from it, your everyday balance, on Can I pay my bills?',
        ),
      ),
    );
  }

  function moveCard() {
    const own = M().accts.map(a => [a.id, a.t]);
    if (!own.length) return null;
    const opt = l => l.map(([k, t]) => h('option', { value: k }, t));
    const from = h(
        'select',
        { name: 'from' },
        opt(
          own.concat([
            ['in:mine', 'My own pocket'],
            ['in:loan', 'A loan or advance'],
          ]),
        ),
      ),
      to = h(
        'select',
        { name: 'to' },
        opt(
          own.concat([
            ['out:you', 'Me (owner pay)'],
            ['out:debt', 'A card or loan'],
            ['out:tax', 'A tax office'],
          ]),
        ),
      );
    to.selectedIndex = Math.min(1, to.options.length - 1);
    const f = h(
      'form',
      { class: 'grid cfadd' },
      h('label', { class: 'f' }, 'From', from),
      h('label', { class: 'f' }, 'To', to),
      h(
        'label',
        { class: 'f' },
        'Amount ($)',
        h('input', { name: 'amt', type: 'number', min: '0.01', step: '0.01', inputmode: 'decimal', required: true }),
      ),
      h(
        'label',
        { class: 'f' },
        'Date',
        h('input', { name: 'd', type: 'date', value: today(), max: today(), required: true }),
      ),
      h(
        'label',
        { class: 'f' },
        'Why',
        h('input', { type: 'text', name: 'note', maxlength: '80', placeholder: 'e.g. December sales tax' }),
      ),
      h('button', { class: 'btn', type: 'submit' }, 'Log the move'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      if (example) return toast('This is the example. Nothing is saved.');
      const d = new FormData(f),
        v = {
          d: String(d.get('d')),
          amt: r2(d.get('amt')),
          from: String(d.get('from')),
          to: String(d.get('to')),
          note: String(d.get('note') || '').trim(),
        };
      if (v.from === v.to) return toast('Pick two different places.');
      if (v.from.includes(':') && v.to.includes(':')) return toast('One side has to be one of your accounts.');
      addMove(v);
      m0 = v.d.slice(0, 7);
      save();
      toast('Logged. The app doesn’t move money: do the transfer at your bank.');
      A.route();
    });
    const past = M()
      .moves.slice()
      .sort((a, b) => (a.d < b.d ? 1 : -1))
      .slice(0, 8);
    const side = k =>
      k.includes(':')
        ? {
            'in:mine': 'My own pocket',
            'in:loan': 'A loan',
            'out:you': 'Me',
            'out:debt': 'A card or loan',
            'out:tax': 'Taxes',
          }[k] || k
        : nameOf(k);
    return h(
      'details',
      { class: 'card' },
      h(
        'summary',
        null,
        h('b', null, 'Log a move'),
        h('span', { class: 'small muted' }, ' · paid yourself, moved to savings, set aside tax'),
      ),
      h(
        'p',
        { class: 'small' },
        'For moves you don’t want to wait for the bank’s file to show. If the same one is in a file later, it counts once. Everyday bills and stock go in ',
        h('a', { href: '#/expenses' }, 'Expenses'),
        '.',
      ),
      f,
      past.length
        ? h(
            'ul',
            { class: 'mlines' },
            past.map(v =>
              h(
                'li',
                null,
                h(
                  'span',
                  null,
                  h('span', { class: 'small muted' }, fmtDate(v.d) + ' '),
                  side(v.from) + ' to ' + side(v.to) + (v.note ? ' · ' + v.note : ''),
                ),
                h('b', null, A.money(v.amt)),
                v.from === 'cash'
                  ? null
                  : h(
                      'button',
                      {
                        class: 'linkbtn small',
                        type: 'button',
                        onclick: () => {
                          if (example) return;
                          dropMove(v);
                          save();
                          A.route();
                        },
                      },
                      'Remove',
                    ),
              ),
            ),
          )
        : null,
    );
  }

  function trendCard(all) {
    const rows = monthsWith()
      .slice(0, 6)
      .map(k => {
        loadYear(k.slice(0, 4));
        return month(k, all);
      })
      .filter(m => m.ins.length || m.outs.length);
    if (rows.length < 2) return null;
    const of = (m, k) => (m.outs.find(g => g.k === k) || { amt: 0 }).amt;
    return h(
      'div',
      { class: 'card' },
      h('h2', null, 'Month by month'),
      h(
        'div',
        { class: 'tablewrap' },
        h(
          'table',
          { class: 'mtable' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              ['Month', 'In', 'Out', 'Left', 'Inventory', 'Staff pay', 'Cards and loans', 'To you'].map(t =>
                h('th', { scope: 'col' }, t),
              ),
            ),
          ),
          h(
            'tbody',
            null,
            rows.map(m =>
              h(
                'tr',
                null,
                h(
                  'th',
                  { scope: 'row' },
                  h(
                    'button',
                    {
                      class: 'linkbtn small',
                      type: 'button',
                      onclick: () => {
                        m0 = m.ym;
                        A.route();
                        window.scrollTo(0, 0);
                      },
                    },
                    monthName(m.ym).replace(/ \d+$/, ''),
                  ),
                  m.bank ? '' : ' *',
                ),
                [m.inn, m.out, m.inn - m.out, of(m, 'stock'), of(m, 'payroll'), of(m, 'debt'), of(m, 'you')].map(n =>
                  h('td', null, usd(n)),
                ),
              ),
            ),
          ),
        ),
      ),
      rows.some(m => !m.bank)
        ? h(
            'p',
            { class: 'small muted' },
            '* From the app’s own records, not a bank file. The two don’t compare exactly: bank months include sales tax and are after card fees.',
          )
        : null,
    );
  }

  // Working capital the way a lender adds it up. Owed amounts come from Bills and accounts.
  function lenderCard() {
    const have = r2(M().accts.reduce((a, x) => a + (x.use === 'mine' ? 0 : +x.bal || 0), 0) + cashOnHand().waiting),
      stock = example
        ? example.stock
        : r2(((S().inv || {})[S().site] || []).reduce((a, i) => a + Math.max(0, +i.have || 0) * (+i.cost || 0), 0)),
      owe = example
        ? example.owe
        : r2(
            (((S().cashflow || {})[S().site] || {}).accounts || [])
              .filter(a => a.kind !== 'bank')
              .reduce((a, x) => a + (+x.balance || +x.min || 0), 0),
          );
    const line = (t, n, sign) => h('li', null, h('span', null, t), h('b', null, (sign || '') + usd(n)));
    return h(
      'details',
      { class: 'card' },
      h('summary', null, h('b', null, 'Working capital, the way a lender counts it: ' + usd(have + stock - owe))),
      h(
        'ul',
        { class: 'cfevents' },
        line('Money in accounts and cash', have),
        line('Stock on the shelf, at cost', stock),
        line('Owed on cards, loans, vendors and bills', owe, '-'),
      ),
      h(
        'p',
        { class: 'small muted' },
        'Stock is what the app’s counts say, so it is only as good as the last count. Lenders subtract what is due within a year; this subtracts every balance on ',
        h('a', { href: '#/bills' }, 'Bills and accounts'),
        ', so it is on the careful side.',
      ),
    );
  }

  // ---------- the manager's layer: money to order stock with ----------
  // Stock spent this month: orders placed (Buying budget) or stock bills paid (Expenses), whichever is larger, because
  // an order usually shows up in both.
  function stockMoney() {
    const s = S(),
      set = ((s.cashflow || {})[s.site] || {}).stockMoney || null,
      ym = today().slice(0, 7);
    const paid = total(
      (s.exp || []).filter(x => x.site === s.site && x.cat === 'Inventory purchases' && String(x.date).startsWith(ym)),
    );
    let placed = 0;
    try {
      placed = window.SSBuyBudget && SSBuyBudget.money30 ? +SSBuyBudget.money30().committed || 0 : 0;
    } catch (e) {}
    const used = Math.max(paid, placed);
    return { set, given: set ? +set.amt : null, paid, placed, used, left: set ? r2(set.amt - used) : null };
  }
  A.stockMoney = stockMoney;
  function stockCard() {
    const k = stockMoney(),
      name = new Date().toLocaleDateString(undefined, { month: 'long' });
    const part = k.given > 0 ? Math.min(100, Math.round((k.used / k.given) * 100)) : 0;
    const card = h(
      'div',
      { class: 'card', id: 'mm-stock' },
      h('h2', null, isOwner() ? 'Stock money for your manager' : 'Your stock money for ' + name),
      k.set
        ? [
            h('p', { class: 'mbig' }, k.left >= 0 ? usd(k.left) + ' left' : usd(-k.left) + ' over'),
            h(
              'div',
              { class: 'mbar', role: 'img', 'aria-label': part + '% used' },
              h('i', { class: k.left < 0 ? 'over' : '', style: 'width:' + part + '%' }),
            ),
            h(
              'p',
              null,
              usd(k.used) +
                ' of ' +
                usd(k.given) +
                ' used in ' +
                name +
                '. It starts fresh on the 1st; what is left does not carry over.',
            ),
            h(
              'p',
              { class: 'small muted' },
              'Orders placed: ' +
                usd(k.placed) +
                '. Stock bills paid: ' +
                usd(k.paid) +
                '. The larger one counts, because an order usually shows in both. Set by ' +
                (k.set.by || 'the owner') +
                ' on ' +
                fmtDate(k.set.at) +
                '.',
            ),
          ]
        : h(
            'p',
            null,
            isOwner()
              ? 'Give the person who orders a set amount each month. They see what is left, not the rest of this page.'
              : 'The owner hasn’t set how much you may order each month without asking. Ask before placing an order.',
          ),
    );
    if (isOwner() && !example) {
      const f = free(),
        max = Math.max(500, Math.ceil(Math.max(+k.given || 0, f.now || 0, 2000) / 500) * 500);
      const r = h('input', {
          type: 'range',
          min: '0',
          max: String(max),
          step: '50',
          value: String(k.given || 0),
          'aria-label': 'Stock money each month, dollars',
        }),
        // fixp13 (p30): the same amount as a box, in plain words: "<manager> may order up to $X a month without asking"
        box = h('input', {
          type: 'number',
          min: '0',
          step: '10',
          inputmode: 'numeric',
          class: 'mmstockbox',
          value: k.given ? String(k.given) : '',
          'aria-label': 'May order up to, dollars a month',
        }),
        out = h('b', null),
        say = h('p', { class: 'small' });
      const mgrs = (A.teamNow ? A.teamNow() : []).filter(p => p.tier === 'manager').map(p => p.n);
      const draw = () => {
        out.textContent = usd(r.value) + ' a month';
        const extra = Math.max(0, +r.value - k.used),
          low = A.cashLowest && f.now != null ? A.cashLowest(extra, today()) : null;
        say.textContent = low
          ? 'If all of what is left of it were spent today, on top of usual restocking, the bank’s lowest point in 90 days would be ' +
            usd(low.bal) +
            ' around ' +
            fmtDate(low.d) +
            '.'
          : 'Add your accounts first to see what this does to your cash.';
      };
      r.addEventListener('input', () => {
        box.value = r.value;
        draw();
      });
      box.addEventListener('change', () => {
        const n = Math.max(0, Math.round(A.amt ? A.amt(box.value) || 0 : +box.value || 0));
        cashDoc().stockMoney = { amt: n, by: A.me(), at: today() };
        A.save();
        toast('Saved: ' + usd(n) + ' a month without asking.');
        A.route();
      });
      r.addEventListener('change', () => {
        cashDoc().stockMoney = { amt: +r.value, by: A.me(), at: today() };
        A.save();
        A.route();
      });
      draw();
      card.append(
        h(
          'label',
          { class: 'f mmstockline' },
          (mgrs.length === 1 ? mgrs[0] : 'Your manager') + ' may order up to $',
          box,
          ' a month without asking.',
        ),
        h('label', { class: 'f' }, h('span', null, 'Or slide: ', out), r),
        say,
      );
    }
    card.append(
      h(
        'p',
        null,
        h('a', { class: isOwner() ? '' : 'btn', href: '#/buybudget' }, 'What to order with it: Buying budget'),
      ),
    );
    return card;
  }
  function managerView(v) {
    const t = A.drawerOn && A.drawerOn() && A.tillTrail ? A.tillTrail() : null;
    v.append(
      head(
        'Money',
        'Your store money',
        'What you have to order with this month, and the cash you look after. The owner sees the rest.',
      ),
      stockCard(),
    );
    if (t)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Cash waiting for the bank: ' + usd(t.waiting)),
          h(
            'p',
            null,
            t.unchecked
              ? t.unchecked + ' envelope' + (t.unchecked > 1 ? 's' : '') + ' to check. '
              : 'Every envelope is checked. ',
            t.last ? 'Last deposit: ' + fmtDate(A.dayOf(t.last)) + '.' : 'No deposit logged yet.',
          ),
          h('p', null, h('a', { href: '#/safe' }, 'Check envelopes and log a deposit ›')),
        ),
      );
    if (A.VIEWS.myday) v.append(h('p', null, h('a', { href: '#/myday' }, 'Extra sales your team logged ›')));
  }

  // ---------- made-up numbers, to see what a full map looks like ----------
  function makeExample() {
    const ym = today().slice(0, 7),
      last = monthBack(ym, 1),
      tx = (k, d, amt, t) => ({ id: k + d + amt + t, d: k + '-' + d, amt, t });
    const lines = k => [
      tx(k, '03', 3120, 'SHOPIFY PAYOUT'),
      tx(k, '10', 2980, 'SHOPIFY PAYOUT'),
      tx(k, '11', 640, 'BRANCH DEPOSIT'),
      tx(k, '04', -1850, 'FAIRE WHOLESALE'),
      tx(k, '09', -720, 'PENGUIN RANDOM HOUSE'),
      tx(k, '05', -1180, 'GUSTO PAYROLL'),
      tx(k, '06', -310, 'CITY ELECTRIC'),
      tx(k, '08', -245, 'MUTUAL INSURANCE'),
      tx(k, '09', -400, 'CARD PAYMENT'),
      tx(k, '10', -450, 'ONLINE TRANSFER'),
      tx(k, '11', -900, 'OWNER DRAW'),
      tx(k, '11', -86, 'POS PURCHASE'),
    ];
    return {
      accts: [
        {
          id: 'x1',
          t: 'Store checking',
          use: 'spend',
          bal: 6240,
          at: today(),
          tx: lines(last),
          cov: { from: last + '-01', to: last + '-28' },
        },
        {
          id: 'x2',
          t: 'Tax savings',
          use: 'tax',
          bal: 1900,
          at: today(),
          tx: [tx(last, '10', 450, 'ONLINE TRANSFER')],
        },
        { id: 'x3', t: 'Cushion', use: 'save', bal: 1500, at: today(), tx: [] },
      ],
      moves: [],
      rules: {},
      cash: { amt: 480, last: addDays(today(), -7), rung: 465 },
      stock: 18400,
      owe: 11200,
      free: { cushion: 1000, due: 2900, dueTax: 610, taxGap: 0, still: 4320, calm: 3150, low: { bal: 4150 } },
    };
  }

  function view(v) {
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'Where your money is'));
      return;
    }
    if (!isOwner()) return managerView(v);
    v.append(
      head(
        'Money',
        'Where your money is',
        'What the store has to work with, and where it goes each month. Only you see this page.',
      ),
    );
    const blank = !M().accts.length;
    if (example || blank)
      v.append(
        h(
          'div',
          { class: 'card soft' },
          h(
            'p',
            null,
            example
              ? h('b', null, 'Example with made-up numbers. Nothing here is saved.')
              : 'New here? See what it looks like filled in.',
          ),
          h(
            'button',
            {
              class: 'btn sm' + (example ? '' : ' ghost'),
              type: 'button',
              onclick: () => {
                example = example ? null : makeExample();
                m0 = example ? example.accts[0].cov.from.slice(0, 7) : '';
                cashAsk = null;
                A.route();
              },
            },
            example ? 'Back to my store' : 'Show an example',
          ),
        ),
      );
    const c = (S().cashflow || {})[S().site];
    if (blank && c && c.bank != null)
      v.append(
        h(
          'div',
          { class: 'card soft' },
          h(
            'p',
            null,
            'You typed ' +
              A.money(+c.bank) +
              ' as the bank balance' +
              (c.bankAt ? ' on ' + fmtDate(c.bankAt) : '') +
              ' on Can I pay my bills?',
          ),
          h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                M().accts.push({
                  id: uid(),
                  t: 'Store checking',
                  use: 'spend',
                  bal: +c.bank,
                  at: c.bankAt || today(),
                  tx: [],
                });
                save();
                A.route();
              },
            },
            'Start with that as Store checking',
          ),
        ),
      );
    if (!monthsWith().includes(m0)) m0 = today().slice(0, 7);
    loadYear(m0.slice(0, 4));
    if (A.loadShopSales && !example) A.loadShopSales();
    const all = movements();
    A.add(
      v,
      freeCard(),
      mapCard(month(m0, all)),
      blank ? accountsCard() : null,
      cashCard(),
      blank ? null : accountsCard(),
      moveCard(),
      example ? null : stockCard(),
      trendCard(all),
      blank ? null : lenderCard(),
    );
    if (A.VIEWS.myday && !example)
      v.append(h('p', null, h('a', { href: '#/myday' }, 'Staff sales, and whether they earn a cut ›')));
  }

  A.register({
    id: 'moneymap',
    name: 'Where your money is',
    what: 'Owner: a map of money in, each account, and money out by reason, plus what is free to use. Manager: the stock money they were given and what is left.',
    tiers: ['manager', 'owner'],
    views: { moneymap: { t: 'Where your money is', ic: '🗺️', render: view, min: 'manager' } },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('moneymap')) t.modules.push('moneymap');
  });
  A.moneymap = { movements, month, free, takeFile, addMove, dropMove, M };
})();
