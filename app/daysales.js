// Sales without Shopify (Christian, Dec 24 2026: "Sales without Shopify"; playtest zv263 F3, zv255 item 11).
// Stores that ring up on Square, Clover, Lightspeed, a cash box or anything else type each day's sales here, or bring
// in a day-by-day export. Every money screen then uses them:
//   Today's sales  : one line per day (total taken in, cash, card, refunds, sales tax), editable, for manager and owner.
//                    Kept in the private area 'cashflow' as cashflow[site].days = {'YYYY-MM-DD': {total, cash, card,
//                    refunds, tax, at}}, so it syncs like the bills and the bank balance.
//   Import         : paste or pick a .csv with a date and a total per line; a preview says how many days and dollars,
//                    and a day that is already in is replaced only after asking.
//   This month     : the card at the top of Money: sales in, spent (Expenses plus pay), what is left, and the owner's
//                    tax set-aside, the same number as Tax year.
// One source: Tax year adds the days up month by month (a month's own typed total still counts when it has no days),
// the weekly summary and "Can I pay my bills?" read them too. Shopify stays first: a day Shopify has is never counted
// twice. Stores that ring up in this app (register.js) type nothing: those days come from the receipts, and a total typed
// for the same day replaces them. "For the books" = total - refunds - sales tax (sales tax is the state's money, not income).
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, isoDay, addDays } = A;
  const S = () => A.state();
  const isMgr = () => (A.RANK[S().tier] || 0) >= A.RANK.manager;
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const today = () => isoDay(new Date());
  const r2 = n => Math.round(n * 100) / 100;
  const COGS_CATS = ['Inventory purchases', 'Food and ingredients'],
    DRAW = 'Owner draw or personal';
  const whole = n => money(Math.round(n)).replace(/\.\d\d$/, '');
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  // ---------- the days ----------
  const box = site => {
    const s = S();
    s.cashflow = s.cashflow || {};
    const c = (s.cashflow[site] = s.cashflow[site] || {});
    c.days = c.days || {};
    return c;
  };
  const daysOf = site => ((S().cashflow || {})[site] || {}).days || {};
  // fixp3 (p08): gift cards sold are money owed to customers, not income: out of "for the books" (gcSold)
  const net = e => {
    const n = r2((+e.total || 0) - (+e.refunds || 0) - (+e.tax || 0) - (+e.gcSold || 0));
    return e.rung ? n : Math.max(0, n); // a day of only returns, rung up here, takes away from the month
  };
  const rungOf = site => (A.registerDays ? A.registerDays(site) : {});
  const ringsHere = () => !!A.registerKind && A.registerKind() === 'none';
  const sitesOf = site =>
    site === 'all'
      ? [...new Set(Object.keys(S().cashflow || {}).concat(Object.keys((S().register || {}).sites || {})))]
      : [site || S().site];
  // Days typed or rung up here from `from` up to (not including) `to`, for one location or 'all', leaving out the days in `skip`.
  function typed(from, to, site, skip) {
    const out = [];
    sitesOf(site).forEach(s =>
      Object.entries(Object.assign(rungOf(s), daysOf(s))).forEach(([d, e]) => {
        if (d >= from && d < to && !(skip && skip.has(d))) out.push(Object.assign({}, e, { d, site: s, net: net(e) }));
      }),
    );
    return out.sort((a, b) => a.d.localeCompare(b.d));
  }
  const sum = list => r2(list.reduce((a, x) => a + x.net, 0));
  const takenIn = list => r2(list.reduce((a, x) => a + (+x.total || 0) - (+x.refunds || 0), 0));

  // ---------- Shopify first ----------
  // The demo is a Shopify store unless Quick start was told "Something else, or nothing yet".
  const demoShop = () =>
    ((S().setup || {})[S().site] || {}).pos !== 'none' && (!A.registerKind || A.registerKind() === 'shopify');
  let shopSeen = null; // shopOn's last answer (w31: noSync reads it without waiting)
  let shopAsk = null; // the first shopOn() for noSync, once
  async function shopOn() {
    if (A.demo) return demoShop();
    if (!A.fillIn || !A.fillIn.shopify) return (shopSeen = false);
    try {
      return (shopSeen = (await A.fillIn.shopify()).state === 'ok');
    } catch (e) {
      return (shopSeen = false);
    }
  }
  // w31 (a06): no register sends sales in (not rung up here, not Shopify connected): someone has to type them
  const noSync = () => {
    if (ringsHere()) return false;
    if (A.demo) return !demoShop();
    if (A.usesShopify && !A.usesShopify()) return true;
    // Anchor 22 (a08): the first answer comes later, so Today (drawn first) left out "Sam worked, no sales typed" while
    // Money (drawn after) said it. When the answer is "no register", Today and Money draw again with it.
    if (shopSeen == null && !shopAsk)
      shopAsk = shopOn().then(v => {
        if (v === false && /^#\/(home|money)?(\/|$)/.test(location.hash || '#/home') && workedNoSales().length) {
          A.keepTyped = true;
          A.route();
        }
      });
    return shopSeen === false;
  };
  const shopCache = {};
  // The days Shopify has sales for, and their total, from `from` up to `to`. With two or more places, Shopify's sales
  // count at the first (A.shopHere): elsewhere none, and `away` holds the days it has there.
  async function shopDays(from, to) {
    const all = await shopAll(from, to);
    return A.shopHere(S().site) ? all : { net: 0, days: new Set(), away: all.days };
  }
  async function shopAll(from, to) {
    const out = { net: 0, days: new Set() };
    if (A.demo) {
      if (!demoShop()) return out;
      for (let d = from; d < to; d = addDays(d, 1)) {
        const n = A.demoSales(d, addDays(d, 1)).net;
        if (n) {
          out.days.add(d);
          out.net += n;
        }
      }
      out.net = r2(out.net);
      return out;
    }
    if (!A.sb) return out;
    const key = from + '|' + to,
      hit = shopCache[key];
    if (hit && Date.now() - hit.at < 120000) return hit.out; // Money's card and headline ask at the same moment
    try {
      const r = await A.sb
        .from('shopify_order_lines')
        .select('day,net')
        .gte('day', from)
        .lt('day', to)
        .eq('cancelled', false)
        .limit(20000);
      if (r.error) return out;
      (r.data || []).forEach(x => {
        out.days.add(String(x.day).slice(0, 10));
        out.net += +x.net || 0;
      });
      shopCache[key] = { at: Date.now(), out };
    } catch (e) {}
    out.net = r2(out.net);
    return out;
  }
  // Adds the typed days Shopify doesn't have to a sales total ({net, cogs, lines, days, ...} or null; weekly.js).
  function mix(s, from, to) {
    const t = typed(from, to, S().site, new Set((s && s.days) || []));
    if (!t.length) return s;
    const b = s || { net: 0, cogs: 0, covered: 0, missing: 0, orders: 0, lines: 0 },
      tn = sum(t);
    return Object.assign({}, b, {
      net: r2(b.net + tn),
      typedNet: tn,
      typedDays: t.length,
      typedRet: r2(t.reduce((a, x) => a + (+x.refunds || 0) + (+x.returned || 0), 0)),
      typedTips: r2(t.reduce((a, x) => a + (+x.tips || 0), 0)),
      typedUntaxed: r2(t.reduce((a, x) => a + (+x.untaxed || 0), 0)), // w18 (a03): services and the like, no item cost
      // anchor 10 (a08): how people paid on the typed days that have cash and card
      typedCash: r2(t.reduce((a, x) => a + (+x.cash || 0), 0)),
      typedCard: r2(t.reduce((a, x) => a + (+x.card || 0), 0)),
      typedGc: r2(t.reduce((a, x) => a + (+x.gcPaid || 0), 0)), // fixp3 (p08): paid with gift card or store credit
      ccDays: t.filter(x => x.cash != null || x.card != null).length,
      // Dec 27 (a03, a06): sales tax on the typed days (the Weekly set-aside), and what the cash and card days hold
      typedTax: r2(t.reduce((a, x) => a + (+x.tax || 0), 0)),
      taxAsk: t.some(x => x.taxAsk),
      cc: ['tax', 'refunds', 'returned', 'tips', 'gcSold'].reduce(
        (o, k) => (
          (o[k] = r2(t.filter(x => x.cash != null || x.card != null).reduce((a, x) => a + (+x[k] || 0), 0))),
          o
        ),
        {},
      ),
      shopLines: b.lines,
      lines: b.lines + t.length,
    });
  }
  // A usual week from the last 4 weeks of typed days (for "Can I pay my bills?"). 0 when none.
  function weekly() {
    const t = today(),
      list = typed(addDays(t, -27), addDays(t, 1), S().site);
    if (!list.length) return 0;
    // Days nobody typed are not days of $0: each weekday's own average, for the weekdays that usually have sales. A
    // weekday typed less than half the time (one special Sunday) counts as before, spread over all its dates.
    const by = {};
    list.forEach(x => {
      const w = new Date(x.d + 'T12:00:00').getDay();
      (by[w] = by[w] || { n: 0, sum: 0 }).n++;
      by[w].sum += x.net;
    });
    if (list.length >= 7)
      return Math.round(
        Object.keys(by).reduce((a, w) => {
          let dates = 0;
          for (let d = list[0].d; d <= list[list.length - 1].d; d = addDays(d, 1))
            if (new Date(d + 'T12:00:00').getDay() === +w) dates++;
          return a + by[w].sum / (by[w].n * 2 >= dates ? by[w].n : dates);
        }, 0),
      );
    const span = Math.max(7, Math.round((new Date(t + 'T12:00:00') - new Date(list[0].d + 'T12:00:00')) / 864e5) + 1);
    return Math.round((sum(list) / span) * 7);
  }
  const recent = n => typed(addDays(today(), -n), addDays(today(), 1), S().site).length;

  // ---------- this month: one set of numbers for the Money card and its headline ----------
  // back = true: last month instead (zv288 #4: Money home can show last month too).
  // Wave 11 (zv340): pay from the time clock is a part, not the whole: if it can't be read the month still adds up
  const laborSafe = (from, end, skip) => {
    try {
      return A.laborDetail(from, end, skip);
    } catch (e) {
      console.error(e);
      return null;
    }
  };
  // Wave 12 (a05, a07): one staff pay figure for a month, for Money and Tax year alike. A pay run marked paid is in
  // Expenses on its payday; the time clock estimates the days no paid run covers. A Payroll expense typed by hand
  // can't say which days it paid, so one the size of the pay stands for the whole month (no estimate), as before.
  // {cost, est, estWho, noPay, runs: paid runs in the month, gaps: [[from, to], ...] the estimate is for}
  // Dec 27 (a05): 'all' adds up every store's own pay, and another store's pay is read as that store (it was 0, so
  // "All stores" income tax changed with the store picked). An owner on salary counts once, in the first team with one.
  function monthPay(from, end, site) {
    site = site || S().site;
    const teams = (S().shifts || {}).team || {};
    if (site === 'all') {
      const all = { cost: 0, est: 0, plan: 0, estWho: [], noPay: [], runs: 0, gaps: [] };
      let own = false;
      A.D.SITES.forEach(x => {
        if ((!teams[x.id] && x.id !== S().site) || A.siteGone(x.id)) return;
        A.laborNoOwner = own;
        try {
          const m = monthPay(from, end, x.id);
          all.cost = r2(all.cost + m.cost);
          all.est = r2(all.est + m.est);
          all.plan = r2(all.plan + (m.plan || 0));
        } finally {
          A.laborNoOwner = false;
        }
        own = own || (teams[x.id] || []).some(p => p.tier === 'owner');
      });
      return all;
    }
    if (site !== S().site && teams[site] && A.laborDetail) {
      const s = S(),
        was = s.site;
      s.site = site;
      try {
        return monthPay(from, end, site);
      } finally {
        s.site = was;
      }
    }
    const out = {
        cost: 0,
        taxOnly: 0,
        est: 0,
        plan: 0,
        estWho: [],
        noPay: [],
        runs: 0,
        gaps: [],
        gone: { n: 0, min: 0, cost: 0 },
      },
      ex = (S().exp || []).filter(x => x.site === site && x.date >= from && x.date <= end && x.cat === 'Payroll');
    // ns4 (grace): a small one ($30 from the drawer) is added to the clocked pay, not put in its place (weekly.js payKinds)
    const tp =
      ex.some(x => !/^payroll:/.test(x.src || '')) && site === S().site
        ? A.typedPay
          ? A.typedPay(from, end)
          : { skip: 'all', same: 0 }
        : { skip: null, same: 0 };
    if (tp.skip === 'all' || !A.laborDetail || site !== S().site) return out;
    const runs = ((S().payroll || {}).runs || [])
      .filter(
        r =>
          r.site === site &&
          // or saved with its pay already in Expenses ("Yes, same pay" on the pay run)
          (r.status === 'paid' || ex.some(x => x.src === 'payroll:' + r.id)) &&
          r.start <= end &&
          r.end >= from,
      )
      .sort((a, b) => (a.start < b.start ? -1 : 1));
    let d = from;
    runs.forEach(r => {
      if (r.start > d) out.gaps.push([d, addDays(r.start, -1) < end ? addDays(r.start, -1) : end]);
      if (r.end >= d) d = addDays(r.end, 1);
    });
    if (d <= end) out.gaps.push([d, end]);
    out.runs = ex.filter(x => /^payroll:/.test(x.src || '')).length;
    // a saved run whose pay is in Expenses already: what that expense leaves out (the employer taxes) until it is marked paid
    runs
      .filter(r => r.status !== 'paid')
      .forEach(r => {
        const gross = (r.rows || []).reduce((a, x) => a + (+x.gross || 0), 0),
          got = ex.filter(x => x.src === 'payroll:' + r.id).reduce((a, x) => a + (+x.amt || 0), 0);
        const rest = Math.max(0, A.withTax(gross) - got);
        out.cost = r2(out.cost + rest);
        // ns4 (lena): with the wages in Expenses, what is left is taxes ("$5.72 pay + $0.47" was $6.19 of taxes)
        out.taxOnly = r2(out.taxOnly + Math.min(rest, A.withTax(gross) - gross));
      });
    const lds = out.gaps.map(([a, b]) => laborSafe(a, b, tp.skip)).filter(Boolean);
    lds.forEach(ld => {
      out.cost = r2(out.cost + ld.cost);
      out.est = r2(out.est + ld.est);
      out.plan = r2(out.plan + (ld.plan || 0)); // anchor 9 (a04): shifts not worked yet, not in Spent
      out.estWho = [...new Set(out.estWho.concat(ld.estWho))];
      if (ld.gone) ['n', 'min', 'cost'].forEach(k => (out.gone[k] += ld.gone[k]));
    });
    // pay for clocked hours already in Expenses (so in Spent): only the rest of it is added here
    if (tp.same) {
      const cut = Math.min(tp.same, out.cost);
      out.cost = r2(out.cost - cut);
      out.taxOnly = r2(out.taxOnly + Math.min(out.cost, A.withTax(cut) - cut));
      out.est = Math.min(out.est, out.cost);
    }
    // no pay in any of the days: paid hours or a schedule estimate in one part counts
    out.noPay = lds.length
      ? lds[0].noPay.filter(
          n =>
            lds.every(ld => ld.noPay.includes(n)) &&
            !out.estWho.includes(n) &&
            // their pay for the month is in a pay run marked paid, so it is counted
            !runs.some(r => (r.rows || []).some(x => x.n === n)),
        )
      : [];
    return out;
  }
  async function thisMonth(back, mk0) {
    const t = today(),
      first = t.slice(0, 8) + '01',
      // fixp10 (p24): an earlier month ('YYYY-MM') for Ask the app, counted the same way as Last month
      any = mk0 && mk0 < first.slice(0, 7) ? mk0 + '-01' : null;
    if (any) back = true;
    const from = any || (back ? addDays(first, -1).slice(0, 8) + '01' : first),
      to = any ? addDays(any, 31).slice(0, 8) + '01' : back ? first : addDays(t, 1),
      end = back ? addDays(to, -1) : t,
      site = S().site;
    const sh = await shopDays(from, to),
      ty = typed(from, to, site, sh.days),
      tn = sum(ty);
    // Dec 27 anchor 15 (a03, a04): a bill marked "This covers" counts in the month it covers (Weekly and Tax year's
    // months do too); taxes stay cash basis (books.js covK)
    const mk = from.slice(0, 7),
      covK = x => (/^\d{4}-\d\d$/.test(x.covers || '') ? x.covers : String(x.date || '').slice(0, 7)),
      // fixp1 (p03 #13): a manager could work out the owner's draws from Spent and Left: owner only
      mine = x => x.site === site && x.date && (isOwner() || x.cat !== DRAW),
      ex = (S().exp || []).filter(x => mine(x) && covK(x) === mk && x.date < to),
      moved = (S().exp || []).filter(
        x => mine(x) && covK(x) !== x.date.slice(0, 7) && (covK(x) === mk || x.date.slice(0, 7) === mk),
      );
    // fixp12 (p28 #1): an owner draw is cash out, not a cost: never in Spent or Left (Tax year leaves it out too)
    let spent = r2(ex.filter(x => x.cat !== DRAW).reduce((a, x) => a + (+x.amt || 0), 0)),
      grid = 0,
      costs = 0;
    const payExp = ex.some(x => x.cat === 'Payroll'),
      // w24 (a04): food kinds buy "Food and ingredients": cost of goods too (as on Tax year and the Weekly summary)
      stockExp = r2(ex.filter(x => COGS_CATS.includes(x.cat)).reduce((a, x) => a + (+x.amt || 0), 0)),
      ld = monthPay(from, end, site),
      pay = ld.cost;
    let sales = r2(sh.net + tn),
      src = sh.days.size && ty.length ? 'both' : sh.days.size ? 'shopify' : ty.length ? 'typed' : null;
    // zv297 #1, zv301 #3 (council r124 A4): with no days typed, a whole month typed on Tax year > Sales by month counts
    // here too, the same way Tax year counts it (it wins over Shopify's synced total).
    if (A.books && A.books.typedFor && A.books.isOwner && A.books.isOwner())
      try {
        const Y = await A.books.DB.year(+from.slice(0, 4)),
          mt = ty.length ? null : A.books.typedFor(Y, from.slice(0, 7), site);
        if (mt != null) {
          sales = r2(+mt);
          src = 'month';
        }
        // wave 8 (zv319 #1): stock bought typed for the month on Tax year counts here too, less the Inventory
        // purchases already in Expenses (the same rule as Tax year), so nothing counts twice or drops out
        grid = A.books.gridStock ? A.books.gridStock(Y, from.slice(0, 7), site) : 0;
        // wave 9 (zv328 #2): rent, payroll and other bills typed for the month, where nothing of that kind is logged
        // (payroll: and no pay from the time clock or Schedule), so nothing counts twice
        costs = A.books.gridCosts ? A.books.gridCosts(Y, from.slice(0, 7), site, payExp || pay > 0) : 0;
        spent = r2(spent + grid + costs);
      } catch (e) {}
    // fixp15 (p34): an invoice paid this month that was never rung on the register (Owed to us) is in Sales in, once
    const invIn = src === 'month' || !A.owedPaidIn ? 0 : A.owedPaidIn(from, to, site);
    if (invIn) sales = r2(sales + invIn);
    // wave 9 (zv325 #2, council r126 B): with no Shopify and most days of the month not typed, a "short" figure is a
    // month of bills against a few days of sales. Count the days with no sales so far (today counts once it is typed).
    // Wave 10 (zv331 #7, zv334 #6): count from the day the store opened, or else its first day with sales, not from
    // the 1st: on opening day there is nothing missing to say.
    const opened = A.books && A.books.openedFor ? A.books.openedFor(+t.slice(0, 4)) : (S().tax || {}).opened,
      day1 = opened || Object.keys(Object.assign({}, rungOf(site), daysOf(site))).sort()[0] || t,
      start = day1 > from ? day1 : from,
      // Dec 27 (a04): days marked "Closed that day" (or closed in the store's hours) are not missing
      gone = shutDay,
      dset = new Set(ty.map(x => x.d).concat([...(sh.away || sh.days)])),
      open = [];
    for (let d = start; d <= end; d = addDays(d, 1)) if (dset.has(d) || !gone(d)) open.push(d);
    const of = open.length,
      have = open.filter(d => dset.has(d)).length,
      of2 = back || dset.has(t) || !open.includes(t) ? of : of - 1,
      gap = src === 'typed' && of2 > 1 && (of2 - have) * 2 > of2 ? { miss: of2 - have, of: of2 } : null;
    // Dec 27 (a05, a06): no stock bought this month: item costs are an estimate, the Weekly summary's rule (weekly.js)
    // fixp12 (p27): days split by department use the departments' own margins, not the usual bookstore one
    const cogsEst = sales > 0 && !(stockExp + grid > 0) ? itemGuess(from, to, site, sales) : null;
    // fixw35 (a05): how Tax year counts stock this year (owner: Tax year is theirs), for the words under Spent
    const stockSrc =
      stockExp > 0 && A.books && A.books.compute && A.books.isOwner && A.books.isOwner()
        ? await A.books
            .compute(+from.slice(0, 4), site)
            .then(c => c.cogsSrc || '')
            .catch(() => null)
        : null;
    // Hours brought in from an old system: about what they paid comes off as an estimate, until Payroll is logged
    const old = A.books && A.books.oldPay && !payExp ? await A.books.oldPay(from, end, site).catch(() => null) : null;
    if (old) ld.noPay = (ld.noPay || []).filter(n => !old.who.some(w => (A.samePerson ? A.samePerson(w, n) : w === n)));
    const left = r2(sales - spent - pay - (old ? old.cost : 0) - (cogsEst ? cogsEst.amt : 0)),
      // owner draws this month: said under cash only (drawLine), not in Spent or Left
      draws = r2(ex.filter(x => x.cat === DRAW).reduce((a, x) => a + (+x.amt || 0), 0));
    // fixw36 (a02 PAYING-BLOCKER): "$20,290 left" was sales less $0 spending. Rent, payroll or stock not logged yet this
    // month, while earlier months (or last year's) had them: said next to the figure, with what they usually come to.
    const rentHere = ex.some(x => x.cat === 'Rent or mortgage');
    const miss = [
      !back && !rentHere && !(costs > 0) && ['rent', 'rent'],
      !back && !(pay > 0) && !old && !payExp && !(costs > 0) && !(ld.noPay || []).length && ['pay', 'payroll'],
      !back && !(stockExp + grid > 0) && !cogsEst && ['stock', 'stock'],
    ].filter(Boolean);
    let usual = null;
    if (miss.length && sales > 0 && A.books && A.books.usualCosts)
      try {
        const u = await A.books.usualCosts(site, mk),
          l = miss.filter(([k]) => u[k] > 0).map(([k, t]) => [t, u[k]]);
        if (l.length) usual = { l, tot: l.reduce((a, x) => a + x[1], 0) };
      } catch (e) {}
    // w23 (a03, a04): a short month says why in the headline: the biggest one payee this month (not rent or pay),
    // and this week's Left over from the Weekly summary
    const byPayee = {};
    ex.filter(x => x.payee && !['Rent or mortgage', 'Payroll', DRAW].includes(x.cat)).forEach(x => {
      const k = x.payee.trim().toLowerCase();
      byPayee[k] = {
        t: (byPayee[k] || {}).t || x.payee.trim(),
        amt: r2(((byPayee[k] || {}).amt || 0) + (+x.amt || 0)),
      };
    });
    const big = Object.values(byPayee).sort((a, b) => b.amt - a.amt)[0] || null;
    // Dec 27 anchor 18 (a04): what left the bank this month (by the day paid), when a bill paid now counts in another month
    const paidEx = (S().exp || []).filter(x => mine(x) && x.date.slice(0, 7) === mk && x.date < to),
      early = moved.filter(x => x.date.slice(0, 7) === mk && covK(x) !== mk);
    // Dec 27 (a03, a04): this week's figure always, so Money and the Weekly summary each point at the other
    // fixw35 (a04, a05): the Weekly summary's top figure (Free to spend, else Left over), so both screens say one number
    const wk = !back && A.weekFree ? await A.weekFree().catch(() => null) : null,
      wkLeft = wk ? wk.v : null;
    return {
      big,
      wkLeft,
      wk,
      moved,
      paidOut: early.length ? r2(paidEx.reduce((a, x) => a + (+x.amt || 0), 0)) : null,
      // w32 (a03, a04): everything paid this month by the day paid (the typed Tax year bills too), for "Cash after"
      paidAll: r2(paidEx.reduce((a, x) => a + (+x.amt || 0), 0) + grid + costs),
      early,
      from,
      end,
      back,
      sales,
      invIn,
      src,
      gap,
      // wave 9 (zv330 #4): days saved with no sales tax and no rate: the sales still hold the sales tax
      taxUnknown: ty.some(x => x.taxAsk),
      taxIn: r2(ty.reduce((a, x) => a + (+x.tax || 0), 0)),
      typedDays: ty.length,
      rungDays: ty.filter(x => x.rung).length,
      returns: r2(ty.reduce((a, x) => a + (+x.refunds || 0) + (+x.returned || 0), 0)),
      tips: r2(ty.reduce((a, x) => a + (+x.tips || 0), 0)),
      shopDays: sh.days.size,
      shopAway: !!(sh.away && sh.away.size),
      spent,
      grid,
      costs,
      nExp: ex.length,
      stockExp,
      stockSrc,
      // roadmap step 2 (a04): rent logged this month counts in full here; the Weekly summary spreads it by week
      rent: r2(ex.filter(x => x.cat === 'Rent or mortgage').reduce((a, x) => a + (+x.amt || 0), 0)),
      pay,
      old, // pay for the hours brought in: {pay, cost, hours, who}, an estimate
      payExp,
      payTaxOnly: ld.taxOnly || 0, // the part of pay that is only employer taxes: its wages are in Expenses
      // wave 8 (zv322 #2): pay from the schedule for people with no clock-ins, and paid people with no hours at all
      payEst: ld.est,
      planPay: back ? 0 : ld.plan,
      estWho: ld.estWho,
      noPay: ld.noPay,
      gone: ld.gone, // scheduled shifts that ended with no clock-in (weekly.js labor)
      // wave 12 (a07): pay runs marked paid are in Expenses; pay is the estimate for the other days
      payRuns: ld.runs,
      payGaps: ld.gaps,
      // Dec 27 (a05): earlier pay was typed in Expenses, so this month's clock estimate goes once it is typed too
      payTyped: (S().exp || []).some(
        x =>
          x.site === site && x.cat === 'Payroll' && x.date && x.date < from && !/^payroll:/.test(String(x.src || '')),
      ),
      missed: A.missedText ? A.missedText(from, end) : '',
      cogsEst,
      usual,
      left,
      draws,
    };
  }
  // Money out so far: Expenses, pay from the time clock, and the estimate for hours brought in
  const spentAll = m => m.spent + m.pay + (m.old ? m.old.cost : 0);
  // The item costs of sales with no stock bought: the store's own departments, else the usual margin for its kind. One
  // rule for Money's month and the year's income tax (books.js costGuess).
  const itemGuess = (from, to, site, all) => {
    const sales = r2(all - (A.registerDeposits ? A.registerDeposits(from, to, site) : 0)); // a deposit: nothing sold yet
    return sales > 0 ? deptGuess(from, to, site, sales) || (A.cogsGuess ? A.cogsGuess(sales) : null) : null;
  };
  const srcLine = m =>
    m.src === 'shopify'
      ? 'Sales from Shopify.'
      : m.src === 'typed'
        ? m.rungDays
          ? 'Sales rung up in this app: ' +
            plural(m.rungDays, 'day') +
            (m.typedDays > m.rungDays ? ', plus ' + plural(m.typedDays - m.rungDays, 'day') + ' typed' : '') +
            '.'
          : 'Sales you typed or brought in: ' + plural(m.typedDays, 'day') + '.'
        : m.src === 'both'
          ? 'Sales from Shopify, plus ' + plural(m.typedDays, 'typed day') + ' Shopify does not have.'
          : m.src === 'month'
            ? 'Sales typed as a month total on Tax year.'
            : 'No sales in yet this month.';
  // "$500.00 pay + about $41.25 employer taxes", with the taxes on pay that is already in Expenses
  const paySplit = m => {
    if (!(m.payTaxOnly > 0)) return A.payTax(m.pay);
    const pay = r2((m.pay - m.payTaxOnly) / (1 + A.PAYROLL_TAX));
    return money(pay) + ' pay + about ' + money(r2(m.pay - pay)) + ' employer taxes';
  };
  const spentLine = m =>
    'Spent: ' +
    money(m.spent) +
    (m.grid || m.costs
      ? ', with ' +
        [m.grid && money(m.grid) + ' stock bought', m.costs && money(m.costs) + ' bills']
          .filter(Boolean)
          .join(' and ') +
        ' typed on Tax year and the rest'
      : '') +
    ' in Expenses (bills you logged as expenses count here)' +
    // wave 10 (zv337 #3): this card is money out, so stock counts the day it is paid
    (m.stockExp ? ', with ' + money(m.stockExp) + ' stock bought, counted the day you paid' : '') +
    (m.pay
      ? ', plus about ' +
        money(m.pay) +
        ' staff pay from the time clock (' +
        paySplit(m) +
        ')' +
        (m.payRuns ? ', an estimate for the days no paid pay run covers (' + runGaps(m.payGaps) + ')' : '') +
        (!m.payRuns && m.payTyped
          ? '. Estimate from the time clock; replaced once you log ' +
            new Date(m.from + 'T12:00:00').toLocaleString('en-US', { month: 'long' }) +
            '’s payroll'
          : '')
      : m.payExp
        ? '; staff pay is from Payroll expenses, not the time clock, so it counts once'
        : '') +
    '.' +
    (m.old ? ' Spent here has ' + A.oldPaySay(m.old) + ' (an estimate, until you log what you paid).' : '') +
    // fixw35 (a05): how Tax year counts it, in the words Tax year uses (it said "when it sells" with no shelf value)
    (m.stockExp && m.stockSrc != null && A.books.stockSay ? ' ' + A.books.stockSay(m.stockSrc) : '') +
    (m.cogsEst
      ? ' No stock bought, so Left takes off about ' +
        money(m.cogsEst.amt) +
        ' item costs, an estimate: ' +
        m.cogsEst.say +
        '.'
      : '') +
    (payNote(m) ? ' ' + payNote(m) : '');
  // "Dec 1 to 5 and Dec 20 to 26"
  const short = d => new Date(d + 'T12:00:00').toLocaleString('en-US', { month: 'short', day: 'numeric' });
  const runGaps = g =>
    names((g || []).map(([a, b]) => (a === b ? short(a) : short(a) + ' to ' + short(b).replace(/^\w+ /, ''))));
  // wave 8 (zv322 #2, zv315 #2): the same note as the weekly summary when pay is a schedule estimate or missing
  const names = l => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const payNote = m =>
    (m.gone && A.goneSay ? A.goneSay(m.gone) : '') +
    (m.payEst
      ? money(m.payEst) +
        ' of the pay is an estimate from the schedule (' +
        names(m.estWho) +
        ': no clock-ins yet, hourly pay only, no commission). '
      : '') +
    (m.noPay && m.noPay.length && A.noPaySay
      ? [A.noPaySay(m.noPay, m.end, m.back ? 'that month' : 'this month')]
          .map(x => [x.later, x.none].filter(Boolean).join(' '))
          .join('')
      : '') +
    // Dec 27 (a05, a06): an open clock-in from an earlier day counts 0 h until it is fixed
    (m.missed ? ' ' + m.missed + ' Fix it on Timesheets.' : '');
  // fixp9 (p22): used books bought from the public this month (usedin.js visits and lot credits), one line to the list.
  // Cash buys are already in Spent (Expenses); store credit is owed, not spent, so it is said here only.
  const usedLine = back => {
    const t =
      A.usedMonth && A.viewOn('usedin')
        ? A.usedMonth((back ? addDays(today().slice(0, 8) + '01', -1) : today()).slice(0, 7))
        : null;
    if (!t || !t.n) return '';
    return h(
      'p',
      { class: 'small usedbuyline' },
      h(
        'a',
        { href: '#/usedin/visits' },
        'Used books bought: ' +
          money(t.cash) +
          ' cash · ' +
          money(t.credit) +
          ' store credit (' +
          t.n +
          (t.n === 1 ? ' visit' : ' visits') +
          ') ›',
      ),
    );
  };
  // One "spent" figure everywhere: expenses plus pay from the time clock, with the split said in words.
  const spentSplit = m =>
    money(r2(m.spent - (m.grid || 0) - (m.costs || 0))) +
    ' expenses + ' +
    (m.grid ? money(m.grid) + ' stock bought typed on Tax year + ' : '') +
    (m.costs ? money(m.costs) + ' bills typed on Tax year + ' : '') +
    money(m.pay) +
    ' staff pay' +
    (m.payRuns ? ' estimated for days outside paid pay runs' : '') +
    ' (' +
    paySplit(m) +
    ')';
  // Anchor 9 (a07): "Mark as paid" moved the month's Spent with no word. One line, until "Got it" (or 14 days): the
  // pay run replaced the time-clock estimate for its days. Owner only (pay runs are in the owner's payroll area).
  // fixw35 (a07): shown once per change: marked seen the first time it shows (kept on this page until it is left)
  const paySeen = new Set();
  window.addEventListener('hashchange', () => /^#\/money/.test(location.hash) || paySeen.clear());
  function changedLine(m, c) {
    const r = ((S().payroll || {}).runs || []).find(
      x =>
        x.site === S().site &&
        x.status === 'paid' &&
        x.paid &&
        x.paid.was != null &&
        (!x.paid.told || paySeen.has(x.id + '|' + x.paid.at)) &&
        x.paid.on >= m.from &&
        x.paid.on <= m.end &&
        Date.now() - new Date(x.paid.at || 0) < 14 * 864e5,
    );
    if (!r || !isOwner()) return '';
    const p = r.paid;
    if (!p.told) {
      p.told = true;
      paySeen.add(r.id + '|' + p.at);
      A.save();
    }
    const now = r2((+p.gross || 0) + (+p.tax || 0) + (+p.fee || 0)),
      days =
        r.start.slice(0, 7) === r.end.slice(0, 7)
          ? short(r.start) + '–' + +r.end.slice(8)
          : short(r.start) + ' to ' + short(r.end);
    return h(
      'p',
      { class: 'small msg paychanged', role: 'status' },
      'Spending changed: staff pay now uses the ' +
        days +
        ' pay run (' +
        money(now) +
        ') instead of the time-clock estimate (' +
        money(p.was) +
        '). ',
      h(
        'button',
        {
          class: 'linkbtn',
          type: 'button',
          onclick: () => {
            p.told = true;
            paySeen.delete(r.id + '|' + p.at);
            A.save();
            fillMonth(c);
          },
        },
        'Got it',
      ),
    );
  }
  // roadmap step 2 (a01): bills on Bills and accounts due in the next month, under Left (Left itself stays money in
  // minus money out so far)
  function owedLine() {
    const l = A.billsOwed ? A.billsOwed(31) : [];
    if (!l.length) return '';
    const each = l
      .slice(0, 2)
      .map(x => x.t + ', ' + (x.due < today() ? 'past due' : 'due ' + A.fmtDate(x.due).replace(/, \d{4}$/, '')));
    return h(
      'p',
      { class: 'small owedsoon' },
      h('a', { href: '#/bills' }, 'Owed soon'),
      ': ' +
        money(r2(l.reduce((a, x) => a + x.amt, 0))) +
        ' (' +
        each.join('; ') +
        (l.length > 2 ? '; and ' + (l.length - 2) + ' more' : '') +
        ')',
    );
  }
  // Anchor 11 (a02): no sales in this month, but months typed on Tax year: one line with the year, so the card isn't all $0
  // anchor 19 (a02): last year's line is the same month last year ("Last December: $42,000"), not the whole year
  function yearLine(back) {
    if (!isOwner() || !A.books || !A.books.compute) return '';
    const p = h('p', { class: 'small yearline' }),
      y = +today().slice(0, 4),
      d = new Date(today().slice(0, 8) + '01T12:00:00');
    if (back) d.setMonth(d.getMonth() - 1);
    const mi = d.getMonth(),
      mName = d.toLocaleString('en-US', { month: 'long' });
    (async () => {
      for (const yy of [y, d.getFullYear() - 1]) {
        const c = await A.books.compute(yy, 'all').catch(() => null);
        const mm = c && yy !== y ? (c.months || [])[mi] : null;
        if (!c || !(yy === y ? c.salesTotal > 0 : mm && mm.sales > 0)) continue;
        const go = () => {
          S().booksYear = yy;
          delete S().booksYearAt;
          A.save(true);
        };
        return p.append(
          (yy === y ? 'This year so far: ' + whole(c.salesTotal) : 'Last ' + mName + ': ' + whole(mm.sales)) +
            (A.shopHere(S().site) ? ' sales · ' : ' sales, all stores together · '),
          h('a', { href: '#/books', onclick: go }, 'Tax year ›'),
        );
      }
      p.remove();
    })();
    return p;
  }
  // Dec 27 (a07): Money jumped when the tax total came in or the month card redrew. Remember the first card on screen
  // and where it sat; after the redraw, scroll so it sits there again.
  // Dec 27 (a07): after "Closed that day" (and its Undo) the Close card redrew and the page jumped, so the next tap on
  // "Close November" missed. pinAt(el, sel) keeps that button where it sat on screen through every redraw for 2 seconds
  // (the new copy found by sel; "✓ Closed" takes the button's place), above any message at the bottom. Off screen: the
  // card keeps its place instead (steady).
  let pin = null;
  const pinAt = (el, sel) => {
    const y = el ? el.getBoundingClientRect().top : -1;
    pin = y >= 0 && y < innerHeight ? { sel, y, until: Date.now() + 2000 } : null; // on screen only
  };
  function pinKeep() {
    const el = pin && Date.now() < pin.until && document.querySelector(pin.sel);
    if (!el) return;
    window.scrollBy(0, el.getBoundingClientRect().top - pin.y);
    const tr = document.getElementById('toasttray'),
      r = el.getBoundingClientRect(),
      tt = tr && tr.children.length ? tr.getBoundingClientRect().top : innerHeight;
    if (r.bottom > tt - 8) window.scrollBy(0, r.bottom - tt + 16);
  }
  function steady() {
    if (pin && Date.now() < pin.until) return pinKeep;
    const y = window.scrollY,
      main = document.querySelector('main');
    if (!main || y <= 0) return () => {};
    const el = [...main.querySelectorAll('.card')].find(x => x.getBoundingClientRect().top >= 0);
    if (!el) return () => {};
    const top = el.getBoundingClientRect().top,
      id = el.id;
    return () => {
      const now = el.isConnected ? el : id && document.getElementById(id);
      if (now) window.scrollBy(0, now.getBoundingClientRect().top - top);
    };
  }
  // the month to close, from the 1st to day `upTo` of the next month, while it is open and the store was open in it
  function closeDue(upTo) {
    const t = today();
    if (!isOwner() || +t.slice(8) > upTo) return null;
    const first = t.slice(0, 8) + '01',
      from = addDays(first, -1).slice(0, 8) + '01',
      k = from.slice(0, 7),
      opened = A.books && A.books.openedFor ? A.books.openedFor(+k.slice(0, 4)) : (S().tax || {}).opened,
      site = S().site,
      any =
        (opened && opened < first) ||
        typed(from, first, site).length ||
        (S().exp || []).some(x => x.site === site && x.date >= from && x.date < first);
    // not open yet: no month of sales to close
    return closedOf()[k] || !any || notOpenYet() ? null : k;
  }
  // Dec 27 (a07): the first 10 days of a month, "Close <last month>: N of 5 checks" at the top of Money (Today has
  // its own line until the 15th). The count comes from the same Close card, worked out off screen.
  function closeTop(v, c) {
    const k = closeDue(10);
    if (!k) return closedTop(v, c);
    const name = monthName(k),
      go = h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            monthBack = toClose = true;
            fillMonth(c);
            if (A.monthSpend) A.monthSpend(true);
          },
        },
        'Check them ›',
      ),
      box = h('div', { class: 'card closetop' }, h('h2', null, 'Close ' + name), h('p', null, go));
    v.append(box);
    thisMonth(true)
      .then(m => {
        const ul = closeCard(m, name, c).querySelector('.closelist');
        const count = () => {
          const li = ul ? [...ul.children].filter(x => x.matches('li.ok, li.todo')) : [];
          if (li.length < CLOSE_CHECKS) return false;
          box.firstChild.textContent =
            'Close ' + name + ': ' + li.filter(x => x.matches('.ok')).length + ' of ' + CLOSE_CHECKS + ' checks done';
          return true;
        };
        if (ul && !count()) {
          const mo = new MutationObserver(() => count() && mo.disconnect());
          mo.observe(ul, { childList: true });
        }
      })
      .catch(() => {});
  }
  // fixp4 (p09): closed on the 1st, Money's top said only "Nothing in yet this month". Days 1-10 after a close:
  // "December closed: left $X" with the way to it (Last month)
  function closedTop(v, c) {
    const t = today(),
      k = addDays(t.slice(0, 8) + '01', -1).slice(0, 7);
    if (!isOwner() || +t.slice(8) > 10 || !closedOf()[k]) return;
    const name = monthName(k),
      b = h('b', null, name + ' closed'),
      box = h(
        'div',
        { class: 'card closedtop' },
        h('p', null, b, ' '),
        h(
          'button',
          {
            class: 'btn sm ghost',
            type: 'button',
            onclick: () => {
              monthBack = toClose = true;
              fillMonth(c);
            },
          },
          'See ' + name + ' ›',
        ),
      );
    v.append(box);
    thisMonth(true)
      .then(m => {
        if (m && isFinite(m.left))
          b.textContent =
            name +
            ' closed: ' +
            (m.left >= 0 ? 'left ' : 'short ') +
            whole(Math.abs(m.left)) +
            (m.cogsEst ? ' (estimate)' : '');
      })
      .catch(() => {});
  }
  let monthBack = false; // "This month" or "Last month" on Money home (this device, until the page reloads)
  let monthPicked = false; // fixp10 (p24): Money has opened once (its first opening may pick last month)
  let toTax = false,
    toEstAmt = false;
  let stPayWant = null,
    toPast = false;
  let toClose = false; // Anchor 10 (a07): #/money/close (Today's "Close November") opens Last month at the Close card
  function monthCard(v) {
    if (!isMgr()) return;
    if (A.param() === 'close' && isOwner()) monthBack = toClose = true;
    stSome = A.param() === 'stbefore' && isOwner();
    // fixw40 (r11): #/money/pastq (Today's "Tell us which past taxes you paid") opens at the past-tax questions
    toPast = A.param() === 'pastq' && isOwner();
    // w33 (a07): #/money/stpay.<period start> (Today's "I paid Q3 2026 ›") opens that period's I paid form
    stPayWant = isOwner() && /^stpay\.\d{4}-\d\d-\d\d$/.test(A.param()) ? A.param().slice(6) : null;
    // w32 (a05): #/money/estamt ("Type the real amount") opens the amounts form for payments sent outside the app
    toEstAmt = A.param() === 'estamt' && isOwner();
    // Anchor 12 (a06): #/money/setaside (the weekly summary's income tax line) opens at the set-aside sum
    if (A.param() === 'setaside' && isOwner()) {
      monthBack = false;
      toTax = true;
    }
    // fixp10 (p24): the 1st to the 5th, Money opens on last month until its close is done ("Nothing in yet this month"
    // on Jan 1 hid December). Once, until the page reloads: a tap on This month stays.
    else if (!monthPicked && closeDue(5)) monthBack = true;
    monthPicked = true;
    const c = h('div', { class: 'card thismonth' });
    // w31 (a06): a worked day with no sales, said right under the headline (Money is short by that day)
    workedSay().forEach(x =>
      v.append(
        x.noShift
          ? h(
              'p',
              { class: 'msg warn workednosales workednoshift' },
              x.t + ' ',
              h('a', { href: '#/timesheets/fix.' + x.id }, 'Not a real shift ›'),
              ' / ',
              h('a', { href: '#/sales/' + x.d }, 'It was open: type sales ›'),
            )
          : x.shut
            ? h(
                'p',
                { class: 'msg warn workednosales workedshut' },
                x.t.replace(/ · It was open: type sales$/, '. '),
                h('a', { href: '#/sales/' + x.d }, 'It was open: type sales ›'),
                ' / ',
                h('button', { class: 'linkbtn', type: 'button', onclick: () => noSalesDay(x.d) }, 'Closed: no sales'),
              )
            : h(
                'p',
                { class: 'msg warn workednosales' },
                x.t.replace(/ · Type them$/, '. Money is short until they are in. '),
                h('a', { href: '#/sales/' + x.d }, 'Type them ›'),
              ),
      ),
    );
    // fixp1 (p04): #/money/stfile.<period start>: that period's filing step, right under the headline
    if (isOwner() && /^stfile\.\d{4}-\d\d-\d\d$/.test(A.param())) {
      const fc = stFileCard(A.param().slice(7)),
        hd = v.querySelector('.head');
      if (hd) hd.after(fc);
      else v.prepend(fc);
      setTimeout(() => fc.isConnected && fc.scrollIntoView({ block: 'start' }), 50);
    }
    // Anchor 16 (a07): the sales tax period to pay now (stList fills it), first
    // w34 (a05): the cards that fill in late keep their room (holdRoom), so the page does not jump under a tap
    if (isOwner())
      v.append(
        holdRoom(
          h('div', { class: 'card sttop', hidden: true }),
          'sttop',
          guess(() => salesTaxHeld().prevAmt > 0 || stUnpaid().some(answered), 120),
        ),
      );
    if (isOwner()) closeTop(v, c);
    // Anchor 11 (a05, a06): "Taxes paid outside the app" sits at the top of Money until it is answered (lateLine fills it)
    if (isOwner())
      v.append(
        holdRoom(
          h('div', { class: 'card catchtop', hidden: true }),
          'catchtop',
          guess(() => stOld().length, 260),
        ),
      );
    v.append(c);
    fillMonth(c);
    // Wave 12 (a05): the same estimated tax block as Owner pay and Tax summary, each year on its own line
    if (isOwner() && A.books && A.books.taxHeadFor)
      c.after(
        h('div', { class: 'card taxblock' }, h('h2', null, 'Estimated income tax'), A.books.taxHeadFor(null, 'money')),
      );
  }
  // w34 (a05): Money grew from 3,000 to 5,500 px while it added up, and taps landed on the wrong button. A card that
  // fills in late takes the height it had last time (this tab), or a guess, until it is filled (holdDone).
  const HOLD_K = 'ss-money-h';
  const holdMap = () => {
    try {
      return JSON.parse(sessionStorage.getItem(HOLD_K)) || {};
    } catch (e) {
      return {};
    }
  };
  // a first-visit guess never stops the page (a sum that throws: no room held)
  const guess = (f, px) => {
    try {
      return f() ? px : 0;
    } catch (e) {
      return 0;
    }
  };
  function holdRoom(el, k, px0) {
    const px = holdMap()[S().site + k] || px0 || 0;
    if (px > 0) {
      el.hidden = false;
      el.style.minHeight = px + 'px';
      el.append(h('p', { class: 'small muted holding' }, 'Adding up…'));
    }
    return el;
  }
  function holdDone(el, k) {
    if (!el) return;
    el.style.minHeight = '';
    try {
      const m = holdMap();
      m[S().site + k] = el.hidden ? 0 : el.offsetHeight;
      sessionStorage.setItem(HOLD_K, JSON.stringify(m));
    } catch (e) {}
  }
  function fillMonth(c) {
    const keep = steady();
    if (c.offsetHeight)
      c.style.minHeight = c.offsetHeight + 'px'; // hold the height while it adds up again
    // Dec 31 (r04): first draw: the height it had last time in this tab, so the buttons under it don't jump
    else if (holdMap()[S().site + (monthBack ? 'monthB' : 'month')])
      c.style.minHeight = holdMap()[S().site + (monthBack ? 'monthB' : 'month')] + 'px';
    const first = today().slice(0, 8) + '01',
      name = new Date((monthBack ? addDays(first, -1) : first) + 'T12:00:00').toLocaleString('en-US', {
        month: 'long',
      });
    const pick = h(
      'div',
      { class: 'seg', role: 'group', 'aria-label': 'Which month' },
      [
        [false, 'This month'],
        [true, 'Last month'],
      ].map(([b, t]) =>
        h(
          'button',
          {
            type: 'button',
            'aria-pressed': String(b === monthBack),
            class: b === monthBack ? 'on' : null,
            onclick: () => {
              if (monthBack === b) return;
              monthBack = b;
              fillMonth(c);
              if (A.monthSpend) A.monthSpend(b);
            },
          },
          t,
        ),
      ),
    );
    // Anchor 2 (a05): with more than one store, say which (Tax year can show all stores together)
    const one = A.liveSites().length > 1 ? ', ' + A.site().name + ' only' : '';
    c.replaceChildren(
      h('h2', null, (monthBack ? name : name + ' so far') + one),
      pick,
      h('p', { class: 'small muted' }, 'Adding it up…'),
    );
    // Label first, in the page and on screen, so a screen reader says "Sales in: $0", not a number then a word.
    const stat = (val, label, cls, more) =>
      h(
        'div',
        { class: 'stat' + (cls ? ' ' + cls : '') },
        h('span', null, label + ':'),
        h('b', null, val),
        more || null,
      );
    const back = monthBack;
    // the Close card stays until its new copy is ready (a redraw of the same month), so the page keeps its length
    let oldClose = c.nextElementSibling;
    if (oldClose && !oldClose.classList.contains('monthclose')) oldClose = null;
    if (oldClose && !back) oldClose.remove();
    const done = () => {
      c.style.minHeight = '';
      if (oldClose && oldClose.isConnected && !(back && isOwner())) oldClose.remove();
      keep();
    };
    thisMonth(back)
      .then(async m => {
        if (back !== monthBack) return; // switched again while adding up
        c.lastChild.remove();
        const out = m.left;
        // zv291 #7, zv292 #7, zv288 #4: with no sales in, "Short $1,043" in orange read like missing money.
        // Say no sales are in yet, and keep the spending.
        const none = noSalesTxt(back, name);
        c.append(
          h(
            'div',
            { class: 'grid g3' },
            stat(money(m.sales), 'Sales in'),
            stat(money(spentAll(m)), 'Spent', null, paidNow(m)),
            // ns4 (omar): $1,364.57 in, $777.81 spent, "short $141.92" did not add up with this only in small print
            m.src && !m.gap && m.cogsEst
              ? stat(money(m.cogsEst.amt), 'Cost of what you sold, estimate', 'cogsrow')
              : null,
            m.src && m.gap
              ? h('p', { class: 'nosales salesgap' }, gapTxt(m))
              : m.src
                ? stat(
                    money(Math.abs(out)),
                    (out >= 0 ? 'Left' : 'Short') +
                      (m.cogsEst ? ', estimate' : '') +
                      (m.taxUnknown ? ', before sales tax' : ''),
                    out >= 0 ? 'good' : 'warnc',
                  )
                : h(
                    'p',
                    { class: 'nosales' },
                    none,
                    ringsHere() ? ' Ring them up, and this shows what is left.' : typeIn(back),
                  ),
          ),
          back ? '' : owedLine(),
          m.src ? '' : yearLine(back),
          m.pay ? h('p', { class: 'small' }, spentSplit(m) + '.') : '',
          m.old ? h('p', { class: 'small oldpay' }, 'Spent has ' + A.oldPaySay(m.old) + ' (estimate).') : '',
          // Anchor 9 (a04): pay for a shift later today is not spent yet
          m.planPay > 0
            ? h(
                'p',
                { class: 'small planpay' },
                'Planned pay (not yet worked): ' +
                  money(m.planPay) +
                  ' (' +
                  A.payTax(m.planPay) +
                  ', estimate), for shifts later today. Not in Spent yet.',
              )
            : '',
          changedLine(m, c),
          // zv313 #3, zv310 #2: returns and tips shown on their own, never taken off twice or counted as sales
          m.returns || m.tips
            ? h(
                'p',
                { class: 'small monthret' },
                (m.returns ? 'Refunds and returns: ' + money(m.returns) + ', already taken out of Sales in. ' : '') +
                  (m.tips ? 'Tips passed to staff: ' + money(m.tips) + ', not in Sales in, no sales tax on them.' : ''),
              )
            : '',
          usedLine(back),
          m.invIn > 0
            ? h(
                'p',
                { class: 'small owedinline' },
                h(
                  'a',
                  { href: '#/owed' },
                  'Sales in includes ' + money(m.invIn) + ' of invoices paid, not rung on the register ›',
                ),
              )
            : '',
          // fixp12 (p28 #1): a draw is cash out, not a cost: said here, never taken off Spent or Left
          m.draws > 0
            ? h(
                'p',
                { class: 'small drawline' },
                'Owner draws ' +
                  (back ? 'in ' + name : 'this month') +
                  ': ' +
                  money(m.draws) +
                  '. Cash you took out, not a cost: not in Spent or Left.',
              )
            : '',
          h(
            'p',
            { class: 'small' },
            m.src ? srcLine(m) + ' ' : '',
            m.shopAway ? A.shopElse() + ' ' : '',
            spentLine(m),
            m.rent
              ? [
                  ' Rent counts in full here; the Weekly summary spreads it by week, so the two differ. ',
                  h('a', { href: '#/week' }, 'Weekly summary ›'),
                ]
              : '',
          ),
          A.drawerPaidBox ? A.drawerPaidBox(m.from, m.end, () => fillMonth(c)) : '',
          // anchor 15 (a03, a04): a bill paid in one month for another says where it counts
          ...(m.moved || [])
            .slice(0, 2)
            .map(x => h('p', { class: 'small covnote' }, A.books && A.books.covSay ? A.books.covSay(x) : '')),
        );
        // zv301 #3, zv303 #10: the big number at the top follows the month picked
        const hd = document.querySelector('main .head .headline'),
          x = headFor(m, back, name);
        if (hd)
          hd.replaceChildren(
            ...(x
              ? [
                  h('span', { class: 'bignum' + (x.wait ? ' adding' : '') }, x.n),
                  h('span', { class: 'biglabel' }, x.label),
                  // fixw36: the note and "How we got this ›" stay when the month card redraws the top
                  x.note ? h('span', null, x.note()) : '',
                  x.how ? x.how() : '',
                  h('p', { class: 'small muted' }, x.sub),
                  x.act ? h('a', { class: 'btn sm act', href: x.act.href }, x.act.t) : '',
                ]
              : [h('span', { class: 'biglabel' }, 'Nothing in yet ' + (back ? 'for ' + name : 'this month'))]),
          );
        // fixp12 (p27): the split by department and the monthly goal, when typed or set (the goal box for managers too)
        {
          const dc = deptCard(m.from, back ? today().slice(0, 8) + '01' : addDays(today(), 1), name);
          const gc = goalCard(true); // fixp13 (p27): the goal stays when Money opens on last month
          [dc, gc].forEach(x => x && (x.classList.remove('card'), x.classList.add('inmonth'), c.append(x)));
        }
        if (isOwner() && A.books && A.books.taxDue) {
          const tx = h('div', { class: 'setaside' });
          c.append(tx);
          setAsideInto(tx, back, name);
        }
        c.append(
          h(
            'div',
            { class: 'row' },
            ringsHere() ? h('a', { class: 'btn sm', href: '#/receipts' }, 'Sales and returns') : null,
            h(
              'a',
              { class: 'btn sm' + (ringsHere() ? ' ghost' : ''), href: '#/sales' },
              m.src === 'shopify'
                ? 'Type a day Shopify missed'
                : ringsHere()
                  ? 'Type a day not rung up here'
                  : "Add today's sales",
            ),
            h('a', { class: 'btn sm ghost', href: '#/sales/import' }, 'Bring in from another register'),
          ),
          // Dec 27 (a07): a finished month in one file for the accountant (the Tax year figures, books.js).
          // Once the month is closed, the "<Month> is closed" card below has the same button: show it once.
          back && isOwner() && A.books && A.books.monthCsv && !closedOf()[m.from.slice(0, 7)]
            ? h(
                'p',
                { class: 'small' },
                h(
                  'button',
                  {
                    class: 'btn sm ghost monthcsv',
                    type: 'button',
                    onclick: () => A.books.monthCsv(addDays(today().slice(0, 8) + '01', -1).slice(0, 7)),
                  },
                  'Download ' + name + ' (.csv)',
                ),
                ' ',
                printBtn(m, name),
                ' Sales, sales tax, spending by kind and pay, for your accountant.',
              )
            : '',
        );
        if (!(back && isOwner())) done();
        if (back && isOwner()) {
          const cc = closeCard(m, name, c);
          if (oldClose && oldClose.isConnected) oldClose.replaceWith(cc);
          else c.after(cc);
          done();
          if (pin && cc.ready) cc.ready.then(() => pinKeep()).catch(() => {});
          if (toClose) {
            toClose = false;
            setTimeout(() => cc.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
          }
        }
      })
      .catch(e => {
        console.error(e);
        if (back !== monthBack) return;
        c.lastChild.remove();
        if (oldClose) oldClose.remove();
        done();
        // Wave 11 (zv340): a month with nothing typed says so and where to type it, instead of "Could not add up"
        const t = today(),
          first = t.slice(0, 8) + '01',
          from = back ? addDays(first, -1).slice(0, 8) + '01' : first,
          to = back ? first : addDays(t, 1),
          site = S().site,
          days = Object.keys(Object.assign({}, rungOf(site), daysOf(site))).filter(d => d >= from && d < to),
          exp = (S().exp || []).some(x => x.site === site && x.date >= from && x.date < to);
        c.append(
          days.length || exp
            ? h(
                'p',
                { class: 'small muted' },
                'Could not add up ' + name + ' just now. ',
                h('button', { type: 'button', class: 'linkbtn', onclick: () => fillMonth(c) }, 'Try again'),
              )
            : h(
                'p',
                { class: 'small' },
                'Nothing typed for ' + name + ' yet. ',
                h('a', { href: '#/sales' }, 'Type it here ›'),
              ),
        );
      });
  }
  // ---------- Dec 27 (a07): close last month ----------
  // The owner's month-end check on Money > Last month, then "Close November": duties[site].closed[month] = {month, at,
  // by}, owner only (never S().tax: staff can read it). Changing a closed month only warns (A.closedWarn), never blocks.
  // "Closed that day" goes on the Schedule's closed days (shifts.closed[site]); "Not this month" on a usual bill is
  // duties[site].closeSkip[month].
  const dutyD = () => {
    const s = S();
    s.duties = s.duties && typeof s.duties === 'object' ? s.duties : {};
    return (s.duties[s.site] = s.duties[s.site] || {});
  };
  const closedOf = () => ((S().duties || {})[S().site] || {}).closed || {};
  const monthName = k => new Date(k + '-15T12:00:00').toLocaleString('en-US', { month: 'long' });
  A.monthClosed = d => (d && isOwner() ? closedOf()[String(d).slice(0, 7)] || null : null);
  A.closedWarn = d => {
    const c = A.monthClosed(d);
    return c ? monthName(c.month) + ' is closed. Changing it changes what your accountant has.' : '';
  };
  // w36 (a07): a save into a closed month asks first, in the page (go: save; the box goes on Cancel), and the change is
  // kept on the close (closed[month].changed [{at, amt, what}]) so the Close card says the download is out of date
  A.closedAsk = (d, go) => {
    const c = A.monthClosed(d);
    if (!c) return null;
    const box = h(
      'div',
      { class: 'msg small warn closedask', role: 'alert' },
      h('p', null, A.closedWarn(d).replace('Changing it', 'Saving') + ' Save anyway?'),
    );
    box.append(
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn sm', type: 'button', onclick: () => (box.remove(), go()) }, 'Save anyway'),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => box.remove() }, 'Cancel'),
      ),
    );
    return box;
  };
  A.closedChange = (d, amt, what) => {
    const c = A.monthClosed(d);
    if (!c || !(Math.abs(+amt) >= 0.01)) return;
    (c.changed = c.changed || []).push({ at: new Date().toISOString(), amt: r2(+amt), what: String(what || '') });
    c.changed.splice(0, c.changed.length - 20);
  };
  // the changes made since the file was last downloaded (or since the close)
  const staleOf = c => (c.changed || []).filter(x => x.at > (c.dl || c.at));
  // the Schedule's closed days, or (no schedule yet) the owner's own list, so the schedule is never made here
  const shut = () => {
    const s = S();
    if (s.shifts && s.shifts.v === 1) {
      s.shifts.closed = s.shifts.closed || {};
      return (s.shifts.closed[s.site] = s.shifts.closed[s.site] || {});
    }
    const d = dutyD();
    return (d.shut = d.shut || {});
  };
  const isShut = d =>
    !!((((S().shifts || {}).closed || {})[S().site] || {})[d] || (((S().duties || {})[S().site] || {}).shut || {})[d]);
  // Anchor 9 (a07): one rule for "the store was closed that day": Money's count, the Close card and Weekly's labor %
  // Dec 27 (a06): the store's regular closed days (Store facts, facts.js) count too, even with no open hours typed
  // fixw37 (a07 PAYING-BLOCKER): a regular closed day someone clocked in on is not closed until that day is answered
  // ("Closed that day", or "Closed: no sales"). "Closed every Sunday" hid Sun Dec 27, when Sam worked 5 hours.
  const shutDay = d => isShut(d) || (!!(A.facts && A.facts.closedDay && A.facts.closedDay(d)) && !workedOn(d));
  let wkCache = null;
  function workedOn(d) {
    const pu = ((S().shifts || {}).punches || {})[S().site] || [];
    if (!wkCache || wkCache.pu !== pu || wkCache.n !== pu.length)
      wkCache = {
        pu,
        n: pu.length,
        days: new Set(pu.filter(p => p.in && p.via !== 'sample').map(p => isoDay(new Date(p.in)))),
      };
    return wkCache.days.has(d);
  }
  // w22 (a04): open: not shut, and not before the day the store opened
  const openDay = d => {
    const o = A.books && A.books.openedFor ? A.books.openedFor(+d.slice(0, 4)) : (S().tax || {}).opened;
    return !shutDay(d) && !(o && d < o);
  };
  // w31 (a06 PAYING-BLOCKER): a day someone worked (clock-ins or typed hours) with no sales saved, in a store no register
  // sends sales to. The last 7 days, and today once everyone is clocked out after 5 PM. A day marked closed, or a
  // regular closed day, is still said (shut: true), until it has sales or "Closed: no sales". [{d, who: [names], shut}]
  function workedNoSales() {
    if (!isMgr() || !noSync()) return [];
    const pu = ((S().shifts || {}).punches || {})[S().site] || [],
      t = today(),
      from = addDays(t, -7),
      have = new Set(typed(from, addDays(t, 1), S().site).map(x => x.d)),
      op = A.books && A.books.openedFor ? A.books.openedFor(+t.slice(0, 4)) : (S().tax || {}).opened,
      done = new Date().getHours() >= 17 && !pu.some(p => p.in && !p.out && p.via !== 'sample'),
      by = {};
    // fixw39 (security): a clock-in marked "Not a real shift" is not a worked day
    const T = window.SSShifts || {},
      ids = {};
    pu.forEach(p => {
      if (!p.in || p.via === 'sample' || (T.notOff && T.notOff(p))) return;
      const d = isoDay(new Date(p.in));
      if (d < from || d > t || (d === t && (!done || !p.out)) || have.has(d) || (op && d < op)) return;
      (by[d] = by[d] || new Set()).add(String(p.who || 'Someone').replace(' (sample)', ''));
      (ids[d] = ids[d] || []).push(p.id);
    });
    // fixw39 (anchor 27, a05): in a store that uses the Schedule, a day with no shift on it (noShift) may be a test or a
    // tap by mistake, so it asks "real?" before it asks for sales
    const sc = (((S().shifts || {}).sched || {})[S().site] || []).filter(x => x && x.date),
      noShift = d =>
        !sc.some(x => x.date === d) && sc.some(x => x.who && x.date >= addDays(d, -14) && x.date <= addDays(d, 7));
    // w32 (a05): a worked day marked "Closed that day" is still said, as marked closed (shut: true)
    // fixw37 (a07): so is a worked day on a regular closed day: "Sun Dec 27 is marked closed, but Sam worked"
    return Object.keys(by)
      .sort()
      .map(d => {
        const shut = isShut(d) || !!(A.facts && A.facts.closedDay && A.facts.closedDay(d));
        return { d, who: [...by[d]], shut, noShift: !shut && noShift(d), ids: ids[d] };
      });
  }
  // w32 (a05): "Closed: no sales" on a worked day marked closed saves a $0 day, so Money stops asking (drawer asks stay)
  function noSalesDay(d) {
    const site = S().site;
    if (daysOf(site)[d]) return;
    box(site).days[d] = { total: 0, at: new Date().toISOString(), closedNoSales: true };
    A.save();
    A.route();
    A.undoToast('Saved: no sales on ' + dayLbl(d) + '.', () => {
      const b = box(site).days;
      if (b[d] && b[d].closedNoSales) delete b[d];
      A.save();
      A.route();
    });
  }
  const dayLbl = d =>
    new Date(d + 'T12:00:00')
      .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
      .replace(',', '');
  const whoSay = l => (l.length > 2 ? l.slice(0, 2).join(', ') + ' and ' + (l.length - 2) + ' more' : l.join(' and '));
  // "Sun Dec 27: Sam worked, no sales typed · Type them" (one line a day; 3 days or more: one line)
  function workedSay() {
    let l = [];
    try {
      l = workedNoSales();
    } catch (e) {
      console.error(e); // a line that can't be worked out never takes Money's month card with it
    }
    const sh = l
        .filter(x => x.shut)
        .map(x => ({
          t: dayLbl(x.d) + ' is marked closed, but ' + whoSay(x.who) + ' worked · It was open: type sales',
          d: x.d,
          shut: true,
        })),
      ns = l
        .filter(x => x.noShift)
        .map(x => ({
          t: dayLbl(x.d) + ': clock-in on a day with no shift (' + whoSay(x.who) + '): real?',
          d: x.d,
          noShift: true,
          id: x.ids[0],
        })),
      op = l.filter(x => !x.shut && !x.noShift);
    if (op.length > 2)
      return sh.concat(ns, {
        t: op.length + ' worked days have no sales typed (' + op.map(x => dayLbl(x.d)).join(', ') + ') · Type them',
        d: op[0].d,
      });
    return sh.concat(
      ns,
      op.map(x => ({ t: dayLbl(x.d) + ': ' + whoSay(x.who) + ' worked, no sales typed · Type them', d: x.d })),
    );
  }
  if (window.SSAreas && SSAreas.needs)
    SSAreas.needs.push(() =>
      workedSay().map(x => ({
        t: x.shut ? x.t.replace(/ · It was open: type sales$/, ' · Sales or no sales?') : x.t,
        href: x.noShift ? '#/money' : '#/sales/' + x.d,
        area: 'money',
        first: true,
      })),
    );
  // big days many stores close, named next to the day so "Closed that day" is an easy pick
  const holiday = d => (A.holidayName ? A.holidayName(d) : '');
  const noHours = () => {
    try {
      const w = A.handbook && A.handbook.hoursOf();
      return !(w && A.handbook.DAYKEY.some(x => w[x]));
    } catch (e) {
      return false;
    }
  };
  // w22 (a06): "Yes, closed every Sunday" adds Sunday to the store's regular closed days
  const everyWeek = (name, done) => () => {
    const k = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][
      ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(name)
    ];
    A.facts
      .setClosedDays([...new Set(A.facts.closedKeys().concat([k]))])
      .then(() => {
        toast(name + 's are a regular closed day now. Change it on Store facts.');
        done();
      })
      .catch(e => toast('Not saved: ' + e.message));
  };
  // fixw37 (a07): "Closed these 4 Sundays in November?" marks those days closed; the tick adds the weekday for good
  function wkAsk(miss, k, redo) {
    const name = wkShut(miss),
      wd = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(name),
      same = miss.filter(d => new Date(d + 'T12:00:00').getDay() === wd),
      days = same.filter(d => !workedOn(d)),
      worked = same.filter(d => workedOn(d)),
      can = A.facts && A.facts.canWrite && A.facts.canWrite('hours.week'),
      tick = h('input', { type: 'checkbox', class: 'wkalways' }),
      n = days.length,
      what = n === 1 ? '1 ' + name : n + ' ' + name + 's',
      mo = monthName(k);
    const yes = () => {
      days.forEach(d => (shut()[d] = true));
      A.save();
      const undo = () => {
        days.forEach(d => delete shut()[d]);
        A.save();
        redo();
      };
      if (tick.checked) return everyWeek(name, redo)();
      redo();
      A.undoToast('Marked closed: ' + what + ' in ' + mo + '.', undo);
    };
    return h(
      'div',
      { class: 'small hoursask' },
      n
        ? [
            h(
              'p',
              null,
              'Closed these ' + what + ' in ' + mo + '? ',
              h('button', { class: 'linkbtn', type: 'button', onclick: yes }, 'Yes, closed these ' + what),
            ),
            can ? h('label', { class: 'small' }, tick, ' Every ' + name + ' from now on') : null,
          ]
        : null,
      worked.length
        ? h(
            'p',
            null,
            worked.map(dayLabel).join(', ') +
              ': someone clocked in, so answer ' +
              (worked.length === 1 ? 'that day' : 'those days') +
              ' one at a time.',
          )
        : null,
      !can
        ? h('p', null, h('a', { href: '#/facts/closed' }, 'Set regular closed days'), ' and those days stop counting.')
        : null,
    );
  }
  const wkShut = l => {
    const n = {};
    l.forEach(d => (n[new Date(d + 'T12:00:00').getDay()] = (n[new Date(d + 'T12:00:00').getDay()] || 0) + 1));
    const k = Object.keys(n).find(w => n[w] >= 2);
    return k == null ? '' : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][k];
  };
  const dayLabel = d =>
    new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const NOT_USUAL = ['Payroll'].concat(COGS_CATS);
  // Kinds of bills logged in both of the 2 months before, not this one: [{cat, months: ['Oct', 'Sep']}]
  function usualMissing(k) {
    const site = S().site,
      p1 = addDays(k + '-01', -1).slice(0, 7),
      prev = [p1, addDays(p1 + '-01', -1).slice(0, 7)],
      catsIn = mk =>
        new Set((S().exp || []).filter(x => x.site === site && String(x.date).slice(0, 7) === mk).map(x => x.cat)),
      now = catsIn(k),
      p = prev.map(catsIn),
      skip = ((dutyD().closeSkip || {})[k] || []).slice();
    return [...p[0]]
      .filter(c => c && p[1].has(c) && !now.has(c) && !NOT_USUAL.includes(c) && !skip.includes(c))
      .map(c => ({ cat: c, months: prev.map(mk => monthName(mk).slice(0, 3)) }));
  }
  // Shipments checked in that month with a cost, and no Inventory purchases expense for them
  function stockUnpaid(from, to) {
    const site = S().site,
      ex = (S().exp || []).filter(x => x.site === site && x.cat === 'Inventory purchases');
    return (S().receiving || [])
      .filter(x => x.site === site && x.status === 'done')
      .map(x => ({
        x,
        d: String(x.docDate || x.arrivedAt || x.doneAt || x.at || '').slice(0, 10),
        amt: r2(
          (x.lines || []).reduce((a, l) => a + (l.qty || l.got || 0) * (l.cost || 0), 0) +
            (x.charges || []).reduce((a, c) => a + (c.amount || 0), 0),
        ),
      }))
      .filter(
        s =>
          s.d >= from &&
          s.d < to &&
          s.amt > 0 &&
          !ex.some(
            e =>
              (s.x.ref && String(e.note || '').includes('Shipment ' + s.x.ref)) ||
              (e.payee === s.x.ven && Math.abs((+e.amt || 0) - s.amt) < 0.01),
          ),
      );
  }
  // A first month made of files: sales came in, but the pay behind the old hours and the bills did not. The books are
  // left alone (the owner logs what was paid); this says what the two figures below are missing.
  function notIn(m) {
    const old = m.old,
      bare = !m.nExp && !m.costs && !m.grid;
    if (!(m.sales > 0) || !(old || bare)) return '';
    return h(
      'p',
      { class: 'small notin' },
      (old ? 'Taken off as an estimate: ' + A.oldPaySay(old) + '. ' : '') +
        (bare ? 'Not in these numbers: any bills you haven’t logged. ' : ''),
      h('a', { href: '#/expenses' }, 'Add what you paid ›'),
    );
  }
  // Anchor 10 (a07): "left $3,077.58" counted $10,019 of stock as spent and read as profit. Both figures, and why they
  // differ: profit counts stock when it sells, with the same item-cost estimate as Money's month (A.cogsGuess).
  function cashProfit(m) {
    const stock = r2((m.stockExp || 0) + (m.grid || 0)),
      g = m.cogsEst || (stock > 0 && A.cogsGuess ? A.cogsGuess(m.sales) : null),
      cash = m.cogsEst ? r2(m.left + m.cogsEst.amt) : m.left,
      profit = !g ? null : m.cogsEst ? m.left : r2(m.left + stock - g.amt),
      amt = v => (v < 0 ? '-' : '') + money(Math.abs(v));
    return h(
      'div',
      { class: 'cashprofit' },
      h('p', null, h('b', null, 'Cash left: ' + amt(cash))),
      notIn(m),
      profit == null
        ? ''
        : [
            h('p', null, h('b', null, 'Profit (stock counted when it sells): ' + amt(profit))),
            h(
              'p',
              { class: 'small muted' },
              'Cash left counts stock the day you paid for it. Profit counts about ' +
                money(g.amt) +
                ' of item costs instead, from ' +
                g.say +
                ', so it is an estimate.' +
                // the same month on Tax year and Today: stock bought comes off there, so say which figure is which
                (stock > 0 && Math.abs(profit - cash) >= 1
                  ? ' Tax year takes off the ' +
                    money(stock) +
                    ' of stock you bought instead, so its profit is ' +
                    (profit < cash ? 'higher' : 'lower') +
                    ' until you count your stock.'
                  : ''),
            ),
          ],
    );
  }
  // fixp4 (p09): "How much can I take home this month?" One rough rule, said in full: last month's Left, less that
  // month's income tax set-aside (Money's one rule, monthInc), less a cushion for the next 30 days' bills and staff pay
  // (Can I pay my bills?, A.cashCushion), less what was already drawn this month. Owner only.
  async function safeTake() {
    if (!isOwner()) return null;
    const m = await thisMonth(true),
      k = m.from.slice(0, 7),
      o = await taxOwed().catch(() => null),
      rate = o && o.d && o.d.rate > 0 ? +o.d.rate : 0,
      cap = o && o.d && +o.d.y === +k.slice(0, 4) ? (o.d.noSales ? 0 : r2(o.inc)) : null,
      tax = monthInc(taxBase(m), rate, cap),
      cu = A.cashCushion ? A.cashCushion(30) : null,
      mo = today().slice(0, 7),
      drawn = r2(
        (S().exp || [])
          .filter(x => x.site === S().site && x.cat === DRAW && String(x.date || '').slice(0, 7) === mo)
          .reduce((a, x) => a + (+x.amt || 0), 0),
      ),
      cush = cu ? cu.amt : 0;
    return {
      k,
      name: monthName(k),
      now: monthName(mo),
      left: r2(m.left),
      tax,
      rate,
      cush,
      cu,
      drawn,
      gap: !!m.gap,
      est: !!m.cogsEst, // Left is the profit estimate (stock counted when it sells), as on the close card
      amt: Math.max(0, Math.floor(m.left - tax - cush - drawn)),
      // fixp10 (p24): the next estimated tax payment (Money's "Jan 15 payment"), named beside the set-aside
      next: o && o.d && o.d.amount > 0 && o.d.date ? { amt: o.d.amount, date: o.d.date } : null,
    };
  }
  const safeSay = t =>
    (t.amt > 0 ? 'Safe to take for ' + t.name + ': ' + whole(t.amt) : 'Nothing safe to take for ' + t.name + ' yet') +
    ' = ' +
    (t.est ? (t.left >= 0 ? 'profit ' : 'loss ') : t.left >= 0 ? 'left ' : 'short ') +
    whole(Math.abs(t.left)) +
    ' − ' +
    whole(t.tax) +
    ' ' +
    t.name +
    "'s income tax set-aside" +
    (t.rate ? '' : ' (no tax rate yet)') +
    ' − ' +
    whole(t.cush) +
    " cushion for the next 30 days' bills and staff pay" +
    (t.drawn > 0 ? ' − ' + whole(t.drawn) + ' already drawn in ' + t.now : '') +
    '.';
  // fixp4 (p09): gift cards and store credit owed at the month's end, from the card history (gift.js)
  function giftEnd(end) {
    const g = A.giftOwedOn && A.viewOn('giftlist') ? A.giftOwedOn(end) : null,
      late = g && A.giftLateAsk ? A.giftLateAsk(end) : null; // fixp8 (p17): undated paper cards typed in after it
    const p = g
      ? h(
          'p',
          { class: 'small giftend' },
          'Gift cards and store credit owed on ' +
            A.fmtDate(end).replace(/, \d{4}$/, '') +
            ': ' +
            money(g.sum) +
            ' (owed to customers, not income' +
            // fixp10 (p24): gift cards sold on the register (Today's sales) are owed too, with no number
            (g.reg && g.reg.sum > 0 ? '; ' + money(g.reg.sum) + ' of it sold on the register, not numbered' : '') +
            '). ',
          h('a', { href: '#/giftlist' }, 'See them'),
        )
      : '';
    return late ? h('div', null, p, late) : p;
  }
  // the line with its fold and "Record this draw" (Owner pay, the month close); fills in when added up. The sum is
  // folded under "How we got this ›" (roadmap: one line in sight)
  function safeLine() {
    const p = h('div', { class: 'safetake' }, h('p', { class: 'small muted' }, 'Working out what is safe to take…'));
    safeTake()
      .then(t => {
        if (!t) return p.remove();
        const say = safeSay(t),
          cut = say.indexOf(' = ');
        p.replaceChildren(
          h(
            'p',
            null,
            h('b', { class: 'safeamt' }, say.slice(0, cut)),
            ' (a rough guide) ',
            t.amt > 0
              ? h(
                  'a',
                  {
                    class: 'btn sm ghost safedraw',
                    href: '#/ownerpay',
                    onclick: e => {
                      A.drawWant = t.amt;
                      if (/^#\/ownerpay\b/.test(location.hash)) (e.preventDefault(), A.route());
                    },
                  },
                  'Record this draw',
                )
              : '',
          ),
          h(
            'details',
            { class: 'safehow' },
            h('summary', { class: 'small' }, 'How we got this ›'),
            h(
              'p',
              { class: 'small' },
              say.slice(0, cut) + say.slice(cut) + ' ',
              // fixp10 (p24): $2,105 here and "Jan 15 payment $1,607" on Money are two different things: say which
              t.tax > 0 && t.rate
                ? 'The ' +
                    whole(t.tax) +
                    ' is ' +
                    Math.round(t.rate * 100) +
                    '% of ' +
                    t.name +
                    "'s " +
                    (t.est ? 'profit' : 'left') +
                    ', kept for income tax. It is not a bill' +
                    (t.next
                      ? ': the next estimated tax payment is ' +
                        whole(t.next.amt) +
                        ', due ' +
                        A.fmtDate(t.next.date).replace(/, \d{4}$/, '') +
                        ' (a share of the whole year, on Money).'
                      : '.') +
                    ' '
                : '',
              'The cushion is the bills and pay in ',
              h('a', { href: '#/cashflow' }, 'Can I pay my bills?'),
              t.cu && !t.cu.bills ? ' (no bills typed there yet, so only staff pay)' : '',
              '. ',
              t.gap ? t.name + ' has days with no sales typed, so Left may be low.' : '',
            ),
          ),
        );
      })
      .catch(() => p.remove());
    return p;
  }
  // Dec 27 (a07): "Print November summary": one page for the accountant, the same numbers as the card (sales, sales
  // tax, spent by kind, pay, left), next to the .csv. The page has its own print style.
  function printMonth(m, name) {
    const site = S().site,
      k = m.from.slice(0, 7),
      esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
      cats = {};
    (S().exp || [])
      .filter(x => x.site === site && String(x.date).slice(0, 7) === k && x.cat !== DRAW)
      .forEach(x => (cats[x.cat || 'Other'] = r2((cats[x.cat || 'Other'] || 0) + (+x.amt || 0))));
    const row = (t, v, cls) =>
      '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + esc(t) + '</td><td class="r">' + esc(v) + '</td></tr>';
    const w = window.open('', '_blank', 'width=640,height=800');
    if (!w) return toast('Allow pop-ups to print the summary');
    w.document.write(
      '<!doctype html><html><head><meta charset="utf-8"><title>' +
        esc(name + ' ' + k.slice(0, 4) + ' summary') +
        '</title><style>body{font:14px system-ui,sans-serif;margin:24px;color:#111}table{border-collapse:collapse;width:100%}' +
        'td{padding:5px 0;border-bottom:1px solid #ddd}.r{text-align:right}.sum td{font-weight:700;border-top:2px solid #111}' +
        '.sub td{padding-left:1em;color:#444}.small{font-size:12px;color:#444}@media print{body{margin:0}}' +
        '</style></head><body><h1>' +
        esc(A.site().name) +
        '</h1><h2>' +
        esc(name + ' ' + k.slice(0, 4)) +
        '</h2><table>' +
        row('Sales (after discounts, before sales tax)', money(m.sales)) +
        row(
          'Sales tax collected (tax rounded each day)',
          m.shopDays ? money(m.taxIn) + ' + Shopify (in its own report)' : money(m.taxIn),
        ) +
        row('Spent on bills and stock', money(m.spent)) +
        Object.keys(cats)
          .sort()
          .map(c => row(c, money(cats[c]), 'sub'))
          .join('') +
        (m.grid || m.costs ? row('Typed for the month on Tax year', money(r2(m.grid + m.costs)), 'sub') : '') +
        // pay runs marked paid are in Payroll and Payroll taxes above: a "$0.00" here read as nobody paid
        (m.pay > 0 || !(cats.Payroll > 0)
          ? row(
              cats.Payroll > 0 ? 'Pay not in Expenses yet (with employer taxes)' : 'Pay (with employer taxes)',
              money(m.pay),
            )
          : '') +
        (m.old ? row('Pay for the hours brought in (estimate, with employer taxes)', money(m.old.cost)) : '') +
        row((m.left >= 0 ? 'Left' : 'Short') + (m.cogsEst ? ' (estimate)' : ''), money(Math.abs(m.left)), 'sum') +
        (m.draws > 0 ? row('Owner draws (cash you took out, not a cost)', money(m.draws)) : '') +
        '</table><p class="small">From the app on ' +
        esc(A.fmtDate(today())) +
        '. Estimates for the accountant, not tax advice. The .csv download has every line.</p></body></html>',
    );
    w.document.close();
    w.focus();
    w.print();
  }
  const printBtn = (m, name) =>
    h(
      'button',
      { class: 'btn sm ghost monthprint', type: 'button', onclick: () => printMonth(m, name) },
      'Print ' + name + ' summary',
    );
  let daysOpen = ''; // the month whose "Show the days" is open
  const CLOSE_CHECKS = 5; // sales days, usual bills, pay runs and clock-outs, stock and supplier bills (below)
  function closeCard(m, name, top) {
    const k = m.from.slice(0, 7),
      from = m.from,
      to = addDays(from, 32).slice(0, 8) + '01',
      end = addDays(to, -1),
      done = closedOf()[k],
      c = h('div', { class: 'card monthclose', id: 'monthclose' }),
      redo = () => {
        pinAt(c.isConnected && c.querySelector('.closebtn, .closedok'), 'main .monthclose :is(.closebtn, .closedok)');
        fillMonth(top);
      };
    // w36 (a07): a download is noted on the close (dl), so a change after it says the accountant's copy is old
    const getCsv = () => {
      A.books.monthCsv(k);
      if (done) {
        done.dl = new Date().toISOString();
        A.save();
        redo();
      }
    };
    const stale = done ? staleOf(done) : [];
    const csv = () =>
      A.books && A.books.monthCsv
        ? h(
            'button',
            { class: 'btn sm ghost', type: 'button', onclick: getCsv },
            'Download ' + name + (stale.length ? ' again' : '') + ' (.csv)',
          )
        : '';
    const sgn = n => (n < 0 ? '−' : '+') + money(Math.abs(n));
    const staleLine = () =>
      h(
        'p',
        { class: 'msg small warn closedstale', role: 'status' },
        'Changed after closing: ' +
          stale
            .slice(-3)
            .map(
              x =>
                sgn(x.amt) +
                (x.what ? ' ' + x.what : '') +
                ' on ' +
                dayLbl(isoDay(new Date(x.at))).replace(/^\w+ /, ''),
            )
            .join('; ') +
          (stale.length > 3 ? ' and ' + (stale.length - 3) + ' more' : '') +
          '. ',
        A.books && A.books.monthCsv
          ? h('button', { class: 'linkbtn', type: 'button', onclick: getCsv }, 'Send the accountant a new copy ›')
          : null,
      );
    function open() {
      const d = dutyD();
      const was = (d.closed || {})[k];
      if (d.closed) delete d.closed[k];
      A.save();
      redo();
      A.undoToast(name + ' is open again.', () => {
        (dutyD().closed = dutyD().closed || {})[k] = was;
        A.save();
        redo();
      });
    }
    if (done) {
      c.append(
        h('h2', null, name + ' is closed'),
        h(
          'p',
          { class: 'closedok', role: 'status' },
          '✓ Closed ' + A.fmtDate(done.at).replace(/, \d{4}$/, '') + (done.by ? ' by ' + done.by : '') + '.',
        ),
        stale.length ? staleLine() : '',
        cashProfit(m),
        giftEnd(end),
        safeLine(),
        h(
          'div',
          { class: 'row' },
          csv(),
          printBtn(m, name),
          h('button', { class: 'btn sm ghost', type: 'button', onclick: open }, 'Reopen ' + name),
        ),
      );
      return c;
    }
    c.append(h('h2', null, 'Close ' + name), h('p', { class: 'small muted' }, 'Check these, then close the month.'));
    const ul = h('ul', { class: 'list closelist' });
    const row = (ok, ...kids) =>
      h('li', { class: ok ? 'ok' : 'todo' }, h('b', { 'aria-hidden': 'true' }, ok ? '✓ ' : '! '), ...kids);
    c.append(ul);
    // fixp11 (p24): each check not done in a few words, for "Close anyway?"
    const says = { sales: '', bills: '', pay: '', clock: '', stock: '' };
    // 1. days with no sales (from the day the store opened; days it was shut, or the hours say closed, don't count)
    // Once opened it stays open while the days are answered one by one (each answer draws the card again)
    const fold = (on, el) =>
      on
        ? h(
            'details',
            {
              open: daysOpen === k ? '' : null,
              ontoggle: e => {
                if (e.target.isConnected) daysOpen = e.target.open ? k : '';
              },
            },
            h('summary', { class: 'small' }, 'Show the days'),
            el,
          )
        : el;
    // A holiday week or a move: closed from one day to another, in one go. Days with sales or a clock-in are left alone.
    const closedRun = miss => {
      const a = h('input', { type: 'date', min: from, max: end, value: miss[0], 'aria-label': 'Closed from' }),
        b = h('input', { type: 'date', min: from, max: end, value: miss[0], 'aria-label': 'Closed to' });
      return h(
        'div',
        { class: 'row small closedrun' },
        h('label', null, 'Closed from ', a),
        h('label', null, ' to ', b),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              if (!a.value || !b.value || b.value < a.value)
                return toast('Pick the first and the last day you were closed.');
              const all = miss.filter(d => d >= a.value && d <= b.value),
                days = all.filter(d => !workedOn(d)),
                left = all.length - days.length;
              if (!days.length)
                return toast(
                  left
                    ? 'Someone clocked in on those days. Answer them one by one.'
                    : 'No days without sales in there.',
                );
              days.forEach(d => (shut()[d] = true));
              A.save();
              redo();
              A.undoToast(
                'Marked closed: ' +
                  plural(days.length, 'day') +
                  '.' +
                  (left ? ' ' + plural(left, 'day') + ' left: someone clocked in.' : ''),
                () => {
                  days.forEach(d => delete shut()[d]);
                  A.save();
                  redo();
                },
              );
            },
          },
          'Mark closed',
        ),
      );
    };
    const salesLi = h('li', null, 'Checking the sales days…');
    ul.append(salesLi);
    c.ready = shopDays(from, to).then(sh => {
      const site = S().site,
        have = new Set([...(sh.away || sh.days)].concat(typed(from, to, site).map(x => x.d))),
        opened = A.books && A.books.openedFor ? A.books.openedFor(+from.slice(0, 4)) : (S().tax || {}).opened,
        day1 = opened || [...have].sort()[0] || from,
        miss = [];
      const waiting = notOpenYet();
      for (let d = day1 > from ? day1 : from; d <= end && !waiting; d = addDays(d, 1))
        if (!have.has(d) && !shutDay(d)) miss.push(d);
      const mark = d => () => {
        shut()[d] = true;
        A.save();
        redo();
        A.undoToast(dayLabel(d) + ' is marked closed.', () => {
          delete shut()[d];
          A.save();
          redo();
        });
      };
      says.sales = m.src !== 'month' && miss.length ? plural(miss.length, 'day') + ' with no sales' : '';
      salesLi.replaceWith(
        m.src === 'month'
          ? row(true, 'Sales typed as a month total on Tax year.')
          : waiting
            ? row(true, 'Not open yet, so there are no sales to type.')
            : !miss.length
              ? row(true, 'Sales are in for every day the store was open.')
              : row(
                  false,
                  plural(miss.length, 'day') + ' with no sales typed:',
                  // Anchor 9 (a07): "Closed that day" stays in sight for a usual month (a fold hid it at 6 days)
                  fold(
                    miss.length > 10,
                    h(
                      'ul',
                      { class: 'small closedays' },
                      miss.map(d =>
                        h(
                          'li',
                          { 'data-day': d },
                          dayLabel(d) + (holiday(d) ? ' (' + holiday(d) + ')' : '') + ' ',
                          h('button', { class: 'linkbtn', type: 'button', onclick: mark(d) }, 'Closed that day'),
                          ' · ',
                          h('a', { href: '#/sales/' + d }, 'Add sales'),
                        ),
                      ),
                    ),
                  ),
                  miss.length > 2 ? closedRun(miss) : '',
                  miss.length > 5 ? [' ', h('a', { href: '#/sales/import' }, 'Bring in many days at once')] : '',
                  // the same weekday missing twice: closed those days? fixw37 (a07): the answer is for this month's days
                  // only; "Every Sunday from now on" is its own tick, off. Days someone worked are left to answer alone.
                  wkShut(miss) ? wkAsk(miss, k, redo) : '',
                ),
      );
    });
    // 2. usual bills not logged
    const um = usualMissing(k),
      skips = (dutyD().closeSkip || {})[k] || [],
      // a tick only for what is logged, or what the owner said there was none of
      billsIn =
        skips.length > 0 ||
        m.costs > 0 ||
        (S().exp || []).some(
          x =>
            x.site === S().site &&
            !NOT_USUAL.includes(x.cat) &&
            (x.covers === k || String(x.date || '').slice(0, 7) === k),
        );
    const skipIt = cat => () => {
      const d = dutyD();
      d.closeSkip = d.closeSkip || {};
      d.closeSkip[k] = (d.closeSkip[k] || []).concat([cat]);
      A.save();
      redo();
    };
    const addIt = cat => () => {
      try {
        sessionStorage.setItem('ss-exp-prefill', JSON.stringify({ date: end, cat }));
      } catch (e) {}
    };
    says.bills = um.map(x => x.cat).join(', ') + (um.length ? ' not logged' : '');
    ul.append(
      um.length
        ? row(
            false,
            'Not logged for ' + name + ':',
            h(
              'ul',
              { class: 'small closebills' },
              um.map(x =>
                h(
                  'li',
                  null,
                  x.cat + ' (logged in ' + x.months.join(', ') + ') ',
                  h('a', { href: '#/expenses', onclick: addIt(x.cat) }, 'Add it'),
                  ' · ',
                  h('button', { class: 'linkbtn', type: 'button', onclick: skipIt(x.cat) }, 'Not this month'),
                ),
              ),
            ),
          )
        : billsIn
          ? row(true, 'The usual monthly bills are logged.')
          : row(
              false,
              'No bills are logged for ' + name + ' yet (rent, power, phone). ',
              h('a', { href: '#/expenses', onclick: addIt('') }, 'Add one'),
              ' · ',
              h(
                'button',
                { class: 'linkbtn nobills', type: 'button', onclick: skipIt('*bills') },
                'No bills that month',
              ),
            ),
    );
    // 3. pay runs, and clock-ins with no clock-out
    const runs = ((S().payroll || {}).runs || []).filter(
        r => r.site === S().site && (r.payday || r.end) >= from && (r.payday || r.end) < to,
      ),
      runTot = r2(runs.reduce((a, r) => a + (r.rows || []).reduce((b, x) => b + (+x.gross || 0), 0), 0)),
      unpaid = runs.filter(r => r.status !== 'paid').length,
      miss = A.missedText ? A.missedText(from, end) : '',
      // people on the team and no pay logged at all: not a tick until the owner says nobody was paid
      payAsk = () =>
        !runs.length &&
        !(outPay > 0) &&
        !(m.costs > 0) &&
        !skips.includes('*pay') &&
        (((S().shifts || {}).team || {})[S().site] || []).some(
          p => p.tier !== 'owner' && !(p.left && String(p.left) < from),
        ),
      // Anchor 8 (a07): pay typed in Expenses (paid outside the app) counts as the month's pay
      // ns4: not a little other pay ($30.00 for an errand ticked a month with $971.14 of clocked pay not run)
      morePay = A.typedPay ? r2(A.typedPay(from, end).extra.reduce((a, x) => a + (+x.amt || 0), 0)) : 0,
      outPay = r2(
        (S().exp || [])
          .filter(x => x.site === S().site && x.cat === 'Payroll' && x.date >= from && x.date < to)
          .filter(x => !/^payroll:/.test(x.src || ''))
          .reduce((a, x) => a + (+x.amt || 0), 0) - morePay,
      );
    says.pay = unpaid ? plural(unpaid, 'pay run') + ' not marked paid' : '';
    says.clock = String(miss)
      .replace(/^Not counted: /, '')
      .replace(/\.$/, '');
    ul.append(
      row(
        !unpaid && !payAsk(),
        !runs.length && outPay > 0
          ? 'Pay: ' + money(outPay) + ' logged as expenses (paid outside the app). '
          : runs.length
            ? 'Pay runs: ' +
              runs.length +
              ', ' +
              money(runTot) +
              ' gross' +
              (unpaid ? ' (' + unpaid + ' not marked paid). ' : '. ')
            : payAsk()
              ? morePay > 0
                ? 'Only ' +
                  money(morePay) +
                  ' of other pay is logged for ' +
                  name +
                  ', not the pay for the clocked hours. '
                : 'No pay is logged for ' + name + ' yet. '
              : 'Pay runs: none in ' + name + '. ',
        A.viewOn('payroll') ? h('a', { href: '#/payroll' }, 'Payroll') : '',
        payAsk()
          ? [
              ' · ',
              h(
                'button',
                { class: 'linkbtn nopay', type: 'button', onclick: skipIt('*pay') },
                'Nobody was paid that month',
              ),
            ]
          : '',
      ),
      row(
        !miss,
        miss ? miss + ' ' : 'Every clock-in has a clock-out.',
        miss && A.viewOn('timesheets') ? h('a', { href: '#/timesheets' }, 'Fix it on Timesheets') : '',
      ),
    );
    // 4. stock checked in but not in Expenses, and supplier balances still owed
    const st = stockUnpaid(from, to),
      owe = (((S().cashflow || {})[S().site] || {}).accounts || []).filter(a => a.kind === 'vendor' && +a.balance > 0);
    says.stock = st.length ? 'stock not in Expenses' : owe.length ? 'supplier bills still owed' : '';
    ul.append(
      !st.length && !owe.length
        ? row(true, 'No stock or supplier bills left unpaid.')
        : row(
            false,
            [
              st.length &&
                'Stock checked in, not in Expenses: ' +
                  st.map(s => s.x.ven + ' ' + money(s.amt) + ' (' + dayLabel(s.d) + ')').join(', ') +
                  '. ',
              owe.length &&
                'Still owed to suppliers: ' +
                  owe.map(a => (a.name || 'A supplier') + ' ' + money(+a.balance)).join(', ') +
                  '. ',
            ]
              .filter(Boolean)
              .join(''),
            st.length ? h('a', { href: '#/receiving' }, 'Receiving') : '',
            st.length && owe.length ? ' · ' : '',
            owe.length ? h('a', { href: '#/bills' }, 'Bills') : '',
          ),
    );
    // 5. the month's numbers, the same as the card above
    ul.append(
      h(
        'li',
        { class: 'closesum' },
        name +
          ': sales ' +
          money(m.sales) +
          ', spent ' +
          money(r2(spentAll(m))) +
          ', ' +
          (m.left >= 0 ? 'left ' : 'short ') +
          money(Math.abs(m.left)) +
          (m.cogsEst ? ' (estimate)' : '') +
          '.',
        cashProfit(m),
        giftEnd(end),
      ),
    );
    c.append(
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm closebtn',
            type: 'button',
            onclick: e => {
              // fixp11 (p24): checks not done: one line asks first ("Close anyway?")
              const L = Object.values(says).filter(Boolean),
                btn = e.currentTarget,
                old = c.querySelector('.closeask');
              if (L.length && !btn.dataset.anyway) {
                if (old) return old.querySelector('button').focus();
                const go = h(
                  'button',
                  { class: 'btn sm', type: 'button', onclick: () => ((btn.dataset.anyway = '1'), btn.click()) },
                  'Close anyway',
                );
                btn
                  .closest('.row')
                  .after(
                    h(
                      'p',
                      { class: 'msg warn small closeask', role: 'status' },
                      plural(L.length, 'check') + ' not done (' + L.join(', ') + '). Close anyway? ',
                      go,
                      ' ',
                      h(
                        'button',
                        { class: 'btn sm ghost', type: 'button', onclick: () => c.querySelector('.closeask').remove() },
                        'Not yet',
                      ),
                    ),
                  );
                return go.focus();
              }
              const d = dutyD();
              d.closed = d.closed || {};
              d.closed[k] = { month: k, at: new Date().toISOString(), by: A.me ? A.me() : '' };
              A.save();
              toast(name + ' is closed. Download the file for your accountant.');
              // the line at the top of Money ("Close January: 4 of 5") follows at once
              const head = document.querySelector('main .closetop');
              if (head) {
                const t = h('div');
                closedTop(t, top);
                head.replaceWith(...t.childNodes);
              }
              redo();
            },
          },
          'Close ' + name,
        ),
      ),
      h('p', { class: 'small muted' }, 'You can still change it later: the app warns, and you can reopen it here.'),
    );
    return c;
  }
  A.areaTop = A.areaTop || {};
  A.areaTop.money = monthCard;
  // Money's headline says the same "left" as the card (it used to subtract item costs instead, and the two disagreed),
  // for the month picked on the card.
  // anchor 19 (a02): "Type them in" opens Tax year on this month's row (owner); others keep the words
  // w32 (a01, a04): this month opens Today's sales (one day at a time); past months keep Tax year
  const typeIn = back => {
    if (!back)
      // fixp10 (p24): the whole sentence is the link, so a reader that skips links never reads ". , and this…"
      return [' ', h('a', { class: 'typein', href: '#/sales' }, 'Type them in, and this shows what is left.')];
    if (!isOwner() || !A.books || !A.books.toMonths) return ' Type them in, and this shows what is left.';
    const d = new Date(today().slice(0, 8) + '01T12:00:00');
    if (back) d.setMonth(d.getMonth() - 1);
    const mon = d.toLocaleString('en-US', { month: 'short' }),
      y = d.getFullYear();
    return [
      ' ',
      h(
        'a',
        { class: 'typein', href: '#/books', onclick: e => A.books.toMonths(e, 'Sales typed for ' + mon, y) },
        'Type them in, and this shows what is left.',
      ),
    ];
  };
  const noSalesTxt = (back, name) =>
    (ringsHere() ? 'No sales rung up ' : 'No sales typed in ') + (back ? 'for ' + name + '.' : 'yet this month.');
  // wave 9 (zv325 #2, council r126 B): what is missing comes first, never a left or short figure built on it
  const gapTxt = m =>
    'Sales missing for ' +
    m.gap.miss +
    ' of ' +
    m.gap.of +
    ' days: ' +
    (ringsHere() ? 'ring them up or type them.' : 'connect your register or type them.');
  const beforeTax = m =>
    m.taxUnknown ? ' This is before sales tax: some days have no sales tax typed and there is no rate yet.' : '';
  // "Paid out this month: $2,200, incl. January rent (counts in January). "
  const paidOutTxt = m => {
    if (m.paidOut == null) return '';
    const mo = x => new Date(x.covers + '-15T12:00:00').toLocaleString('en-US', { month: 'long' }),
      say = m.early
        .slice(0, 2)
        .map(x => mo(x) + ' ' + (x.cat === 'Rent or mortgage' ? 'rent' : String(x.cat || 'bill').toLowerCase()));
    const ms = [...new Set(m.early.map(mo))];
    return (
      'Paid out this month: ' +
      whole(m.paidOut) +
      ', incl. ' +
      say.join(' and ') +
      ' (counts in ' +
      ms.join(' and ') +
      '). '
    );
  };
  // fixw36 (a04): "Spent $0.00" right after paying January's rent: what was paid now for another month, under Spent
  // ("+ $2,400 paid now for January"). It counts in the month it covers.
  const paidNow = m => {
    const by = {};
    (m.early || []).forEach(x => {
      const k = /^\d{4}-\d\d$/.test(x.covers || '') ? x.covers : '';
      if (k) by[k] = r2((by[k] || 0) + (+x.amt || 0));
    });
    const l = Object.entries(by).sort();
    return l.length
      ? h(
          'small',
          { class: 'paidnow', style: 'display:block' },
          l
            .map(
              ([k, v]) =>
                '+ ' +
                whole(v) +
                ' paid now for ' +
                new Date(k + '-15T12:00:00').toLocaleString('en-US', { month: 'long' }),
            )
            .join(' · '),
        )
      : null;
  };
  // Dec 27 anchor 18 (a03): typed days of the week so far (Money's "This week" line when the month has few sales days)
  const weekTyped = () => {
    const t = today(),
      wk = addDays(t, -new Date(t + 'T12:00:00').getDay());
    return new Set(typed(wk, addDays(t, 1), S().site).map(x => x.d)).size;
  };
  function headFor(m, back, name) {
    const when = back ? 'in ' + name : 'so far this month';
    // Dec 27 anchor 18 (a03): fewer than 3 days with sales: the top line is how the week is going, missing days under it
    const wn = m.src && m.gap && !back && m.wkLeft != null && m.gap.of - m.gap.miss < 3 ? weekTyped() : 0;
    if (wn)
      return {
        n: (m.wkLeft < 0 ? '−' : '') + whole(Math.abs(m.wkLeft)),
        // fixw35: the Weekly summary's top figure, named with its span
        label:
          (m.wk.free ? 'free to spend ' : 'left over ') +
          m.wk.span +
          ', only ' +
          wn +
          (wn === 1 ? ' day' : ' days') +
          ' of sales typed' +
          (beforePay(m) ? ', before staff pay' : ''),
        // fixw37 (a01): bills due later, under the Free to spend figure
        sub: gapTxt(m) + ' Spent: ' + whole(spentAll(m)) + '.' + alsoTxt(),
        act: { t: 'Weekly summary ›', href: '#/week/' + m.wk.wk },
        act2: { t: ringsHere() ? 'Type a day' : "Add a day's sales", href: '#/sales' },
      };
    if (m.src && m.gap)
      return {
        n: String(m.gap.miss),
        label: 'of ' + m.gap.of + ' days have no sales ' + (back ? 'in ' + name : 'so far'),
        sub: gapTxt(m) + ' Spent: ' + whole(spentAll(m)) + '.',
        act: { t: ringsHere() ? 'Type a day' : "Add a day's sales", href: '#/sales' },
      };
    // Dec 27 (a01): bills due in the next month (the Owed soon line) come off, so "$817 left" isn't read as free
    const owe = back || !A.billsOwed ? 0 : r2(A.billsOwed(31).reduce((a, x) => a + x.amt, 0));
    // w23 (a03, a04): "short $147 this month: all of December's rent ($2,200) is counted, and $1,346.80 for Sysco"
    const mo = new Date(m.from + 'T12:00:00').toLocaleString('en-US', { month: 'long' }),
      why =
        m.left < 0
          ? [
              m.rent > 0 && 'all of ' + mo + "'s rent (" + whole(m.rent) + ') is counted',
              m.big && m.big.amt >= 100 && money(m.big.amt) + ' for ' + m.big.t,
            ].filter(Boolean)
          : [];
    if (!m.src)
      return m.spent || m.pay
        ? {
            n: Math.abs(spentAll(m)) < 10 ? money(spentAll(m)) : whole(spentAll(m)), // fixp9 (p19): $1.50, not "$2"
            label: 'spent ' + (back ? 'in ' + name : 'this month'),
            sub: (m.pay ? spentSplit(m) + '. ' : '') + noSalesTxt(back, name),
          }
        : null;
    // fixw35 (a03, a04, a05): ONE figure on top, said once with its span: left after spending, bills due and the income
    // tax set-aside (headTax, the same figure as Today's Money tile). Every other figure is under "How we got this ›".
    if (!back) lastHead = { left: m.left, owe, m, why, mo };
    const top = headTop(back ? { left: m.left, owe: 0, m, why, mo } : lastHead, back, name),
      // fixw37 (a06): it showed $7,092, then $5,106 once the income tax was in. Until then (afterSet): "Adding up…"
      wait = !back && isOwner() && !!(A.books && A.books.taxDue) && !(lastTax && lastTax.site === S().site);
    if (wait)
      setTimeout(() => {
        // the tax never came in (an error): the figure before tax, as before
        const big = document.querySelector('main .head .headline .bignum.adding');
        if (big && lastHead) (big.classList.remove('adding'), (big.textContent = headTop(lastHead, false, '').n));
      }, 15000);
    return {
      wait,
      n: wait ? 'Adding up…' : top.n,
      label: top.label,
      note: () => (back ? [basisLine(m, true, name)] : [payWait(m), usualLine(m), noBillsLine(m), basisLine(m, false)]),
      how: () => howBox(m, back, name),
      act: m.wk ? { t: 'Weekly summary ›', href: '#/week/' + m.wk.wk } : undefined,
      // Dec 27 anchor 18 (a06): Today's Money tile shows the figure Money ends on (after income tax)
      door: (() => {
        const a = back ? null : headTax(lastHead);
        return a
          ? {
              n: (a.v < 0 ? '−' : '') + whole(Math.abs(a.v)),
              label: 'left after ' + (owe > 0 ? 'bills and ' : '') + 'income tax',
              small: 'before tax ' + whole(m.left),
            }
          : null;
      })(),
      sub: (payNote(m) + beforeTax(m)).trim(),
    };
  }
  // "Dec 1–28" (the month so far) or "November"
  const spanSay = (m, back, name) =>
    back ? 'in ' + name : 'so far this month (' + short(m.from) + '–' + +m.end.slice(8) + ')';
  // fixw37 (a03): staff have pay rates and no pay counts this month yet: the headline says "before staff pay"
  const beforePay = m =>
    !(m.pay > 0) && !m.old && !m.payExp && !(m.planPay > 0) && !!A.payWaits && A.payWaits(m.from, m.end);
  // fixw37 (a01): "You also owe $640 (Yarn Co, due Jan 27)", as text
  const alsoTxt = () => {
    const e = A.alsoOwe ? A.alsoOwe() : null;
    return e ? ' ' + e.textContent : '';
  };
  // {n, label} for the top line from lastHead (redrawn when the tax figure comes in: afterSet)
  function headTop(x, back, name) {
    const m = x.m,
      a = back ? null : headTax(x),
      v = a ? a.v : r2(m.left - (x.owe || 0)),
      after = [x.owe > 0 && 'bills due', a && 'income tax'].filter(Boolean);
    return {
      n: (v < 0 ? '−' : '') + whole(Math.abs(v)),
      label:
        (v >= 0 ? 'left ' : 'short ') +
        spanSay(m, back, name) +
        (after.length ? ', after ' + after.join(' and ') : '') +
        // Dec 27 (a03, a04): the Weekly summary spreads rent by week; here it is the month's rent in full
        (m.rent > 0
          ? m.cogsEst || m.old
            ? ' (full rent, estimate)'
            : ' (full rent)'
          : m.cogsEst || m.old
            ? ' (estimate)'
            : '') +
        (m.taxUnknown ? ', before sales tax' : '') +
        // fixw37 (a05): the income tax in it rests on a payment marked paid with no amount
        (a && lastTax && lastTax.o && lastTax.o.d && lastTax.o.d.assumedN > 0 ? ' (assumed)' : '') +
        (!back && beforePay(m) ? ', before staff pay' : '') +
        // fixw38 (a05): this month's figure is after income tax, a past month's is before it: each says so
        (back && isOwner() && A.books && A.books.taxDue ? ', before income tax' : '') +
        (x.why && x.why.length && m.left < 0 ? ': ' + x.why.join(', and ') : ''),
    };
  }
  // fixw38 (a05): December (after income tax, pay from the clock) next to November (before tax, pay from Payroll
  // expenses) did not compare. Each month says the other basis too, and where its staff pay comes from.
  // fixp11 (p24): the past month's after-tax figure says what its tax is (the month's share, not the next payment), and
  // "working it out…" until the Tax year figure is in (afterSet draws it again)
  let lastBack = null;
  function basisLine(m, back, name) {
    if (!isOwner() || !m.src || m.gap) return null;
    if (back) lastBack = { m, name };
    const t = lastTax && lastTax.site === S().site && lastTax.rate > 0 ? lastTax : null,
      sg = v => (v < 0 ? '−' : '') + whole(Math.abs(v)),
      pc = t ? Math.round(t.rate * 1000) / 10 : 0,
      cut = t ? r2(Math.max(0, m.left * t.rate)) : 0,
      nx = t && t.o && t.o.d && t.o.d.amount > 0 && t.o.d.date ? t.o.d : null,
      tax = back
        ? t
          ? 'After income tax at your ' +
            pc +
            '% Tax year rate: about ' +
            sg(m.left - cut) +
            (name && cut > 0
              ? ' (' +
                whole(cut) +
                ' is ' +
                pc +
                '% of ' +
                name +
                "'s left, its share of the year's tax" +
                (nx
                  ? '; the ' +
                    A.fmtDate(nx.date).replace(/, \d{4}$/, '') +
                    ' payment, ' +
                    whole(nx.amount) +
                    (nx.early ? ', is this tax on your profit so far' : ', is figured from the whole year')
                  : '') +
                ')'
              : '') +
            '.'
          : A.books && A.books.taxDue
            ? 'After income tax: working it out…'
            : ''
        : 'Before bills due and income tax: ' + sg(m.left) + '.',
      pay =
        m.pay > 0 && m.payExp
          ? 'Payroll expenses and the time clock'
          : m.pay > 0
            ? 'the time clock'
            : m.payExp
              ? 'Payroll expenses'
              : '';
    if (!tax && !pay) return null;
    return h(
      'span',
      { class: 'small monthbasis', style: 'display:block' },
      [tax, pay && 'Staff pay here: from ' + pay + '.', m.old && 'This takes off ' + A.oldPaySay(m.old) + '.']
        .filter(Boolean)
        .join(' '),
    );
  }
  // fixw35 (a03): staff with pay rates and no hours anywhere this month: their pay is not in the figure. Said next to it.
  function payWait(m) {
    const np = m.noPay && m.noPay.length && m.sales > 0 && A.noPaySay ? A.noPaySay(m.noPay, m.end, 'this month') : null;
    if (!np || !np.who || !np.who.length) return null;
    const go = () => {
      A.weekHrsOpen = true;
    };
    return h(
      'span',
      { class: 'small paywait', style: 'display:block' },
      h('b', null, 'Pay not counted yet: '),
      np.who.join(', ').replace(/, ([^,]*)$/, ' and $1') + ' (pay rate, no hours). ',
      h('a', { href: '#/week/' + (A.weekOf ? A.weekOf(today()) : ''), onclick: go }, 'Type hours ›'),
    );
  }
  // fixw36 (a06): the tax on profit since the payments marked paid with no amount (books.js taxDueFor), in the next one
  const fresh = t => (((t && t.o && t.o.d && t.o.d.quarters) || []).find(q => q.fresh) || {}).fresh || 0;
  // fixw36 (a02): "Not counting rent or payroll yet (usually about $6,700 a month: rent $2,500, payroll $4,200). Add ›"
  function usualLine(m) {
    const u = m.usual;
    if (!u) return null;
    const nm = l => l.join(', ').replace(/, ([^,]*)$/, ' or $1');
    return h(
      'span',
      { class: 'small usualcost', style: 'display:block' },
      h('b', null, 'Not counting ' + nm(u.l.map(x => x[0])) + ' yet'),
      ' (usually about ' +
        whole(u.tot) +
        ' a month' +
        (u.l.length > 1 ? ': ' + u.l.map(([t, v]) => t + ' ' + whole(v)).join(', ') : '') +
        '). ',
      h('a', { href: '#/expenses' }, 'Add them in Expenses ›'),
    );
  }
  // "$360 left" with no rent or bill ever typed: say so by the figure. Once earlier months have them, usualLine says it
  // with what they usually come to; a past month's own line is on its Close card (notIn).
  function noBillsLine(m) {
    const here = S().site,
      ever =
        (S().exp || []).some(
          x => (!x.site || x.site === here) && x.cat !== DRAW && x.cat !== 'Payroll' && !COGS_CATS.includes(x.cat),
        ) || (((S().cashflow || {})[here] || {}).bills || []).length;
    if (!(m.sales > 0) || m.usual || m.costs || ever) return null;
    return h(
      'span',
      { class: 'small nobills', style: 'display:block' },
      h('b', null, 'No rent or bills logged yet'),
      ', so they are not taken off here. ',
      h('a', { href: '#/expenses' }, 'Add what you paid ›'),
    );
  }
  // fixw35: the steps from sales to the top figure, and the other figures, behind one "How we got this ›"
  function howBox(m, back, name) {
    const x = back ? { left: m.left, owe: 0, m } : lastHead || { left: m.left, owe: 0, m },
      a = back ? null : headTax(x),
      sg = v => (v < 0 ? '−' : '') + whole(Math.abs(v)),
      t = lastTax && lastTax.site === S().site ? lastTax : null,
      pct = t ? Math.round(t.rate * 1000) / 10 : 0;
    const lines = [
      'Sales ' +
        whole(m.sales) +
        ' − spending ' +
        whole(spentAll(m)) +
        (m.old ? ' (with ' + A.oldPaySay(m.old) + ', an estimate)' : '') +
        (m.cogsEst ? ' − about ' + whole(m.cogsEst.amt) + ' item costs (no stock bought)' : '') +
        ' = ' +
        sg(m.left) +
        ' left' +
        (m.rent > 0 ? " (the month's rent in full; the Weekly summary spreads it by week)" : '') +
        '.',
      x.owe > 0 && '− ' + whole(x.owe) + ' bills due in the next month (Owed soon) = ' + sg(m.left - x.owe) + '.',
      a &&
        '− ' +
          whole(a.tax) +
          ' income tax (' +
          // fixw39 (a05): one rule, this month's share (never the next payment)
          (t && a.tax < r2(taxBase(x) * t.rate) - 0.005
            ? 'all of ' + t.y + "'s income tax; " + pct + '% of Left would be more'
            : pct + '% of Left, your Tax year rate') +
          ') = ' +
          sg(a.v) +
          ': the top figure.',
      // fixw36 (a06): new profit after the payments marked paid is held at the full rate, in the next payment
      t &&
        t.next &&
        fresh(t) >= 1 &&
        'The ' +
          A.fmtDate(t.next.date).replace(/, \d{4}$/, '') +
          ' payment (' +
          whole(t.next.amt) +
          ') includes ' +
          whole(fresh(t)) +
          ' for profit made after the payments you marked paid (' +
          pct +
          '% of that profit).',
      Math.abs(m.paidAll - m.spent) > 100 &&
        paidOutTxt(m) +
          'Cash after what you paid ' +
          (back ? 'in ' + name : 'this month') +
          ': ' +
          sg(m.left + m.spent - m.paidAll) +
          '.',
    ].filter(Boolean);
    const wk = m.wk;
    const box = h(
      'details',
      { class: 'howgot headhow small' },
      h('summary', null, 'How we got this ›'),
      lines.map(l => h('p', { class: 'small' }, l)),
      wk
        ? h(
            'p',
            { class: 'small headwk' },
            (wk.free ? 'Free to spend ' : 'Left over ') +
              wk.span +
              ': ' +
              sg(wk.v) +
              // fixw39 (a03): Free to spend counts rent in full on the day paid (cash); only Left over takes the share
              (wk.free
                ? ', the Weekly summary’s top figure (cash: rent in full on the day paid). '
                : ', the Weekly summary’s top figure (rent as the week’s share). '),
            h('a', { href: '#/week/' + wk.wk }, 'Weekly summary ›'),
          )
        : null,
      wk && wk.free && A.alsoOwe ? A.alsoOwe(null, 'small alsoowe') : null,
      isOwner() && t && t.o && t.o.known && !t.o.st.unknown ? h('p', { class: 'small' }, owedParts(t.o, true)) : null,
    );
    return box;
  }
  // fixw35 (a04, a05): Money's top figure for other screens (the Weekly summary's month line): {v, span, after}
  async function headFig() {
    const m = await thisMonth(false);
    if (!m || !m.src || m.gap) return null;
    if (isOwner())
      await taxOwed()
        .then(afterSet)
        .catch(() => null);
    const owe = A.billsOwed ? r2(A.billsOwed(31).reduce((a, x) => a + x.amt, 0)) : 0,
      a = headTax({ left: m.left, owe, m }),
      after = [owe > 0 && 'bills due', a && 'income tax'].filter(Boolean);
    return {
      v: a ? a.v : r2(m.left - owe),
      span: spanSay(m, false, '').replace(/^so far this month \((.*)\)$/, '$1'),
      after: after.length ? ' after ' + after.join(' and ') : '',
    };
  }
  let lastShown = null; // fixw37: the money headline last drawn ({k: store + month, x})
  if (window.SSAreas)
    window.SSAreas.headline('money', () => {
      if ((!A.demo && !A.sb) || !isMgr()) return null;
      // The card under the headline picks the month (monthCard: last month on the 1st to the 5th), after this is
      // called. Wait for it, and start over if the month is switched meanwhile, so the two never name two months.
      const first = monthBack,
        name = new Date(addDays(today().slice(0, 8) + '01', -1) + 'T12:00:00').toLocaleString('en-US', {
          month: 'long',
        });
      // anchor 18 (a06): the income tax figure is ready before the headline draws (Today's tile has no set-aside box)
      // fixp11 (p24): a past month too (its after-tax line), so it is not missing after a reload
      const tx = !isOwner()
        ? null
        : (A.whenAll ? A.whenAll(8000) : Promise.resolve())
            .then(taxOwed)
            .then(afterSet)
            .catch(() => null);
      const k = S().site + first,
        draw = async () => {
          await null;
          const back = monthBack,
            [m] = await Promise.all([thisMonth(back), tx]);
          if (back !== monthBack) return draw();
          // anchor 15: the "Still to send" line is drawn again once this headline replaces the old one
          if (!back) setTimeout(sendAgain, 0);
          const x = headFor(m, back, name);
          if (x && !x.wait) lastShown = { k: S().site + back, x };
          return x;
        },
        pr = draw();
      // fixw37 (a06): until it is in, the figure shown last (same store and month) or "Adding up…", never the
      // default ("spent this month") and then another number
      pr.wait =
        lastShown && lastShown.k === k
          ? lastShown.x
          : { n: 'Adding up…', label: first || monthPicked ? 'so far this month' : '', wait: true };
      return pr;
    });

  // ---------- set aside for tax: sales tax (not yours) + income tax, each with its due date ----------
  // zv303 #1 (council r124 A5): Money's set-aside left out the sales tax collected, which is the state's money. The
  // filing schedule is the owner's answer on Owner duties ("How often do you file sales tax?"), also set here.
  // A period's sales tax is held until its due date; after that it is taken as paid.
  // Dec 27 anchor 15 (a01, a02): Ohio files twice a year too (Jan–Jun, Jul–Dec)
  const FREQ = [
    ['month', 'Every month'],
    ['quarter', 'Every quarter'],
    ['half', 'Twice a year'],
    ['year', 'Once a year'],
  ];
  const dutyA = () => {
    const s = S();
    s.duties = s.duties && typeof s.duties === 'object' ? s.duties : {};
    const d = (s.duties[s.site] = s.duties[s.site] || {});
    return (d.a = d.a || {});
  };
  // anchor 19 (a04): only schedules the state uses, where its site was read (facts.js DUE freqs)
  const freqOk = k => !A.salesFreqOk || A.salesFreqOk(k);
  // Dec 31 (r04): a tap meant for another button switched the schedule with no word. Every change says so, with Undo.
  function freqSet(k, after) {
    const a = dutyA(),
      was = a.salesTax,
      redo = () => after && after();
    if (was === k) return redo();
    a.salesTax = k;
    A.save();
    A.undoToast(
      'Saved: you file sales tax ' + (FREQ.find(x => x[0] === k) || [k, k])[1].toLowerCase() + '.',
      () => {
        if (was == null) delete dutyA().salesTax;
        else dutyA().salesTax = was;
        A.save();
        redo();
      },
      12000,
      null,
      { item: 'stfreq' },
    );
    redo();
  }
  // the choice stays folded behind "Change" (r04: buttons that moved while Money loaded took a stray tap)
  function behindChange(label, inner) {
    const box = h('span', { class: 'stfreqpick', hidden: true }, inner),
      b = h(
        'button',
        {
          class: 'linkbtn small stfreqchange',
          type: 'button',
          onclick: () => {
            box.hidden = false;
            b.hidden = true;
            const f = box.querySelector('button, select');
            if (f) f.focus();
          },
        },
        label,
      );
    return [b, box];
  }
  const stFreq = () => {
    const f = (((S().duties || {})[S().site] || {}).a || {}).salesTax;
    return FREQ.some(x => x[0] === f) ? f : null;
  };
  // w33 (a04): no schedule picked: monthly when the store's typed sales put a quarter's sales tax at or over the
  // state's monthly line (facts.js monQ, sources in docs/improve/state-tax-sources.md), else quarterly.
  // {f, q: sales tax for a quarter at this pace, lim: {q, name}}
  // fixw36 (a02): a guess once made from the store's sales is kept (duties[site].stGuess, owner only), so it never
  // flips on a reload while Tax year's months are still being added up (monthly, then quarterly: paid months read as
  // unpaid quarters). With no sales to go on yet, the guess is not kept or remembered.
  let guessMemo = null;
  function freqGuessOf() {
    const lim = A.salesMonQ && A.salesMonQ(),
      t = today(),
      // Tax year's months added up yet (null: not yet), so a guess made before that is not remembered after it
      ready = A.books && A.books.monthHadSales ? A.books.monthHadSales(addDays(t.slice(0, 8) + '01', -1)) : 0,
      key =
        S().site +
        '|' +
        t +
        '|' +
        (lim ? lim.name + lim.q : '') +
        '|' +
        ready +
        '|' +
        Date.now().toString().slice(0, -3);
    // Georgia's site: "for most taxpayers, sales tax returns are due every month" (facts.js)
    if (!lim) return { f: (A.salesMost && A.salesMost()) || 'quarter', q: 0, lim: null };
    const kept = ((S().duties || {})[S().site] || {}).stGuess;
    if (kept && kept.lim === lim.name && FREQ.some(x => x[0] === kept.f) && freqOk(kept.f))
      return { f: kept.f, q: +kept.q || 0, lim };
    const ds = typed(addDays(t, -90), addDays(t, 1), S().site).filter(x => +x.tax > 0);
    // new sales (just typed or brought in) are a new guess, not the last ten seconds' one
    const sum = r2(ds.reduce((a, x) => a + +x.tax, 0)),
      memoKey = key + '|' + ds.length + '|' + sum;
    if (guessMemo && guessMemo.key === memoKey) return guessMemo.g;
    let q = 0,
      month = false; // a month or more of sales to go on: the guess is kept
    if (ds.length) {
      // at least a week, so one big day is not a whole quarter's pace
      const n = Math.max(7, Math.round((new Date(t + 'T12:00:00') - new Date(ds[0].d + 'T12:00:00')) / 864e5) + 1);
      q = r2((sum / n) * 91);
      month = n >= 28;
    } else if (A.books && A.books.typedTax) {
      // months typed as a whole on Tax year (the last 12 with sales; fixw38 a02: back up to 24 months, so a store
      // that typed only last year is not judged on December alone)
      const ms = [];
      for (let i = 1; i <= 24 && ms.length < 12; i++) {
        const m = A.books.typedTax(isoOf(new Date(+t.slice(0, 4), +t.slice(5, 7) - 1 - i, 1)).slice(0, 7), S().site);
        if (m && m.amt > 0) ms.push(m.amt);
      }
      if (ms.length) q = r2((ms.reduce((a, x) => a + x, 0) / ms.length) * 3);
      month = ms.length > 0;
    }
    // fixw34 (a01): under the line, the state's own longer choice (Ohio vendors: twice a year, never quarterly)
    const g = {
      f:
        q >= lim.q && freqOk('month')
          ? 'month'
          : freqOk('quarter')
            ? 'quarter'
            : freqOk('half')
              ? 'half'
              : lim.q && freqOk('year')
                ? 'year'
                : 'month',
      q,
      lim,
    };
    if (q > 0 && month && isOwner()) {
      dutyD().stGuess = { f: g.f, q, lim: lim.name, at: t };
      setTimeout(() => A.save(), 0);
    } else guessMemo = { key: memoKey, g };
    return g;
  }
  const stFreqUse = () => stFreq() || freqGuessOf().f;
  const isoOf = d =>
    d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  // a weekend or a bank holiday moves it to the next working day (duties.js)
  const weekday = iso => A.bizDay(iso, true);
  // The day of the next month it is due: the owner's answer on Owner duties, else Wisconsin's last day. null = another
  // state, not answered yet: the money is held to the end of that month, and no due date is shown.
  // Wave 10 (council r127 A): the state's own day only where it was read on that state's site (A.salesDueDay, facts.js).
  // Anchor 15: twice a year only where the state table says that day holds for it too (facts.js DUE half)
  const ownDay = () => (((S().duties || {})[S().site] || {}).a || {}).salesDay || '';
  const stDay = () =>
    ownDay() ||
    (stFreq() === 'half' && !(A.salesDueHalf && A.salesDueHalf()) ? null : A.salesDueDay && A.salesDueDay()) ||
    null;
  // The filing period that holds day t: from, to (the day after), due (stDay of the next month; a weekend moves on).
  function stPeriod(t, f) {
    const day = stDay(),
      y = +t.slice(0, 4),
      m = +t.slice(5, 7) - 1,
      len = f === 'month' ? 1 : f === 'year' ? 12 : f === 'half' ? 6 : 3,
      sm = f === 'month' ? m : f === 'year' ? 0 : Math.floor(m / len) * len,
      // fixw40 (r01): a yearly return on the state's own day (Minnesota: Feb 5), unless the owner picked a day
      yd = f === 'year' && !ownDay() && A.salesDueYear ? A.salesDueYear() : '',
      raw = yd
        ? y + 1 + '-' + yd
        : isoOf(
            day && day !== 'last'
              ? new Date(y, sm + len, Math.min(+day, new Date(y, sm + len + 1, 0).getDate()))
              : new Date(y, sm + len + 1, 0),
          );
    return {
      from: isoOf(new Date(y, sm, 1)),
      to: isoOf(new Date(y, sm + len, 1)),
      due: weekday(raw),
      raw, // the state's own day, before a weekend moves it on
      // w13 (a04, a06): every period name carries its year ("Q1 2026", "March 2026")
      name:
        f === 'month'
          ? new Date(y, sm, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })
          : f === 'year'
            ? String(y)
            : f === 'half'
              ? (sm ? 'Jul–Dec ' : 'Jan–Jun ') + y
              : 'Q' + (sm / 3 + 1) + ' ' + y,
    };
  }
  // Sales tax collected in period p: {amt, est, unknown}
  function taxIn(p) {
    let est = false,
      unknown = false,
      a = 0;
    // wave 7 (zv308 F2): plus sales tax for months typed as a whole on Tax year (books.js keeps them)
    for (let d = p.from; d < p.to; d = isoOf(new Date(+d.slice(0, 4), +d.slice(5, 7), 1))) {
      const m = A.books && A.books.typedTax ? A.books.typedTax(d.slice(0, 7), S().site) : null;
      if (m) {
        a += m.amt;
        if (m.est) est = true;
        if (m.unknown) unknown = true;
      }
    }
    // wave 8 (zv319 #2): a day saved with no sales tax and no rate to work it out: can't tell yet
    // Dec 27 (a05): this store's own sales only; its payments (stPaid) are its own too
    const ds = typed(p.from, p.to, S().site).filter(x => !A.books?.monthCounts?.(x.site, x.d.slice(0, 7)));
    if (ds.some(x => x.taxAsk)) unknown = true;
    if (ds.some(x => x.taxEst)) est = true;
    return { amt: r2(ds.reduce((s, x) => s + (+x.tax || 0), 0) + a), est, unknown };
  }
  // Roadmap step 2 (a07): sales tax payments, in the owner-only 'duties' area next to the filing answers:
  // duties[site].stPaid = [{id, from, to, d, amt, by}], one per period paid (from, to: the period's days).
  const stPaid = () => ((S().duties || {})[S().site] || {}).stPaid || [];
  // Dec 27 anchor 17 (a06): "2025 is filed and settled" settles that year's sales tax too (no amount, no day)
  const settledYr = y => !!(A.books && A.books.filedYes && A.books.filedYes(+y));
  // fixw36 (a02): answers saved for another schedule still count (months marked paid, then the schedule is quarterly):
  // a period is paid when every month of it is (amount: their sum, when each has one), or when a longer period
  // holding it was ("Paid with Q2 2025"). parts: the saved payments it stands for (Undo takes them off).
  const nextMo = d => isoOf(new Date(+d.slice(0, 4), +d.slice(5, 7), 1));
  const moLen = x => (+x.to.slice(0, 4) - +x.from.slice(0, 4)) * 12 + (+x.to.slice(5, 7) - +x.from.slice(5, 7));
  function paidRoll(p) {
    const recs = stPaid(),
      own = recs.find(x => x.from === p.from && x.to === p.to);
    if (own) return own;
    const wide = recs.find(x => x.from <= p.from && x.to >= p.to);
    if (wide) {
      const n = moLen(wide),
        f = n === 1 ? 'month' : n === 6 ? 'half' : n === 12 ? 'year' : 'quarter';
      return {
        from: p.from,
        to: p.to,
        amt: null,
        d: wide.d,
        at: wide.at,
        before: wide.before,
        parts: [wide],
        with: stPeriod(wide.from, f).name,
      };
    }
    const ins = recs.filter(x => x.from >= p.from && x.to <= p.to);
    if (!ins.length) return null;
    for (let m = p.from; m < p.to; m = nextMo(m)) if (!ins.some(x => x.from <= m && x.to > m)) return null;
    const ds = ins.map(x => x.d);
    return {
      from: p.from,
      to: p.to,
      amt: ins.every(x => x.amt != null) ? r2(ins.reduce((a, x) => a + +x.amt, 0)) : null,
      d: ds.every(Boolean) ? ds.sort().pop() : '',
      at: ins[0].at,
      before: ins.every(x => x.before),
      parts: ins,
    };
  }
  // fixp1 (p04): a period over before a new owner took over (duties[site].ownedFrom, owner only) is the previous
  // owner's: not owed, not asked. It reads "Before you owned it: ask the previous owner if this was filed".
  const ownedFrom = () => ((S().duties || {})[S().site] || {}).ownedFrom || '';
  const prevOwn = p => !!ownedFrom() && p.to <= ownedFrom();
  const paidFor = p =>
    paidRoll(p) ||
    (prevOwn(p)
      ? { prev: true, settled: true, amt: null, d: '' }
      : p.due < today() && settledYr(p.from.slice(0, 4))
        ? { settled: true, amt: null, d: '' }
        : null);
  // w13 (a02): the day the store opened: the owner's answer, else Jan 1 of the year it started ('' = not known).
  // openedFor(0): any year but the one asked, so a store that started this year still gets its Jan 1.
  const openedDay = () => (A.books && A.books.openedFor ? A.books.openedFor(0) : (S().tax || {}).opened) || '';
  // fixp1 (p04): Today's "File and mark paid" opened the top of Money. #/money/stfile.<period start> opens this card
  // first: the period and its due day, where to file (the state's own site), "Did the last person file this?" after
  // a takeover, and Mark paid (the same record as "I paid Q3 2026").
  function stFileCard(from) {
    const t = today(),
      p = stPeriod(from, stFreqUse());
    Object.assign(p, { tax: taxIn(p), paid: paidRoll(p) });
    const prev = prevOwn(p),
      took = prev || !!(A.takeoverRecent && A.takeoverRecent()),
      ts = A.taxState ? A.taxState() : {},
      x = A.stateTaxHelp ? A.stateTaxHelp(ts.wi ? 'WI' : ts.code) : {},
      fmt = d => A.fmtDate(d),
      card = h('div', { class: 'card stfile' }),
      redo = () => card.replaceWith(stFileCard(from));
    card.append(
      h('h2', null, 'File ' + p.name + ' sales tax'),
      h(
        'p',
        null,
        h(
          'b',
          { class: p.due <= t ? 'warnc' : '' },
          money(p.tax.amt) +
            ' collected · ' +
            (p.due === t ? 'due today' : p.due < t ? 'was due ' + fmt(p.due) : 'due ' + fmt(p.due)),
        ),
        prev ? ' · before you owned the store (' + fmt(ownedFrom()) + ')' : '',
      ),
    );
    if (p.paid) {
      card.append(
        h(
          'p',
          { class: 'msg small' },
          p.paid.prevFiled
            ? '✓ The last person filed it (you said so).'
            : '✓ Marked paid' + (p.paid.amt != null ? ': ' + money(p.paid.amt) : '') + '.',
          ' ',
          h('a', { href: '#/money' }, 'Back to Money'),
        ),
      );
      return card;
    }
    const d = dutyD(),
      said = (d.stPrevAsk || {})[p.from] || '',
      keep = (rec, msg) => {
        (d.stPaid = d.stPaid || []).push(
          Object.assign(
            { id: A.uid(), from: p.from, to: p.to, by: A.me ? A.me() : '', at: new Date().toISOString() },
            rec,
          ),
        );
        A.save();
        toast(msg);
        redo();
      };
    if (took && said !== 'no') {
      const pick = v => {
        d.stPrevAsk = Object.assign({}, d.stPrevAsk, { [p.from]: v });
        A.save();
        if (v === 'yes')
          return keep(
            { d: '', amt: null, before: true, prevFiled: true },
            'Saved: ' + p.name + ' was filed by the last person.',
          );
        redo();
      };
      card.append(
        h(
          'div',
          { class: 'stprevask' },
          h('b', null, prev ? 'Did the previous owner file this?' : 'Did the last person file this?'),
          ' ',
          h('button', { class: 'btn sm ghost', type: 'button', onclick: () => pick('yes') }, 'Yes, they filed it'),
          ' ',
          h('button', { class: 'btn sm ghost', type: 'button', onclick: () => pick('no') }, "No, I'll file it"),
          ' ',
          h('button', { class: 'btn sm quiet', type: 'button', onclick: () => pick('ask') }, "Don't know"),
          said === 'ask'
            ? h(
                'p',
                { class: 'small msg' },
                'Ask them today. Or call ' +
                  (x.label ? x.label + "'s" : "your state's") +
                  ' tax office: they can see if it was filed. Not sure by the due day? Filing late costs more than a call.',
              )
            : null,
        ),
      );
      if (said !== 'ask') return card;
    }
    const amt = h('input', {
        type: 'number',
        step: '0.01',
        min: '0.01',
        inputmode: 'decimal',
        'aria-label': 'Amount paid ($)',
        value: p.tax.amt > 0 ? String(p.tax.amt) : '',
        style: 'width:7rem',
      }),
      day = h('input', { type: 'date', 'aria-label': 'Day you paid', max: t, value: t });
    card.append(
      h(
        'ol',
        { class: 'stfilesteps' },
        h(
          'li',
          null,
          'Sign in at ',
          x.site
            ? h('a', { href: x.site, target: '_blank', rel: 'noopener' }, (x.label || 'Your state') + "'s tax site ↗")
            : "your state's tax website",
          ". Use the store's login there (no login? your accountant or the old manager may have it).",
        ),
        h('li', null, 'File the return for ' + p.name + '. Your sales for those days are on Money > Tax year.'),
        h('li', null, 'Pay what the return says (about ' + money(p.tax.amt) + ').'),
        h(
          'li',
          null,
          'Mark it paid here: ',
          amt,
          ' on ',
          day,
          ' ',
          h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                const v = r2(+amt.value);
                if (!/^\d{4}-\d\d-\d\d$/.test(day.value)) return toast('Pick the day you paid.');
                if (!(v > 0)) return toast('Type the amount you paid.');
                keep({ d: day.value, amt: v }, 'Saved: ' + money(v) + ' sales tax for ' + p.name + '.');
              },
            },
            'Mark paid',
          ),
        ),
      ),
    );
    return card;
  }
  // Every period from the day the store opened up to today (not known: this year's, and last year's last one while
  // its due date is this year; earlier ones only with sales tax collected or a payment saved).
  // fixw35 (a02): with the opening day known, every period since then (back to Jan 1 last year) shows, paid ones and
  // ones with no sales too (monthly showed only the last 6: Jan-Jun went missing and a paid month dropped out).
  // Each {from, to, due, name, tax, paid}.
  function stPeriods() {
    const t = today(),
      f = stFreqUse(),
      opened = openedDay(),
      y0 = t.slice(0, 4) + '-01-01',
      all = +t.slice(0, 4) - 1 + '-01-01',
      out = [];
    let p = stPeriod(t, f);
    for (let i = 0; i < 40; i++) {
      if (opened ? p.to <= opened : p.to <= y0 && p.due < y0) break;
      Object.assign(p, { tax: taxIn(p), paid: paidFor(p), y: p.from.slice(0, 4) });
      // w15 (a01, a03): with no opening day, an earlier period with nothing collected may be before the store opened
      const near = opened ? p.to > all : p.due >= t || !!p.paid;
      if (near || (p.tax.amt > 0 && !p.paid) || (f !== 'month' && (p.tax.amt > 0 || p.paid))) out.unshift(p);
      p = stPeriod(addDays(p.from, -1), f);
    }
    // a state with no sales tax (Oregon): no returns, unless tax was typed or paid here
    return A.noSalesTax && A.noSalesTax() ? out.filter(x => x.tax.amt > 0 || (x.paid && !x.paid.settled)) : out;
  }
  const stFree = () => !!(A.noSalesTax && A.noSalesTax()) && !stPeriods().length;
  // Dec 27 (a05): a location with no sales of its own, while another has sales, collected no sales tax: it says so,
  // not another store's periods
  const stNone = () =>
    stFree() ||
    (A.liveSites().length > 1 &&
      !stPaid().length &&
      !typed('2000-01-01', addDays(today(), 1), S().site).length &&
      typed('2000-01-01', addDays(today(), 1), 'all').length > 0 &&
      stPeriods().every(p => !(p.tax.amt > 0) && !p.tax.unknown));
  // Periods that are over and past due, with sales tax collected and no payment saved
  const stUnpaid = () => stPeriods().filter(p => p.due < today() && !p.paid && p.tax.amt > 0);
  // w13 (a05, a06, a07): a store that paid before it used the app gets one question, not a list of alarms.
  const stAsked = () => !!((S().duties || {})[S().site] || {}).stAsked;
  // Dec 27 anchor 16: a store's first record in the app (its first day with sales typed, not brought in from an old
  // register, or the first payment saved in the app). Rows paid with no day say "(before the app)" before it.
  const appFirst = () =>
    [
      (typed('2000-01-01', addDays(today(), 1), S().site).find(x => x.via !== 'import') || {}).d,
      ...stPaid()
        .filter(x => !x.before && x.at)
        .map(x => x.at.slice(0, 10)),
      today(),
    ]
      .filter(Boolean)
      .sort()[0];
  // Dec 27 anchor 17 (a05, a06, a07): a lived store opened on "Q3 2026 overdue · Set aside $30,587": old quarters with
  // no payment saved counted as unpaid. Now every period gone by with no payment answer is "not answered" (out of the
  // set-aside, shown on its own line) until the owner answers for its year: duties[site].yrPaid[y] = {a: 'yes' | 'some'
  // | 'no', st: [stPaid ids], est: [est ids], no: [estNo keys]} (owner only, never S().tax). An older "before the app?"
  // answer (stAsked) is not asked again.
  const yrPaid = () => ((S().duties || {})[S().site] || {}).yrPaid || {};
  // w16: a period that fell due after a payment was saved in the app (back then) counts as usual: not asked
  const paidAt = () =>
    stPaid()
      .filter(x => !x.before && x.at)
      .map(x => x.at.slice(0, 10))
      .sort()[0] || '';
  // w30 (a07): a line left "Don't know yet" in "Some" stays not answered (rec.unk: its period starts)
  // fixw36: a month left "Don't know yet" keeps the quarter holding it not answered too
  const yrSaidFor = p => !!yrPaid()[p.y] && !(yrPaid()[p.y].unk || []).some(u => u >= p.from && u < p.to);
  const answered = p => yrSaidFor(p) || stAsked() || (!!paidAt() && p.due > paidAt());
  const stOld = () => stUnpaid().filter(p => !answered(p));
  // w32 (a02): whole months a period the owner answered Not paid is past its due day (0: not answered, or under a month)
  const lateMo = p => {
    if (!yrSaidFor(p) && taxBefore() !== 'no') return 0;
    const t = today();
    let n = (+t.slice(0, 4) - +p.due.slice(0, 4)) * 12 + (+t.slice(5, 7) - +p.due.slice(5, 7));
    if (t.slice(8) < p.due.slice(8)) n--;
    return Math.max(0, n);
  };
  // while it is asked, those periods are not confirmed: left out of the set-aside until answered
  const stUnsure = stOld;
  const stRec = p => ({
    id: A.uid(),
    from: p.from,
    to: p.to,
    d: '',
    // anchor 17 (a05): a bulk "yes" never makes up an amount: "marked paid (amount not entered)"
    amt: null,
    by: A.me ? A.me() : '',
    at: new Date().toISOString(),
    before: true,
  });
  // w14 (a06): a tick list, not one tap for 7 quarters. Ticked periods are saved paid (day not known, amount = what was
  // collected, before:true); the others stay not paid. Either way the "filed before the app?" question is answered.
  // Dec 27 anchor 14 (a02): each line also has what was sent (the tax collected to start; change it to what you sent).
  // Ticks and amounts are kept while the screen redraws (tickDraft, by period), until saved.
  // Dec 27 anchor 16 (a07): the list starts unticked (one tap marked $19,834 paid), and the ticks are kept for this tab
  // (sessionStorage), so no redraw or reload ticks them all again
  const TICKS = 'ss-st-ticks';
  const tickDraft = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(TICKS) || '{}') || {};
    } catch (e) {
      return {};
    }
  })();
  const tickKeep = () => {
    try {
      sessionStorage.setItem(TICKS, JSON.stringify(tickDraft));
    } catch (e) {}
  };
  function stTick(list, redo) {
    const box = h('span', { class: 'stbefore small', style: 'display:block' }),
      tk = p => S().site + p.from,
      dr = list.map(p => (tickDraft[tk(p)] = tickDraft[tk(p)] || { on: false, a: String(r2(p.tax.amt)) })),
      boxes = list.map((p, i) => h('input', { type: 'checkbox', checked: dr[i].on ? '' : null })),
      amts = list.map((p, i) =>
        h('input', {
          type: 'text',
          inputmode: 'decimal',
          value: dr[i].a,
          'aria-label': 'Amount you sent for ' + p.name + ' ($)',
          style: 'width:6rem;min-width:0',
        }),
      ),
      sent = i => r2(A.amt ? A.amt(amts[i].value) : +amts[i].value),
      go = h('button', { class: 'btn sm', type: 'button' });
    const done = picked => {
      const d = dutyD(),
        add = picked.map(p => Object.assign(stRec(p), { amt: sent(list.indexOf(p)) }));
      list.forEach(p => delete tickDraft[tk(p)]);
      tickKeep();
      d.stAsked = true;
      d.stPaid = (d.stPaid || []).concat(add);
      A.save();
      redo();
      if (!add.length) return toast('Saved: not paid.');
      A.undoToast('Marked ' + add.length + (add.length === 1 ? ' period' : ' periods') + ' paid.', () => {
        const ids = add.map(x => x.id),
          e = dutyD();
        e.stPaid = (e.stPaid || []).filter(x => !ids.includes(x.id));
        delete e.stAsked;
        delete e.taxBefore;
        A.save();
        redo();
      });
    };
    const count = () => {
      const n = boxes.filter(b => b.checked).length;
      go.textContent = n ? 'Mark ' + (n === 1 ? 'this 1' : 'these ' + n) + ' paid' : 'None paid';
    };
    boxes.forEach(
      (b, i) => (b.onchange = () => ((dr[i].on = b.checked), (amts[i].disabled = !b.checked), tickKeep(), count())),
    );
    amts.forEach((a, i) => ((a.disabled = !boxes[i].checked), (a.oninput = () => ((dr[i].a = a.value), tickKeep()))));
    go.onclick = () => {
      const bad = list.find((p, i) => boxes[i].checked && !(sent(i) > 0));
      if (bad) return toast('Type what you sent for ' + bad.name + ', or untick it.');
      const on = list.filter((p, i) => boxes[i].checked);
      if (on.length) return done(on);
      // fixw38 (a02): "None paid" saves every period as owed: it asks first, in place
      const was = [...box.childNodes];
      box.replaceChildren(
        'Save all ' + list.length + ' as not paid? They will count as owed. ',
        h('button', { class: 'btn sm noyes', type: 'button', onclick: () => done([]) }, 'Yes, none paid'),
        ' ',
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => box.replaceChildren(...was) }, 'Cancel'),
      );
    };
    count();
    box.append(
      'Sales tax. Tick each one you filed and paid, and change the amount if you sent a different one:',
      h(
        'span',
        { class: 'stpick', style: 'display:block' },
        ...list.map((p, i) =>
          h(
            'span',
            { class: 'stpickrow', style: 'display:block;margin:.2rem 0' },
            h('label', null, boxes[i], ' ' + p.name + ': ' + money(p.tax.amt)),
            ' · sent $',
            amts[i],
          ),
        ),
      ),
      go,
    );
    return box;
  }
  // w19 (a05, a06, a07): a store with history opened on "past due: about $31,960. Late fees grow every month." Now one
  // calm question first. The answer is the owner's (duties, never S().tax).
  // Dec 27 (a05, a06): two parts. Sales tax: "Yes, all paid" marks those periods paid at the tax collected (it says how
  // many first; Undo takes them off). Estimated income tax: never an amount the owner didn't type. Each payment has an
  // empty amount and a day; Save keeps what was typed, and the empty ones as not paid (estNo). Until then: not recorded.
  const taxBefore = () => ((S().duties || {})[S().site] || {}).taxBefore || '';
  // "Yes, all paid": these periods paid at the tax collected (day not known), with Undo. w27 (a02): the lender package
  // asks the same question and saves it here (A.daySales.stYes)
  function stYes(st, redo, units) {
    const d = dutyD(),
      add = st.map(stRec);
    d.stPaid = (d.stPaid || []).concat(add);
    d.stAsked = true;
    d.taxBefore = 'yes';
    A.save();
    redo();
    A.undoToast(
      'Marked ' + add.length + ' sales tax ' + (units || (add.length === 1 ? 'period' : 'periods')) + ' paid.',
      () => {
        const ids = add.map(x => x.id),
          e = dutyD();
        e.stPaid = (e.stPaid || []).filter(x => !ids.includes(x.id));
        delete e.stAsked;
        delete e.taxBefore;
        A.save();
        redo();
      },
    );
  }
  // w27 (a02): #/money/stbefore (the lender package's "Some: pick them") opens the year question on its list
  let stSome = false;
  // Dec 27 anchor 17 (a05, a06, a07): ONE question at the top of Money, per year with app data and no payment answer,
  // for sales tax and estimated income tax together: "Yes, all of 2025" / "Some" / "Not yet". Yes saves them paid
  // with no amount and no day (a year gone by: filed and settled, which closes its sales tax too). Not yet: they
  // count as owed. Some: a tick list that starts unticked. Each answer is kept with what it saved, so Undo and
  // "Change" take exactly that off (duties[site].yrPaid, owner only).
  const nameRun = (ns, y) => {
    const short = ns.map(n => n.replace(' ' + y, '')).filter(n => n && n !== String(y));
    return short.length ? short.join(', ') + ' ' + y : String(y);
  };
  // fixw30 (a05): amts = amounts typed under "Type the amounts" ({'2026-Q3': {a, d, t, s}}): saved with the ticks
  // w30 (a07): pick(x) is true (paid), false (not paid) or null (don't know yet: left not answered, out of the
  // set-aside). A year answered in part before keeps what it saved, so Undo and Change still take all of it off.
  // w32 (a07): stA = what was sent for sales tax lines picked Paid ({from: {a, d}}); empty stays "amount not entered"
  // fixp4 (p09): a year is "filed and settled" only once its return was due (Apr 15 the year after). On Jan 1 "Yes, all
  // of 2026" saved "filed" and left the 3 estimates "Not recorded"; until then Yes records each one paid.
  const yrGone = y => +y < +today().slice(0, 4) && today() >= +y + 1 + '-04-15';
  function yrSave(y, st, est, pick, a, amts, stA) {
    const d = dutyD(),
      past = yrGone(y),
      p = (S().payroll = S().payroll || {}),
      typedA = x => (amts || {})[x.y + '-Q' + x.q],
      stOn = st.filter(x => pick(x) === true),
      estOn = est.filter(x => pick(x) === true || typedA(x)),
      estOff = est.filter(x => pick(x) === false && !typedA(x)),
      unk = st.concat(est).filter(x => pick(x) == null && !(!x.from && typedA(x))),
      old = (d.yrPaid || {})[y],
      rec = { a, st: [], est: [], no: [], at: new Date().toISOString() };
    if (unk.length) rec.unk = unk.filter(x => x.from).map(x => x.from);
    if (a === 'yes' && past) {
      // filed and settled: the year's income tax, and its sales tax (paidFor), with no amounts
      const f = (d.filed = d.filed || {});
      if (!(f[y] && f[y].yes)) {
        f[y] = { yes: true, settled: true, at: rec.at };
        rec.filed = true;
      }
    } else {
      const add = stOn.map(p => {
        const r = stRec(p),
          v = (stA || {})[p.from];
        if (v && v.a > 0) r.amt = v.a;
        if (v && v.d) r.d = v.d;
        return r;
      });
      d.stPaid = (d.stPaid || []).concat(add);
      rec.st = add.map(x => x.id);
      const wa = estOn.filter(typedA),
        T = x => typedA(x) || {};
      rec.est = (A.books.estMark ? A.books.estMark(estOn.filter(x => !typedA(x))) : [])
        .concat(
          wa.length
            ? A.books.estSave(
                wa,
                wa,
                wa.map(x => T(x).a),
                wa.map(x => T(x).d),
                wa.map(x => T(x).t),
                wa.map(x => T(x).s),
              )
            : [],
        )
        .map(x => x.id);
    }
    p.estNo = p.estNo || [];
    estOff.forEach(x => {
      const k = x.y + '-Q' + x.q;
      if (!p.estNo.includes(k)) (p.estNo.push(k), rec.no.push(k));
    });
    const parts = [];
    const say = (lab, on, off, nm) =>
      (on.length || off.length) &&
      parts.push(
        lab +
          [
            on.length && nameRun(on.map(nm), y) + ' marked paid',
            off.length && nameRun(off.map(nm), y).replace(/ \d{4}$/, on.length ? '' : '$&') + ' not paid',
          ]
            .filter(Boolean)
            .join('; ') +
          '.',
      );
    if (a === 'some') {
      say(
        'Sales tax: ',
        stOn,
        st.filter(x => pick(x) === false),
        x => x.name,
      );
      say('Estimated tax: ', estOn, estOff, x => 'Q' + x.q + ' ' + x.y);
      if (unk.length) parts.push(unk.length + ' not answered yet (out of the set-aside).');
    }
    const typedSum = r2(est.reduce((s, x) => s + ((typedA(x) || {}).a || 0), 0));
    rec.said =
      a === 'yes'
        ? typedSum > 0
          ? 'all of ' +
            y +
            ' paid (' +
            whole(typedSum) +
            ' estimated tax recorded' +
            (est.some(x => !typedA(x)) ? '; the rest: amount not entered' : '') +
            ').'
          : past
            ? 'all of ' + y + ' filed and paid (no amounts entered).'
            : 'all of ' + y + ' paid so far' + (est.length ? ' (estimates: amount not entered)' : '') + '.'
        : a === 'no'
          ? y + ' not paid yet: it counts as owed.'
          : parts.join(' ');
    if (old) {
      ['st', 'est', 'no'].forEach(k => (rec[k] = (old[k] || []).concat(rec[k])));
      if (old.filed) rec.filed = true;
      rec.said = (old.said || '').replace(/ ?\d+ not answered yet \(out of the set-aside\)\./, '') + ' ' + rec.said;
    }
    d.yrPaid = Object.assign({}, d.yrPaid, { [y]: rec });
    A.save();
    return rec;
  }
  function yrUndo(y) {
    const d = dutyD(),
      rec = (d.yrPaid || {})[y],
      p = S().payroll || {};
    if (!rec) return;
    d.stPaid = (d.stPaid || []).filter(x => !rec.st.includes(x.id));
    p.est = (p.est || []).filter(x => !rec.est.includes(x.id));
    p.estNo = (p.estNo || []).filter(k => !rec.no.includes(k));
    if (rec.filed && d.filed) delete d.filed[y];
    d.yrPaid = Object.assign({}, d.yrPaid);
    delete d.yrPaid[y];
    A.save();
  }
  // fixw38 (a02): the lender package asks the same year question ("Did you file your 2025 return and pay what it
  // said? Yes · Some · Not yet") and saves it here, the same record as Money's, so every screen agrees
  async function yrAnswer(y, a) {
    const st = stOld().filter(p => +p.y === +y),
      p = A.books.missedPast ? await A.books.missedPast(+y).catch(() => null) : null,
      est = p && p.none ? p.missed.filter(x => x.date < today()) : [];
    return yrSave(+y, st, est, () => a === 'yes', a);
  }
  // w30 (a07): the next estimated tax payment {amount, date}, before and after an answer
  const nextPay = () =>
    A.books && A.books.taxDue
      ? A.books
          .taxDue()
          .then(d => (d && d.amount > 0 && d.date ? { amount: d.amount, date: d.date } : null))
          .catch(() => null)
      : Promise.resolve(null);
  function effectSay(was, now, no) {
    if (!was || !now || was.date !== now.date) return '';
    const day = A.fmtDate(now.date).replace(/, \d{4}$/, ''),
      up = Math.round(now.amount - was.amount);
    // w32 (a05): "stays" only when the payment did not move at all (it said "stays $1,868" after $1,873)
    if (Math.round(now.amount) === Math.round(was.amount))
      return ' ' + day + ' payment stays ' + whole(now.amount) + '.';
    if (up < 0) return ' ' + day + ' payment is now ' + whole(now.amount) + ' (was ' + whole(was.amount) + ').';
    return (
      ' This adds ' +
      whole(up) +
      ' to the ' +
      day +
      ' payment' +
      (no.length ? ' (' + no.map(x => 'Q' + x.q).join(', ') + ' marked not paid)' : '') +
      '.'
    );
  }
  // fixw38 (a05, a06): an answer that moves Money's top figure says by how much and why, in the same toast
  const headNow = () => {
    const b = document.querySelector('main .head .headline .bignum');
    return b && !b.classList.contains('adding') && /\d/.test(b.textContent) ? b.textContent.trim() : null;
  };
  const basisNow = () => {
    const t = lastTax && lastTax.site === S().site ? lastTax : null,
      a = t && lastHead && monthBack === false ? headTax(lastHead) : null;
    if (!a) return '';
    return a.next
      ? 'the ' + A.fmtDate(a.next.date).replace(/, \d{4}$/, '') + ' payment'
      : a.tax < r2(taxBase(lastHead) * t.rate) - 0.005
        ? 'what ' + t.y + "'s tax still needs"
        : Math.round(t.rate * 1000) / 10 + '% of Left';
  };
  async function headMoved(h0) {
    if (!h0.n) return '';
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 200));
      const n = headNow();
      if (n && n !== h0.n) break;
    }
    const n = headNow(),
      v = x => (/^[−-]/.test(x) ? -1 : 1) * +x.replace(/[^\d.]/g, ''),
      diff = n ? Math.round(v(n) - v(h0.n)) : 0;
    if (!diff) return '';
    const why = basisNow();
    return (
      ' Your answer ' +
      (diff > 0 ? 'raised' : 'lowered') +
      " this month's figure by " +
      whole(Math.abs(diff)) +
      (why && h0.why && why !== h0.why
        ? ': the income tax taken off is now ' + why + ', not ' + h0.why + '.'
        : ': the income tax taken off changed.')
    );
  }
  function yrAskCard(askSt, askEst, redo) {
    const ys = [...new Set(askSt.map(p => +p.y).concat(askEst.map(x => +x.y)))].sort(),
      f = stFreqUse(),
      unit = n =>
        (f === 'month' ? 'month' : f === 'year' ? 'year' : f === 'half' ? 'half-year' : 'quarter') +
        (n === 1 ? '' : 's');
    const card = h(
      'div',
      { class: 'yrask' },
      h('b', null, 'Were your past taxes filed and paid?'),
      // fixw40 (r11): the filing schedule first, so the sales tax periods below are the ones you really filed
      askSt.length && !stFreq() && !stNone() ? h('p', { class: 'small yrfreq' }, freqGuess()) : '',
      h(
        'p',
        { class: 'small muted' },
        'The app has your sales for these, but no payment saved. Until you answer, they are not in the set-aside.',
      ),
      unUpto(askSt.length + askEst.length),
    );
    ys.forEach((y, yi) => {
      const st = askSt.filter(p => +p.y === y),
        est = askEst.filter(x => +x.y === y),
        row = h('div', { class: 'yrrow', 'data-y': y }),
        list = h('div', { class: 'yrsome small' }),
        done = async (a, pick, amts, stA) => {
          // w30 (a07): one tick made Jan 15 jump from $1,821 to $7,282 with no word. Say what the save did to it.
          // w34 (a05): saved at the tap (a tap while Money still added up saved nothing); the figure before it is the
          // one on screen. A save that fails says so.
          const od = lastTax && lastTax.site === S().site && lastTax.o && lastTax.o.d,
            was = od && od.amount > 0 && od.date ? { amount: od.amount, date: od.date } : null,
            h0 = { n: headNow(), why: basisNow() };
          let rec;
          try {
            rec = yrSave(y, st, est, pick, a, amts, stA);
          } catch (e) {
            return toast('Not saved: something went wrong. Tap it again.');
          }
          // w35 (a06): the card says it is adding up. fixw36 (a05, a06): only this year's row waits; w35 greyed the
          // whole card, so a tap on the next year while it added up saved nothing, with no word. Each row saves its
          // own answer at the tap, whether or not the card has been drawn again yet.
          row.querySelectorAll('button, select, input').forEach(b => (b.disabled = true));
          card.querySelectorAll('.yrbusy').forEach(x => x.remove());
          row.append(h('p', { class: 'small muted yrbusy', role: 'status' }, 'Saved. Adding up… one moment.'));
          estRedo(redo);
          const now = await nextPay();
          // fixw39 (a07): every period's new state in one line ("Q1 2026 paid · Q2 2026 not answered")
          const st1 = (x, i) =>
              (i ? '' : x.from ? 'Sales tax ' : 'Estimated tax ') +
              (x.from ? x.name : 'Q' + x.q + ' ' + x.y) +
              (pick(x) === true || (amts && amts[estKey(x)])
                ? ' paid'
                : pick(x) === false
                  ? ' not paid'
                  : ' not answered'),
            allSay = st.map(st1).concat(est.map(st1)).join(' · ') + '.';
          const tt = A.undoToast(
            (a === 'some'
              ? 'Saved: ' + allSay
              : a === 'yes'
                ? yrGone(y)
                  ? y + ': saved as all filed and paid.'
                  : 'Saved: ' + allSay
                : y + ': saved as not paid.') +
              effectSay(
                was,
                now,
                est.filter(x => pick(x) === false),
              ),
            () => {
              yrUndo(y);
              estRedo(redo);
            },
          );
          // the top figure is drawn again after the sum; its move is added to the same message when it lands
          headMoved(h0).then(m => {
            if (m && tt && tt.isConnected && tt.lastChild)
              tt.insertBefore(document.createTextNode(m.trim() + ' '), tt.lastChild);
          });
        },
        okey = 'open' + S().site + y,
        tkey = x => 'yr' + S().site + (x.from || x.y + '-Q' + x.q),
        // fixw39 (a07): a sales tax line's "Sent $ on" keeps its room while hidden, so Paid never pushes the rows
        // below down (the next picks landed on the wrong line)
        pbShow = (pb, on) => {
          pb.style.visibility = on ? '' : 'hidden';
          pb.am.disabled = pb.dy.disabled = !on;
        },
        some = () => {
          tickDraft[okey] = true;
          tickKeep();
          // w30 (a07): three choices a line; "Don't know yet" (the start) stays not answered, never owed
          const items = st.concat(est),
            boxes = items.map(x => {
              const v = tickDraft[tkey(x)] === true ? 'paid' : tickDraft[tkey(x)] || '',
                b = h(
                  'select',
                  { 'aria-label': 'Paid or not', style: 'width:auto;min-width:0' },
                  [
                    ['', "Don't know yet"],
                    ['paid', 'Paid'],
                    ['no', 'Not paid'],
                  ].map(([k, l]) => h('option', { value: k, selected: v === k ? '' : null }, l)),
                );
              b.onchange = () => {
                tickDraft[tkey(x)] = b.value;
                tickKeep();
                if (paidBox[items.indexOf(x)]) pbShow(paidBox[items.indexOf(x)], b.value === 'paid');
              };
              return b;
            }),
            // w32 (a07): a sales tax line picked Paid asks what was sent and the day (both optional)
            paidBox = items.map(x => {
              if (!x.from) return null;
              const k = tkey(x) + 'a',
                dr = (tickDraft[k] = tickDraft[k] || { a: String(r2(x.tax.amt)), d: '' }),
                am = h('input', {
                  type: 'text',
                  inputmode: 'decimal',
                  value: dr.a,
                  'aria-label': 'Amount you sent for ' + x.name + ' ($)',
                  style: 'width:5rem;min-width:0',
                }),
                dy = h('input', {
                  type: 'date',
                  max: today(),
                  value: dr.d,
                  'aria-label': 'Day you paid ' + x.name + ' (if you know it)',
                  style: 'width:8.5rem;min-width:0',
                }),
                sp = h(
                  'div',
                  // fixw39: one short line (its room is kept while hidden); the day stays optional
                  { class: 'stpaidbox', style: 'margin:0 0 .2rem;white-space:nowrap' },
                  'Sent $',
                  am,
                  ' on ',
                  dy,
                );
              am.oninput = () => ((dr.a = am.value), tickKeep());
              dy.onchange = () => ((dr.d = dy.value), tickKeep());
              sp.am = am;
              sp.dy = dy;
              return sp;
            }),
            lab = x =>
              x.from
                ? 'Sales tax ' + x.name + ' (' + money(x.tax.amt) + ' collected)'
                : 'Estimated income tax Q' +
                  x.q +
                  ' ' +
                  x.y +
                  ' (due ' +
                  A.fmtDate(x.date).replace(/, \d{4}$/, '') +
                  ')';
          list.replaceChildren(
            "Pick for each one. Don't know yet stays out of the set-aside:",
            ...items.flatMap((x, i) => [
              h('label', { style: 'display:block;margin:.2rem 0' }, boxes[i], ' ' + lab(x)),
              paidBox[i] ? (pbShow(paidBox[i], boxes[i].value === 'paid'), paidBox[i]) : '',
            ]),
            h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: () => {
                  // fixw30 (a05): amounts typed below are saved too (they were "marked paid (amount not entered)")
                  const eb = list.querySelector('.estbefore'),
                    amts = eb && eb.typed ? eb.typed() : {};
                  if (amts === null) return toast('Not saved: type each amount as a number, like 1500.');
                  const stA = {};
                  for (const [i, x] of items.entries()) {
                    const pb = paidBox[i];
                    if (!pb || boxes[i].value !== 'paid') continue;
                    const raw = pb.am.value.trim(),
                      v = raw === '' ? null : r2(A.amt ? A.amt(raw) : +raw);
                    if (raw !== '' && !(v >= 0))
                      return toast('Not saved: type what you sent for ' + x.name + ' as a number.');
                    stA[x.from] = { a: v, d: pb.dy.value };
                  }
                  items.forEach(x => (delete tickDraft[tkey(x)], delete tickDraft[tkey(x) + 'a']));
                  delete tickDraft[okey];
                  delete tickDraft['amt' + okey];
                  tickKeep();
                  est.forEach(x => delete estDraft[estKey(x)]);
                  draftKeep();
                  done(
                    'some',
                    x => {
                      const v = boxes[items.indexOf(x)].value;
                      return v === 'paid' ? true : v === 'no' ? false : null;
                    },
                    amts,
                    stA,
                  );
                },
              },
              'Save these answers',
            ),
            // the amounts sent for the estimates, if known (each one empty to start; never made up)
            est.length
              ? h(
                  'details',
                  { class: 'yrestamt', open: tickDraft['amt' + okey] ? '' : null },
                  h('summary', null, 'Know what you sent for the estimates? Type the amounts ›'),
                  estBefore(est, redo),
                )
              : '',
          );
          const fd = list.querySelector('details.yrestamt');
          if (fd)
            fd.addEventListener('toggle', () => {
              tickDraft['amt' + okey] = fd.open;
              tickKeep();
            });
        };
      // fixw37 (a05): "Yes" for this year's estimated tax saved $5,604 the owner never typed. It shows each amount it
      // will record first, in a box to change, and saves what the boxes say (typed amounts: they never drift).
      // A year gone by is "filed and settled" (no amounts), as before.
      // fixw39 (a05, a06): the boxes were filled with today's Jan 15 figure, and one tap saved it as paid. They start
      // empty; an empty box saves "paid, amount not entered" (the noAmt path), a typed one what was sent.
      function yesAll() {
        if (yrGone(y) || !est.length) return done('yes', () => true);
        const yk = 'yes' + okey;
        tickDraft[yk] = tickDraft[yk] || {};
        tickKeep();
        const boxes = est.map(x => {
          const k = estKey(x),
            b = h('input', {
              type: 'text',
              inputmode: 'decimal',
              value: tickDraft[yk][k] != null ? tickDraft[yk][k] : '',
              'aria-label': 'Amount for Q' + x.q + ' ' + x.y + ' ($)',
              style: 'width:6rem;min-width:0',
            });
          b.oninput = () => ((tickDraft[yk][k] = b.value), tickKeep());
          return b;
        });
        const sd = x => A.fmtDate(x.date).replace(/, \d{4}$/, '');
        list.replaceChildren(
          h(
            'p',
            { class: 'small', style: 'margin:.2rem 0' },
            'Type what you sent (your IRS account shows it). Empty: saved as paid, amount not entered.',
          ),
          ...est.map((x, i) =>
            h('label', { class: 'yesamt', style: 'display:block;margin:.2rem 0' }, sd(x) + ': $', boxes[i]),
          ),
          st.length ? h('p', { class: 'small muted' }, 'Sales tax: marked paid as collected.') : '',
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn sm yessave',
                type: 'button',
                onclick: () => {
                  const amts = {};
                  for (const [i, x] of est.entries()) {
                    if (!boxes[i].value.trim()) continue; // empty: paid, amount not entered
                    const v = r2(A.amt ? A.amt(boxes[i].value) : +boxes[i].value);
                    if (!(v > 0))
                      return toast('Not saved: type what you sent for ' + sd(x) + ' as a number, like 1500.');
                    amts[estKey(x)] = { a: v, d: '', t: 'both' };
                  }
                  delete tickDraft[yk];
                  tickKeep();
                  done('yes', () => true, amts);
                },
              },
              'Save: all of ' + y + ' paid',
            ),
            h(
              'button',
              {
                class: 'btn sm ghost',
                type: 'button',
                onclick: () => {
                  delete tickDraft[yk];
                  tickKeep();
                  list.replaceChildren();
                },
              },
              'Cancel',
            ),
          ),
        );
      }
      const what = [
        st.length && st.length + ' sales tax ' + unit(st.length),
        est.length && est.length + ' estimated income tax ' + (est.length === 1 ? 'payment' : 'payments'),
      ].filter(Boolean);
      row.append(
        // w33 (a02, a05, a07): each year is asked as a question, with what it covers after it
        h(
          'p',
          { class: 'small', style: 'margin:.5rem 0 .2rem' },
          h(
            'b',
            null,
            yrGone(y)
              ? 'Did you file and pay ' + y + "'s taxes? "
              : 'Did you pay ' + y + "'s taxes" + (y < +today().slice(0, 4) ? '? ' : ' so far? '),
          ),
          what.join(' and ') + '.',
        ),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn sm', type: 'button', onclick: yesAll }, 'Yes, all of ' + y),
          h('button', { class: 'btn sm ghost', type: 'button', onclick: some }, 'Some'),
          h('button', { class: 'btn sm ghost', type: 'button', onclick: () => done('no', () => false) }, 'Not yet'),
        ),
        list,
      );
      if (tickDraft['yes' + okey]) yesAll();
      else if (tickDraft[okey] || (stSome && yi === 0)) some();
      card.append(row);
    });
    if (stSome) setTimeout(() => card.isConnected && card.scrollIntoView({ block: 'start' }), 0);
    return card;
  }
  // what was answered for each year, with Change (it takes that answer off, and the year is asked again)
  function yrSaid(redo) {
    const all = yrPaid(),
      ys = Object.keys(all).sort();
    if (!ys.length) return '';
    return h(
      'p',
      { class: 'small muted yrsaid' },
      ...ys.map(y =>
        h(
          'span',
          { style: 'display:block' },
          'You said for ' + y + ': ' + (all[y].said || '') + ' ',
          h(
            'button',
            {
              class: 'linkbtn small',
              type: 'button',
              onclick: () => {
                yrUndo(y);
                estRedo(redo);
              },
            },
            'Change',
          ),
        ),
      ),
    );
  }
  // The estimated income tax part: one row per payment, amount empty, a day, and one Save.
  // Anchor 12 (a05): Money redraws this card while it adds up the tax, and the amounts typed were lost, so Save
  // saved 7 empty boxes as "not paid". What is typed is kept here (this page, until it reloads), Save with nothing
  // typed asks first, and the day is optional. was: the earlier answers, for "Change these answers" ({key: {a, d}}).
  // Dec 27 anchor 14 (a05, a06): kept for this tab too (sessionStorage, like the expense draft), so a reload keeps it
  const DRAFT = 'ss-est-before';
  const estDraft = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(DRAFT) || '{}') || {};
    } catch (e) {
      return {};
    }
  })();
  const draftKeep = () => {
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify(estDraft));
    } catch (e) {}
  };
  const estKey = x => x.y + '-Q' + x.q;
  // Dec 27 anchor 14 (a05): who each payment went to. The app never splits one amount: "Not split" keeps it whole.
  const toName = () => {
    const ts = A.taxState ? A.taxState() : {};
    return ts.noIncome ? '' : ts.wi ? 'Wisconsin' : ts.picked ? ts.label : 'State';
  };
  function estBefore(est, redo, was) {
    const t = today(),
      stN = toName(),
      keep = (x, f, v) => {
        estDraft[estKey(x)] = Object.assign(estDraft[estKey(x)] || {}, { [f]: v });
        draftKeep();
      },
      first = (x, f) => {
        const dr = estDraft[estKey(x)];
        return dr && dr[f] != null
          ? dr[f]
          : was && was[estKey(x)] && was[estKey(x)][f] != null
            ? was[estKey(x)][f]
            : '';
      },
      amts = est.map(x =>
        h('input', {
          type: 'number',
          step: '0.01',
          min: '0',
          inputmode: 'decimal',
          value: first(x, 'a'),
          // w32: marked paid with no amount: the box shows what was assumed, empty
          placeholder: was && was[estKey(x)] && was[estKey(x)].noAmt ? 'assumed ' + whole(was[estKey(x)].as) : null,
          'aria-label': 'Amount you sent for Q' + x.q + ' ' + x.y + ' ($)',
          style: 'width:5.5rem;min-width:0',
        }),
      ),
      days = est.map(x =>
        h('input', {
          type: 'date',
          max: t,
          value: first(x, 'd'),
          'aria-label': 'Day you sent Q' + x.q + ' ' + x.y + ' (if you know it)',
          style: 'width:9rem;min-width:0',
        }),
      ),
      tos = est.map(x =>
        stN
          ? h(
              'select',
              { 'aria-label': 'Sent to, Q' + x.q + ' ' + x.y, style: 'width:auto;min-width:0' },
              [
                ['both', 'Sent to: not split'],
                ['fed', 'IRS'],
                ['wi', stN],
                ['split', 'Both: type ' + stN + "'s part"],
              ].map(([v, l]) => h('option', { value: v, selected: (first(x, 't') || 'both') === v ? '' : null }, l)),
            )
          : null,
      ),
      sts = est.map((x, i) =>
        stN
          ? h('input', {
              type: 'text',
              inputmode: 'decimal',
              value: first(x, 's'),
              hidden: tos[i].value === 'split' ? null : '',
              'aria-label': stN + "'s part of Q" + x.q + ' ' + x.y + ' ($)',
              placeholder: stN + ' $',
              style: 'width:5.5rem;min-width:0',
            })
          : null,
      ),
      go = h('button', { class: 'btn sm', type: 'button' });
    const vals = () => amts.map(a => (a.value.trim() === '' ? null : r2(A.amt ? A.amt(a.value) : +a.value)));
    // Anchor 11 (a06): with nothing typed, "Save: 0 paid, 7 not paid" read like recording that nothing was paid
    // w32: marked paid with no amount and still empty: it stays marked paid
    const kept = v => est.filter((x, i) => v[i] == null && was && was[estKey(x)] && was[estKey(x)].noAmt).length;
    const count = () => {
      const v = vals(),
        n = v.filter(x => x > 0).length,
        k = kept(v);
      go.textContent = v.every(x => x == null)
        ? 'Save answers'
        : 'Save: ' + n + ' paid, ' + (est.length - n - k) + ' not paid' + (k ? ', ' + k + ' left as marked paid' : '');
    };
    amts.forEach((a, i) => (a.oninput = () => (keep(est[i], 'a', a.value), count())));
    days.forEach((d, i) => (d.onchange = () => keep(est[i], 'd', d.value)));
    tos.forEach(
      (s, i) =>
        s &&
        (s.onchange = () => {
          keep(est[i], 't', s.value);
          sts[i].hidden = s.value !== 'split';
        }),
    );
    sts.forEach((s, i) => s && (s.oninput = () => keep(est[i], 's', s.value)));
    go.onclick = () => {
      const v = vals();
      if (v.some(x => x != null && !(x >= 0))) return toast('Type an amount, like 1500.');
      if (v.every(x => x == null) && kept(v) === est.length) return toast('Nothing typed: no change.');
      if (
        v.every(x => x == null) &&
        !confirm('Nothing typed. Save ' + (kept(v) ? '' : 'all ') + (est.length - kept(v)) + ' as not paid?')
      )
        return;
      const p = (S().payroll = S().payroll || {}),
        est0 = (p.est || []).slice(),
        no0 = (p.estNo || []).slice(),
        // w32 (a05): a payment marked paid with no amount and left empty here stays marked paid as it was
        stay = est.filter((x, i) => v[i] == null && was && was[estKey(x)] && was[estKey(x)].noAmt),
        mine = est.filter(x => !stay.includes(x)),
        keys = mine.map(estKey),
        at = i => est.indexOf(mine[i]);
      // changing earlier answers: those payments' old answers go first, so nothing counts twice
      if (was) {
        p.est = est0.filter(r => !(r.before && keys.includes(r.y + '-' + r.q)));
        p.estNo = no0.filter(k => !keys.includes(k));
      }
      const picked = mine.filter(x => v[est.indexOf(x)] > 0);
      A.books.estSave(
        mine,
        picked,
        mine.map((x, i) => v[at(i)] || 0),
        mine.map((x, i) => days[at(i)].value),
        mine.map((x, i) => (tos[at(i)] ? tos[at(i)].value : 'fed')),
        mine.map((x, i) =>
          sts[at(i)] && sts[at(i)].value !== '' ? r2(A.amt ? A.amt(sts[at(i)].value) : +sts[at(i)].value) : 0,
        ),
      );
      keys.forEach(k => delete estDraft[k]);
      draftKeep();
      A.save();
      estRedo(redo);
      A.undoToast(
        picked.length
          ? 'Saved ' + picked.length + ' paid, ' + (mine.length - picked.length) + ' not paid.'
          : 'Saved: not paid.',
        () => {
          const q = S().payroll || {};
          q.est = est0;
          q.estNo = no0;
          A.save();
          estRedo(redo);
        },
      );
    };
    count();
    const box = h(
      'div',
      { class: 'estbefore small' },
      h(
        'div',
        null,
        h('b', null, 'Estimated income tax: '),
        "type what you sent (leave empty if you didn't pay). The day is optional.",
      ),
      ...est.map((x, i) =>
        h(
          'label',
          { style: 'display:flex;flex-wrap:wrap;align-items:center;gap:.3rem;margin:.3rem 0' },
          h(
            'span',
            { style: 'flex-basis:100%' },
            'Q' + x.q + ' ' + x.y + ', due ' + A.fmtDate(x.date).replace(/, \d{4}$/, ''),
          ),
          '$',
          amts[i],
          days[i],
          tos[i] || '',
          sts[i] || '',
        ),
      ),
      go,
    );
    // fixw30 (a05): what is typed here, for the ticks' "Save these answers" (null: an amount is not a number)
    box.typed = () => {
      const v = vals(),
        out = {};
      if (v.some(x => x != null && !(x >= 0))) return null;
      est.forEach((x, i) => {
        if (v[i] > 0)
          out[x.y + '-Q' + x.q] = {
            a: v[i],
            d: days[i].value,
            t: tos[i] ? tos[i].value : 'fed',
            s: sts[i] && sts[i].value !== '' ? r2(A.amt ? A.amt(sts[i].value) : +sts[i].value) : 0,
          };
      });
      return out;
    };
    return box;
  }
  // the set-aside and the Estimated income tax block both read the payments: both redraw
  function estRedo(redo) {
    redo();
    document.querySelectorAll('main .taxblock').forEach(b => {
      if (A.books && A.books.taxHeadFor)
        b.replaceChildren(h('h2', null, 'Estimated income tax'), A.books.taxHeadFor(null, 'money'));
    });
  }
  // Anchor 12 (a05): once answered, the card was gone. The earlier answers stay one tap away, filled in: payments
  // gone by (this year and last) with an amount saved before the app, or saved as not paid.
  function estAnswered() {
    const p = S().payroll || {},
      t = today(),
      ty = +t.slice(0, 4),
      was = {};
    (p.est || []).forEach(r => {
      if (!r.before) return;
      const k = r.y + '-' + r.q,
        w = (was[k] = was[k] || { a: 0, d: '', t: '', s: '' });
      // w32 (a05): marked paid with no amount: an empty box (never "0", which saved it as not paid)
      if (r.noAmt) return ((w.noAmt = true), (w.as = +r.assumed || 0));
      w.a = r2(w.a + (+r.amt || 0));
      if (r.date && !w.d) w.d = r.date;
      // who it went to, as answered (Dec 27 anchor 14): one kind, or both typed as parts; an older app split: not split
      const to = A.books.unsplit && A.books.unsplit(r, p.est) ? 'both' : r.to;
      w.t = !w.t || w.t === to ? to : 'split';
      if (to === 'wi') w.s = r2((+w.s || 0) + (+r.amt || 0));
    });
    Object.values(was).forEach(w => {
      if (w.t !== 'split') w.s = '';
      if (w.noAmt && !w.a) w.a = '';
    });
    (p.estNo || []).forEach(k => (was[k] = was[k] || { a: '', d: '' }));
    const list = [ty - 1, ty]
      .flatMap(y => (A.books && A.books.taxDates ? A.books.taxDates(y) : []))
      .filter(x => x.date < t && was[estKey(x)]);
    return list.length ? { list, was } : null;
  }
  function estChange(redo) {
    const a = estAnswered();
    if (!a) return '';
    const d = h(
      'details',
      { class: 'estchange small', open: toEstAmt ? '' : null },
      h('summary', null, 'Estimated tax paid outside the app: change these answers ›'),
      estBefore(a.list, redo, a.was),
    );
    if (toEstAmt) {
      toEstAmt = false;
      setTimeout(() => d.isConnected && d.scrollIntoView({ block: 'start' }), 300);
    }
    return d;
  }
  // Sales tax collected and not yet due: {f, chosen, total, amt (the part due next), due, name}
  function salesTaxHeld() {
    const t = today(),
      f = stFreqUse(),
      cur = stPeriod(t, f),
      prev = stPeriod(addDays(cur.from, -1), f);
    // a period paid before its due date is no longer held
    const pp = prev.due >= t && !paidFor(prev) ? taxIn(prev) : { amt: 0 },
      cp = taxIn(cur),
      pt = pp.amt,
      ct = cp.amt,
      nx = pt > 0 ? prev : cur;
    return {
      f,
      dayKnown: !!stDay(),
      chosen: !!stFreq(),
      // round 3 (a Georgia store): a due day the owner typed is theirs, never marked "(guess)"
      daySure: !!(stFreq() || ownDay()),
      total: r2(pt + ct),
      amt: pt > 0 ? pt : ct,
      due: nx.due,
      raw: nx.raw,
      name: nx.name,
      from: nx.from,
      ended: nx.to <= t, // fixw34 (a04): the period is over, so it can be filed now
      // Dec 27 (a05, a06): under "December so far" a bare "Q4 2026" read as December's; the months are said
      span:
        f === 'quarter'
          ? [nx.from, addDays(nx.to, -1)]
              .map(d => new Date(d + 'T12:00:00').toLocaleString('en-US', { month: 'short' }))
              .join('–')
          : '',
      est: !!(pp.est || cp.est),
      unknown: !!(pp.unknown || cp.unknown),
      // Jan 1 2027 (round 3): a store open since 1999 read "Next return for January due Feb 25" on Jan 1, with December's
      // due first. The last period's return is still due even with no sales typed for it.
      before:
        !(pt > 0) && prev.due >= t && !paidFor(prev) && openedDay() && openedDay() < prev.to
          ? { name: prev.name, due: prev.due, raw: prev.raw }
          : null,
      // w34 (a05, a06): the two periods apart, each with its own due day ("$2,565 by Dec 31" summed two)
      prevAmt: pt,
      curAmt: ct,
      curDue: cur.due,
      curName: cur.name,
    };
  }
  // w34 (a05, a06): sales tax held, by due day: [{amt, due, name, so (still building)}]. Never one sum under one date.
  // short: "November" / "December so far" (month names without the year, for the headline)
  function stSplit(st, short) {
    const mo = n => (short && st.f === 'month' ? n.replace(/ \d{4}$/, '') : n);
    if (!st || !(st.prevAmt > 0))
      return [{ amt: st ? st.total : 0, due: st && st.due, name: st && mo(st.name), so: true }];
    return [
      { amt: st.prevAmt, due: st.due, name: mo(st.name) },
      { amt: st.curAmt, due: st.curDue, name: mo(st.curName) + ' so far', so: true },
    ].filter(x => x.amt > 0);
  }
  // Dec 27 anchor 15 (a01): no opening day and no sales before this month: it was asked about Q1-Q3 estimates. One
  // question first: "Did you open this month?" Yes saves the first sales day; No asks for the day.
  function openMonthAsk() {
    const t = today(),
      first = t.slice(0, 8) + '01';
    if (!isOwner() || !A.books || !A.books.openedFor || A.books.openedFor(+t.slice(0, 4))) return '';
    const site = S().site,
      mine = typed(first, addDays(t, 1), site)
        .map(x => x.d)
        .sort(),
      before = typed('2000-01-01', first, 'all').length > 0;
    let k = t.slice(0, 4) + '-01',
      had = false;
    for (; k < first.slice(0, 7); k = addDays(k + '-28', 4).slice(0, 7)) if (A.books.monthHadSales(k)) had = true;
    if (!mine.length || before || had) return '';
    const inp = h('input', { type: 'date', max: t, 'aria-label': 'Day the store opened', hidden: '' }),
      save = h(
        'button',
        { class: 'btn sm', type: 'button', hidden: '', onclick: () => A.books.saveOpened(inp.value) },
        'Save',
      );
    return h(
      'p',
      { class: 'small openmonth' },
      h('b', null, 'Did you open or take over this store this month? '),
      h(
        'button',
        { class: 'btn sm', type: 'button', onclick: () => A.books.saveOpened(mine[0]) },
        'Yes, on ' + A.fmtDate(mine[0]).replace(/, \d{4}$/, ''),
      ),
      ' ',
      h(
        'button',
        {
          class: 'btn sm ghost',
          type: 'button',
          onclick: e => {
            e.target.hidden = true;
            inp.hidden = false;
            save.hidden = false;
            inp.focus();
          },
        },
        'No, earlier',
      ),
      ' ',
      inp,
      ' ',
      save,
      h('span', { class: 'muted', style: 'display:block' }, 'Then only the tax for the months you were open is asked.'),
    );
  }
  // w15 (a01, a02, a03): no opening day yet: earlier periods wait for it (the same day as Business details)
  function openAsk() {
    const inp = h('input', { type: 'date', max: today(), 'aria-label': 'Day the store opened' });
    return h(
      'p',
      { class: 'small stopen' },
      'Earlier periods: tell us when you opened or took over. ',
      inp,
      ' ',
      h('button', { class: 'btn sm', type: 'button', onclick: () => A.books.saveOpened(inp.value) }, 'Save'),
    );
  }
  // Dec 27 anchor 15 (a05): 7 old quarters took 14 taps ("I paid Q1 2025", Save, ...). One tap marks every period
  // gone by unpaid as paid on its due day at the tax collected; Undo takes them all off; each row keeps its own Undo.
  function allOnTime(late, redo) {
    if (late.length < 2) return '';
    const go = () => {
      const d = dutyD(),
        add = late.map(p => Object.assign(stRec(p), { before: false, onTime: true }));
      d.stPaid = (d.stPaid || []).concat(add);
      A.save();
      redo();
      A.undoToast('Marked ' + add.length + ' periods paid (no amounts entered).', () => {
        const ids = add.map(x => x.id),
          e = dutyD();
        e.stPaid = (e.stPaid || []).filter(x => !ids.includes(x.id));
        A.save();
        redo();
      });
    };
    return h(
      'p',
      { class: 'small stallok' },
      h('button', { class: 'btn sm', type: 'button', onclick: go }, 'I filed and paid all of these on time'),
      // anchor 17 (a05): it recorded "Paid $3,095.31 on Oct 31", amounts and days nobody typed. Now neither.
      ' ' + late.length + ' periods, marked paid with no amount or day. To keep an amount, use "I paid it" on a row.',
    );
  }
  // w34 (a06): "Mark them paid" for a year's sales tax went away once the estimates were answered. While any sales tax
  // period of a year is not answered, its one-tap "Yes, all of 2026" stays on the sales tax list (sales tax only).
  function stYrYes(redo) {
    const un = stUnsure(),
      ys = [...new Set(un.map(p => +p.y))].sort();
    if (!ys.length) return '';
    return h(
      'p',
      { class: 'small styryes' },
      'Not answered yet: ',
      ...ys.flatMap(y => {
        const l = un.filter(p => +p.y === y);
        return [
          h(
            'button',
            {
              class: 'btn sm ghost',
              type: 'button',
              onclick: () => {
                // fixp12 (p28 #3): the quick path keeps each period's collected amount (col: not typed); the day,
                // filed day and confirmation go on the row ("Add details")
                const d = dutyD(),
                  add = l.map(p =>
                    Object.assign(stRec(p), p.tax.amt > 0 && !p.tax.unknown ? { amt: p.tax.amt, col: true } : {}),
                  );
                d.stPaid = (d.stPaid || []).concat(add);
                A.save();
                redo();
                A.undoToast(
                  'Marked ' + add.length + ' sales tax periods of ' + y + ' paid at the amounts collected.',
                  () => {
                    const ids = add.map(x => x.id),
                      e = dutyD();
                    e.stPaid = (e.stPaid || []).filter(x => !ids.includes(x.id));
                    A.save();
                    redo();
                  },
                );
              },
            },
            // fixp10 (p24): December not due yet is not in it: "Yes, January to November 2026 sales tax was paid"
            (() => {
              const last = l.reduce((a, p) => (p.to > a ? p.to : a), ''),
                first = l.reduce((a, p) => (!a || p.from < a ? p.from : a), ''),
                mon = d => new Date(d + 'T12:00:00').toLocaleString('en-US', { month: 'long' });
              return last && (last < y + 1 + '-01-01' || first > y + '-01-01')
                ? 'Yes, ' +
                    (mon(first) === mon(addDays(last, -1))
                      ? mon(first)
                      : mon(first) + ' to ' + mon(addDays(last, -1))) +
                    ' ' +
                    y +
                    ' sales tax was paid'
                : 'Yes, all of ' + y + ' sales tax was paid';
            })(),
          ),
          ' ',
        ];
      }),
    );
  }
  // opens "Sales tax by period" on Money and scrolls to it
  const openList = e => {
    const l = document.querySelector('main details.stlist');
    if (!l) return;
    e.preventDefault();
    l.open = true;
    l.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // fixw38 (a02): the folded periods' calendar months, from the opening month, plus the months gone by since with no
  // sales typed either (an April 2025 opening with nothing typed: Apr 2025 to Nov 2026 = 20, not 18)
  function leadMonths(lead) {
    const t = today(),
      next = k => isoOf(new Date(+k.slice(0, 4), +k.slice(5, 7), 1)).slice(0, 7),
      op = (openedDay() || '').slice(0, 7);
    let n = 0,
      k = lead[0].from.slice(0, 7);
    if (op > k) k = op;
    const end = lead[lead.length - 1].to.slice(0, 7);
    for (; k < end; k = next(k)) n++;
    for (; k < t.slice(0, 7); k = next(k)) {
      if (!(A.books && A.books.monthHadSales && A.books.monthHadSales(k) === false)) break;
      if (typed(k + '-01', next(k) + '-01', S().site).length) break;
      n++;
    }
    return n;
  }
  // No due day known for this state: the owner types the date on their permit letter once. Kept as Owner duties keeps it
  // (salesDay: the day of the month after the period), so every later period, and Today, has its date.
  function letterDay(p, redo) {
    const inp = h('input', {
        type: 'date',
        min: p.to,
        'aria-label': 'Due date for ' + p.name + ' on your permit letter',
      }),
      month = new Date(p.to + 'T12:00:00').toLocaleString('en-US', { month: 'long' }),
      save = () => {
        const d = inp.value;
        if (!/^\d{4}-\d\d-\d\d$/.test(d)) return toast('Pick the due date on your letter.');
        if (d.slice(0, 7) !== p.to.slice(0, 7))
          return toast(
            'This box takes a day in ' +
              month +
              ', the month after ' +
              p.name +
              '. Your letter says another month? Check how often you file, or ask your state.',
          );
        dutyA().salesDay = addDays(d, 1).slice(0, 7) === d.slice(0, 7) ? String(+d.slice(8)) : 'last';
        A.save();
        A.undoToast('Saved: ' + p.name + ' sales tax is due ' + A.fmtDate(d) + '.', () => {
          delete dutyA().salesDay;
          A.save();
          redo();
        });
        redo();
      };
    return h(
      'p',
      { class: 'small stletter' },
      'When is ' + p.name + ' due? Your sales tax permit letter says. Type the date: ',
      inp,
      ' ',
      h('button', { class: 'btn sm', type: 'button', onclick: save }, 'Save'),
      h('span', { class: 'muted', style: 'display:block' }, 'Later ones then use the same day of the month.'),
    );
  }
  // The compact list on Money, folded: period, collected, due, Paid or Not paid, and "I paid it" (day and amount).
  function stList(redo) {
    const ps = stPeriods(),
      t = today(),
      // w16 (a07): periods still asked about (filed before the app?) are not called overdue yet
      ask = stUnsure().map(p => p.from),
      un = ps.filter(p => p.due < t && !p.paid && p.tax.amt > 0 && !ask.includes(p.from)).length,
      // Dec 27 (a02): a period that is over with nothing typed is not "Nothing to pay": no sales are in for it
      noSales = p => {
        if (p.paid || p.tax.amt > 0 || p.tax.unknown || p.to > t || typed(p.from, p.to, S().site).length) return false;
        const ks = [];
        for (let d = p.from; d < p.to; d = isoOf(new Date(+d.slice(0, 4), +d.slice(5, 7), 1))) ks.push(d.slice(0, 7));
        return !!(A.books && A.books.monthHadSales) && ks.every(k => A.books.monthHadSales(k) === false);
      },
      gaps = ps.filter(p => p.due < t && noSales(p)).length,
      lateOf = () => ps.filter(p => p.due < t && !p.paid && p.tax.amt > 0 && !ask.includes(p.from));
    if (!ps.length || stNone()) return '';
    // "I paid Q3 2026" (or "Add details" on a saved one, old): paid day and amount, filed day and confirmation (optional)
    const payForm = (p, btn, old) => {
      // w18 (a02): an old period starts on its due day, not today
      const day = h('input', {
          type: 'date',
          'aria-label': 'Day you paid',
          max: t,
          value: old && old.d ? old.d : p.due < t ? p.due : t,
        }),
        amt = h('input', {
          type: 'number',
          step: '0.01',
          min: '0.01',
          inputmode: 'decimal',
          'aria-label': 'Amount paid ($)',
          value: old && old.amt != null ? String(old.amt) : p.tax.amt > 0 ? String(p.tax.amt) : '',
          style: 'width:6rem',
        }),
        // fixp12 (p28 #3): what an auditor asks for: the day the return was filed and the confirmation number
        filed = h('input', {
          type: 'date',
          'aria-label': 'Day you filed (optional)',
          max: t,
          value: (old && old.filed) || '',
        }),
        conf = h('input', {
          type: 'text',
          'aria-label': 'Confirmation number (optional)',
          placeholder: 'Confirmation # (optional)',
          value: (old && old.conf) || '',
          style: 'width:10rem',
        });
      const save = h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            const v = r2(+amt.value);
            if (!/^\d{4}-\d\d-\d\d$/.test(day.value)) return toast('Pick the day you paid.');
            if (!(v > 0)) return toast('Type the amount you paid.');
            const keep = owe => {
              const d = dutyD();
              if (old) d.stPaid = (d.stPaid || []).filter(x => x !== old);
              (d.stPaid = d.stPaid || []).push(
                Object.assign(
                  {
                    id: A.uid(),
                    from: p.from,
                    to: p.to,
                    d: day.value,
                    amt: v,
                    by: A.me ? A.me() : '',
                    at: new Date().toISOString(), // when it was marked, for Recent changes (anchor 3, a05)
                  },
                  /^\d{4}-\d\d-\d\d$/.test(filed.value) ? { filed: filed.value } : {},
                  conf.value.trim() ? { conf: conf.value.trim().slice(0, 40) } : {},
                  old && old.before ? { before: true } : {},
                  owe > 0 ? { owe } : owe === 0 ? { disc: true } : {},
                ),
              );
              A.save();
              toast(
                'Saved: ' +
                  money(v) +
                  ' sales tax for ' +
                  p.name +
                  (owe > 0 ? '. ' + money(owe) + ' still owed.' : '.'),
              );
              redo();
            };
            // fixw36 (a07): less than collected saved with no word. Ask once: a discount the state lets you
            // keep (Wisconsin's retailer's discount), or still owed (it stays in the set-aside)
            const less = p.tax.unknown ? 0 : r2(p.tax.amt - v);
            if (!(less >= 0.01)) return keep();
            save.replaceWith(
              h(
                'span',
                { class: 'stless', role: 'status' },
                money(less) + " less than collected: retailer's discount? ",
                h('button', { class: 'linkbtn small', type: 'button', onclick: () => keep(0) }, 'Yes'),
                ' · ',
                h(
                  'button',
                  { class: 'linkbtn small', type: 'button', onclick: () => keep(less) },
                  'No, I still owe it',
                ),
              ),
            );
          },
        },
        'Save',
      );
      const lab = (tx, el) => h('label', { class: 'small' }, tx + ' ', el);
      btn.replaceWith(
        h(
          'span',
          { class: 'row small stpayform' },
          lab('Paid on', day),
          ' ',
          lab('Amount', amt),
          ' ',
          lab('Filed on', filed),
          ' ',
          conf,
          ' ',
          save,
        ),
      );
      // Dec 27 (a07): it opened below the screen; bring it up and put the cursor in it
      day.scrollIntoView({ block: 'nearest' });
      day.focus();
    };
    const row = p => {
      const over = p.to <= t,
        cell = h('td', null);
      // anchor 17 (a06): a year the owner said is filed and settled: no amount, no Undo here (Undo on that year)
      if (p.paid && p.paid.prev)
        cell.append(
          h('span', { class: 'muted stprev' }, 'Before you owned it: ask the previous owner if this was filed'),
        );
      else if (p.paid && p.paid.settled)
        cell.append(h('span', { class: 'muted' }, 'Settled with ' + p.y + ' (you said so)'));
      else if (p.paid) {
        const own = !p.paid.with && !p.paid.prevFiled && !p.paid.parts;
        cell.append(
          // anchor 17 (a05): a bulk answer saved no amount and no day, and says so
          '✓ ' +
            (p.paid.with
              ? 'Paid with ' + p.paid.with
              : p.paid.prevFiled
                ? 'Filed by the last person (you said so)'
                : p.paid.amt == null
                  ? 'Marked paid (amount not entered)'
                  : 'Paid ' +
                    money(p.paid.amt) +
                    (p.paid.col ? ' (the amount collected)' : '') +
                    // anchor 16 (a07): "before the app" only for a period over before the store's first day in the app
                    (p.paid.d
                      ? ' on ' + A.fmtDate(p.paid.d).replace(/, \d{4}$/, '')
                      : p.to <= appFirst()
                        ? ' (before the app)'
                        : ' (day not given)')) +
            // fixp12 (p28 #3): filed day and confirmation, when given
            (p.paid.filed ? ' · filed ' + A.fmtDate(p.paid.filed).replace(/, \d{4}$/, '') : '') +
            (p.paid.conf ? ' · confirmation ' + p.paid.conf : '') +
            // fixw36 (a07): paid less and still owed: in the set-aside (taxOwed) until it is paid
            (p.paid.owe > 0 ? ' · ' + money(p.paid.owe) + ' still owed' : '') +
            ' ',
          h(
            'button',
            {
              class: 'linkbtn small',
              type: 'button',
              onclick: () => {
                const d = S().duties[S().site],
                  gone = p.paid.parts || [p.paid];
                d.stPaid = d.stPaid.filter(x => !gone.includes(x));
                A.save();
                toast('Payment removed.');
                redo();
              },
            },
            'Undo',
          ),
          // fixp12 (p28 #3): one saved payment of its own: add or change the day, amount, filed day and confirmation
          own ? ' · ' : '',
          own
            ? h(
                'button',
                { class: 'linkbtn small stdetails', type: 'button', onclick: e => payForm(p, e.target, p.paid) },
                p.paid.d && p.paid.filed ? 'Change' : 'Add details',
              )
            : '',
        );
      } else if (!over) cell.append(h('span', { class: 'muted' }, 'Not due yet'));
      else if (noSales(p))
        cell.append(
          h(
            p.due < t ? 'b' : 'span',
            { class: 'stnosales ' + (p.due < t ? 'warnc' : 'muted') },
            'No sales typed for this period ',
          ),
          h(
            'a',
            {
              href: '#/books',
              onclick: e => {
                S().booksYear = +p.from.slice(0, 4);
                delete S().booksYearAt;
                A.save(true);
                return A.books.toMonths(e);
              },
            },
            'Add them',
          ),
          ' · ',
          h(
            'button',
            { class: 'linkbtn small', type: 'button', onclick: () => closedPeriod(p, redo) },
            'We were closed',
          ),
        );
      // w15 (a02): nothing collected, nothing to mark paid
      else if (!(p.tax.amt > 0) && !p.tax.unknown) cell.append(h('span', { class: 'muted' }, 'Nothing to pay'));
      else {
        if (ask.includes(p.from)) cell.append(h('span', { class: 'muted' }, 'Not answered '));
        else if (p.tax.amt > 0) cell.append(h('b', { class: p.due < t ? 'warnc' : '' }, 'Not paid '));
        // w19 (a07): which period ("I paid Q3 2026"); Dec 27 (a07): on the button too, not only for screen readers
        const btn = h(
          'button',
          { class: 'linkbtn small stpaybtn', type: 'button', 'data-from': p.from },
          'I paid ' + p.name,
        );
        btn.onclick = () => payForm(p, btn);
        cell.append(btn);
      }
      return h(
        'tr',
        { class: p.paid ? 'muted stpaidrow' : null },
        h('td', null, p.name),
        h('td', null, p.tax.unknown ? '?' : money(p.tax.amt) + (over ? '' : ' so far')),
        // w15 (a02): the due date with its year, and "overdue" once it has gone by unpaid
        h(
          'td',
          null,
          // fixw40 (r01): no day for this state: the permit letter has it, never a made-up date
          stDay()
            ? [
                A.fmtDate(p.due) + (stFreq() || ownDay() ? '' : ' (guess)'),
                // the state's usual day, not one the owner typed
                stFreq() && !ownDay()
                  ? h('span', { class: 'small muted usualdue' }, ' usual date, check your letter')
                  : '',
              ]
            : h('span', { class: 'muted' }, 'See your permit letter'),
          // anchor 19 (a01): the weekend reason shows with a guessed schedule too (Ohio's 23rd on a Saturday)
          stDay() && !p.paid && p.due >= t ? h('span', { class: 'muted stmoved' }, movedSay(p)) : '',
          // anchor 17 (a05, a07): no "overdue" before the filing schedule is picked; once picked, plainly "late"
          !p.paid && p.tax.amt > 0 && p.due < t && !ask.includes(p.from)
            ? lateMo(p) >= 1
              ? // w32 (a02): answered Not paid and a month or more gone: plainly late, and what to do
                h(
                  'b',
                  { class: 'warnc stlateword' },
                  ' ' +
                    lateMo(p) +
                    (lateMo(p) === 1 ? ' month' : ' months') +
                    ' late: file and pay now; penalties grow',
                )
              : stFreq() && stDay()
                ? h('b', { class: 'warnc stlateword' }, ' late')
                : h('span', { class: 'muted stlateword' }, ' past the usual due date?')
            : '',
        ),
        cell,
      );
    };
    // anchor 17: periods not answered are asked at the top of Money. w33 (a07): its "I paid Q3 2026" buttons were then
    // hidden in a closed row, so the list opens while any period's due date has passed with nothing recorded.
    const open = un || gaps || ps.some(p => p.due < t && !p.paid && p.tax.amt > 0),
      // Dec 27 anchor 16 (a07): the latest period over and not paid is the first thing on Money (its own card at the
      // top, with "I paid Q3 2026": amount and day). Elsewhere a folded list still shows it above the fold.
      topP = ps.filter(p => p.to <= t && !p.paid && p.tax.amt > 0 && !ask.includes(p.from)).pop(),
      slot = document.querySelector('main .sttop'),
      next = slot || open ? null : topP,
      head = h(
        'thead',
        null,
        h(
          'tr',
          null,
          ['Period', 'Collected', 'Due', 'Paid?'].map(x => h('th', null, x)),
        ),
      );
    if (slot) {
      const more = lateOf().filter(p => p !== topP).length;
      slot.replaceChildren(
        ...(topP
          ? [
              h('b', null, 'Sales tax to pay'),
              h('table', { class: 'tbl small stnext' }, head.cloneNode(true), h('tbody', null, row(topP))),
              // fixp4 (p09): the month's total was a cent off sales x rate: each typed day's tax is rounded first
              h(
                'p',
                { class: 'small muted stround' },
                'Collected adds up each day (tax rounded each day), so it can be a cent off sales × rate.',
              ),
              more
                ? h(
                    'p',
                    { class: 'small muted' },
                    '+ ' + more + (more === 1 ? ' earlier period' : ' earlier periods') + ' not marked paid: ',
                    h('a', { href: '#/money', onclick: e => openList(e) }, 'Sales tax by period ›'),
                  )
                : '',
              stDay() ? '' : letterDay(topP, redo),
            ]
          : []),
      );
      slot.hidden = !topP;
      holdDone(slot, 'sttop');
    }
    if (stPayWant) {
      const want = stPayWant;
      stPayWant = null;
      setTimeout(() => {
        const b = document.querySelector('main button.stpaybtn[data-from="' + want + '"]'),
          d = b && b.closest('details');
        if (!b) return;
        if (d) d.open = true;
        b.click();
      }, 300);
    }
    // fixp1 (p04): periods before a new owner took over fold on their own
    const prevL = ps.filter(p => p !== next && p.paid && p.paid.prev),
      rest = ps.filter(p => p !== next && !prevL.includes(p)),
      paidN = rest.filter(p => p.paid).length,
      fold = paidN > 4;
    // w37 (a02): the first periods, before any sales were typed, fold under one line ("10 months with no sales typed ›")
    const lead = [];
    for (const p of rest) {
      if (p.paid || !noSales(p)) break;
      lead.push(p);
    }
    const leadFold = lead.length >= 3,
      leadMo = leadFold ? leadMonths(lead) : 0;
    return h(
      'div',
      null,
      next ? h('table', { class: 'tbl small stnext' }, head.cloneNode(true), h('tbody', null, row(next))) : '',
      h(
        'details',
        { class: 'stlist', open: open ? '' : null },
        h(
          'summary',
          { class: 'small' },
          'Sales tax by period' +
            (un || gaps
              ? ': ' + [un && un + ' not paid', gaps && gaps + ' with no sales typed'].filter(Boolean).join(', ')
              : ''),
        ),
        openedDay() ? '' : openAsk(),
        allOnTime(lateOf(), redo),
        stYrYes(redo),
        leadFold
          ? h(
              'details',
              { class: 'stleadfold' },
              h('summary', { class: 'small' }, leadMo + ' months with no sales typed ›'),
              h('table', { class: 'tbl small' }, head.cloneNode(true), h('tbody', null, lead.map(row))),
            )
          : '',
        h(
          'table',
          { class: 'tbl small' },
          head,
          h('tbody', null, rest.filter(p => (!fold || !p.paid) && !(leadFold && lead.includes(p))).map(row)),
        ),
        prevL.length
          ? h(
              'details',
              { class: 'stprevfold' },
              h('summary', { class: 'small' }, 'Before you owned it (' + prevL.length + ')'),
              h('table', { class: 'tbl small' }, head.cloneNode(true), h('tbody', null, prevL.map(row))),
            )
          : '',
        // fixw35 (a02): paid periods stay in the list; past 4 of them they fold under "Paid (N)"
        fold
          ? h(
              'details',
              { class: 'stpaidfold' },
              h('summary', { class: 'small' }, 'Paid (' + paidN + ')'),
              h(
                'table',
                { class: 'tbl small' },
                head.cloneNode(true),
                h('tbody', null, rest.filter(p => p.paid).map(row)),
              ),
            )
          : '',
      ),
    );
  }
  // fixw35 (a02): "We were closed" on a period with no sales typed: $0 typed for its months on Tax year (Undo)
  async function closedPeriod(p, redo) {
    const site = S().site,
      ks = [];
    for (let d = p.from; d < p.to; d = isoOf(new Date(+d.slice(0, 4), +d.slice(5, 7), 1))) ks.push(d.slice(0, 7));
    const put = async v => {
      for (const y of [...new Set(ks.map(k => +k.slice(0, 4)))]) {
        const Y = await A.books.DB.year(y),
          by = (Y.salesTypedBy = Y.salesTypedBy || {}),
          m = (by[site] = by[site] || {});
        ks.filter(k => +k.slice(0, 4) === y).forEach(k =>
          v == null ? m[k] === 0 && delete m[k] : m[k] == null && (m[k] = 0),
        );
        await A.books.DB.saveYear(y, Y);
        await A.books.compute(y, 'all').catch(() => null);
      }
      redo();
    };
    await put(0);
    A.undoToast('Saved: closed, no sales in ' + p.name + '.', () => put(null));
  }
  // Wave 9 (zv323 #3; council r126 A): no due day yet. Name who sets it (a link to the state's own site when known,
  // no guessed rule) and open Owner duties' Your answers, where the day is picked.
  function dueHelp(ts) {
    const x = A.stateTaxHelp ? A.stateTaxHelp(ts.wi ? 'WI' : ts.code) : {};
    return h(
      'span',
      null,
      // Dec 27 (a01): no checked due day for this state: no date, just where to look
      ' Due day: check ',
      x.site
        ? h('a', { href: x.site, target: '_blank', rel: 'noopener' }, (x.label || 'your state') + "'s site")
        : "your state's site",
      ', then ',
      h('a', { href: '#/duties/answers' }, 'pick the day on Owner duties'),
      '.',
    );
  }
  // Wave 10 (council r127 A): a due day the owner didn't pick comes from the state's own site: say which, and when checked.
  // Dec 27 anchor 16 (a01): "Jan 25" read as wrong for Ohio's 23rd: say when a weekend moved the day
  const movedBit = p =>
    p.raw && p.raw !== p.due
      ? A.fmtDate(p.raw).replace(/, \d{4}$/, '') +
        ' is a ' +
        ([0, 6].includes(new Date(p.raw + 'T12:00:00').getDay())
          ? new Date(p.raw + 'T12:00:00').toLocaleString('en-US', { weekday: 'long' })
          : 'holiday')
      : '';
  const movedSay = p => (movedBit(p) ? ' (' + movedBit(p) + ')' : '');
  function dueSource(ts) {
    const own = (((S().duties || {})[S().site] || {}).a || {}).salesDay,
      x = A.stateTaxHelp ? A.stateTaxHelp(ts.code) : {};
    // anchor 16 (a01): never "Due day from , checked": no source link, no line
    if (own || !x.dueUrl || !x.label) return null;
    return h(
      'span',
      { class: 'small muted' },
      ' Due day from ',
      h('a', { href: x.dueUrl, target: '_blank', rel: 'noopener' }, x.label + "'s tax site"),
      x.dueChecked ? ', checked ' + x.dueChecked + '. ' : '. ',
      h('a', { href: '#/duties/answers' }, 'Change the day'),
      '.',
    );
  }
  // The rate question, where a sales tax figure can't be worked out (wave 8, council r125 B).
  // Wave 10 (zv331 #1): also on Money with a rate saved (cur), to change it; the state rate is the hint.
  function rateAsk(cur) {
    const ts = A.taxState ? A.taxState() : {},
      base = A.stateTaxHelp ? A.stateTaxHelp(ts.code).base : null;
    const inp = h('input', {
      type: 'number',
      step: '0.01',
      min: '0',
      max: '20',
      inputmode: 'decimal',
      'aria-label': 'Your sales tax rate (%)',
      placeholder: base ? String(base) + '+' : '6.25',
      value: cur != null ? String(cur) : '',
      style: 'width:6rem',
    });
    return [
      h(
        'span',
        { class: 'raterow' },
        h('label', null, 'Your rate, state and local together (%) ', inp),
        ' ',
        h('button', { class: 'btn sm', type: 'button', onclick: () => saveRate(S().site, inp.value) }, 'Save rate'),
      ),
      // wave 9: the state base rate to start from, saved only on a tap
      (cur == null && A.taxSuggest && A.taxSuggest(n => saveRate(S().site, String(n)))) || null,
      // Dec 27 (a01): a state's license step (Ohio: vendor's license), from the state table in facts.js
      A.stateTaxHelp && A.stateTaxHelp(ts.code).license
        ? h('p', { class: 'small stlicense' }, A.stateTaxHelp(ts.code).license)
        : null,
    ];
  }
  // Wave 8 (zv319 #1): "Add stock bought" opens Expenses with Inventory purchases picked, the one home for stock
  // bought (Money, the Weekly summary and Tax year all count it from there).
  function toStockExp() {
    try {
      sessionStorage.setItem('ss-exp-prefill', JSON.stringify({ cat: 'Inventory purchases', from: 'stock' }));
    } catch (e) {}
  }
  // w14 (a02, a05, a06): the one set-aside sum, for Money, the Tax year card and the lender package. Sales tax not
  // paid (every open period, past due ones too) + income tax for the year - estimated payments recorded = left.
  // w30 (a06): the last sum's not answered part, for Today's line (Needs you can't wait for the sum)
  let owedMemo = null,
    owedRun = null;
  async function taxOwed() {
    const d = await A.books.taxDue();
    // months typed on Tax year this year carry sales tax too (books.js keeps it once a year is added up)
    const ty = +today().slice(0, 4);
    if (ty !== d.y) await A.books.compute(ty, 'all').catch(() => null);
    // w13 (a02): earlier years' typed months too, back to the year the store opened (at most 3)
    for (let y = Math.max(+openedDay().slice(0, 4) || ty, ty - 3); y < ty; y++)
      if (y !== d.y) await A.books.compute(y, 'all').catch(() => null);
    // Dec 27 anchor 14 (a02): last year's income tax still owed is in the sum: the same figure as the past-due line,
    // Tax year and the lender (books.js missedPast). Not answered yet ("none"): only in the "if not" figure.
    const p = A.books.missedPast ? await A.books.missedPast(ty - 1).catch(() => null) : null,
      back = p && p.y !== d.y && p.owed > 0 ? p : null,
      backAmt = back && !back.none ? r2(back.owed) : 0,
      backAsk = back && back.none ? r2(back.owed) : 0;
    const unsure = stUnsure(),
      late = stUnpaid().filter(p => !unsure.some(u => u.from === p.from)),
      // fixw36 (a07): plus periods paid short that the owner said are still owed
      lateAmt = r2(
        late.reduce((a, p) => a + p.tax.amt, 0) + stPeriods().reduce((a, p) => a + ((p.paid && +p.paid.owe) || 0), 0),
      ),
      unsureAmt = r2(unsure.reduce((a, p) => a + p.tax.amt, 0)),
      st = salesTaxHeld(),
      inc = r2(Math.max(0, d.set || 0)),
      // w35 (a06): a payment marked paid with no amount counts in full (d.paidFull), so new sales never make it short
      paid = r2(Math.min(inc, Math.max(0, d.paidFull != null ? d.paidFull : d.paid || 0))),
      sales = r2(st.total + lateAmt);
    // Dec 27 anchor 17 (a02, a05, a06): while some periods are not answered, the set-aside is what is surely owed
    // (lo: this year's income tax as if the payments not answered were made) and the rest is its own line, by year
    const nowNR = (d.notRec || []).filter(x => x.date < today()),
      paidUse = nowNR.length ? Math.min(inc, Math.max(0, d.paidIf != null ? d.paidIf : d.paid || 0)) : paid,
      unYrs = {};
    const un = (y, k, n, a) => {
      const u = (unYrs[y] = unYrs[y] || { y: +y, st: 0, est: 0, amt: 0 });
      u[k] += n;
      u.amt = r2(u.amt + a);
    };
    unsure.forEach(p => un(p.y, 'st', 1, p.tax.amt));
    if (nowNR.length) un(d.y, 'est', nowNR.length, r2(Math.max(0, paidUse - paid)));
    if (backAsk) un(back.y, 'est', (back.missed || []).length, backAsk);
    const unList = Object.values(unYrs)
      .filter(u => u.st || u.est)
      .sort((a, b) => a.y - b.y);
    owedMemo = { site: S().site, unList, unAmt: r2(unList.reduce((a, u) => a + u.amt, 0)) };
    return {
      d,
      st,
      late,
      lateAmt,
      unsure,
      unsureAmt,
      sales,
      inc,
      paid,
      known: !d.noSales && !d.unsure,
      back,
      backAmt,
      left: r2(sales + inc - paidUse + backAmt),
      // Dec 27 (a06): while "before the app?" is not answered the sum is a range: every earlier payment made (lo) to
      // none of them (hi). Money's headline says so instead of one figure that disagrees with Today.
      // Dec 27 anchor 13 (a06): the same math as after answering (paidIf: taxPaid with each one recorded at its share),
      // so "if paid" never differs from the result by a few dollars
      lo: r2(
        Math.max(0, sales + inc - Math.min(inc, Math.max(0, d.paidIf != null ? d.paidIf : d.paid || 0))) + backAmt,
      ),
      hi: r2(sales + inc - paid + unsureAmt + backAmt + backAsk),
      // how many parts of the before-the-app card are open (sales tax, estimated tax)
      asks: (unsure.length ? 1 : 0) + ((d.notRec || []).length || backAsk ? 1 : 0),
      // anchor 17: what is surely owed while questions are open (the headline figure), and the years not answered
      incLeft: r2(Math.max(0, inc - paidUse)),
      unList,
      unAmt: r2(unList.reduce((a, u) => a + u.amt, 0)),
    };
  }
  // w24 (a01): "$781 left · after bills due: $141" left out the tax set-aside. Same numbers: bills owed + tax (owner
  // only). The tax adds up later (setAsideInto), so the headline takes it then, and keeps it on a redraw.
  // Dec 27 anchor 15 (a03, a04, a05): it took a whole quarter's sales tax and the year's income tax off this month
  // ("I only cleared $793"). Left has no sales tax in it (sales are without the tax), so only this month's income tax
  // comes off (Left x the rate). What is still to send for every open period is its own line under it.
  let lastHead = null,
    lastTax = null;
  // Dec 27 anchor 18 (a04): named for what it is (capped at the year, it was the year's figure, not "this month's share")
  // w31 (a05): "on December's profit", so it is not read as the year's figure in the Taxes block ($1,873 next payment)
  // w32 (a05): capped at what the year still needs, it is not "on December's profit": it says so
  // the words after the amount: Left x rate is "income tax on December's profit"; capped, "(the rest of 2026's …)"
  const incWords = (tax, left, rate, mo, y) =>
    tax < r2(left * rate) - 0.005 ? '(the rest of ' + y + "'s income tax)" : 'income tax on ' + mo + "'s profit";
  // Dec 27 anchor 16 (a03, a05): one rule for every "income tax to set aside" on a stretch's Left (Money's headline,
  // the Weekly summary): Left x the Tax year rate, never more than the year still needs (incCap: the tax box's own
  // figure, less what is paid), and nothing when the year has no income tax so far (no profit yet, or not known).
  const incCap = o =>
    !o || !o.d
      ? null
      : o.known
        ? Math.max(0, r2(o.inc - o.paid))
        : o.d.rough != null && !o.d.noSales
          ? Math.max(0, r2(o.inc - o.paid))
          : 0;
  const monthInc = (left, rate, cap) =>
    !(rate > 0) || !(left > 0) || (cap != null && !(cap > 0))
      ? 0
      : cap != null
        ? Math.min(r2(left * rate), r2(cap))
        : r2(left * rate);
  const incCapNow = () =>
    taxOwed()
      .then(incCap)
      .catch(() => null);
  // fixp1 (p03): the profit the income tax is on. fixp12 (p28): Left never has owner draws in it now
  const taxBase = x => r2(x.left);
  // {tax, v: left after bills and that tax}, or null: Money's headline and Today's Money tile use this one sum
  function headTax(x) {
    const t = lastTax && lastTax.site === S().site ? lastTax : null;
    if (!x || !isOwner() || !t || !(t.rate > 0)) return null;
    // fixw39 (a05): one rule, this month's share (Left x rate, never more than the year's whole tax). w34 took the
    // next payment when larger, so answering April moved December's figure. Past answers change only what is still
    // to send (the Jan 15 payment is its own line under the figure).
    const tax = monthInc(taxBase(x), t.rate, t.yrCap);
    return tax ? { tax, share: tax, next: null, v: x.left - (x.owe || 0) - tax } : null;
  }
  // "Still to send: $3,522 sales tax by Feb 1 · $7,846 2026 income tax (next payment $1,961 by Jan 15)": each tax with
  // its own due day (anchor 16, a06), not taken off this month
  function sendLine(t) {
    if (!t || !isOwner()) return null;
    // fixw35: the figures in parts are under the top line's one "How we got this ›" (howBox)
    // anchor 17 (a02, a05): not answered yet is its own line, never folded and never in "Still to send"
    const un = t.un ? unLine(t.un, true) : '';
    if (!(t.v >= 1) || !t.parts.length) return un ? h('p', { class: 'small headsend' }, un) : null;
    return h(
      'p',
      { class: 'small headsend' },
      h('b', null, 'Still to send: ' + t.parts.join(' · ') + '.'),
      tonight(t),
      shelfLow(t),
      freqGuess(),
      un,
      ' Sales tax is not in Left. ' +
        // a store open before this month has put most of it aside already; a new one keeps it apart from Left
        (t.earlier ? 'Most of it should already be set aside from earlier months.' : 'Keep it apart from Left.'),
    );
  }
  // fixw36 (a05): with no Dec 31 stock count on Tax year, stock bought counts in full, so the income tax is likely low.
  // Said next to it from October (as on the set-aside list); in late December it asks for the count.
  // fixw37 (a05): "likely low until then" read as good news. It says the ESTIMATE is too low, and the income tax
  // figures next to it say "(may be low)" while it stands (shelfWarn).
  const shelfWarn = o => {
    const d = o && o.known && o.d,
      n = today().slice(5);
    return !!(d && d.noShelf && (d.allStock || n >= '10' || +d.y < +today().slice(0, 4)) && A.books.toShelf);
  };
  const incTag = o => (shelfWarn(o) ? ' (may be low)' : '') + (o && o.d && o.d.assumedN > 0 ? ' (assumed)' : '');
  function shelfLow(t) {
    const d = t.o && t.o.known && t.o.d,
      n = today().slice(5);
    if (!shelfWarn(t.o)) return '';
    return h(
      'span',
      { class: 'shelflow' },
      ' ',
      h(
        'a',
        { href: '#/books', onclick: A.books.toShelf },
        n >= '12-20' || +d.y < +today().slice(0, 4)
          ? 'Our income tax estimate is probably too LOW until you count your stock on Dec 31 (what it cost you) ›'
          : 'Our income tax estimate is probably too LOW until your Dec 31 stock count ›',
      ),
    );
  }
  // w34 (a05, a06): one sentence, the one income tax number to put aside now (the headline's)
  function tonight(t) {
    const a = monthBack === false ? headTax(lastHead) : null;
    // the same figure as the payment named just before: nothing to add
    if (!a || a.next || (t.next && Math.abs(a.tax - t.next.amt) <= 5)) return '';
    return h(
      'span',
      { class: 'inctonight' },
      // fixw37 (a06): it is the month's share, not one night's: "for December so far"
      ' Put aside ' +
        whole(a.tax) +
        ' for income tax for ' +
        new Date(today() + 'T12:00:00').toLocaleString('en-US', { month: 'long' }) +
        ' so far' +
        incTag(t.o) +
        (t.next && a.tax > t.next.amt
          ? ' (' + whole(t.next.amt) + ' of it goes out ' + A.fmtDate(t.next.date).replace(/, \d{4}$/, '') + ')'
          : '') +
        '.',
    );
  }
  // w30 (a05, a06): a store with a year of sales was still asked how often it files. The guess is said as a guess,
  // one tap to confirm. w33 (a04): monthly where the state's line is read and the store's pace is over it (freqGuessOf).
  // w33 (a04): why the guess, in one sentence ("We guessed monthly: at your pace, about $3,250 sales tax a quarter;
  // Texas has you file monthly from $1,500 a quarter.")
  function guessWhy() {
    const g = freqGuessOf();
    if (g.f === 'month' && !g.lim)
      return 'We guessed monthly: ' + A.taxState().label + ' says most stores file every month.';
    return g.f === 'month'
      ? 'We guessed monthly: at your pace, about ' +
          whole(g.q) +
          ' sales tax a quarter; ' +
          g.lim.name +
          ' has you file monthly from ' +
          whole(g.lim.q) +
          ' a quarter.'
      : g.f === 'half'
        ? 'We guessed twice a year: ' + g.lim.name + ' allows it under ' + whole(g.lim.q / 3) + ' sales tax a month.'
        : g.f === 'year'
          ? 'We guessed once a year: ' +
            g.lim.name +
            ' wants it monthly from ' +
            whole(g.lim.q * 4) +
            ' of sales tax a year.'
          : 'We guessed quarterly.';
  }
  function monthlyHint() {
    const g = freqGuessOf();
    return g.f === 'month' && g.lim
      ? h(
          'p',
          { class: 'small stfreqwarn' },
          'At your sales, ' + g.lim.name + ' usually wants monthly. Check your permit letter.',
        )
      : '';
  }
  function freqGuess() {
    if (stFreq() || stNone()) return '';
    const g = freqGuessOf().f;
    const set = k => () =>
      freqSet(k, () => {
        // fixw38 (a05): the question and "(guess)" went only after a reload (the set-aside kept by saRedo could be an
        // old copy). The question goes at once, and the screen is drawn again.
        document.querySelectorAll('main .stfreqguess').forEach(x => x.remove());
        A.route();
      });
    return h(
      'span',
      { class: 'stfreqguess' },
      // w35 (a05, a06): a question the lone Yes answers ("Monthly (our guess)? Yes · Change." read as a riddle)
      ' Do you file sales tax ' +
        (g === 'month' ? 'every month' : g === 'half' ? 'twice a year' : 'every quarter') +
        '? ',
      h('button', { class: 'linkbtn small', type: 'button', onclick: set(g) }, 'Yes'),
      ' · ',
      h(
        'a',
        {
          href: '#/money/setaside',
          onclick: e => {
            const el = document.querySelector('main .stfreqask');
            if (!el) return;
            e.preventDefault();
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const ch = el.querySelector('.stfreqchange');
            if (ch && !ch.hidden) ch.click();
          },
        },
        'No, change',
      ),
    );
  }
  // "December so far" -> "December's"; "Q4 2026 so far" -> "Q4 2026"
  const soName = n => {
    const b = String(n || '').replace(/ so far$/, '');
    return /^[A-Z][a-z]+$/.test(b) ? b + "'s" : b;
  };
  // w33 (a04, a05): the "Still to send" parts, each with its kind (st: sales tax, inc: income tax), so Ask the app
  // says the same figures and dates as Money
  function sendParts(o) {
    const sd = x => A.fmtDate(x).replace(/, \d{4}$/, ''),
      st = o && o.st,
      ok = o && o.known && !st.unknown && !o.d.noSales,
      incLeft = ok ? (o.incLeft != null ? o.incLeft : r2(o.inc - o.paid)) : 0,
      when = (x, i, two) =>
        x.so && two
          ? ' (due ' + (st.dayKnown ? sd(x.due) : 'later') + (st.daySure ? ')' : ', guess)')
          : !st.daySure
            ? st.dayKnown
              ? ' by ' + sd(x.due) + ' (guess)' + (!i && movedBit(st) ? ', since ' + movedBit(st) : '')
              : ' (due date once you pick how often you file)'
            : st.dayKnown
              ? ' by ' + sd(x.due)
              : '',
      // w34 (a05, a06): sales tax, one part per due day, each named for its period ("$1,062 sales tax by Dec 31
      // for November · $1,503 building for Feb 1 (December so far)")
      stPs = ok && st.total >= 1 ? stSplit(st, true).filter(x => x.amt >= 1) : [],
      parts = !ok
        ? []
        : [
            o.lateAmt >= 1 && {
              k: 'st',
              t:
                whole(o.lateAmt) +
                ((stFreq() && stDay()) || o.late.every(p => lateMo(p) >= 1)
                  ? ' sales tax late'
                  : ' sales tax past the usual due date?'),
            },
            // w35 (a05, a06): "$1,503 building for Feb 1" read as a building bill: "December's sales tax so far: $1,503
            // (due Feb 1)"
            ...stPs.map((x, i, all) => ({
              k: 'st',
              t:
                x.so && all.length > 1
                  ? soName(x.name) + ' sales tax so far: ' + whole(x.amt) + when(x, i, true)
                  : whole(x.amt) +
                    (i ? '' : ' sales tax') +
                    when(x, i, all.length > 1) +
                    (all.length < 2 || x.so ? '' : ' for ' + x.name),
            })),
            // w32 (a05, a06): the figure by a date is always the next payment (taxDue, as on Today and Tax year)
            // fixw37 (a05): tagged "(may be low)" while the Dec 31 stock count is missing, "(assumed)" when it rests
            // on a payment marked paid with no amount
            incLeft >= 1 && {
              k: 'inc',
              t:
                (!(o.d.amount > 0 && o.d.date)
                  ? whole(incLeft) + ' ' + o.d.y + ' income tax'
                  : Math.abs(o.d.amount - incLeft) <= 1 || o.d.amount > incLeft
                    ? whole(o.d.amount) + ' ' + o.d.y + ' income tax by ' + sd(o.d.date)
                    : whole(incLeft) +
                      ' ' +
                      o.d.y +
                      ' income tax (' +
                      sd(o.d.date) +
                      ' payment: ' +
                      whole(o.d.amount) +
                      ')') + incTag(o),
            },
            o.backAmt >= 1 && { k: 'inc', t: whole(o.backAmt) + ' ' + o.back.y + ' income tax still owed' },
          ].filter(Boolean);
    return parts;
  }
  function afterSet(o) {
    const parts = sendParts(o).map(x => x.t),
      ok = o && o.known && !o.st.unknown && !o.d.noSales;
    lastTax = {
      site: S().site,
      rate: o && o.d && o.d.rate > 0 ? +o.d.rate : 0,
      cap: incCap(o),
      // fixw39 (a05): the year's whole income tax, whatever is marked paid (the headline's cap: answers never move it)
      yrCap: !o || !o.d ? null : o.d.noSales ? 0 : r2(o.inc),
      v: ok ? o.left : null,
      asks: (o && o.asks) || 0,
      un: o && o.unList && o.unList.length && o.unAmt >= 1 ? { unList: o.unList, unAmt: o.unAmt } : null,
      y: o && o.d ? o.d.y : '',
      // ns4 (grace): and only with sales from an earlier month here ("set aside from earlier months" with none)
      earlier:
        !(A.books.openedFor(+today().slice(0, 4)) >= today().slice(0, 8) + '01') &&
        // the whole year's months: Shopify, typed by the day or typed as a month (null: not added up yet)
        (A.books.monthHadSales(addDays(today().slice(0, 8) + '01', -1).slice(0, 7)) !== false ||
          typed('2000-01-01', today().slice(0, 8) + '01', S().site).length > 0),
      // w34 (a05, a06): the next estimated payment when it is due within a month (the headline takes the larger)
      next:
        ok && o.d.amount > 0 && o.d.date && o.d.date >= today() && o.d.date <= addDays(today(), 31)
          ? { amt: r2(o.d.amount), date: o.d.date }
          : null,
      parts,
      o,
    };
    lastTax.share = !!(lastHead && monthInc(taxBase(lastHead), lastTax.rate, lastTax.yrCap));
    // fixp11 (p24): a past month's "working it out…" line, now with the figure
    const ob = monthBack && lastBack && document.querySelector('main .head .monthbasis'),
      nb = ob && basisLine(lastBack.m, true, lastBack.name);
    if (ob && nb) ob.replaceWith(nb);
    const hd = document.querySelector('main .head .headline'),
      lab = hd && hd.querySelector('.biglabel');
    if (!lab || !lastHead || monthBack !== false || !/ so far this month/.test(lab.textContent)) return;
    // fixw35: the top figure and its words again, now with the income tax in them
    const top = headTop(lastHead, false, ''),
      big = hd.querySelector('.bignum');
    if (big) (big.classList.remove('adding'), (big.textContent = top.n));
    lab.textContent = top.label;
    const hw = hd.querySelector('details.headhow');
    if (hw && lastHead.m) {
      const nb = howBox(lastHead.m, false, '');
      nb.open = hw.open;
      hw.replaceWith(nb);
    }
    sendAgain();
  }
  function sendAgain() {
    const hd = document.querySelector('main .head .headline'),
      lab = hd && hd.querySelector('.biglabel');
    if (
      !lab ||
      monthBack !== false ||
      !lastTax ||
      lastTax.site !== S().site ||
      !/ so far this month/.test(lab.textContent)
    )
      return;
    hd.querySelectorAll('.headsend').forEach(x => x.remove());
    const l = sendLine(lastTax);
    if (l) lab.after(l);
  }
  // The sum in parts, each part a link to its box (on Money; elsewhere all go to Money).
  function owedParts(o, here) {
    // fixw38 (a05): every part is named in plain words ("$2,565.44 sales tax not paid"): as links, the words were
    // dropped by readers that skip links, and the sum read "$2,565.44 + $1,873.02 + …". The boxes are just below.
    const part = (v, t) => money(v) + ' ' + t;
    // Dec 27 anchor 17 (a02, a05, a06): while some years are not answered, the sum is what is surely owed (sales tax
    // still to come, and this year's income tax less the shares of the payments not answered), and the rest is its own
    // line: "Tell us which past taxes you paid (4 sales tax quarters, 4 estimates) ›"
    const un = o.unList && o.unList.length && o.unAmt >= 1,
      pt = payTaxNow();
    return h(
      'p',
      { class: 'small saparts' },
      part(o.sales, 'sales tax not paid'),
      ' + ',
      un && o.incLeft < o.inc - o.paid
        ? part(o.incLeft, o.d.y + ' income tax not in those')
        : [part(o.inc, 'income tax for ' + o.d.y), o.paid > 0 ? [' − ', part(o.paid, 'estimated tax paid')] : ''],
      o.backAmt > 0 ? [' + ', part(o.backAmt, o.back.y + ' income tax still owed')] : '',
      // fixw37 (a03): the employer payroll taxes on pay so far are in the sum too
      pt.amt >= 1 ? ' + ' + money(pt.amt) + ' payroll taxes' : '',
      ' = ' +
        money(r2(o.left + pt.amt)) +
        ' still to set aside' +
        (un ? ', if the periods not answered were paid.' : '.'),
      un ? unLine(o, here) : '',
    );
  }
  // w30 (a06): one sentence for Money and Today. w31 (a05, a06, a07): "Not answered: up to $32,377" read like a bill.
  // It asks now, with no dollar figure; the "up to" amount is only in the past-taxes card, in small text (unUpto).
  function unText(o) {
    const n = k => o.unList.reduce((a, u) => a + u[k], 0),
      f = stFreqUse(),
      unit =
        (f === 'month' ? 'month' : f === 'year' ? 'year' : f === 'half' ? 'half-year' : 'quarter') +
        (n('st') === 1 ? '' : 's');
    return (
      'Tell us which past taxes you paid (' +
      [n('st') && n('st') + ' sales tax ' + unit, n('est') && n('est') + (n('est') === 1 ? ' estimate' : ' estimates')]
        .filter(Boolean)
        .join(', ') +
      ')'
    );
  }
  function unLine(o, here) {
    return h('span', { class: 'unans', style: 'display:block;margin-top:.3rem' }, paidLink(here, unText(o) + ' ›'));
  }
  // the past-taxes card's small "up to" line, from the one sum (owedMemo)
  // w33 (a02, a05, a07): the worst case only after an answer of Not yet or Some; before that, one calm count
  const upSaid = () => Object.values(yrPaid()).some(r => r && (r.a === 'no' || r.a === 'some'));
  function unUpto(n) {
    const m = owedMemo && owedMemo.site === S().site ? owedMemo : null,
      said = upSaid();
    if (!(m && m.unList.length && m.unAmt >= 1)) return '';
    return said || !n
      ? h('p', { class: 'small muted unupto' }, 'If none of these were paid: up to ' + whole(m.unAmt) + ' owed.')
      : h('p', { class: 'small muted unupto uncount' }, n + (n === 1 ? ' period' : ' periods') + ' not answered yet.');
  }
  // "Tell us which past taxes you paid ›": the year question at the top of Money
  function paidLink(here, t) {
    return h(
      'a',
      {
        class: 'askbefore',
        href: '#/money/pastq',
        onclick: here
          ? e => {
              const d = document.querySelector('main .catchtop');
              if (!d || d.hidden) return;
              e.preventDefault();
              d.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          : null,
      },
      t || 'Paid these? ›',
    );
  }
  // w18 (a02): past-due periods with no payment saved: one plain line, with "Mark them paid" and "How to pay".
  // w19 (a05, a06, a07): until the "before the app?" question is answered, the question shows instead. The line names
  // each part, and its total is the sum of those parts. "Late fees grow every month" only after the owner said No.
  // The set-aside math is unchanged.
  function lateLine(o, redo) {
    const box = h('div', { class: 'stlate-box' }),
      t = today(),
      due = l => (l || []).filter(x => x.date < t),
      d = o.d || {},
      ty = +t.slice(0, 4);
    const last = A.books && A.books.missedPast ? A.books.missedPast(ty - 1).catch(() => null) : Promise.resolve(null);
    // Dec 27 anchor 14 (a02): payments gone by whose months have no sales typed are not sized or asked: type them first
    const nd = d.noData && d.noData.length ? d.noData : [],
      noData = () =>
        nd.length
          ? h(
              'p',
              { class: 'small msg stnodata' },
              'Estimated tax for ' +
                nd
                  .map(x => 'Q' + x.q)
                  .join(', ')
                  .replace(/, ([^,]+)$/, ' and $1') +
                ' ' +
                d.y +
                ': ' +
                (d.noDataSay ? 'type ' + d.noDataSay : 'type those months') +
                ' first ',
              h(
                'a',
                {
                  href: '#/books',
                  onclick: e => {
                    S().booksYear = d.y;
                    delete S().booksYearAt;
                    A.save(true);
                    return A.books.toMonths ? A.books.toMonths(e) : true;
                  },
                },
                'on Tax year',
              ),
              ' (or the amount you actually sent: ',
              A.books.iPaidIt(nd, 'Record it'),
              ').',
            )
          : '';
    last.then(p => {
      const lastL = p && p.y !== d.y ? due(p.missed) : [],
        nowNR = due(d.notRec),
        askSt = stOld(),
        askEst = (p && p.none ? lastL : []).concat(nowNR);
      const top = document.querySelector('main .catchtop');
      if (askSt.length || askEst.length) {
        if (!top) return box.replaceChildren(yrAskCard(askSt, askEst, redo), noData(), estChange(redo), yrSaid(redo));
        top.replaceChildren(yrAskCard(askSt, askEst, redo));
        top.hidden = false;
        holdDone(top, 'catchtop');
        if (toPast) {
          toPast = false;
          setTimeout(() => top.isConnected && top.scrollIntoView({ block: 'start' }), 300);
        }
        return box.replaceChildren(noData(), estChange(redo), yrSaid(redo));
      }
      if (top) {
        top.replaceChildren();
        top.hidden = true;
        holdDone(top, 'catchtop');
      }
      const st = stUnpaid(),
        est = lastL.concat(due((d.notRec || []).concat(d.missed || []))),
        parts = [];
      if (st.length)
        parts.push([
          'Sales tax: ' +
            st.length +
            (st.length === 1 ? ' period' : ' periods') +
            ' not marked paid (' +
            st.map(x => x.name).join(', ') +
            ')',
          Math.round(st.reduce((a, x) => a + x.tax.amt, 0)),
        ]);
      // Dec 27 anchor 13 (a02): a year gone by shows what is still owed for it (the Tax year table and the lender
      // package figure), not only the payments with no record; the rest of it was due with that year's return
      let rest = '';
      [...new Set(est.map(x => x.y))].sort().forEach(y => {
        const l = est.filter(x => x.y === y),
          n = l.length + (l.length === 1 ? ' estimated payment' : ' estimated payments') + ' not recorded',
          gone = p && y === p.y && y < ty && p.owed > 0;
        if (gone)
          rest =
            'The rest of ' + y + ' tax was due with the return on ' + A.fmtDate(A.books.taxDates(y + 1)[0].date) + '.';
        parts.push(
          gone
            ? [y + ' income tax still owed (' + n + ')', Math.round(p.owed), A.books.settleBtn(y, redo, p.owed)]
            : [
                y + ' estimated income tax: ' + n.replace(' estimated', ''),
                Math.round(l.reduce((a, x) => a + (+x.suggest || 0), 0)),
              ],
        );
      });
      const amt = parts.reduce((a, x) => a + x[1], 0);
      if (amt < 1) return box.replaceChildren(noData(), estChange(redo), yrSaid(redo));
      const mark = h('a', { href: '#/money' }, 'Mark them paid'),
        ticks = h('div', { class: 'latetick', hidden: true });
      mark.onclick = e => {
        e.preventDefault();
        ticks.hidden = false;
        ticks.replaceChildren(
          st.length ? stTick(st, redo) : '',
          est.length
            ? h(
                'span',
                { class: 'small', style: 'display:block' },
                'Estimated income tax. ',
                A.books.estTick(est, true),
              )
            : '',
        );
        mark.remove();
      };
      const ts = A.taxState ? A.taxState() : {},
        site = A.stateTaxHelp ? A.stateTaxHelp(ts.code).site : null,
        // w32 (a02): every part answered Not paid: no "if", say what to do (How opens How to pay)
        noK = (S().payroll || {}).estNo || [],
        saidNo = st.every(p => yrSaidFor(p) || taxBefore() === 'no') && est.every(x => noK.includes(x.y + '-Q' + x.q)),
        how = h('details', { class: 'howpay' });
      box.replaceChildren(
        h(
          'div',
          { class: 'msg err stpastdue small' },
          saidNo
            ? [
                h('b', null, 'Past due: about ' + whole(amt) + '. File and pay now; penalties grow. '),
                h(
                  'button',
                  {
                    class: 'linkbtn small howlate',
                    type: 'button',
                    onclick: () => {
                      how.open = true;
                      how.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    },
                  },
                  'How ›',
                ),
              ]
            : h(
                'b',
                null,
                "If these weren't paid, they're past due: about " +
                  whole(amt) +
                  '.' +
                  (taxBefore() === 'no' || Object.values(yrPaid()).some(r => r.a === 'no')
                    ? ' Late fees grow every month.'
                    : '') +
                  ' ',
              ),
          h(
            'ul',
            { class: 'lateparts' },
            parts.map(x => h('li', null, x[0] + ': ' + whole(x[1]))),
          ),
          // Dec 27 anchor 14 (a06): a year done with its return closes in one tap
          parts.some(x => x[2]) ? h('p', { class: 'small' }, ...parts.filter(x => x[2]).map(x => x[2])) : '',
          rest ? h('p', { class: 'small lateRest' }, rest) : '',
          noData(),
          mark,
          ticks,
          (how.append(
            h('summary', null, 'How to pay'),
            h(
              'ol',
              null,
              h(
                'li',
                null,
                'Sales tax: file and pay each period on ',
                site
                  ? h(
                      'a',
                      { href: site, target: '_blank', rel: 'noopener' },
                      (ts.label || 'your state') + "'s tax site",
                    )
                  : "your state's tax site",
                '.',
              ),
              h(
                'li',
                null,
                'Income tax: pay the IRS at ',
                h('a', { href: 'https://www.irs.gov/payments', target: '_blank', rel: 'noopener' }, 'irs.gov/payments'),
                ' (pick estimated tax and the year).',
              ),
              h('li', null, 'Then mark them paid here. Not sure what you owe? Ask your tax preparer.'),
            ),
            // w32 (a02): what late costs, in the same place
            h(
              'p',
              { class: 'small latecost' },
              'Late fees: the state and the IRS add a penalty and interest for each month it is late. Paying now stops them growing.',
            ),
          ),
          how),
        ),
        estChange(redo),
        yrSaid(redo),
      );
    });
    return box;
  }
  // Dec 27 anchor 17 (a01): a store in its first year saw "Put aside $177 by Jan 15" after one day. The set-aside stays;
  // the IRS rule that may mean no estimated payment is one folded line, with its source.
  function firstYrFold() {
    const ty = +today().slice(0, 4);
    let ys = null;
    try {
      ys = A.facts ? +A.facts.get('business.year_started') : null;
    } catch (e) {}
    const op = (S().tax || {}).opened || '';
    if (!(ys === ty || (op && +op.slice(0, 4) === ty))) return '';
    return h(
      'details',
      { class: 'small firstyr' },
      h(
        'summary',
        null,
        'First year? You may not owe an estimated payment if you owed no income tax last year (IRS safe harbor) ›',
      ),
      h(
        'p',
        null,
        'The IRS says: no estimated tax is due this year if you had no tax to pay for all of last year and were a US ' +
          'citizen or resident all year. Your tax preparer can confirm. Source: ',
        h(
          'a',
          { href: 'https://www.irs.gov/forms-pubs/about-form-1040-es', target: '_blank', rel: 'noopener' },
          'IRS Form 1040-ES',
        ),
        '.',
      ),
    );
  }
  // back, name: the month picked on the card. The set-aside is for every month still open, not just that one (zv313 #6).
  // w32 (a05): "($5,619 paid so far)" was a guess that moved. What was assumed (frozen at the answer) says so.
  const paidSo = d =>
    d.paid
      ? ' (' +
        money(d.paid) +
        ' paid so far' +
        (d.assumed >= 1 ? ', ' + money(d.assumed) + " of it assumed: you didn't type the amount" : '') +
        ')'
      : '';
  // fixw34 (a03): doing payroll yourself, the payroll taxes still to send (deposit with the withholding, state
  // withholding, unemployment) are money to keep apart too: said on the set-aside line, with the list below
  // fixw37 (anchor 25, a03): Money said "Set aside for tax: about $9.63" (sales tax only) while the Weekly summary
  // said $29.48 of employer payroll taxes were coming. The set-aside holds them too: the employer share on pay worked
  // and not paid yet (since the last pay run marked paid, this month), tips counted as wages; doing payroll yourself,
  // the deposits still to send from saved pay runs (they hold the withholding you took from paychecks too).
  function payTaxNow() {
    if (!isOwner() || !A.PAYROLL_TAX) return { emp: 0, dep: 0, amt: 0, self: false };
    const t = today(),
      st = (S().payroll && S().payroll.settings) || {},
      self = st.provider === 'self',
      runs = ((S().payroll && S().payroll.runs) || []).filter(
        r => r.site === S().site && r.end && (r.status === 'paid' || (r.provider || st.provider) === 'self'),
      ),
      last =
        runs
          .map(r => r.end)
          .sort()
          .pop() || '',
      from = [t.slice(0, 8) + '01', last ? addDays(last, 1) : ''].sort().pop();
    let emp = 0,
      tips = 0,
      tipsQ = 0;
    if (from <= t) {
      let lab = 0;
      try {
        lab = A.laborDetail ? A.laborDetail(from, t).cost : 0;
      } catch (e) {} // a store with no time clock list yet
      const tp = tipsWho(from, t),
        PT = A.PAYROLL_TAX;
      tips = tp.w;
      tipsQ = tp.q;
      emp = r2(lab - lab / (1 + PT) + tips * PT);
    }
    const l = A.payroll && A.payroll.taxDue ? A.payroll.taxDue().filter(e => e.k !== 'q') : [],
      dep = r2(l.reduce((a, e) => a + e.amt, 0));
    return {
      emp: emp >= 1 ? emp : 0,
      dep: dep >= 1 ? dep : 0,
      amt: r2((emp >= 1 ? emp : 0) + (dep >= 1 ? dep : 0)),
      self: self || dep >= 1,
      l: dep >= 1 ? l : [],
      tips,
      tipsQ: r2(tipsQ),
    };
  }
  // fixw38 (a04): "tips count as wages" with nobody but the owner working. Tips are wages only on days a staff member
  // clocked in (the owner's own tips are not). w: those tips; q: tips on days staff were scheduled but no one
  // clocked in, or in a store with staff and no time clock or schedule in use (said as "if these went to staff").
  function tipsWho(from, t) {
    const sh = S().shifts || {},
      site = S().site,
      team = (sh.team || {})[site] || [],
      staff = team.filter(p => p.tier !== 'owner'),
      who = (pid, n) => team.find(p => (pid ? p.id === pid : A.samePerson ? A.samePerson(p.n, n) : p.n === n)) || null,
      isStaff = (pid, n) => {
        const p = who(pid, n);
        return !p || p.tier !== 'owner';
      },
      pun = (sh.punches || {})[site] || [],
      sched = (sh.sched || {})[site] || [],
      dayOf = x => (window.SSShifts && SSShifts.dayOf ? SSShifts.dayOf(x) : isoDay(new Date(x))),
      worked = new Set(pun.filter(q => q.in && isStaff(q.pid, q.who)).map(q => dayOf(q.in))),
      onSched = new Set(sched.filter(x => isStaff(null, x.who)).map(x => x.date)),
      inUse = worked.size || onSched.size;
    let w = 0,
      q = 0;
    typed(from, addDays(t, 1), site).forEach(x => {
      const v = +x.tips || 0;
      if (!v) return;
      if (worked.has(x.d)) w += v;
      else if (onSched.has(x.d) || (staff.length && !inUse)) q += v;
    });
    return { w: r2(w), q: r2(q) };
  }
  // its own line under the set-aside sum
  // fixw38 (a07): one "Payroll tax still to send: $X by <date>" with its parts and their dates (Money, Today's 941 and
  // December's spending each said another figure), and what was already sent this month from Expenses
  const PT_NAME = {
    fed: 'federal deposit',
    wt6: 'Wisconsin withholding',
    uct: 'Wisconsin unemployment',
    sit: 'state income tax held back',
    940: 'Form 940',
    sui: 'state unemployment',
    more: 'Social Security and Medicare on other pay',
  }; // wt6, uct: Wisconsin only (payroll.js)
  function payTaxPlus(pt) {
    pt = pt || payTaxNow();
    if (!(pt.amt >= 1) && !(pt.tipsQ * A.PAYROLL_TAX >= 1)) return '';
    // another year keeps its year: Form 940 for 2027 is due in January 2028
    const sd = d =>
        d.slice(0, 4) === today().slice(0, 4) || d <= addDays(today(), 120)
          ? A.fmtDate(d).replace(/, \d{4}$/, '')
          : A.fmtDate(d),
      l = pt.l || [],
      first = l
        .map(e => e.due)
        .filter(Boolean)
        .sort()[0],
      parts = l
        .map(
          e =>
            (PT_NAME[e.k] || 'payroll tax') +
            ' ' +
            money(e.amt) +
            ' by ' +
            (e.due ? sd(e.due) : "your state's due date"),
        )
        .concat(
          pt.emp >= 1
            ? [
                'employer share ' +
                  money(pt.emp) +
                  ' on pay since the last pay run' +
                  (pt.tips >= 1 ? ', tips staff got count as wages' : '') +
                  (pt.dep >= 1 ? ', sent with its pay run' : ''),
              ]
            : [],
        ),
      m0 = today().slice(0, 8) + '01',
      sent = r2(
        (S().exp || [])
          .filter(
            x => x.site === S().site && x.cat === 'Payroll taxes' && !x.notSent && x.date >= m0 && x.date <= today(),
          )
          .reduce((a, x) => a + (+x.amt || 0), 0),
      ),
      tq = r2(pt.tipsQ * A.PAYROLL_TAX);
    return h(
      'span',
      { class: 'small paytaxplus', style: 'display:block' },
      (pt.amt >= 1
        ? 'Payroll tax still to send: ' +
          money(pt.amt) +
          (first ? ' by ' + sd(first) : '') +
          ' (' +
          parts.join(' + ') +
          ').' +
          (pt.self && !(pt.dep >= 1) ? ' Keep the withholding you took from paychecks too.' : '')
        : '') +
        (tq >= 1
          ? (pt.amt >= 1 ? ' Plus about ' : 'About ') +
            money(tq) +
            ' payroll tax if the ' +
            money(pt.tipsQ) +
            ' of tips on days no staff clocked in went to staff.'
          : '') +
        (sent >= 1 ? ' Already sent this month: ' + money(sent) + ' (Payroll taxes in Expenses).' : ''),
    );
  }
  let saFoldOpen = false;
  function setAsideInto(tx, back, name) {
    saRedo = () => tx.isConnected && setAsideInto(tx, back, name);
    // Dec 27 (a07): keep the height and the place on screen while it adds up again
    const keep = steady();
    if (tx.offsetHeight) tx.style.minHeight = tx.offsetHeight + 'px';
    else if (holdMap()[S().site + 'setaside']) tx.style.minHeight = holdMap()[S().site + 'setaside'] + 'px';
    tx.replaceChildren(h('p', { class: 'small muted' }, 'Adding up the tax to set aside…'));
    // a card still holding its room once the sum is in (or never filled) gives it back
    setTimeout(() => {
      document.querySelectorAll('main .card > .holding:only-child').forEach(p => {
        p.parentNode.hidden = true;
        p.parentNode.style.minHeight = '';
        p.remove();
      });
    }, 20000);
    // Anchor 12 (a06): an older sum that finishes adding up late never replaces a newer one
    const gen = (tx.gen = (tx.gen || 0) + 1);
    const ts = A.taxState ? A.taxState() : { wi: true, label: 'Wisconsin' },
      state = ts.wi ? 'the Wisconsin Department of Revenue' : ts.picked ? ts.label + "'s tax department" : 'the state',
      rate = storeTaxPct(S().site);
    taxOwed()
      .then(o => {
        if (gen !== tx.gen) return;
        const { d, st, lateAmt, inc, known } = o,
          pt = payTaxNow();
        afterSet(o);
        // Anchor 12 (a06): the Tax year card's copy of this sum ("Yes, all paid" left it on the old figure)
        document
          .querySelectorAll('main .sacopy')
          .forEach(x => x.replaceChildren(known && !st.unknown ? owedParts(o) : ''));
        const freq = h(
          'select',
          {
            'aria-label': 'How often you file sales tax',
            onchange: e => freqSet(e.target.value, () => setAsideInto(tx, back, name)),
          },
          FREQ.filter(([k]) => freqOk(k) || (st.chosen && st.f === k)).map(([k, l]) =>
            h('option', { value: k, selected: st.chosen && st.f === k ? '' : null }, l),
          ),
        );
        // Dec 27 anchor 13 (a05): the income tax pot: what is still to pay, and the next payment with its day
        const stillSay =
          inc - o.paid >= 1
            ? '. Still to pay: ' +
              whole(inc - o.paid) +
              (d.amount > 0 ? ' (' + A.fmtDate(d.date) + ' payment: ' + whole(d.amount) + ')' : '')
            : '';
        const whose = back ? ' (all months still open, not just ' + name + ')' : '',
          nxN = st.name + (st.span ? ' (' + st.span + ')' : ''),
          // w34 (a05, a06): the sum of two periods is named for both, never for the first alone
          two = stSplit(st).length > 1 ? stSplit(st) : null,
          stN = two ? two.map(x => x.name).join(' + ') : nxN;
        // Anchor 12 (a05, a06, a07): the sum sat under "December so far" with no time span. Its own heading, and what
        // it is for: the sales tax period (or every period not paid) and the year's income tax.
        const forSay =
          known && !st.unknown && o.left > 0
            ? ' For ' +
              [
                o.sales > 0 && ((o.late || []).length ? 'sales tax not paid yet' : stN + ' sales tax'),
                inc > 0 && d.y + ' income tax',
                pt.amt >= 1 && 'payroll taxes',
              ]
                .filter(Boolean)
                .join(' + ') +
              '.'
            : '';
        // Dec 27 (a01): supplier costs missing: one number and day per tax, then what brings it down
        const sd = x => A.fmtDate(x).replace(/, \d{4}$/, ''),
          sup = A.books.unpaidSup ? A.books.unpaidSup() : [],
          supAmt = r2(sup.reduce((a, x) => a + (+x.balance || +x.min || 0), 0)),
          perTax = d.unsure && d.rough != null && !st.unknown && !d.noSales;
        const unNoSales = d.noSales && o.unList.length && o.unAmt >= 1;
        const lead = perTax
          ? h(
              'div',
              { class: 'salead' },
              o.sales > 0
                ? h(
                    'p',
                    null,
                    h(
                      'b',
                      null,
                      'Put aside ' +
                        whole(o.sales) +
                        ' for sales tax' +
                        (st.chosen && st.dayKnown && !(o.late || []).length
                          ? two
                            ? ' (' + two.map(x => whole(x.amt) + ' by ' + sd(x.due)).join(', ') + ')'
                            : ' by ' + sd(st.due)
                          : ''),
                    ),
                  )
                : '',
              h(
                'p',
                null,
                h(
                  'b',
                  null,
                  'Put aside ' + whole(d.rough) + ' for income tax ' + (d.pastYear ? 'for ' + d.y : 'by ' + sd(d.date)),
                ),
                d.early && d.rough >= 1 ? ', from your sales so far' : '',
                // fixw39 (a04): a $0 figure says why ("Goes down when…" can't apply to $0)
                d.rough < 1
                  ? d.roughLoss
                    ? '. $0: your costs so far, rent included, are more than your sales.'
                    : '. What you paid covers it so far.'
                  : '',
              ),
              pt.amt >= 1
                ? h('p', null, h('b', null, 'Put aside ' + whole(pt.amt) + ' for payroll taxes'), payTaxPlus(pt))
                : '',
              d.rough < 1
                ? ''
                : h(
                    'p',
                    { class: 'small sadown' },
                    sup.length
                      ? h(
                          'a',
                          { href: '#/bills' },
                          'Goes down when you mark the ' +
                            (sup.length === 1
                              ? whole(supAmt) + ' ' + (sup[0].name || 'supplier') + ' bill'
                              : sup.length + ' supplier bills (' + whole(supAmt) + ')') +
                            ' paid ›',
                        )
                      : h(
                          'a',
                          { href: '#/expenses', onclick: toStockExp },
                          d.guess
                            ? 'Your item costs are a guess here (' +
                                d.guess.say +
                                '). Add what you paid suppliers to make it real ›'
                            : 'Goes down when you add what you paid suppliers ›',
                        ),
                  ),
            )
          : null;
        tx.replaceChildren(
          h('h3', { class: 'sahead' }, back ? 'Taxes still to pay' : 'Taxes still to pay (not only ' + name + ')'),
          openMonthAsk(),
          lead ||
            h(
              'p',
              { class: 'samain' },
              h(
                'b',
                null,
                d.noSales
                  ? (o.sales > 0 || o.backAmt >= 1) && !st.unknown
                    ? // w32 (a02): last year's income tax the owner said is not paid is in it too
                      'Set aside for tax: at least ' +
                      money(r2(o.sales + (o.backAmt || 0) + pt.amt)) +
                      ' (' +
                      [
                        o.sales > 0 && 'sales tax not paid',
                        o.backAmt >= 1 && o.back.y + ' income tax still owed',
                        pt.amt >= 1 && 'payroll taxes',
                      ]
                        .filter(Boolean)
                        .join(' + ') +
                      '; ' +
                      d.y +
                      ' income tax unknown until sales are in)'
                    : // fixw37 (a02): "unknown" while past taxes may be owed read as nothing to keep: say the amount
                      unNoSales
                      ? 'Possibly still owed: ' + whole(o.unAmt) + ' (not answered yet). '
                      : 'Set aside for tax: unknown until sales are in'
                  : d.unsure
                    ? // Dec 27 (a01): one number when one is known: the rough figure the income tax line shows
                      d.rough != null && !st.unknown
                      ? 'Set aside for tax' +
                        whose +
                        ': about ' +
                        money(r2(o.sales + d.rough + pt.amt)) +
                        ', rough until supplier costs are in'
                      : 'Set aside for tax: ' + A.books.supSay().replace(/^C/, 'c')
                    : st.unknown
                      ? o.left > 0
                        ? 'Set aside for tax: at least ' +
                          money(r2(o.left + pt.amt)) +
                          ' (some sales tax not counted: type your rate)'
                        : "Set aside for tax: can't tell yet: type your sales tax rate"
                      : // anchor 17 (a02, a05): what is surely owed; what is not answered is the line under it
                        'Set aside for tax' +
                        whose +
                        ': about ' +
                        money(r2(o.left + pt.amt)) +
                        (d.assumedN > 0 ? ' (assumed)' : ''),
              ),
              unNoSales && !((o.sales > 0 || o.backAmt >= 1) && !st.unknown)
                ? paidLink(true, 'Tell us what you paid ›')
                : '',
              // w34 (a02): never smaller than what may be owed: the periods not answered, on the same line
              o.unList.length && o.unAmt >= 1 && (!d.noSales || ((o.sales > 0 || o.backAmt >= 1) && !st.unknown))
                ? h(
                    'span',
                    { class: 'saupto' },
                    // fixw38 (a05, a06, a07): the worst case only after the owner picked Some or Not yet; first visit
                    // asks the question (above) with no big number
                    upSaid()
                      ? ' + up to ' + whole(o.unAmt) + ' not answered yet ('
                      : ' + past taxes not answered yet (',
                    paidLink(true, 'Paid? ›'),
                    ')',
                  )
                : '',
              forSay && forSay !== ' For .' ? h('span', { class: 'small saspan' }, forSay) : '',
              payTaxPlus(pt),
            ),
          known && !st.unknown ? owedParts(o, true) : '',
          // anchor 17 (a02): with the sum in parts not shown (supplier costs missing), the not answered line still is
          !(known && !st.unknown) && o.unList.length && o.unAmt >= 1 && !unNoSales
            ? h('p', { class: 'small saparts' }, unLine(o, true))
            : '',
          inc > 0 || (d.rough || 0) > 0 ? firstYrFold() : '',
          // anchor 15 (a01, a02): what the income tax rate is, next to the number, and where to change it
          d.rate > 0 && A.books.rateSay
            ? h(
                'p',
                { class: 'small rateguess' },
                'Income tax: ' + A.books.rateSay(d.rate).replace(/^./, c => c.toLowerCase()) + ' ',
                h('a', { href: '#/books', onclick: A.books.toRate }, 'Change it ›'),
              )
            : '',
          // Dec 27 anchor 13 (a06): no filing schedule picked, but due dates shown: say what they assume, ask in one tap
          st.chosen || stNone()
            ? ''
            : h(
                'p',
                { class: 'small stfreqask' },
                // Dec 27 (a01): no due day is shown until the owner picks; a guessed schedule gave wrong dates
                // w30 (a05, a06): quarterly is the guess (dates say "(guess)"); the permit letter says for sure
                'How often does ' +
                  (ts.wi || ts.picked ? ts.label : 'your state') +
                  ' have you file sales tax? ' +
                  guessWhy() +
                  ' ',
                behindChange('Change ›', [
                  'Your permit letter says: ',
                  [
                    ['month', 'Monthly'],
                    ['quarter', 'Quarterly'],
                    ['half', 'Twice a year'],
                    ['year', 'Yearly'],
                  ]
                    .filter(([k]) => freqOk(k))
                    .map(([k, l]) => [
                      h(
                        'button',
                        {
                          class: 'btn sm ghost',
                          type: 'button',
                          onclick: () => freqSet(k, () => setAsideInto(tx, back, name)),
                        },
                        l,
                      ),
                      ' ',
                    ]),
                ]),
              ),
          // w35 (a07): picked less often than the state wants at this pace: one gentle line stays
          st.chosen && stFreq() !== 'month' && !stFree() ? monthlyHint() : '',
          // Anchor 10 (a07): the catch-up question (or the past-due line) under the sum, not above the month
          lateLine(o, () => setAsideInto(tx, back, name)),
          h(
            'ul',
            { class: 'small' },
            stNone()
              ? h('li', { class: 'stnone' }, stFree() ? A.noSalesTaxSay() : 'No sales tax collected at this location.')
              : st.unknown
                ? h(
                    'li',
                    null,
                    'Sales tax you collected (not yours, it goes to ' +
                      state +
                      "): can't tell yet. Some sales have no sales tax typed, and the app has no rate for " +
                      (ts.picked ? ts.label : 'your state') +
                      '. ',
                    rateAsk(),
                  )
                : h(
                    'li',
                    null,
                    'Sales tax you collected (not yours, it goes to ' +
                      state +
                      '): ' +
                      money(st.total) +
                      (two
                        ? ': ' +
                          two
                            .map(
                              x =>
                                money(x.amt) +
                                ' for ' +
                                x.name +
                                (st.dayKnown ? ', due ' + A.fmtDate(x.due) + (st.daySure ? '' : ' (guess)') : '') +
                                (x.so ? '' : movedSay(st)),
                            )
                            .join(' + ')
                        : !st.chosen
                          ? ''
                          : st.amt > 0
                            ? ', ' +
                              money(st.amt) +
                              ' of it for ' +
                              nxN +
                              (st.dayKnown ? ' due ' + A.fmtDate(st.due) + movedSay(st) : '')
                            : st.dayKnown && st.before
                              ? '. Next return for ' +
                                st.before.name +
                                ' due ' +
                                A.fmtDate(st.before.due) +
                                movedSay(st.before)
                              : st.dayKnown
                                ? '. Next return for ' + nxN + ' due ' + A.fmtDate(st.due) + movedSay(st)
                                : '. Next return is for ' + nxN) +
                      '.' +
                      (st.before && st.chosen && st.dayKnown && st.amt > 0
                        ? ' First, your ' +
                          st.before.name +
                          ' return: due ' +
                          A.fmtDate(st.before.due) +
                          ', and no sales are typed for it yet.'
                        : '') +
                      (st.est ? " Days and months typed with no sales tax use your store's rate (estimate)." : ''),
                    !st.chosen ? null : st.dayKnown ? dueSource(ts) : dueHelp(ts),
                  ),
            lateAmt > 0
              ? h('li', { class: 'stlate' }, '+ ' + money(lateAmt) + ' from earlier periods not marked paid.')
              : '',
            // Anchor 9 (a05): Tax year's warning, carried here near year end (stock bought counts in full until then)
            shelfWarn(o)
              ? h(
                  'li',
                  { class: 'noshelfsa' },
                  // anchor 19 (a01, a03, a05): "shelf value" was jargon
                  h(
                    'a',
                    { href: '#/books', onclick: A.books.toShelf },
                    'Our income tax estimate is probably too LOW until you count your stock on Dec 31 (what it cost you) ›',
                  ),
                )
              : '',
            h(
              'li',
              null,
              'Income tax for ' + d.y + ': ',
              known && d.partSay
                ? // Anchor 12 (a02): months gone by with no sales typed: not the whole year
                  [
                    (d.gapSay || '') + 'about ' + money(inc) + ' so far' + paidSo(d) + stillSay + '. ' + d.partSay,
                    h(
                      'a',
                      { href: '#/books', onclick: e => A.books.toMonths(e, null, d.y) },
                      d.unTyped.length === 1 ? 'Type it ›' : 'Type them ›',
                    ),
                    ' ',
                  ]
                : known
                  ? (d.gapSay || '') +
                    'about ' +
                    money(inc) +
                    (d.early ? ' on your profit so far (it grows as more comes in)' : ' for the year') +
                    paidSo(d) +
                    stillSay +
                    '. Next payment: see Estimated income tax below. '
                  : d.unsure
                    ? [
                        // wave 10 (zv331 #2, zv335 #5; council r127 E): exactly what is missing, and a figure labelled rough
                        (perTax ? 'rough until supplier costs are in. ' : A.books.supSay() + '. ') +
                          (d.why ? d.why.t + ' ' : ''),
                        d.why && d.why.href === '#/books'
                          ? h('a', { href: '#/books' }, d.why.a)
                          : h('a', { href: '#/expenses', onclick: toStockExp }, 'Add stock bought ›'),
                        ' ' +
                          (perTax
                            ? ''
                            : A.books.roughSay
                              ? A.books.roughSay(d)
                              : 'Next payment due ' + A.fmtDate(d.date) + '.') +
                          ' ',
                      ]
                    : A.books.notOpenYet && A.books.notOpenYet()
                      ? 'starts after your first sale. ' // fixp5 (p11): no Jan 15 date for a store not open yet
                      : 'unknown until sales are in. Next payment due ' + A.fmtDate(d.date) + '. ',
              d.assumedN && known && A.books.realAmt
                ? [A.books.realAmt(d.assumedN > 1 ? 'Type the real amounts ›' : 'Type the real amount ›'), ' ']
                : '',
              h('a', { href: '#/books' }, 'Tax year'),
            ),
            // w31 (a07): payroll taxes from the saved pay runs (the pay run's own figures), with their days
            A.payroll && A.payroll.taxSay && A.payroll.taxSay()
              ? h('li', { class: 'paytaxli' }, A.payroll.taxSay())
              : '',
          ),
          stList(() => setAsideInto(tx, back, name)),
          // w37 (a02): a store open before this year with nothing in for last year: one direct way to the month boxes
          A.books.lastYearAsk && A.books.lastYearAsk()
            ? h(
                'a',
                { class: 'btn sm lastyrask', href: '#/books/months' },
                'Type ' + (new Date().getFullYear() - 1) + ' by month ›',
              )
            : d.noSales
              ? h(
                  'a',
                  {
                    class: 'btn sm',
                    href: '#/books',
                    onclick: e => (A.books.toGrid ? A.books.toGrid(e) : A.books.toMonths(e, null, d.y)),
                  },
                  'Add sales by month',
                )
              : '',
          st.chosen && !stFree()
            ? h(
                'p',
                { class: 'small stfreqnow' },
                'You file sales tax ' + ((FREQ.find(x => x[0] === st.f) || [])[1] || '').toLowerCase() + '. ',
                behindChange('Change', h('label', null, 'How often: ', freq)),
              )
            : '',
          refigLine(() => setAsideInto(tx, back, name)),
          // wave 8 (zv315 #5, zv318 #2): which state these taxes are for, and the rate used
          h(
            'p',
            { class: 'small muted taxfor' },
            'Taxes for ' +
              (ts.wi || ts.picked ? ts.label : 'your state') +
              (stFree() ? ', no sales tax' : rate == null ? ', no sales tax rate yet' : ', sales tax ' + rate + '%') +
              '. ',
            rateSaidNow(rate) ? h('b', { class: 'ratesaid' }, 'Saved: ' + rate + '%. ') : '',
            h('a', { href: '#/bizinfo' }, 'Change the state'),
          ),
          // wave 10 (zv331 #1): the full local rate can be typed here any time (the state rate is only a hint);
          // with the "can't tell yet" line the same box is already above
          st.unknown || stFree() ? '' : h('p', { class: 'small' }, rateAsk(rate)),
        );
        // fixw38 (a05, a06): one boxed line to act on, "Move $X to taxes this week"; how it adds up is folded under it
        const mv = r2(o.left + pt.amt),
          pm =
            !lead &&
            known &&
            !st.unknown &&
            !d.unsure &&
            !d.noSales &&
            mv >= 1 &&
            tx.querySelector(':scope > p.samain');
        if (pm) {
          const fold = h(
            'details',
            { class: 'safold', open: saFoldOpen ? '' : null },
            h('summary', null, 'What is in it ›'),
            h(
              'p',
              { class: 'small muted' },
              'All the tax still to pay. Some already in your tax savings? Move only the rest.',
            ),
          );
          fold.addEventListener('toggle', () => (saFoldOpen = fold.open));
          // fixp4 (p09): what the one figure holds, in the box ("sales tax $1,657 + income tax $1,618")
          const inc = r2(o.left - o.sales),
            has = [
              o.sales >= 1 && 'sales tax ' + whole(o.sales),
              inc >= 1 && 'income tax ' + whole(inc),
              pt.amt >= 1 && 'payroll taxes ' + whole(pt.amt),
            ].filter(Boolean);
          pm.replaceWith(
            h(
              'div',
              { class: 'msg samove' },
              h('strong', null, 'Move ' + whole(mv) + ' to taxes this week'),
              has.length > 1 ? h('span', { class: 'small', style: 'display:block' }, '= ' + has.join(' + ')) : '',
            ),
            fold,
          );
          fold.append(pm);
          const sp = tx.querySelector(':scope > p.saparts');
          if (sp) fold.append(sp);
          // anchor 17: "Tell us which past taxes you paid ›" is never folded: its own line above the fold too
          if (o.unList.length && o.unAmt >= 1) fold.before(h('p', { class: 'small unafter' }, unLine(o, true)));
        }
        holdDone(tx, 'setaside');
        // Dec 31 (r04): the month card's whole height too, held on its next first draw (fillMonth)
        holdDone(tx.closest('.thismonth'), back ? 'monthB' : 'month');
        keep();
        if (toTax) {
          toTax = false;
          setTimeout(() => tx.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
        }
      })
      .catch(() => tx.remove());
  }
  // w30 (a06): add the sum up again for Today, and put the line in place once it is known
  function unToday(m) {
    if (owedRun) return;
    owedRun = taxOwed()
      .catch(() => null)
      .then(() => {
        owedRun = null;
        const n = owedMemo && owedMemo.site === S().site ? owedMemo : null;
        if (!n || (m && n.unAmt === m.unAmt && n.unList.length === m.unList.length)) return;
        const want = n.unList.length && n.unAmt >= 1 ? unText(n) + ' ›' : '';
        document.querySelectorAll('main .needlist a[href="#/money/pastq"] > span:first-child').forEach(sp => {
          if (!/^(Taxes: some past payments|Tell us which past taxes)/.test(sp.textContent)) return;
          if (want) sp.textContent = want;
          else sp.closest('li').remove();
        });
      });
  }
  // Today, owner: the sales tax due date in Needs you once it is 10 days away or less.
  A.salesTaxNeeds = () => {
    if (!isOwner() || !A.bizDay) return []; // no bizDay yet: duties.js is still loading, Today redraws after it
    const st = salesTaxHeld(),
      ask = stUnsure(),
      un = stUnpaid().filter(p => !ask.some(u => u.from === p.from)),
      out = [];
    // roadmap step 2 (a07): a past period with sales tax collected and no payment saved
    // anchor 17: not answered is said plainly (never hidden, never called overdue)
    // w30 (a06): the same sentence and number as Money (unText from the one sum); until it is added up, no number
    const m = owedMemo && owedMemo.site === S().site ? owedMemo : null,
      WAIT = 'Taxes: some past payments have no answer yet. Paid these? Answer on Money.';
    if (!m || ask.length || m.unList.length) unToday(m);
    if (m ? m.unList.length && m.unAmt >= 1 : ask.length)
      out.push({
        t: m ? unText(m) + ' ›' : WAIT,
        href: '#/money/pastq',
        area: 'money',
      });
    if (un.length)
      out.push({
        t:
          'Sales tax: no payment saved for ' +
          un.map(p => p.name).join(', ') +
          ' (about ' +
          whole(un.reduce((a, p) => a + p.tax.amt, 0)) +
          '). I paid ' +
          un[un.length - 1].name.replace(/ \d{4}$/, '') +
          ' ›',
        // w33 (a07): straight to that period's I paid form on Money. fixp1 (p04): its filing step, at the top
        href: '#/money/stfile.' + un[un.length - 1].from,
        area: 'money',
        dueOn: un[0].due, // fixp1 (p04): past due leads Today, with a date badge
      });
    // fixp1 (p04): a period over before a new owner took over, due now: not theirs to owe, but the state's deadline
    // still comes, so it says who to ask
    stPeriods()
      .filter(
        p => p.paid && p.paid.prev && p.tax.amt > 0 && p.due <= addDays(today(), 7) && p.due >= addDays(today(), -30),
      )
      .slice(-1)
      .forEach(p =>
        out.push({
          t:
            'Sales tax for ' +
            p.name +
            ' (about ' +
            whole(p.tax.amt) +
            ') is due ' +
            (p.due === today() ? 'today' : A.fmtDate(p.due)) +
            '. Before you owned it: did the previous owner file it? ›',
          href: '#/money/stfile.' + p.from,
          area: 'money',
          dueOn: p.due,
          first: true,
        }),
      );
    // fixw34 (a04): a period that is over shows from 30 days before its due date, with its own I paid form
    // fixw40 (r07, r11): due within 7 days: at the top of Needs you, with a guessed schedule too (said so)
    const soon = st.amt > 0 && st.dayKnown && st.due <= addDays(today(), 7);
    // no due day known for this state: the period is over, so it may be due any day now. Ask for the day, never guess
    if (st.amt > 0 && !st.dayKnown && st.ended)
      out.push({
        t:
          'Sales tax for ' +
          st.name +
          (st.chosen ? '' : ' (schedule is our guess)') +
          ': about ' +
          money(st.amt) +
          ' to send to the state. Type the due date from your permit letter ›',
        href: '#/money',
        area: 'money',
        first: true,
      });
    if (soon || (st.amt > 0 && st.chosen && st.dayKnown && st.due <= addDays(today(), st.ended ? 30 : 10)))
      out.push({
        t:
          'Sales tax' +
          (st.name ? ' for ' + st.name : '') +
          ': send about ' +
          money(st.amt) +
          ' to the state by ' +
          A.fmtDate(st.due) +
          ' (' +
          [st.due === today() && 'today', !st.chosen && 'schedule is our guess', 'not your money']
            .filter(Boolean)
            .join('; ') +
          ')' +
          (st.ended ? '. File and mark paid ›' : ''),
        // fixp1 (p04): the period's filing step (where to file, Mark paid), not the top of Money
        href: st.ended ? '#/money/stfile.' + st.from : '#/duties',
        area: 'money',
        first: soon,
        dueOn: st.due, // fixp1 (p04): due today or past: first on Today, with a date badge
      });
    return out;
  };
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.push(A.salesTaxNeeds);

  // Anchor 10 (a07): "Close November" was found only by scrolling Money > Last month. From the 1st to the 15th, while
  // last month is open (and the store was open in it), one line on Today goes straight to the Close card.
  if (window.SSAreas && SSAreas.needs)
    SSAreas.needs.push(() => {
      const k = closeDue(15);
      return k
        ? [{ t: 'Close ' + monthName(k) + ' (' + CLOSE_CHECKS + ' checks) ›', href: '#/money/close', area: 'money' }]
        : [];
    });

  // ---------- Today's sales ----------
  const FIELDS = [
    // Wave 8 (zv315, zv321; council F): one rule, said in the labels: cash and card include tips. Wave 9 (zv323 #8,
    // council r126 C): the total says "no tips" in its label the same way, and nothing else repeats it.
    // Anchor 6 (a04): grouped as the register report reads (the 4th item starts a group). Same ids and math.
    [
      'total',
      'Total, no tips ($)',
      'Everything customers paid that day, sales tax included.',
      'From your register report',
    ],
    // Wave 7 (zv310 #2): tips go to staff. They are not sales: not for the books, no sales tax on them.
    ['tips', 'Tips ($)', 'Optional. Passed to staff. Not sales: kept out of "for the books". No sales tax on them.'],
    ['cash', 'Cash ($)', '', 'How it was paid (tips included)'],
    ['card', 'Card ($)', ''],
    // fixp3 (p08): gift cards. Both are part of the total; filled in from the gift card list for that day.
    ['gcPaid', 'Paid with gift card or store credit ($)', 'Part of the total, not cash or card.'],
    ['gcSold', 'Gift cards sold, not income ($)', 'Part of the total. Not in "for the books", no sales tax on it.'],
    ['refunds', 'Refunds ($)', 'Money given back that day.', 'More from the report'],
    // Wave 9 (zv324 #5, zv330 #5): labor or classes with no sales tax; the sales tax estimate leaves this part out.
    ['untaxed', 'Part not taxed ($)', 'Optional. Like labor or classes your state does not tax.'],
    ['tax', 'Sales tax in the total ($)', 'Optional. Your register report shows it.'],
  ];
  // Wave 9 (zv323 #2, council r126 C): numbers typed but not saved yet, kept per store and day (this device, until the
  // page reloads). Changing Day never wipes them; going back brings them back. An empty day takes a copy (see Day).
  // w36 (a01): a reload dropped a half-typed day. Kept in this tab too (sessionStorage), per person (A.personKey on the
  // store tablet); a lock drops what is on screen (security: a held draft belongs to the tapped-in person).
  const raw = {},
    DKEY = () => 'ss-salesdraft:' + S().site + ':' + (A.personKey ? A.personKey(A.me ? A.me() : '') : ''),
    keepDrafts = () => {
      try {
        if (Object.keys(raw).length) sessionStorage.setItem(DKEY(), JSON.stringify(raw));
        else sessionStorage.removeItem(DKEY());
      } catch (e) {}
    },
    drafts = new Proxy(raw, {
      set: (t, k, v) => ((t[k] = v), keepDrafts(), true),
      deleteProperty: (t, k) => (delete t[k], keepDrafts(), true),
    });
  let draftFor = null;
  const draftsMine = () => {
    const k = DKEY();
    if (k === draftFor) return;
    Object.keys(raw).forEach(x => delete raw[x]);
    draftFor = k;
    try {
      Object.assign(raw, JSON.parse(sessionStorage.getItem(k) || '{}'));
    } catch (e) {}
  };
  document.addEventListener('ss-lock', () => {
    Object.keys(raw).forEach(x => delete raw[x]);
    draftFor = null;
  });
  // Dec 27 (a03): Sign out asks first while a day is typed here and not saved (shell.js signOutHere)
  (A.unsaved = A.unsaved || []).push(() =>
    draftsMine() || Object.values(drafts).some(o => o && FIELDS.some(([k]) => String(o[k] || '').trim()))
      ? 'Unsaved sales will be lost.'
      : '',
  );
  // fixp3 (p08): the gift card list's numbers for one day ({sold, used}; gift.js)
  const giftDay = d => {
    const c = ((S().gift || {})[S().site] || {}).cards;
    return window.SSGift && SSGift.dayAct && c ? SSGift.dayAct(c, d) : { sold: 0, used: 0 };
  };
  // Kept when a day is saved again on the form: the other register's returns, and that its total has them out already.
  const KEEP = ['returned', 'netIn'];
  const isNetDay = e => !!e && (e.netIn || e.returned != null);
  // Wave 10 (zv334 #1): cash and card have tips in them (wave 8 rule), so they should add up to total + tips. Cash and
  // card that add up to the total alone are read as tips on top (said on save). Anything else gets one soft line.
  function ccOff(x) {
    // fixw35 (a04, a06): the total typed in Tips by mistake
    if (x.tips > 0 && !(x.total > x.tips)) return 'Tips are more than the total. Did the total go in the Tips box?';
    if (x.cash == null || x.card == null || !(x.total >= 0)) return '';
    const cc = r2(x.cash + x.card + (x.gcPaid || 0)),
      want = r2(x.total + (x.tips || 0)),
      gap = r2(cc - want);
    if (Math.abs(gap) <= 0.01 || (x.tips && Math.abs(cc - x.total) <= 0.01)) return '';
    return (
      (x.gcPaid ? 'Cash + card + gift cards is ' : 'Cash + card is ') +
      money(Math.abs(gap)) +
      (gap < 0 ? ' less' : ' more') +
      ' than ' +
      (x.tips ? 'total + tips' : 'the total') +
      '. Check?'
    );
  }
  // w32 (a06): refunds over half the day's total, or over 3x this store's usual refunds (the last 60 days typed):
  // the words for the ask, or ''. A slip ($750 for $75) is caught before it lowers the books.
  function bigRefund(x, day) {
    const r = +x.refunds || 0,
      t = +x.total || 0;
    if (!(r > 0)) return '';
    if (t > 0 && r > t / 2) {
      const q = r / t;
      return (
        'Refunds are ' +
        (q > 1
          ? 'more than the whole day'
          : q >= 0.74
            ? 'three-quarters of the day'
            : q >= 0.66
              ? 'two-thirds of the day'
              : 'over half the day') +
        ' (' +
        money(r) +
        ' of ' +
        money(t) +
        ').'
      );
    }
    const past = typed(addDays(day, -60), day, S().site);
    if (past.length < 5) return '';
    const usual = past.reduce((a, e) => a + (+e.refunds || 0), 0) / past.length;
    return usual > 0 && r > 3 * usual && r >= 20
      ? 'Refunds are ' + Math.round(r / usual) + ' times your usual (about ' + money(usual) + ' a day).'
      : '';
  }
  // Dec 27 (a04): "Closed that day" on Today's sales, kept with the Close card's closed days (shut())
  function markShut(d, on) {
    const set = v => {
      if (v) shut()[d] = true;
      else {
        delete shut()[d];
        const o = ((S().duties || {})[S().site] || {}).shut;
        if (o) delete o[d];
      }
      A.save();
      A.route();
    };
    set(on);
    A.undoToast(A.fmtDate(d) + (on ? ' is marked closed.' : ' is marked open.'), () => set(!on));
  }
  // fixw22 (a01, a04): the owner names the part not taxed once ("Class fees", "Labor"), kept in store setup
  const untaxedName = () => ((S().setup || {})[S().site] || {}).untaxed || '';
  A.untaxedName = untaxedName;
  function untaxedBox(inp, l, hp) {
    const nm = untaxedName(),
      box = inp('untaxed', nm ? nm + ', not taxed ($)' : l, nm ? 'Optional. No sales tax on this part.' : hp);
    if (!isOwner()) return box;
    // Dec 27 (a03): a text box here, not a browser pop-up. It starts with a likely name for this kind of store.
    const guess = () => {
      const w = A.words ? A.words() : {};
      return /class/i.test(w.things || '') ? 'Class fees' : A.serviceKind && A.serviceKind() ? 'Services' : '';
    };
    const nameIn = h('input', {
      type: 'text',
      maxlength: '30',
      autocomplete: 'off',
      'aria-label': 'What do you call the part with no sales tax?',
      placeholder: 'Like Class fees or Labor',
    });
    const save = () => {
      const v = nameIn.value.trim(),
        s = S();
      s.setup = s.setup || {};
      const o = (s.setup[s.site] = s.setup[s.site] || {});
      if (v) o.untaxed = v.slice(0, 30);
      else delete o.untaxed;
      A.save();
      box.firstChild.textContent = o.untaxed ? o.untaxed + ', not taxed ($)' : l;
      b.textContent = o.untaxed ? 'Rename' : 'Name it';
      row.hidden = true;
      b.hidden = false;
      toast(o.untaxed ? 'Saved: ' + o.untaxed + '.' : 'Name taken off.');
    };
    nameIn.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        save();
      }
    });
    const row = h(
      'div',
      { class: 'row untaxedname', hidden: true },
      h('label', { class: 'f small' }, 'What do you call the part with no sales tax?', nameIn),
      h('button', { class: 'btn sm', type: 'button', onclick: save }, 'Save name'),
      h(
        'button',
        {
          class: 'btn quiet sm',
          type: 'button',
          onclick: () => {
            row.hidden = true;
            b.hidden = false;
          },
        },
        'Cancel',
      ),
    );
    const b = h(
      'button',
      {
        class: 'linkbtn small',
        type: 'button',
        onclick: () => {
          nameIn.value = untaxedName() || guess();
          row.hidden = false;
          b.hidden = true;
          nameIn.focus();
          nameIn.select();
        },
      },
      nm ? 'Rename' : 'Name it',
    );
    return [box, b, row];
  }
  // fixw38 (a03): a service store that said its services are not taxed types Services (not taxed) and Products (taxed)
  // instead of a total and a part not taxed. Same saved numbers: total = both, untaxed = services.
  const svcSplit = () => !!(A.serviceKind && A.serviceKind()) && ((S().setup || {})[S().site] || {}).svcTax === 'no';
  function splitBoxes(totL, unL) {
    const tot = totL.querySelector('input'),
      un = unL.querySelector('input'),
      nm = untaxedName() || 'Services',
      sv0 = A.amt(un.value) || 0,
      t0 = A.amt(tot.value),
      box = (n, l, v, hp) =>
        h(
          'label',
          { class: 'f' },
          l,
          h('input', { type: 'text', name: n, inputmode: 'decimal', value: v }),
          hp ? h('span', { class: 'small muted' }, hp) : null,
        );
    const sv = box('svc', nm + ' (not taxed) ($)', un.value, 'No sales tax on these.'),
      pr = box(
        'prod',
        'Products (taxed) ($)',
        t0 != null && !Number.isNaN(t0) && tot.value !== '' ? String(r2(t0 - sv0)) : '',
        'What customers paid for products, sales tax included.',
      );
    const svI = sv.querySelector('input'),
      prI = pr.querySelector('input');
    const upd = () => {
      const a = A.amt(svI.value),
        b = A.amt(prI.value);
      if (svI.value.trim() === '' && prI.value.trim() === '') {
        tot.value = '';
        un.value = '';
        return;
      }
      tot.value = Number.isNaN(a) || Number.isNaN(b) ? 'x' : String(r2((a || 0) + (b || 0)));
      un.value = Number.isNaN(a) ? 'x' : a ? String(a) : '';
    };
    svI.addEventListener('input', upd);
    prI.addEventListener('input', upd);
    totL.hidden = true;
    unL.hidden = true;
    const chg = isOwner()
      ? h(
          'button',
          {
            class: 'linkbtn small svctaxed',
            type: 'button',
            onclick: () => {
              S().setup[S().site].svcTax = 'yes';
              A.save();
              A.route();
              toast('Changed: one total and a part not taxed.');
            },
          },
          'Services taxed here? Change',
        )
      : null;
    return [sv, pr, chg, totL, unL];
  }
  // ---------- fixp12 (p27): sales by department (optional) ----------
  // A bookstore with a gift side types the day's split under the total (Books / Gifts & cards / Food & drink). The
  // store's own departments: cashflow[site].depts = [{id, n, tax, m}] (name, taxed, typical margin %). A day keeps
  // dept = {id: amount} (sales before tax, optional): totals never need it. Month, Tax year and the goal read deptSum.
  const DEPT0 = () => [
    { id: 'books', n: !A.words || A.words().isBook !== false ? 'Books' : 'Main products', tax: true, m: 42 },
    { id: 'gifts', n: 'Gifts & cards', tax: true, m: 50 },
    { id: 'food', n: 'Food & drink', tax: true, m: 40 },
  ];
  const deptsOf = site => {
    const l = ((S().cashflow || {})[site && site !== 'all' ? site : S().site] || {}).depts;
    return Array.isArray(l) && l.length ? l : DEPT0();
  };
  // What is taxed differently, in plain words, with the state's tax site (facts.js). Food, candy, soda, gift cards.
  // fixp13 (p27): own:true puts the store's own department Taxed ticks first (Ring up a sale, Ask), when it set them
  A.taxDiffer = o => {
    const ts = A.taxState ? A.taxState() : { picked: false },
      site = ts.picked && A.stateTaxHelp ? A.stateTaxHelp(ts.code).site : null,
      mine = ((S().cashflow || {})[S().site] || {}).depts,
      own =
        o && o.own && Array.isArray(mine) && mine.length
          ? 'In this store: ' + mine.map(x => x.n + (x.tax === false ? ' not taxed' : ' taxed')).join(' · ') + '. '
          : '';
    return h(
      'p',
      { class: 'small taxdiffer' },
      own ? h('b', null, own) : null,
      ts.wi
        ? 'Taxed differently in Wisconsin: plain food (like a bag of coffee beans) is not taxed; candy, soda and food made to eat here are taxed. Gift cards are not taxed when sold, only what they buy. '
        : "Some things are taxed differently: in many states plain food is not taxed while candy and soda are. Gift cards are not taxed when sold. Check your state's rules" +
            (ts.picked ? ' (' + ts.label + ')' : '') +
            '. ',
      site
        ? h(
            'a',
            { href: site, target: '_blank', rel: 'noopener' },
            (ts.picked ? ts.label : 'Your state') + "'s tax site ›",
          )
        : null,
    );
  };
  function deptSum(from, to, site) {
    site = site || S().site;
    const L = deptsOf(site),
      all = typed(from, to, site),
      list = all.filter(x => x.dept && Object.values(x.dept).some(v => +v > 0));
    if (!list.length) return null;
    const ids = [...new Set(L.map(x => x.id).concat(...list.map(x => Object.keys(x.dept))))],
      rows = ids
        .map(id => {
          const d = L.find(x => x.id === id) || { id, n: 'Other', m: null },
            amt = r2(list.reduce((a, x) => a + (+x.dept[id] || 0), 0));
          return { id, n: d.n, tax: d.tax, m: d.m, amt, gross: d.m != null ? r2((amt * d.m) / 100) : null };
        })
        .filter(x => x.amt > 0 || L.some(d => d.id === x.id)),
      tot = r2(rows.reduce((a, x) => a + x.amt, 0));
    rows.forEach(x => (x.share = tot > 0 ? Math.round((1000 * x.amt) / tot) / 10 : 0));
    const known = rows.filter(x => x.gross != null),
      gross = r2(known.reduce((a, x) => a + x.gross, 0)),
      base = r2(known.reduce((a, x) => a + x.amt, 0));
    return {
      rows,
      tot,
      gross,
      pct: base > 0 ? Math.round((1000 * gross) / base) / 10 : null,
      days: list.length,
      of: all.length,
    };
  }
  // The weighted margin from the departments (Money's item-cost estimate uses it in place of the usual bookstore one)
  const deptGuess = (from, to, site, sales) => {
    const s = deptSum(from, to, site);
    if (!s || s.pct == null || !(sales > 0)) return null;
    return {
      amt: r2(sales * (1 - s.pct / 100)),
      pct: s.pct,
      say: 'the ' + s.pct + '% your departments keep (their margins, on the days split by department)',
      kind: 'your store',
      dept: true,
    };
  };
  // fixp13 (p27): a past year with no daily split can keep year totals typed from the register's annual report:
  // cashflow[site].deptYear[y] = {id: amount}. Same shape as deptSum; the daily split wins when there is one.
  const deptYearOf = (y, site) => (((S().cashflow || {})[site || S().site] || {}).deptYear || {})[y] || null;
  function deptYearSum(y, site) {
    const v = deptYearOf(y, site);
    if (!v || !Object.values(v).some(a => +a > 0)) return null;
    const L = deptsOf(site || S().site),
      rows = L.map(d => {
        const amt = r2(+v[d.id] || 0);
        return { id: d.id, n: d.n, tax: d.tax, m: d.m, amt, gross: d.m != null ? r2((amt * d.m) / 100) : null };
      }),
      tot = r2(rows.reduce((a, x) => a + x.amt, 0));
    rows.forEach(x => (x.share = tot > 0 ? Math.round((1000 * x.amt) / tot) / 10 : 0));
    const known = rows.filter(x => x.gross != null),
      gross = r2(known.reduce((a, x) => a + x.gross, 0)),
      base = r2(known.reduce((a, x) => a + x.amt, 0));
    return { rows, tot, gross, pct: base > 0 ? Math.round((1000 * gross) / base) / 10 : null, days: 0, of: 0, year: y };
  }
  const deptYearAny = (y, site) => deptSum(y + '-01-01', y + 1 + '-01-01', site) || deptYearSum(y, site);
  // Tax year: the daily split, or for a past year the typed year totals, or a box per department to type them
  function deptYearCard(y, site) {
    const daily = deptSum(y + '-01-01', y + 1 + '-01-01', site);
    if (daily) return deptCard(null, null, String(y), site, daily);
    site = site && site !== 'all' ? site : S().site;
    if (y >= +today().slice(0, 4)) return null;
    const ys = deptYearSum(y, site),
      v = deptYearOf(y, site) || {},
      L = deptsOf(site),
      msg = h('span', { class: 'small', role: 'status' }),
      ins = L.map(d =>
        h('input', { type: 'text', inputmode: 'decimal', name: 'dy_' + d.id, value: v[d.id] ? String(v[d.id]) : '' }),
      ),
      save = () => {
        const out = {};
        for (let i = 0; i < L.length; i++) {
          const t = ins[i].value.trim(),
            a = t === '' ? 0 : A.amt(t);
          if (Number.isNaN(a) || a < 0) return toast(L[i].n + ': numbers only, like 12000.');
          if (a > 0) out[L[i].id] = r2(a);
        }
        const c = box(site);
        c.deptYear = c.deptYear || {};
        if (Object.keys(out).length) c.deptYear[y] = out;
        else delete c.deptYear[y];
        A.save();
        msg.textContent = 'Saved ✓';
        toast(Object.keys(out).length ? y + ' department totals saved.' : y + ' department totals taken off.');
        A.route();
      },
      boxes = isOwner()
        ? h(
            'details',
            { class: 'deptyear', open: !ys || null },
            h('summary', null, ys ? 'Change ' + y + "'s totals" : 'Type ' + y + "'s totals by department"),
            h(
              'p',
              { class: 'small muted' },
              "Sales before tax for the whole year, from your register's yearly sales by department (or product type) report.",
            ),
            L.map((d, i) => h('label', { class: 'f' }, d.n + ' ($)', ins[i])),
            h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: save }, 'Save'), msg),
          )
        : null;
    if (ys) {
      const c = deptCard(null, null, String(y), site, ys);
      if (boxes) c.append(boxes);
      return c;
    }
    if (!isOwner()) return null;
    return h(
      'div',
      { class: 'card deptcard' },
      h('h2', null, 'Sales by department, ' + y),
      h('p', { class: 'small' }, 'No department split was typed for ' + y + '.'),
      boxes,
    );
  }
  function deptCard(from, to, title, site, s0) {
    const s = s0 || deptSum(from, to, site);
    if (!s) return null;
    const pc = n => (n == null ? '' : n + '%');
    return h(
      'div',
      { class: 'card deptcard' },
      h('h2', null, 'Sales by department' + (title ? ', ' + title : '')),
      h(
        'table',
        { class: 'tbl' },
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            ['Department', 'Sales', 'Share', 'Margin (est.)'].map(t => h('th', null, t)),
          ),
        ),
        h(
          'tbody',
          null,
          s.rows.map(x =>
            h(
              'tr',
              null,
              h('td', { 'data-l': 'Department' }, x.n),
              h('td', { 'data-l': 'Sales' }, money(x.amt)),
              h('td', { 'data-l': 'Share' }, pc(x.share)),
              h('td', { 'data-l': 'Margin (est.)' }, x.gross == null ? '' : money(x.gross) + ' at ' + x.m + '%'),
            ),
          ),
        ),
      ),
      h(
        'p',
        { class: 'small' },
        'Margin from your departments: about ' +
          money(s.gross) +
          (s.pct != null ? ' (' + s.pct + '% of these sales)' : '') +
          (s.year
            ? '. Typed as year totals, sales before tax. '
            : '. Split typed on ' +
              plural(s.days, 'day') +
              (s.of > s.days ? ' of ' + s.of : '') +
              ', sales before tax. '),
        h('a', { href: '#/sales/depts' }, 'Departments and margins ›'),
      ),
    );
  }
  // The boxes on Today's sales: one per department, folded; open when the day has a split
  function deptBoxes(e, dr) {
    const L = deptsOf(S().site),
      val = id => String((dr ? (dr.dept || {})[id] : e && e.dept ? e.dept[id] : '') || ''),
      open = L.some(x => val(x.id) !== ''),
      say = h('p', { class: 'small deptsay', 'aria-live': 'polite' });
    const d = h(
      'details',
      { class: 'deptsplit', open: open || null },
      h('summary', null, 'Split by department (optional)'),
      h('p', { class: 'small muted' }, "Sales before tax, from your register's sales by department or product type."),
      L.map(x =>
        h(
          'label',
          { class: 'f' },
          x.n + ' ($)' + (x.tax === false ? ' · not taxed' : ''),
          h('input', { type: 'text', inputmode: 'decimal', name: 'dp_' + x.id, value: val(x.id) }),
        ),
      ),
      say,
      h('p', { class: 'small' }, h('a', { href: '#/sales/depts' }, 'Rename or add departments ›')),
    );
    d.upd = f => {
      const t = A.amt((f.querySelector('input[name=total]') || {}).value) || 0,
        s = r2(L.reduce((a, x) => a + (A.amt(f.querySelector('input[name=dp_' + x.id + ']').value) || 0), 0));
      say.textContent = !(s > 0)
        ? ''
        : 'Departments: ' +
          money(s) +
          (t > 0 ? ' of the ' + money(t) + ' total' : '') +
          (t > 0 && s > t + 0.005 ? '. That is more than the total: check them.' : '.');
    };
    return d;
  }
  // #/sales/depts: the owner names the departments, says which are taxed and their usual margin
  function deptEditor() {
    const L = deptsOf(S().site).map(x => Object.assign({}, x)),
      used = new Set(
        Object.values(daysOf(S().site))
          .filter(x => x && x.dept)
          .flatMap(x => Object.keys(x.dept)),
      ),
      c = h('div', { class: 'card depteditor', id: 'depteditor' }),
      msg = h('p', { class: 'small', role: 'status' });
    const draw = () => {
      c.replaceChildren(
        ...[
          h('h2', null, 'Departments and margins'),
          h(
            'p',
            { class: 'small' },
            "Used only for the optional split on Today's sales. Margin: what you keep of the price after the item cost (a starter guess until you change it).",
          ),
          L.map((x, i) =>
            h(
              'div',
              { class: 'row deptrow' },
              h(
                'label',
                { class: 'f' },
                'Name',
                h('input', { type: 'text', value: x.n, maxlength: '30', oninput: ev => (x.n = ev.target.value) }),
              ),
              h(
                'label',
                { class: 'f' },
                'Margin %',
                h('input', {
                  type: 'text',
                  inputmode: 'decimal',
                  value: x.m == null ? '' : String(x.m),
                  oninput: ev => (x.m = ev.target.value),
                }),
              ),
              h(
                'label',
                { class: 'checkrow' },
                h('input', {
                  type: 'checkbox',
                  checked: x.tax !== false || null,
                  onchange: ev => (x.tax = ev.target.checked),
                }),
                'Taxed',
              ),
              used.has(x.id)
                ? null
                : h(
                    'button',
                    {
                      class: 'btn ghost sm',
                      type: 'button',
                      'aria-label': 'Remove ' + (x.n || 'department'),
                      onclick: () => (L.splice(i, 1), draw()),
                    },
                    '✕',
                  ),
            ),
          ),
          L.length < 8
            ? h(
                'button',
                {
                  class: 'btn ghost sm',
                  type: 'button',
                  onclick: () => (L.push({ id: 'd' + Date.now().toString(36), n: '', tax: true, m: 50 }), draw()),
                },
                '+ Add a department',
              )
            : null,
          A.taxDiffer(),
          isOwner()
            ? h(
                'div',
                { class: 'row' },
                h(
                  'button',
                  {
                    class: 'btn',
                    type: 'button',
                    onclick: () => {
                      const out = [];
                      for (const x of L) {
                        const n = String(x.n || '').trim(),
                          m = x.m === '' || x.m == null ? null : A.amt(String(x.m));
                        if (!n) continue;
                        if (m != null && (Number.isNaN(m) || m < 0 || m >= 100))
                          return toast(n + ': margin is a percent under 100, like 45.');
                        out.push({ id: x.id, n: n.slice(0, 30), tax: x.tax !== false, m });
                      }
                      if (!out.length) return toast('Keep at least one department.');
                      box(S().site).depts = out;
                      A.save();
                      msg.textContent = 'Saved ✓';
                      toast('Departments saved: ' + out.map(x => x.n).join(', ') + '.');
                    },
                  },
                  'Save departments',
                ),
                msg,
              )
            : h('p', { class: 'small muted' }, 'The owner changes these.'),
        ]
          .flat()
          .filter(Boolean),
      );
    };
    draw();
    return c;
  }

  // ---------- fixp12 (p27): a monthly sales goal (owner and managers) ----------
  // cashflow[site].goal = {amt, dept, pct, at, by}: the same goal each month until changed. Progress from Money's month
  // sales (thisMonth) and the department split. On Money (with the box to set it) and on Today once set.
  const goalOf = () => ((S().cashflow || {})[S().site] || {}).goal || null;
  async function goalNow() {
    const g = goalOf();
    if (!g || !(g.amt > 0 || g.pct > 0)) return null;
    const t = today(),
      first = t.slice(0, 8) + '01',
      m = await thisMonth(false).catch(() => null),
      sales = m ? r2(m.sales || 0) : 0,
      ds = deptSum(first, addDays(t, 1), S().site),
      // fixp13 (p27): 'not:<id>' = everything but that department ("Not books")
      nid = String(g.dept || '').startsWith('not:') ? g.dept.slice(4) : null,
      dr = g.dept && ds ? ds.rows.find(x => x.id === (nid || g.dept)) : null,
      dn0 = (deptsOf(S().site).find(x => x.id === (nid || g.dept)) || {}).n || '',
      dn = nid && dn0 ? 'Not ' + dn0.toLowerCase() : dn0,
      last = +new Date(+t.slice(0, 4), +t.slice(5, 7), 0).getDate(),
      day = +t.slice(8, 10),
      have = typed(t, addDays(t, 1), S().site).length ? day : day - 1, // today counts once it is typed
      pace = have > 0 && sales > 0 ? Math.round((sales / have) * last) : null;
    return {
      g,
      name: new Date(t + 'T12:00:00').toLocaleString('en-US', { month: 'long' }),
      sales,
      pace,
      dn,
      share: nid
        ? ds
          ? Math.round(10 * (100 - (dr ? dr.share : 0))) / 10
          : null
        : dr
          ? dr.share
          : g.dept && ds
            ? 0
            : null,
      days: ds ? ds.days : 0,
    };
  }
  const goalText = x =>
    [
      x.g.amt > 0 ? x.name + ': ' + whole(x.sales) + ' of ' + whole(x.g.amt) : null,
      x.g.pct > 0 && x.dn
        ? x.share != null
          ? x.dn + ': ' + x.share + '% of sales (goal ' + x.g.pct + '%)'
          : x.dn + ' goal ' + x.g.pct + "% of sales: type the split by department on Today's sales to see it"
        : null,
    ].filter(Boolean);
  function goalCard(onMoney) {
    if (!isMgr()) return null;
    const g = goalOf();
    if (!onMoney && !(g && (g.amt > 0 || g.pct > 0))) return null;
    const c = h('div', { class: 'card goalcard', id: 'goalcard' }),
      body = h('div', null, g ? h('p', { class: 'small muted' }, 'Adding up…') : null);
    const L = deptsOf(S().site),
      amt = h('input', { type: 'text', inputmode: 'decimal', name: 'goalamt', value: g && g.amt ? String(g.amt) : '' }),
      sel = h(
        'select',
        { name: 'goaldept' },
        h('option', { value: '' }, 'No department goal'),
        L.length > 1
          ? h(
              'option',
              { value: 'not:' + L[0].id, selected: g && g.dept === 'not:' + L[0].id ? '' : null },
              'Everything but ' + L[0].n,
            )
          : null,
        L.map(x => h('option', { value: x.id, selected: g && g.dept === x.id ? '' : null }, x.n)),
      ),
      pct = h('input', { type: 'text', inputmode: 'decimal', name: 'goalpct', value: g && g.pct ? String(g.pct) : '' }),
      msg = h('span', { class: 'small', role: 'status' });
    const set = h(
      'details',
      { class: 'goalset', open: (onMoney && (!g || A.param() === 'goal')) || null },
      h('summary', null, g ? 'Change the goal' : 'Set a monthly sales goal'),
      h('label', { class: 'f' }, 'Sales goal each month ($)', amt),
      h(
        'div',
        { class: 'row' },
        h('label', { class: 'f' }, 'And a share for', sel),
        h('label', { class: 'f' }, 'Share goal (%)', pct),
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              const a = amt.value.trim() === '' ? 0 : A.amt(amt.value),
                p = pct.value.trim() === '' ? 0 : A.amt(pct.value);
              if (Number.isNaN(a) || a < 0) return toast('Sales goal: numbers only, like 22000.');
              if (Number.isNaN(p) || p < 0 || p > 100) return toast('Share goal: a percent, like 20.');
              if (p > 0 && !sel.value) return toast('Pick the department for the share goal.');
              const bx = box(S().site);
              if (!(a > 0) && !(p > 0)) delete bx.goal;
              else
                bx.goal = {
                  amt: r2(a),
                  dept: p > 0 ? sel.value : '',
                  pct: p,
                  at: new Date().toISOString(),
                  by: (A.me && A.me()) || S().tier,
                };
              A.save();
              msg.textContent = 'Saved ✓';
              toast(bx.goal ? 'Goal saved. Money and Today show how it is going.' : 'Goal taken off.');
              A.route();
            },
          },
          'Save goal',
        ),
        msg,
      ),
    );
    c.append(
      h('h2', null, '🎯 Monthly goal'),
      body,
      onMoney ? set : h('p', { class: 'small' }, h('a', { href: '#/money/goal' }, 'Change the goal ›')),
    );
    if (g)
      goalNow().then(x => {
        if (!x) return body.replaceChildren();
        const pc = x.g.amt > 0 ? Math.min(100, Math.round((100 * x.sales) / x.g.amt)) : null;
        body.replaceChildren(
          ...goalText(x).map((t, i) => h('p', { class: i ? 'small' : null }, i ? t : h('b', null, t))),
          pc != null
            ? h(
                'div',
                { class: 'meter', role: 'img', 'aria-label': pc + '% of the goal' },
                h('i', { style: 'width:' + pc + '%' }),
              )
            : '',
          x.g.amt > 0 && x.pace
            ? h(
                'p',
                { class: 'small muted' },
                'At this pace: about ' + whole(x.pace) + ' by the end of ' + x.name + '.',
              )
            : '',
        );
      });
    if (onMoney && A.param() === 'goal') setTimeout(() => c.scrollIntoView({ block: 'start' }), 300);
    return c;
  }
  A.goalCard = () => goalCard(false);

  function form(d) {
    draftsMine();
    const split = svcSplit();
    const e = daysOf(S().site)[d],
      rung = rungOf(S().site)[d],
      dk = S().site + '|' + d,
      dr = drafts[dk];
    // fixp3 (p08): what the gift card list says for this day. A day not saved yet starts with it (change it if wrong).
    const ga = giftDay(d),
      gl = { gcSold: ga.sold, gcPaid: ga.used },
      gcOn = (A.viewOn && A.viewOn('gift')) || !!(e && (e.gcSold || e.gcPaid)) || ga.sold > 0 || ga.used > 0;
    const inp = (k, label, help) =>
      h(
        'label',
        { class: 'f', style: !gcOn && gl[k] != null ? 'display:none' : null },
        label,
        h('input', {
          type: 'text', // Dec 27 (a02): takes "1,250" and "$1,250"
          name: k,
          inputmode: 'decimal',
          // an estimated sales tax is worked out again from the total, so it is shown as the suggestion, not typed
          value: dr
            ? dr[k] || ''
            : e && e[k] != null && !(k === 'tax' && e.taxEst)
              ? String(e[k])
              : !e && gl[k] > 0
                ? String(gl[k])
                : '',
        }),
        help ? h('span', { class: 'small muted' }, help) : null,
      );
    // One line under the gift card boxes: the list's numbers, and "Use these" when the boxes say something else
    const gcSay = h('p', { class: 'small gcday', hidden: true });
    const gcUpd = () => {
      if (!(ga.sold > 0 || ga.used > 0)) return;
      const bx = k => f.querySelector('input[name=' + k + ']'),
        same = ['gcSold', 'gcPaid'].every(k => Math.abs((A.amt(bx(k).value) || 0) - gl[k]) < 0.005);
      gcSay.hidden = false;
      gcSay.replaceChildren(
        'Gift card list for ' +
          dayLabel(d) +
          ': ' +
          money(ga.sold) +
          ' sold, ' +
          money(ga.used) +
          ' paid with cards' +
          (same ? ' (in the boxes above).' : '. '),
        same
          ? ''
          : h(
              'button',
              {
                class: 'btn sm ghost',
                type: 'button',
                onclick: () => {
                  ['gcSold', 'gcPaid'].forEach(k => (bx(k).value = gl[k] > 0 ? String(gl[k]) : ''));
                  bx('gcSold').dispatchEvent(new Event('input', { bubbles: true }));
                },
              },
              'Use these',
            ),
      );
    };
    // Wave 8 (zv319 #2; council r125 A): sales tax left empty is shown as an estimate at the store's rate, labelled,
    // and saved that way unless the owner types their own or ticks "No sales tax on these". With no rate known
    // (outside Wisconsin), it says "can't tell yet" and Money asks for the rate.
    const taxSay = h('p', { class: 'small taxest', 'aria-live': 'polite' }),
      noTax = h('input', { type: 'checkbox', name: 'noTax', checked: (dr ? dr.noTax : e && e.noTax) ? '' : null });
    // A register report often shows sales before tax. Ticked: the sales tax is added to the typed number, and the day is
    // saved with tax in it, as always.
    const preTax = h('input', { type: 'checkbox', name: 'preTax', checked: dr && dr.preTax ? '' : null }),
      preSay = h('p', { class: 'small presay', 'aria-live': 'polite' }),
      preBox = h(
        'div',
        { class: 'pretax' },
        h('label', { class: 'small' }, preTax, ' This number is before sales tax'),
        preSay,
      ),
      // the sales tax to add: typed, or worked out at the store's rate; null when no rate is known
      addTax = x => {
        const pct = storeTaxPct(S().site);
        return x.tax != null
          ? x.tax
          : pct == null
            ? null
            : r2((Math.max(0, (+x.total || 0) - (+x.refunds || 0) - (+x.untaxed || 0) - (+x.gcSold || 0)) * pct) / 100);
      },
      boxNum = k => A.amt(f.querySelector('input[name=' + k + ']').value) || 0,
      // the total with tax, from what is in the boxes now
      fullTotal = () => {
        const t = boxNum('total');
        if (!preTax.checked || noTax.checked) return t;
        const tx = f.querySelector('input[name=tax]').value.trim(),
          x = { total: t, refunds: boxNum('refunds'), untaxed: boxNum('untaxed'), gcSold: boxNum('gcSold') };
        if (tx !== '') x.tax = A.amt(tx) || 0;
        return r2(t + (addTax(x) || 0));
      },
      preUpd = () => {
        const t = boxNum('total'),
          all = fullTotal();
        preSay.textContent =
          !preTax.checked || !(t > 0)
            ? ''
            : noTax.checked
              ? 'No sales tax to add: ' + money(t) + ' is saved.'
              : all > t
                ? money(t) + ' + ' + money(all - t) + ' sales tax = ' + money(all) + ' customers paid. Saved that way.'
                : 'Type the sales tax in its box below, so it can be added.';
        preSay.hidden = !preSay.textContent;
      };
    // the Cash typed here beside the cash sales on that day's drawer count: a note, never a stop
    const cashSay = h('p', { class: 'small cashday', 'aria-live': 'polite', hidden: true }),
      dCash = A.tillDayCash ? A.tillDayCash(d) : null,
      cashUpd = () => {
        const c = boxNum('cash'),
          near = v => Math.abs(c - v) < 0.5;
        cashSay.hidden =
          !dCash ||
          !(c > 0) ||
          [0, boxNum('tips')].some(t => near(dCash.sales + t) || near(dCash.sales - dCash.refunds + t));
        cashSay.textContent = cashSay.hidden
          ? ''
          : 'The drawer count for ' +
            dayLabel(d) +
            ' has ' +
            money(dCash.sales) +
            ' in cash sales. You typed ' +
            money(c) +
            '. Worth a look; you can save either way.';
      };
    const taxBox = h('div', null, taxSay, h('label', { class: 'small' }, noTax, ' No sales tax on any of it'));
    const ccSay = h('p', { class: 'small warnc ccoff', 'aria-live': 'polite' });
    const ccUpd = () => {
      const x = {};
      ['total', 'cash', 'card', 'tips', 'gcPaid'].forEach(k => {
        const v = f.querySelector('input[name=' + k + ']').value.trim();
        if (v !== '') x[k] = r2(A.amt(v));
      });
      if (x.total != null) x.total = fullTotal();
      ccSay.textContent = ccOff(x);
      ccSay.hidden = !ccSay.textContent;
    };
    const taxUpd = () => {
      const tb = f.querySelector('input[name=tax]'),
        x = {
          total: fullTotal(),
          refunds: A.amt(f.querySelector('input[name=refunds]').value) || 0,
          untaxed: A.amt(f.querySelector('input[name=untaxed]').value) || 0,
          gcSold: A.amt(f.querySelector('input[name=gcSold]').value) || 0,
        },
        pct = storeTaxPct(S().site),
        g = taxGuess(x, pct),
        ts = A.taxState ? A.taxState() : { wi: true, label: 'Wisconsin' };
      tb.placeholder = g ? g.toFixed(2) : '';
      // fixp10 (p24): a saved day with its own sales tax, reopened: when gift cards sold, refunds or the part not taxed
      // change, the old tax no longer fits. Worked out again at that day's own rate (old tax x new taxed part / old),
      // and asked, never changed by itself.
      const base = o => (+o.total || 0) - (+o.refunds || 0) - (+o.untaxed || 0) - (+o.gcSold || 0),
        was = e && e.tax > 0 && !e.taxEst && !noTax.checked && A.amt(tb.value) === +e.tax ? +e.tax : null,
        nb = base(x),
        now = was != null && base(e) > 0 && nb >= 0 && Math.abs(nb - base(e)) >= 0.01 ? r2((was * nb) / base(e)) : null;
      if (now != null && Math.abs(now - was) >= 0.01) {
        taxSay.replaceChildren(
          'Tax was ' + money(was) + ' for the old totals; now about ' + money(now) + '. ',
          h(
            'button',
            {
              class: 'btn sm ghost taxredo',
              type: 'button',
              onclick: () => {
                tb.value = now.toFixed(2);
                tb.dispatchEvent(new Event('input', { bubbles: true }));
              },
            },
            'Use the new one',
          ),
        );
        return;
      }
      taxSay.textContent = noTax.checked
        ? 'No sales tax taken out: all of it counts as sales.'
        : tb.value !== '' || !(x.total > 0)
          ? ''
          : g != null
            ? 'About ' +
              money(g) +
              ' of it is sales tax (estimate at ' +
              pct +
              '%, ' +
              (ts.wi || ts.picked ? ts.label : 'your state') +
              (x.untaxed > 0 ? ', leaving out the ' + money(x.untaxed) + ' not taxed' : '') +
              (x.gcSold > 0 ? ', leaving out ' + money(x.gcSold) + ' of gift cards sold' : '') +
              '). Saved that way unless you type your own.'
            : "Sales tax: can't tell yet. Type it from your register report, or tick No sales tax. Money asks for your rate.";
    };
    const ask = h('div', { class: 'msg small warn salesask', role: 'alert', hidden: true });
    const dpt = deptBoxes(e, dr); // fixp12 (p27): the optional split by department
    const f = h(
      'form',
      {
        class: 'card',
        onsubmit: ev => {
          ev.preventDefault();
          const fd = new FormData(f),
            day = String(fd.get('d') || '');
          if (!/^\d{4}-\d\d-\d\d$/.test(day)) return toast('Pick the day first.');
          if (day > today()) return toast('That day has not happened yet.');
          if (split)
            for (const k of ['svc', 'prod']) {
              const v = A.amt(fd.get(k));
              if (Number.isNaN(v) || v < 0)
                return toast((k === 'svc' ? 'Services' : 'Products') + ': numbers only, like 1250.50');
            }
          const x = {};
          for (const [k, l] of FIELDS) {
            const v = A.amt(fd.get(k));
            if (Number.isNaN(v) || v < 0) return toast(l.replace(' ($)', '') + ': numbers only, like 1250.50');
            if (v != null) x[k] = r2(v);
          }
          if (x.total == null || !(x.total >= 0))
            return toast(split ? 'Type the services and the products taken in.' : 'Type the total taken in.');
          // fixp12 (p27): the split by department, optional; before tax, so it can't be more than the total
          const dp = {};
          for (const dd of deptsOf(S().site)) {
            const v = A.amt(fd.get('dp_' + dd.id));
            if (Number.isNaN(v) || v < 0) return toast(dd.n + ': numbers only, like 1250.50');
            if (v > 0) dp[dd.id] = r2(v);
          }
          if (r2(Object.values(dp).reduce((a, v) => a + v, 0)) > x.total + 0.005)
            return toast('The departments add up to more than the total. Check the numbers.');
          if (Object.keys(dp).length) x.dept = dp;
          if (x.untaxed > x.total) return toast('The part not taxed is more than the total. Check the numbers.');
          if (!(x.untaxed > 0)) delete x.untaxed;
          // fixp3 (p08): gift cards are parts of the total
          if (r2((x.gcSold || 0) + (x.untaxed || 0)) > x.total)
            return toast('Gift cards sold are more than the total. The total has them in it: check the numbers.');
          // typed before tax: the tax goes on top, and the day is kept the way every other day is
          if (fd.get('preTax') && !fd.get('noTax')) {
            const g = addTax(x);
            if (g == null)
              return toast('Type the sales tax too, so it can be added. Or untick "This number is before sales tax".');
            if (x.tax == null) x.taxEst = true;
            x.tax = g;
            x.total = r2(x.total + g);
          }
          if (x.gcPaid > r2(x.total + (x.tips || 0)))
            return toast('Paid with gift cards is more than the total. Check the numbers.');
          ['gcSold', 'gcPaid'].forEach(k => !(x[k] > 0) && delete x[k]);
          if (fd.get('noTax')) {
            delete x.tax;
            x.noTax = true;
          } else if (x.tax == null) {
            const g = taxGuess(x, storeTaxPct(S().site));
            if (g == null) x.taxAsk = true;
            else {
              x.tax = g;
              x.taxEst = true;
            }
          }
          // w32 (a04): a day before the opening day; (a06) refunds much bigger than usual. Asked once, never blocked.
          const sig = day + '|' + x.total + '|' + (x.refunds || 0) + '|' + (x.tips || 0);
          if (f.dataset.sure !== sig) {
            const op = (S().tax || {}).opened,
              // fixw35 (a04, a06): tips more than the total: the total probably went in the Tips box
              big =
                x.tips > 0 && x.tips > x.total
                  ? 'Tips (' + money(x.tips) + ') are more than the total (' + money(x.total) + ').'
                  : bigRefund(x, day);
            if ((op && day < op) || big) {
              const md = v => A.fmtDate(v).replace(/, \d{4}$/, ''),
                go = () => {
                  f.dataset.sure = sig;
                  ask.hidden = true;
                  f.requestSubmit();
                };
              ask.replaceChildren(
                h(
                  'p',
                  null,
                  op && day < op ? md(day) + ' is before your opening day (' + md(op) + ').' : big + ' Is that right?',
                ),
                h(
                  'div',
                  { class: 'row' },
                  h(
                    'button',
                    { class: 'btn sm', type: 'button', onclick: go },
                    op && day < op ? 'Save anyway' : 'Yes, save',
                  ),
                  op && day < op && isOwner()
                    ? h(
                        'button',
                        {
                          class: 'btn ghost sm',
                          type: 'button',
                          onclick: () => {
                            S().tax.opened = day;
                            A.save();
                            go();
                          },
                        },
                        'Change opening day to ' + md(day),
                      )
                    : op && day < op
                      ? null
                      : h(
                          'button',
                          { class: 'btn ghost sm', type: 'button', onclick: () => (ask.hidden = true) },
                          'Let me check',
                        ),
                ),
              );
              ask.hidden = false;
              ask.scrollIntoView({ block: 'center' });
              return;
            }
          }
          delete f.dataset.sure;
          // w36 (a07): a day in a closed month asks in the page first (Save anyway / Cancel)
          const cAsk =
            f.dataset.closedOk !== sig && A.closedAsk(day, () => ((f.dataset.closedOk = sig), f.requestSubmit()));
          if (cAsk) {
            f.querySelectorAll('.closedask').forEach(x => x.remove());
            ask.after(cAsk);
            cAsk.scrollIntoView({ block: 'center' });
            return;
          }
          delete f.dataset.closedOk;
          x.at = new Date().toISOString();
          const was = daysOf(S().site)[day];
          // zv313 #2: a day from Square's Net Sales already has its returns out. Typing them in Refunds takes them off twice.
          if (
            x.refunds &&
            isNetDay(was) &&
            !confirm(
              'Refunds are already out of this day: it came from Net Sales' +
                (was.returned ? ', with ' + money(was.returned) + ' in returns' : '') +
                '. Take ' +
                money(x.refunds) +
                ' off again? Only if these are other refunds.',
            )
          )
            return toast('Not saved. Clear Refunds, then Save.');
          if (was) KEEP.forEach(k => was[k] != null && (x[k] = was[k]));
          A.closedChange(day, net(x) - (was ? net(was) : 0), 'sales');
          box(S().site).days[day] = x;
          // w31 (a06): the closing step "Type today's register total" ticks itself
          if (day === today() && A.autoTick) A.autoTick('close', /register total/i, (A.me && A.me()) || S().tier);
          // saved on the day they were moved to: the copy left on the first day goes too, if nobody changed it
          const dn = drafts[S().site + '|' + day],
            od = dn && dn.from && drafts[dn.from];
          if (od && FIELDS.every(([k]) => (od[k] || '') === (dn[k] || ''))) delete drafts[dn.from];
          delete drafts[S().site + '|' + day];
          A.save();
          // zv313 #4: card and cash from the register have tips in them; the total doesn't. Wave 8 (zv321): cash and
          // card that add up to the total without tips are fine too: say back how it was read. The total never changes.
          const both = x.cash != null && x.card != null,
            cc = both ? r2(x.cash + x.card + (x.gcPaid || 0)) : 0,
            apart = both && x.tips && Math.abs(cc - x.total) <= 0.01,
            off = ccOff(x);
          toast(
            (was ? 'Changed. ' : 'Saved. ') +
              money(net(x)) +
              ' for the books on ' +
              A.fmtDate(day) +
              '.' +
              (x.taxEst
                ? ' About ' + money(x.tax) + ' sales tax taken out (estimate). Change it if you know it.'
                : '') +
              (x.taxAsk ? " Sales tax: can't tell yet. Type your rate on Money." : '') +
              (apart
                ? ' Cash and card add up to the total, ' +
                  money(cc) +
                  ', so the ' +
                  money(x.tips) +
                  ' in tips is on top of them.'
                : off
                  ? ' ' + off
                  : ''),
          );
          // wave 10 (zv334 #4): typing several past days, the form moves on to the next day not typed yet, not today
          const nx = addDays(day, 1);
          location.hash = day < today() && !daysOf(S().site)[nx] ? '#/sales/' + nx : '#/sales';
          A.route();
        },
      },
      h('h2', null, e ? 'Change ' + A.fmtDate(d) : 'Sales for one day'),
      rung
        ? h(
            'p',
            { class: 'msg' },
            'This app rang up ' + money(rung.total) + ' on ' + A.fmtDate(d) + '. ',
            e
              ? 'The total typed here is used instead. Take this day out to go back to the receipts.'
              : 'It counts already. Type a total only to replace it, like when another register was used too. ',
            e ? null : h('a', { href: '#/receipts/' + d }, 'See the receipts'),
          )
        : null,
      h(
        'label',
        { class: 'f' },
        'Day',
        h('input', {
          type: 'date',
          name: 'd',
          value: d,
          max: today(),
          onchange: ev => {
            // Anchor 2 (a04): fixing the Day after typing showed empty boxes. A day with nothing on it yet takes the
            // typed numbers along (still not saved); a day already typed or saved keeps its own.
            const nd = ev.target.value,
              nk = S().site + '|' + nd;
            // Dec 27 anchor 9 (a04): a day after today snapped back without a word
            if (nd > today()) {
              ev.target.value = d;
              return toast('You can type sales for today or earlier.');
            }
            if (drafts[dk] && nd && !daysOf(S().site)[nd] && !drafts[nk]) {
              drafts[nk] = Object.assign({}, drafts[dk], { from: dk });
              toast('Your numbers came along to ' + A.fmtDate(nd) + '. Not saved yet: check them, then tap Save.');
            } else if (drafts[dk])
              toast('Not saved yet: your numbers stay with ' + A.fmtDate(d) + '. Go back to that day to save them.');
            // Dec 27 (a04): open the new day now, so the next box typed is on its form (a number typed before the
            // redraw went to the old day and the total came back empty).
            location.hash = '#/sales/' + nd;
            A.route();
          },
        }),
      ),
      A.closedWarn(d) ? h('p', { class: 'small warnc closedwarn' }, A.closedWarn(d)) : null,
      // Dec 27 (a04): a day marked closed (the Close card's list, the Schedule's closed days) says so here
      !e && !rung && isShut(d)
        ? (() => {
            // w32 (a05): someone worked that day, so Money still asks: type the sales, or save it as no sales
            const w = workedNoSales().find(x => x.d === d);
            return w
              ? h(
                  'p',
                  { class: 'msg warn dayshut' },
                  'Marked closed on ' + A.fmtDate(d) + ', but ' + whoSay(w.who) + ' worked. Type the sales, or ',
                  h(
                    'button',
                    { class: 'btn sm ghost', type: 'button', onclick: () => noSalesDay(d) },
                    'Closed: no sales',
                  ),
                )
              : h(
                  'p',
                  { class: 'msg dayshut' },
                  '✓ Marked closed on ' + A.fmtDate(d) + '. Money does not count it as missing. ',
                  h(
                    'button',
                    { class: 'btn sm ghost', type: 'button', onclick: () => markShut(d, false) },
                    'It was open',
                  ),
                );
          })()
        : null,
      dr
        ? h(
            'p',
            { class: 'msg warn salesdraft' },
            'Not saved yet: these are the numbers you typed for ' + A.fmtDate(d) + '. Tap Save to keep them. ',
            h(
              'button',
              {
                class: 'btn sm ghost',
                type: 'button',
                onclick: () => {
                  delete drafts[dk];
                  A.route();
                },
              },
              'Clear them',
            ),
          )
        : null,
      FIELDS.map(([k, l, hp, g]) => [
        g ? h('h3', { class: 'fgroup' }, g) : null,
        split && k === 'total'
          ? [splitBoxes(inp(k, l, hp), inp('untaxed', '', '')), preBox, dpt]
          : k === 'total'
            ? [inp(k, l, hp), preBox, dpt]
            : split && k === 'untaxed'
              ? null
              : k === 'tax'
                ? [inp(k, l, hp), taxBox]
                : k === 'untaxed'
                  ? untaxedBox(inp, l, hp)
                  : k === 'gcSold'
                    ? [inp(k, l, hp), gcSay]
                    : inp(k, l, hp),
      ]),
      ccSay,
      cashSay,
      ask,
      // Dec 27 (a04): what is saved for this day, in sight while you type over it
      e
        ? h(
            'p',
            { class: 'small muted savedline' },
            'Saved for ' +
              A.fmtDate(d) +
              ': ' +
              ['total', 'tips', 'cash', 'card', 'gcPaid', 'gcSold']
                .filter(k => e[k] != null)
                .map(k => (({ gcPaid: 'gift cards used', gcSold: 'gift cards sold' })[k] || k) + ' ' + money(e[k]))
                .join(' · ') +
              '.',
          )
        : null,
      isNetDay(e)
        ? h(
            'p',
            { class: 'msg warn netret' },
            'This day came from Net Sales: ' +
              (e.returned ? money(e.returned) + ' in returns are' : 'returns are') +
              ' already out of the total. Leave Refunds empty unless there were other refunds.',
          )
        : null,
      h(
        'p',
        { class: 'small muted' },
        'For the books = total - refunds - sales tax' +
          (gcOn ? ' - gift cards sold' : '') +
          '. One line per day: saving the same day again changes it.',
      ),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn', type: 'submit' }, e ? 'Save changes' : 'Save'),
        // w29 (a02): the day it saves for, in sight beside Save (a total once went on today while the Day box said otherwise)
        h('span', { class: 'small savingfor', 'aria-live': 'polite' }, 'Saving for ' + dayLabel(d)),
        !e && !rung && !isShut(d) && d <= today() && (isOwner() || (S().shifts || {}).v === 1)
          ? h(
              'button',
              { class: 'btn ghost shutday', type: 'button', onclick: () => markShut(d, true) },
              'Closed that day',
            )
          : null,
        e
          ? h(
              'button',
              {
                class: 'btn ghost',
                type: 'button',
                onclick: () => {
                  const site = S().site,
                    old = daysOf(site)[d];
                  A.closedChange(d, -net(old), 'sales taken out');
                  delete box(site).days[d];
                  delete drafts[dk];
                  A.save();
                  location.hash = '#/sales';
                  A.route();
                  A.undoToast(A.fmtDate(d) + ' taken out.', () => {
                    box(site).days[d] = old;
                    A.save();
                    A.route();
                  });
                },
              },
              'Take this day out',
            )
          : null,
      ),
    );
    f.addEventListener('input', taxUpd);
    f.addEventListener('input', ccUpd);
    f.addEventListener('input', gcUpd);
    f.addEventListener('input', preUpd);
    f.addEventListener('input', cashUpd);
    // keep what is typed with this day (not the Day box itself: changing it opens the other day)
    f.addEventListener('input', ev => {
      if (ev.target.name === 'd') {
        const v = ev.target.value;
        if (/^\d{4}-\d\d-\d\d$/.test(v)) f.querySelector('.savingfor').textContent = 'Saving for ' + dayLabel(v);
        return;
      }
      const o = {};
      FIELDS.forEach(([k]) => (o[k] = f.querySelector('input[name=' + k + ']').value));
      o.noTax = noTax.checked;
      o.preTax = preTax.checked;
      o.dept = {};
      f.querySelectorAll('input[name^=dp_]').forEach(b => b.value !== '' && (o.dept[b.name.slice(3)] = b.value));
      drafts[dk] = o;
      dpt.upd(f);
    });
    taxUpd();
    ccUpd();
    gcUpd();
    preUpd();
    cashUpd();
    dpt.upd(f);
    return f;
  }
  function list() {
    const all = typed('0000', '9999', S().site),
      t = today(),
      rung = all.some(x => x.rung),
      mo = typed(t.slice(0, 8) + '01', addDays(t, 1), S().site);
    if (!all.length)
      return h(
        'div',
        { class: 'card' },
        h('h2', null, 'Days typed so far'),
        h('p', { class: 'muted' }, 'None yet. Type today above, or bring in earlier days below.'),
      );
    const name = new Date(t + 'T12:00:00').toLocaleDateString('en-US', { month: 'long' }),
      tipsOn = all.some(x => x.tips),
      ccOn = all.some(x => x.cash != null || x.card != null), // anchor 10 (a08): how people paid, per day
      ret = r2(mo.reduce((a, x) => a + (+x.refunds || 0) + (+x.returned || 0), 0)),
      tips = r2(mo.reduce((a, x) => a + (+x.tips || 0), 0)),
      cols = 5 + (ccOn ? 2 : 0) + (tipsOn ? 1 : 0),
      shown = all.slice(-40),
      have = new Set(shown.map(x => x.d)),
      rows = shown.slice();
    // w33 (a04): closed days (marked closed, or the store's regular closed days) between the first day shown and today
    for (let d = shown[0].d; d <= t; d = addDays(d, 1)) if (!have.has(d) && shutDay(d)) rows.push({ d, shut: true });
    rows.sort((a, b) => b.d.localeCompare(a.d));
    return h(
      'div',
      { class: 'card' },
      h('h2', null, rung ? 'Days so far' : 'Days typed so far'),
      h(
        'p',
        null,
        name + ' so far: ',
        h('b', null, money(sum(mo))),
        ' for the books, from ' + plural(mo.length, 'day') + '.',
        // zv313 #3: returns are a number the owner watches, even when the other register already took them out
        ret ? ' Refunds and returns: ' + money(ret) + ' (already taken off).' : '',
        tips ? ' Tips passed to staff: ' + money(tips) + ' (not sales).' : '',
      ),
      h(
        'div',
        { class: 'tablewrap' },
        h(
          'table',
          { class: 't daystack' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              ['Day', 'Total']
                .concat(ccOn ? ['Cash', 'Card'] : [], ['Refunds', 'Sales tax'], tipsOn ? ['Tips'] : [], [
                  'For the books',
                ])
                .map(x => h('th', null, x)),
            ),
          ),
          h(
            'tbody',
            null,
            rows.map(x =>
              x.shut
                ? // w33 (a04): a closed day with no sales is listed too, so a gap never looks like a lost day
                  h(
                    'tr',
                    { class: 'dayshut' },
                    h('td', { 'data-l': 'Day' }, A.fmtDate(x.d)),
                    h('td', { colspan: String(cols - 1) }, h('span', { class: 'muted' }, 'Closed')),
                  )
                : h(
                    'tr',
                    null,
                    h(
                      'td',
                      { 'data-l': 'Day' },
                      h('a', { href: (x.rung ? '#/receipts/' : '#/sales/') + x.d }, A.fmtDate(x.d)),
                      x.rung ? h('span', { class: 'small muted' }, ' rung up here') : null,
                    ),
                    h(
                      'td',
                      { 'data-l': 'Total' },
                      money(x.total),
                      // w37 (a03): the services / products split, when the day has one
                      x.untaxed > 0
                        ? h(
                            'div',
                            { class: 'small muted daysplit' },
                            (untaxedName() || 'Not taxed') +
                              ' ' +
                              money(x.untaxed) +
                              ' · ' +
                              (untaxedName() ? 'Products' : 'Taxed') +
                              ' ' +
                              money(r2(Math.max(0, (+x.total || 0) - x.untaxed))) +
                              ' (with tax)', // fixw38 (a01): the Weekly summary's Products are before tax
                          )
                        : null,
                    ),
                    ccOn ? h('td', { 'data-l': 'Cash' }, x.cash != null ? money(x.cash) : '—') : null,
                    ccOn ? h('td', { 'data-l': 'Card' }, x.card != null ? money(x.card) : '—') : null,
                    h(
                      'td',
                      { 'data-l': 'Refunds' },
                      x.refunds || x.returned ? money(r2((+x.refunds || 0) + (+x.returned || 0))) : '—',
                      x.returned ? h('span', { class: 'small muted' }, ' already out') : null,
                    ),
                    h('td', { 'data-l': 'Sales tax' }, x.tax ? money(x.tax) : '—'),
                    tipsOn ? h('td', { 'data-l': 'Tips' }, x.tips ? money(x.tips) : '—') : null,
                    h('td', { 'data-l': 'For the books' }, h('b', null, money(x.net))),
                  ),
            ),
          ),
        ),
      ),
      all.length > 40 ? h('p', { class: 'small muted' }, 'The last 40 days. Tax year has every month.') : null,
    );
  }

  // ---------- import: paste or a .csv from another register ----------
  function rowsOf(text) {
    const lines = String(text || '')
      .replace(/\r/g, '')
      .split('\n')
      .filter(l => l.trim());
    if (!lines.length) return [];
    const f = lines[0],
      cnt = c => f.split(c).length - 1,
      sep = cnt('\t') ? '\t' : cnt(';') > cnt(',') ? ';' : ',';
    return lines.map(l => {
      const out = [];
      let cur = '',
        q = false;
      for (let i = 0; i < l.length; i++) {
        const c = l[i];
        if (q) {
          if (c === '"' && l[i + 1] === '"') {
            cur += '"';
            i++;
          } else if (c === '"') q = false;
          else cur += c;
        } else if (c === '"') q = true;
        else if (c === sep) {
          out.push(cur.trim());
          cur = '';
        } else cur += c;
      }
      out.push(cur.trim());
      return out;
    });
  }
  function dateOf(s) {
    s = String(s || '').trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/);
    if (m) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
    if (/[a-z]{3}/i.test(s) && /\d{4}/.test(s)) {
      const d = new Date(s);
      if (!isNaN(d)) return isoDay(d);
    }
    return null;
  }
  function amt(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return null;
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s),
      n = parseFloat(s.replace(/[^\d.]/g, ''));
    return isNaN(n) ? null : r2(neg ? -n : n);
  }
  // Which column is which: by the header names, or date, total, cash, card, refunds, tax in that order.
  function parse(text) {
    const rows = rowsOf(text);
    const out = { days: {}, bad: 0, twice: 0, used: '' };
    if (!rows.length) return out;
    let c,
      body = rows;
    if (dateOf(rows[0][0])) c = { d: 0, total: 1, cash: 2, card: 3, refunds: 4, tax: 5, gross: -1, netc: -1, tips: -1 };
    else {
      const hd = rows[0].map(x =>
          x
            .toLowerCase()
            .replace(/[^a-z ]/g, '')
            .trim(),
        ),
        f = re => hd.findIndex(x => re.test(x));
      c = {
        d: f(/^(date|day|business date|sales date|business day)$/),
        total: f(/^(total|total collected|net total|total sales|amount|amount collected|grand total|total taken in)$/),
        gross: f(/^(gross sales|gross|sales)$/),
        netc: f(/^net sales$/),
        cash: f(/^cash( sales| payments)?$/),
        card: f(/^(card|cards|card sales|card payments|credit card|credit cards|credit)$/),
        refunds: f(/^(refunds?|returns?)$/),
        tax: f(/^(sales tax|tax|taxes|tax collected|sales tax collected)$/),
        tips: f(/^(tips?|tip amount|tips collected|gratuity|gratuities)$/),
      };
      if (c.d < 0) c.d = f(/date|day/);
      body = rows.slice(1);
      // Square's "Total Collected" / "Net Total" already has refunds out: never take them off twice.
      // A "Net Sales" column wins over any total: it is the number Square calls sales.
      if (c.netc >= 0) c.total = c.gross = -1;
      else if (c.total >= 0 && /^(total collected|net total|amount collected)$/.test(hd[c.total])) c.isNet = true;
      const nm = i => '"' + rows[0][i] + '"';
      out.used =
        c.netc >= 0
          ? 'Sales from ' + nm(c.netc) + ' (refunds are already out of it).'
          : c.total >= 0
            ? 'Total from ' + nm(c.total) + (c.isNet ? ' (refunds are already out of it).' : '.')
            : c.gross >= 0
              ? 'Sales from ' + nm(c.gross) + (c.tax >= 0 ? ' plus tax from ' + nm(c.tax) : '') + '.'
              : '';
    }
    const at = (r, i) => (i >= 0 && i < r.length ? amt(r[i]) : null);
    body.forEach(r => {
      const d = c.d >= 0 ? dateOf(r[c.d]) : null,
        tax = at(r, c.tax);
      let total = at(r, c.total),
        refunds = c.isNet ? null : at(r, c.refunds),
        // zv303 #3: Square's Returns column, already taken out of its Net Sales or Total Collected. Kept for the
        // accountant (Tax summary), never taken off again.
        returned = c.isNet ? at(r, c.refunds) : null;
      if (total == null && at(r, c.gross) != null) total = r2(at(r, c.gross) + (tax || 0));
      if (total == null && at(r, c.netc) != null) {
        total = r2(at(r, c.netc) + (tax || 0));
        returned = at(r, c.refunds);
        refunds = null;
      }
      // Wave 7 (zv313 #4, zv310 #2): tips are staff money, not sales. Square's Total Collected has them in it, so
      // they come out of that total; they are kept as their own number (cash and card still have them in).
      const tips = at(r, c.tips);
      if (tips && c.isNet && total != null) total = r2(total - Math.abs(tips));
      if (!d || total == null || total < 0) {
        if (/\d/.test(r.join(''))) out.bad++;
        return;
      }
      if (out.days[d]) out.twice++;
      const x = { total };
      if (at(r, c.cash) != null) x.cash = at(r, c.cash);
      if (at(r, c.card) != null) x.card = at(r, c.card);
      if (refunds) x.refunds = Math.abs(refunds);
      if (returned) x.returned = Math.abs(returned);
      // zv313 #2: refunds are already out of this total (Net Sales, Total Collected): typing them again is warned about
      if (c.isNet || c.netc >= 0) x.netIn = true;
      if (tips) x.tips = Math.abs(tips);
      if (tax) x.tax = tax;
      out.days[d] = x;
      if (at(r, c.netc) != null) (out.netSales = out.netSales || {})[d] = at(r, c.netc);
    });
    // zv288 #2: a total with no sales tax anywhere may still have tax in it (a "Sales" or "Net Sales" column does not)
    const ds = Object.values(out.days);
    out.askTax = !!ds.length && !ds.some(x => x.tax) && c.netc < 0 && !(c.total < 0 && c.gross >= 0);
    return out;
  }
  // The store's sales tax rate: the one set for Ring up a sale, else the one on "Can I pay my bills?" (also typed in
  // Quick start and on Money), else the one for special orders, else Wisconsin's 5.5% for a Wisconsin store.
  // Wave 8 (council r125 B): outside Wisconsin with no rate typed, null ("can't tell yet"), never Wisconsin's.
  // Wave 9 (zv324): the one saved rate (A.storeTax, facts.js), the same one customer orders use.
  const storeTaxPct = site => A.salesTax(site);
  // A day's sales tax at the store's rate, when the box was left empty (null: no rate to work it out).
  // Wave 9: the part not taxed (labor, classes) is left out.
  const taxGuess = (x, pct) =>
    pct == null
      ? null
      : r2((Math.max(0, (x.total || 0) - (x.refunds || 0) - (x.untaxed || 0) - (x.gcSold || 0)) * pct) / (100 + pct));
  // Wave 8 (zv319 #2): days saved with no sales tax and no rate get it worked out once a rate is typed.
  function fillAsked(site, pct) {
    Object.values(daysOf(site)).forEach(x => {
      if (!x.taxAsk) return;
      delete x.taxAsk;
      x.tax = taxGuess(x, pct);
      x.taxEst = true;
    });
  }
  // Anchor 10 (a02): a rate set somewhere else (Business details, the register) left days saved before it at their full
  // total "for the books", and days worked out at an old rate kept it. Money offers to refigure them; the owner picks.
  // Only days whose sales tax the app worked out (never one typed or marked "no sales tax").
  const refigDays = site => {
    const pct = storeTaxPct(site);
    if (pct == null) return [];
    return Object.keys(daysOf(site)).filter(d => {
      const x = daysOf(site)[d];
      return !x.noTax && (x.taxAsk || (x.taxEst && Math.abs((+x.tax || 0) - taxGuess(x, pct)) >= 0.01));
    });
  };
  function refigLine(redo) {
    const site = S().site,
      pct = storeTaxPct(site),
      l = isOwner() ? refigDays(site) : [];
    if (!l.length || dutyD().refigKeep === pct) return '';
    const yes = () => {
      const was = {};
      l.forEach(d => {
        const x = daysOf(site)[d];
        was[d] = Object.assign({}, x);
        delete x.taxAsk;
        x.tax = taxGuess(x, pct);
        x.taxEst = true;
      });
      A.save();
      A.route(); // Sales in and Left change too, not only the set-aside
      A.undoToast('Refigured ' + plural(l.length, 'day') + ' at ' + pct + '%.', () => {
        Object.keys(was).forEach(d => (daysOf(site)[d] = was[d]));
        A.save();
        A.route();
      });
    };
    const keep = () => {
      dutyD().refigKeep = pct;
      A.save();
      redo();
    };
    return h(
      'p',
      { class: 'small msg refig' },
      'Refigure ' +
        plural(l.length, 'saved day') +
        ' at ' +
        pct +
        '%? Their sales tax was worked out before this rate. ',
      h('button', { class: 'btn sm', type: 'button', onclick: yes }, 'Yes'),
      ' ',
      h('button', { class: 'btn sm ghost', type: 'button', onclick: keep }, 'Keep'),
    );
  }
  // w14 (a02): "Saved: 7.25%" stays on the card a minute, and the set-aside redraws at once (not only on a reload)
  let rateSaid = null,
    saRedo = null;
  function saveRate(site, v) {
    const n = +v;
    if (v === '' || !(n >= 0 && n <= 20)) return toast('Type the rate as a percent, like 6.25');
    A.setStoreTax(n, site);
    fillAsked(site, n);
    A.save();
    rateSaid = { site, n: A.storeTax(site), at: Date.now() };
    toast('Saved: ' + rateSaid.n + '%');
    A.route();
    if (saRedo) saRedo();
  }
  const rateSaidNow = rate =>
    rateSaid && rateSaid.site === S().site && rateSaid.n === rate && Date.now() - rateSaid.at < 60e3;
  // Takes the sales tax out of each day's total at the store's rate (the answer is kept per store: box(site).importTax).
  function taxOut(p, pct) {
    Object.values(p.days).forEach(x => {
      if (!x.tax) x.tax = r2((((x.total || 0) - (x.refunds || 0)) * pct) / (100 + pct));
    });
    return p;
  }
  function importCard(open) {
    const ta = h('textarea', {
      rows: '6',
      'aria-label': 'Paste the days here',
      placeholder: 'Date, Total\n2026-12-01, 412.50\n2026-12-02, 388.00',
    });
    const fi = h('input', {
      type: 'file',
      accept: '.csv,.txt,text/csv,text/plain',
      'aria-label': 'Sales by day file (.csv)',
    });
    const pv = h('div', { class: 'importpv', role: 'status' });
    let ready = null,
      turn = 0,
      wait = null;
    // One preview, however many input events a paste fires: wait a moment, and drop any older check still running.
    const check = () => {
      clearTimeout(wait);
      wait = setTimeout(show, 150);
    };
    const show = async () => {
      const me = ++turn;
      ready = null;
      pv.replaceChildren();
      const p = parse(ta.value),
        ds = Object.keys(p.days).sort(),
        site = S().site,
        ask = (box(site).importTax = box(site).importTax || {}),
        pct = ask.pct != null ? +ask.pct : storeTaxPct(site);
      if (!ta.value.trim()) return;
      // zv303 #6: days across the top (Square's Sales summary turned around) gets a line on which report to export
      const across = ta.value.split('\n').some(l => (l.match(/\d{1,4}[/-]\d{1,2}[/-]\d{1,4}/g) || []).length > 1);
      const sqHelp = across || (A.registerKind && A.registerKind() === 'square');
      if (!ds.length)
        return pv.replaceChildren(
          h(
            'p',
            { class: 'msg err' },
            'No days found. Each line needs a date (like 2026-12-01 or 12/1/2026) and a total.' +
              (across ? ' This looks like the days go across the top. Each day needs its own line.' : ''),
          ),
          sqHelp
            ? h(
                'p',
                { class: 'small' },
                'From Square: 1. Open Reports, then Sales summary. 2. Pick your dates. 3. Set it to show each day on its own line (by day). 4. Export it, then paste it here.',
              )
            : '',
        );
      const sh = await shopDays(ds[0], addDays(ds[ds.length - 1], 1)),
        have = daysOf(S().site);
      if (me !== turn) return;
      const paid = r2(ds.filter(d => !sh.days.has(d)).reduce((a, d) => a + net(p.days[d]), 0));
      if (p.askTax && ask.inc && pct != null) taxOut(p, pct);
      else if (p.askTax && ask.inc) Object.values(p.days).forEach(x => !x.tax && (x.taxAsk = true));
      const keep = ds.filter(d => !sh.days.has(d)),
        again = keep.filter(d => have[d]),
        skipped = ds.length - keep.length,
        total = r2(keep.reduce((a, d) => a + net(p.days[d]), 0));
      // Asked once per store, then remembered (and can be changed here): do these totals have sales tax in them?
      const pick = inc => () => {
        ask.inc = inc;
        A.save();
        show();
      };
      const rateBox = h('input', {
        type: 'number',
        step: '0.1',
        min: '0',
        max: '20',
        value: pct == null ? '' : String(pct),
        'aria-label': 'Sales tax rate (%)',
        style: 'width:5rem',
        onchange: e => {
          const n = +e.target.value;
          if (!(n >= 0 && n <= 20)) return toast('Type the rate as a percent, like 5.5');
          ask.pct = n;
          A.save();
          show();
        },
      });
      const taxAsk = p.askTax
        ? h(
            'div',
            { class: 'taxask' },
            h('p', { class: 'small' }, h('b', null, 'Do these totals include sales tax?'), ' There is no tax column.'),
            h(
              'div',
              { class: 'row' },
              h(
                'button',
                { type: 'button', class: 'btn sm' + (ask.inc === true ? '' : ' ghost'), onclick: pick(true) },
                'Yes, take it out',
              ),
              h(
                'button',
                { type: 'button', class: 'btn sm' + (ask.inc === false ? '' : ' ghost'), onclick: pick(false) },
                'No, sales only',
              ),
            ),
            ask.inc && pct == null
              ? h(
                  'p',
                  { class: 'small' },
                  h('label', null, 'Rate (%) ', rateBox),
                  " Type your sales tax rate to take it out, state plus local. It is in your register's tax settings.",
                )
              : ask.inc
                ? h(
                    'p',
                    { class: 'small' },
                    h('label', null, 'Rate (%) ', rateBox),
                    ' ' +
                      money(paid) +
                      ' ÷ ' +
                      String(Math.round((1 + pct / 100) * 10000) / 10000) +
                      ' = ' +
                      money(total) +
                      ' for the books, and ' +
                      money(r2(paid - total)) +
                      " sales tax (the state's money).",
                  )
                : ask.inc === false
                  ? h('p', { class: 'small muted' }, 'The totals count as sales, with no tax taken out.')
                  : null,
          )
        : null;
      const clean = !again.length && !skipped && !p.twice;
      const sq =
        p.netSales && keep.every(d => p.netSales[d] != null) ? r2(keep.reduce((a, d) => a + p.netSales[d], 0)) : null;
      ready = { p, keep, again };
      pv.replaceChildren(
        ...[
          h(
            'p',
            { class: 'msg' },
            h(
              'b',
              null,
              plural(keep.length, 'day') +
                ', ' +
                money(total) +
                ' for the books' +
                (clean ? ', nothing doubled.' : '.'),
            ),
            ' ' + A.fmtDate(ds[0]) + (ds.length > 1 ? ' to ' + A.fmtDate(ds[ds.length - 1]) : '') + '.',
          ),
          p.used ? h('p', { class: 'small muted' }, p.used) : null,
          taxAsk,
          sq != null && keep.length
            ? h(
                'p',
                { class: 'small' },
                (sq === total ? '✓ Matches' : 'Compare with') + " Square's Net Sales: " + money(sq) + '.',
              )
            : null,
          again.length
            ? h(
                'p',
                { class: 'small' },
                plural(again.length, 'day') +
                  ' already in. Saving asks before it replaces them. Cash, card or tips the file has no column for are kept.',
              )
            : null,
          skipped
            ? h(
                'p',
                { class: 'small' },
                plural(skipped, 'day') + ' Shopify already has are left out, so nothing counts twice.',
              )
            : null,
          p.twice
            ? h('p', { class: 'small' }, plural(p.twice, 'date') + ' came twice in the paste: the last line is used.')
            : null,
          p.bad
            ? h('p', { class: 'small muted' }, plural(p.bad, 'line') + ' had no date or total and are skipped.')
            : null,
          keep.length && !(p.askTax && ask.inc == null)
            ? h('button', { class: 'btn', type: 'button', onclick: save }, 'Save ' + plural(keep.length, 'day'))
            : null,
        ].filter(Boolean),
      );
    };
    function save() {
      if (!ready) return;
      let { keep } = ready;
      const { p, again } = ready;
      if (
        again.length &&
        !confirm(plural(again.length, 'day') + ' already in will be replaced with the new numbers. Replace them?')
      )
        keep = keep.filter(d => !again.includes(d));
      if (!keep.length) return toast('Nothing saved.');
      const b = box(S().site),
        at = new Date().toISOString();
      // zv313 #5: a shorter file (no cash or card columns) keeps the split already typed for that day
      keep.forEach(d => {
        const old = b.days[d] || {},
          was = {};
        ['cash', 'card', 'tips'].forEach(k => p.days[d][k] == null && old[k] != null && (was[k] = old[k]));
        // still from Net Sales, with no Returns column this time: the returns known from before stay shown
        if (p.days[d].netIn && p.days[d].returned == null && old.returned != null) was.returned = old.returned;
        b.days[d] = Object.assign(was, p.days[d], { at, via: 'import' });
      });
      A.save();
      toast(plural(keep.length, 'day') + ' saved.');
      location.hash = '#/sales';
      A.route();
    }
    ta.addEventListener('input', check);
    fi.addEventListener('change', async () => {
      const f = fi.files[0];
      if (!f) return;
      ta.value = await f.text();
      show();
    });
    // A file dropped on Bring in your old system (bringin.js) arrives here already added up by day.
    if (A.bringSales) {
      ta.value = A.bringSales;
      delete A.bringSales;
      check();
    }
    return h(
      'details',
      { class: 'card', open: open ? '' : null, id: 'salesimport' },
      h('summary', null, h('b', null, 'Bring in days from another register')),
      h(
        'ol',
        { class: 'small' },
        h('li', null, 'In Square, Clover, Lightspeed or your spreadsheet, export sales by day (.csv).'),
        h('li', null, 'Pick the file, or copy the rows and paste them below.'),
        h('li', null, 'Check the line that says how many days and dollars, then Save.'),
      ),
      h(
        'p',
        { class: 'small muted' },
        'Each line needs a date and a total. Cash, card, refunds and sales tax are used when there is a column for them.',
      ),
      h('label', { class: 'f' }, 'Pick the file', fi),
      h('label', { class: 'f' }, 'Or paste the rows', ta),
      pv,
    );
  }

  // " Next open Tuesday at 10 AM." from the saved hours, '' when nothing in the next two weeks says open
  function nextOpenSay() {
    for (let i = 1; i <= 14; i++) {
      const d = addDays(today(), i);
      if (shutDay(d)) continue;
      const at = new Date(d + 'T12:00:00'),
        w = (A.facts && A.facts.get('hours.week')) || {},
        o = (w[['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][at.getDay()]] || [])[0],
        [hh, mm] = String(o || '')
          .split(':')
          .map(Number);
      return (
        ' Next open ' +
        (i === 1 ? 'tomorrow' : i < 7 ? at.toLocaleDateString('en-US', { weekday: 'long' }) : dayLabel(d)) +
        (o
          ? ' at ' + (hh % 12 || 12) + (mm ? ':' + String(mm).padStart(2, '0') : '') + (hh < 12 ? ' AM' : ' PM')
          : '') +
        '.'
      );
    }
    return '';
  }
  // Dec 27 (a06, a08): midday, "where are today's sales?" One line: what is in for today, or why nothing is yet.
  // null when Shopify sends sales in. {t, link: [text, href] or null, typed: today has a day saved}
  async function soFar() {
    if (!ringsHere() && (await shopOn())) return null;
    const l = typed(today(), addDays(today(), 1), S().site);
    if (l.length)
      return {
        // fixw34 (a01): with sales tax in the total, the money taken in first, then the part that is yours
        t:
          'Sales so far today: ' +
          (takenIn(l) - sum(l) >= 0.5
            ? money(takenIn(l)) +
              ' taken in (' +
              money(sum(l)) +
              ' yours after sales tax' +
              (l.some(x => x.gcSold > 0) ? ' and gift cards sold)' : ')')
            : money(sum(l))) +
          (ringsHere() ? ', rung up here.' : ', typed.'),
        typed: true,
      };
    if (ringsHere() || notOpenYet()) return null;
    if (shutDay(today()))
      return {
        t: 'Closed today.' + nextOpenSay(),
        link: ['Open after all? Type sales ›', '#/sales'],
        link2: ['Change your hours', '#/facts'],
      };
    // fixw36 (a06, a08): no register picked yet: the register's own report, no Shopify words
    const shop = (!A.usesShopify || A.usesShopify()) && (!A.registerPicked || A.registerPicked());
    return {
      // w30 (a08): midday there was no answer at all. Point to the register's own report (no new boxes to fill in).
      // w33 (a01): Shopify's menu only for a store that rings up in Shopify POS (A.usesShopify), else the chosen register
      // fixw35 (a08): "The app gets the total at closing" read as automatic while Shopify was not linked: nobody typed it.
      t:
        'Sales so far today: ' +
        (shop
          ? "Shopify isn't linked: see Orders › Today in Shopify POS, and type today's total at close."
          : "check your register's daily report (X report), and type today's total at close."),
      link: ["Type today's sales ›", '#/sales'],
      // on Today's sales itself (the boxes are right there): how to stop typing it
      link2: shop ? ['Connect Shopify', '#/shopify'] : ['Bring in from your register', '#/sales/import'],
    };
  }
  // A store that said "Not open yet" has no sales to type until its first one
  const notOpenYet = () => !!(A.books && A.books.notOpenYet && A.books.notOpenYet());
  // w32 (a01, a04): on Today, managers and the owner with no register sending sales in get one button to type them
  A.salesBtn = () => {
    if (!isMgr() || ringsHere() || notOpenYet()) return null;
    const p = h(
      'p',
      { class: 'row typesales', hidden: true },
      h('a', { class: 'btn ghost sm', href: '#/sales' }, "Type today's sales ›"),
    );
    shopOn().then(() => (p.hidden = !noSync()));
    return p;
  };
  // fixw39 (anchor 27, a02): Money's "Type them in" lands here, one day at a time. A store open before this month with
  // no days typed before it gets one line to the month boxes (owner: Tax year is the owner's).
  function paperLine() {
    if (!isOwner()) return null;
    const t = today(),
      m0 = t.slice(0, 8) + '01',
      y = +t.slice(0, 4),
      op = A.books && A.books.openedFor ? A.books.openedFor(y) : (S().tax || {}).opened;
    if (op && op >= m0) return null;
    if (typed(y - 3 + '-01-01', m0, 'all').length) return null;
    return h(
      'p',
      { class: 'small paperline' },
      op && +op.slice(0, 4) < y ? 'Have last year on paper by month? ' : 'Have earlier months on paper? ',
      h('a', { href: '#/books/months' }, 'Type month totals ›'),
    );
  }
  function view(v) {
    v.append(
      head(
        // with more than one store, say which one these sales are for (they count for this store only)
        'Store manager and owner' + (A.liveSites().length > 1 ? ' · ' + A.site().name : ''),
        "Today's sales",
        'What the register took in, one line a day. Money, Tax year and the weekly summary add it up.',
      ),
    );
    if (!isMgr()) return v.append(A.needLevel('manager', "Today's sales"));
    const p = A.param() || '',
      d = /^\d{4}-\d\d-\d\d$/.test(p) && p <= today() ? p : today();
    const note = h('div');
    if (/^\d{4}-\d\d-\d\d$/.test(p) && p > today())
      note.append(h('p', { class: 'msg warn futureday' }, 'You can type sales for today or earlier. This is today.'));
    if (ringsHere())
      note.append(
        h(
          'p',
          { class: 'msg' },
          'Sales rung up in this app are already counted, so there is nothing to type for those days. ',
          h('a', { href: '#/receipts' }, 'Sales and returns'),
        ),
      );
    // Priya (Jan 1 2027) couldn't tell whether a deposit taken today belongs in today's sales
    if (A.viewOn('wantbook') || A.viewOn('pickup'))
      note.append(
        h(
          'p',
          { class: 'small muted depositday' },
          'A customer deposit counts on the day it is rung up. The rest counts on the day they pay it.',
        ),
      );
    // fixw35 (a04, a06): the "so far today" line goes under the form, so the boxes never move when it comes in late
    // or goes away on another day (a total landed in Tips)
    const so = h('div');
    if (p === 'depts') A.add(v, deptEditor()); // fixp12 (p27): #/sales/depts
    A.add(v, note, form(d), so, paperLine(), list(), importCard(p === 'import')); // paperLine() can be null
    soFar().then(x => {
      if (x && !x.typed && d === today())
        so.append(h('p', { class: 'small sofar' }, x.t + ' ', h('a', { href: x.link2[1] }, x.link2[0])));
    });
    shopOn().then(on => {
      if (on)
        note.append(
          h(
            'p',
            { class: 'msg' },
            A.shopHere(S().site)
              ? 'Shopify is connected: the days it has come from Shopify and never count twice. Type a day here only if Shopify missed it, like a second register or a day before you connected.'
              : A.shopElse(),
          ),
        );
    });
    if (p === 'import')
      setTimeout(() => (document.getElementById('salesimport') || { scrollIntoView() {} }).scrollIntoView(), 0);
  }

  // Wave 7 (zv308 F3): months typed as a whole on Tax year are sales too. A line for them, or null.
  async function monthsTyped(y) {
    if (!A.books || !A.books.compute || !A.books.isOwner || !A.books.isOwner()) return null;
    try {
      const ms = (await A.books.compute(y, 'all')).months.filter(m => m.typed != null && !m.days);
      if (!ms.length) return null;
      const tx = r2(ms.reduce((a, m) => a + (m.tax ? m.tax.amt : 0), 0));
      return h(
        'p',
        null,
        'Typed as month totals on Tax year for ' +
          y +
          ': ' +
          money(r2(ms.reduce((a, m) => a + m.typed, 0))) +
          ' (' +
          plural(ms.length, 'month') +
          '), sales tax ' +
          money(tx) +
          (ms.some(m => m.tax && m.tax.est) ? ' (some at your store rate)' : '') +
          '. ',
        h('a', { href: '#/books', onclick: A.books.toMonths }, 'Tax year'),
      );
    } catch (e) {
      return null;
    }
  }
  // ---------- Tax summary: what the typed days add up to for the year ----------
  function yearCard(y) {
    const c = h('div', { class: 'card' }, h('h2', null, 'Sales'));
    const list = typed(y + '-01-01', y + 1 + '-01-01', 'all'),
      add = k => r2(list.reduce((a, x) => a + (+x[k] || 0), 0));
    if (list.length) {
      c.append(
        h(
          'p',
          null,
          (list.some(x => x.rung) ? 'Rung up here, typed or brought in for ' : 'Typed or brought in for ') +
            y +
            ': ' +
            money(sum(list)) +
            ' for the books (' +
            plural(list.length, 'day') +
            '), sales tax collected ' +
            money(add('tax')) +
            ', refunds ' +
            money(r2(add('refunds') + add('returned'))) +
            (add('returned') ? ' (' + money(add('returned')) + ' already taken out by the other register)' : '') +
            (add('tips') ? ', tips passed to staff ' + money(add('tips')) + ' (not sales)' : '') +
            '. ',
          h('a', { href: '#/sales' }, "Today's sales"),
        ),
      );
      monthsTyped(y).then(p => p && c.append(p));
      return c;
    }
    c.append(h('p', { class: 'small muted' }, 'Checking where sales come from…'));
    Promise.all([shopOn(), monthsTyped(y)]).then(([on, p]) => {
      // wave 7: month totals typed on Tax year count as sales; with no Shopify, still offer typing day by day
      const offer = () =>
        h(
          'div',
          { class: 'row' },
          h('a', { class: 'btn sm', href: '#/sales' }, 'Type your sales instead'),
          A.usesShopify && !A.usesShopify()
            ? ''
            : h('a', { class: 'btn sm ghost', href: '#/shopify' }, 'Connect Shopify'),
        );
      if (p) {
        c.lastChild.replaceWith(p);
        if (!on) c.append(offer());
        return;
      }
      if (on) return c.remove();
      c.lastChild.remove();
      c.append(h('p', null, 'No sales are in the app for ' + y + ' yet.'), offer());
    });
    return c;
  }

  A.register({
    id: 'daysales',
    name: "Today's sales",
    what: 'Type each day\'s sales, or bring them in from another register, so Money, Tax year and "Can I pay my bills?" work without Shopify.',
    tiers: ['manager', 'owner'],
    views: { sales: { t: "Today's sales", ic: '💵', render: view, min: 'manager' } },
  });
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => {
    if (t.modules && !t.modules.includes('daysales')) t.modules.push('daysales');
  });
  A.afterAll(() => {
    if (A.addScreenTips)
      A.addScreenTips({
        sales:
          'Pick the day, type the total, then cash, card, refunds and sales tax if you have them. Save. Many days at once? Bring them in from another register below.',
      });
    const B = window.SSBasicsData;
    if (B) B.learnAt = Object.assign(B.learnAt || {}, { sales: ['cash'] });
  });
  // fixp10 (p24): one month's close numbers for other screens (Ask the app): mk 'YYYY-MM'. Sales, spent and left only
  // for this month and last month (Money's own sum); refunds, register gift cards and gift cards owed at its end for any
  // month. Managers and the owner; null for others.
  A.monthClose = async mk => {
    if (!isMgr() || !/^\d{4}-\d\d$/.test(mk || '')) return null;
    const t = today(),
      first = t.slice(0, 8) + '01',
      back = mk === addDays(first, -1).slice(0, 7),
      from = mk + '-01',
      to = addDays(from, 32).slice(0, 8) + '01',
      end = addDays(to, -1) < t ? addDays(to, -1) : t,
      ty = typed(from, to, S().site),
      m = back || mk === t.slice(0, 7) ? await thisMonth(back).catch(() => null) : null,
      rg = A.giftRegOn ? A.giftRegOn(end) : null;
    return {
      k: mk,
      name: monthName(mk),
      closed: !!closedOf()[mk],
      sales: m ? m.sales : null,
      spent: m ? r2(spentAll(m)) : null,
      left: m ? m.left : null,
      estimate: !!(m && m.cogsEst),
      refunds: r2(ty.reduce((a, x) => a + (+x.refunds || 0), 0)), // typed on Today's sales
      refundDays: ty.filter(x => +x.refunds > 0).map(x => ({ d: x.d, amt: +x.refunds })),
      giftSold: r2(ty.reduce((a, x) => a + (+x.gcSold || 0), 0)), // "Gift cards sold" typed on Today's sales
      giftRegSold: rg ? r2(rg.days.filter(x => x.d.startsWith(mk)).reduce((a, x) => a + x.s, 0)) : 0,
      giftOwedEnd: A.giftOwedOn ? A.giftOwedOn(end) : null, // {sum, cards, reg:{sum}, gift, credit} at `end`
      used: A.usedMonth ? A.usedMonth(mk) : null,
    };
  };
  A.daySales = {
    typed,
    net,
    deptsOf, // fixp12 (p27): departments, their sums, the card for Money and Tax year, the goal
    deptSum,
    deptYearCard, // fixp13 (p27): Tax year's department card, with year totals for a past year
    deptYearAny,
    deptCard,
    goalNow,
    goalText,
    monthInc,
    safeTake,
    safeSay,
    safeLine,
    incWords,
    headFig,
    payTaxNow,
    tipsWho, // fixw39 (a03): the Weekly set-aside counts payroll tax on tips the way Money does
    incCapNow,
    mix,
    weekly,
    recent,
    demoShop,
    shopOn,
    shopDays,
    thisMonth,
    // fixp10 (p24 #5): Ask the app's "December sales": Money's own month figures (managers and the owner)
    month: mk => (isMgr() ? thisMonth(false, mk) : Promise.resolve(null)),
    soFar,
    noSync,
    workedNoSales,
    monthPay,
    itemGuess,
    openDay, // Anchor 8 (a04): a day the store was open (Weekly's labor %)
    // Dec 27 (a05, a06): Weekly names the days with no sales, with "Closed that day" (same rule as Today's sales)
    markShut,
    canShut: () => isOwner() || (S().shifts || {}).v === 1,
    noHours,
    monthBack: () => monthBack,
    // Dec 27 (a07): Ask's "close last month" opens Money on Last month
    showLast: () => (monthBack = true),
    yearCard,
    parse,
    salesTaxHeld,
    stPeriod,
    stPeriods,
    stFreq,
    stFileCard, // fixp1 (p04): the filing step for one sales tax period (#/money/stfile.<from>)
    // fixw38 (a01): the due day of the sales tax collected on day d. fixw40 (r01): '' when the state's day is not known
    // (no made-up end-of-month date on Weekly)
    stDueOn: d => (stDay() ? stPeriod(d, stFreqUse()).due : ''),
    stDayKnown: () => !!stDay(),
    stFreqUse, // fixw36: the schedule in use (the owner's pick, else the kept guess): one for every screen
    storeTaxPct,
    taxOwed,
    owedParts,
    sendParts,
    stYes,
    yrAnswer,
    yrUndo,
    // w30 (a02): Tax year asks under a past year's months while its sales tax has no payment answer
    yrAsk: y =>
      stOld().some(p => +p.y === +y) ||
      (!yrPaid()[y] &&
        !stAsked() &&
        !(A.books && A.books.filedYes && A.books.filedYes(+y)) &&
        !(ownedFrom() >= +y + 1 + '-01-01')), // fixp1 (p04): a year before a new owner took over is not theirs
  };
})();
