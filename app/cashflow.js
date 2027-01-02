// Cash forecast (Dec 4 2026 review): "Can I pay my bills in 30, 60 and 90 days?" A profitable store can still run out
// of cash, and prepaying vendors makes the timing matter more than the profit. Week by week for 13 weeks:
//   cash in    sales (Shopify's last 4 weeks, or your own number) plus the sales tax you collect
//   cash out   restocking (a share of sales), payroll (from the schedule and pay rates), your bills on their due dates,
//              sales tax on its filing due dates (as on Money), estimated income tax, and any one-time purchase you're thinking about
// Sliders show the hidden effect before you decide: sales up or down, and "Can I afford this?" for a big purchase.
// Store manager and owner only (private area 'cashflow' = {bank, bankAt, sales, restockPct, payroll, payEvery, taxPct, cushion, bills:[{id,t,amt,every,next}]}).
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, isoDay, addDays } = A;
  const S = () => A.state();
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;
  const C = () => {
    const s = S();
    s.cashflow = s.cashflow || {};
    const c = (s.cashflow[S().site] = s.cashflow[S().site] || {});
    c.bills = c.bills || [];
    return c;
  };
  const EVERY = {
    week: 'Every week',
    '2weeks': 'Every 2 weeks',
    month: 'Every month',
    quarter: 'Every 3 months',
    year: 'Every year',
    once: 'Once',
  };
  const RECURRING_CATS = [
    'Rent or mortgage',
    'Utilities',
    'Phone and internet',
    'Insurance',
    'Software and subscriptions',
    'Card processing fees',
  ];
  const whole = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString();
  const today = () => isoDay(new Date());
  const bookish = () => !A.words || A.words().isBook;
  const restockGuess = () => {
    if (bookish()) return 55;
    const w = A.words(),
      CD = window.SSCompareData,
      r = w.kind === 'retail' && CD && CD.rangeFor ? CD.rangeFor((A.site() || {}).type, w.kind) : null;
    if (w.kind === 'food') return 30;
    return r && r.gm ? Math.round(100 - (r.gm[0] + r.gm[1]) / 2) : 0; // the kind's usual margin, middle of the range
  };
  // fixw34 (a04): the green check waits until rent (or "No rent") and the restocking share are the owner's own
  const RENT_RE = /rent|mortgage|lease/i;
  const rentSet = c => !!c.noRent || c.bills.some(b => RENT_RE.test(b.t || ''));
  const restockSet = c => (c.restockPct != null && c.restockPct !== '') || A.words().kind === 'services';
  // Dec 31 (r04): `day` is the bill's own day of the month, so Jan 31 -> Feb 28 -> Mar 31 (A.addMonths), not Mar 3
  function next(d, every, day) {
    if (every === 'week') return addDays(d, 7);
    if (every === '2weeks') return addDays(d, 14);
    const n = { month: 1, quarter: 3, year: 12 }[every];
    return n ? A.addMonths(d, n, day || +d.slice(8, 10)) : null;
  }
  const dayOf = d => +String(d || '').slice(8, 10);

  // ---------- defaults from what the app already knows ----------
  let shopSales = null; // average weekly sales from Shopify, loaded once
  async function loadShopSales() {
    if (shopSales !== null || A.demo || !A.sb) return;
    shopSales = 0;
    try {
      const from = addDays(today(), -28),
        r = await A.allRows(() =>
          A.sb.from('shopify_order_lines').select('net').gte('day', from).eq('cancelled', false).order('line_id'),
        );
      if (!r.error && r.data && r.data.length) {
        shopSales = r.data.reduce((a, x) => a + (+x.net || 0), 0) / 4;
        A.route();
      }
    } catch (e) {}
  }
  // Scheduled shifts from `from` up to (not including) `to` x pay rates: {pay (before employer taxes), by: [{n, mins,
  // rate, pay}], last: the last day with a shift on the schedule}
  function schedPay(from, to) {
    const x = S().shifts,
      out = { pay: 0, by: [], last: '' };
    if (!x || !x.sched) return out;
    const team = (x.team && x.team[S().site]) || [],
      by = {};
    (x.sched[S().site] || []).forEach(s => {
      if (s.who && s.date > out.last) out.last = s.date;
      if (!(s.date >= from && s.date < to)) return;
      const p = team.find(q => q.n === s.who);
      if (!p || p.tier === 'owner') return;
      const [a, b] = [s.start, s.end].map(t => {
        const [hh, mm] = String(t || '0:0')
          .split(':')
          .map(Number);
        return hh * 60 + (mm || 0);
      });
      const rate = A.rateOn(p, s.date), // Dec 28 (a09): the rate in force on the shift's day
        mins = Math.max(0, b - a),
        k = p.n + '|' + rate,
        r = (by[k] = by[k] || { n: String(p.n).replace(' (sample)', ''), mins: 0, rate, pay: 0 });
      r.mins += mins;
      r.pay += (mins / 60) * rate;
      out.pay += (mins / 60) * rate;
    });
    out.by = Object.values(by);
    return out;
  }
  // The days from `from` to `to` in weeks (Sunday to Saturday) with nobody on the schedule yet
  function emptyDays(from, to) {
    const week = d => addDays(d, -new Date(d + 'T12:00:00').getDay()),
      on = new Set(
        (((S().shifts || {}).sched || {})[S().site] || []).filter(s => s.who && s.date).map(s => week(s.date)),
      );
    let n = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) if (!on.has(week(d))) n++;
    return n;
  }
  // Hours already worked from `from` to `to` (time clock, the pay run's rule: SSShifts.rangeMins/rangePay): {pay, by}
  function worked(from, to) {
    const sh = window.SSShifts,
      x = S().shifts,
      out = { pay: 0, by: [] };
    if (!sh || !sh.rangeMins || !sh.rangePay || !x || to < from) return out;
    const team = (x.team && x.team[S().site]) || [];
    Object.entries(sh.rangeMins(S().site, from, to)).forEach(([k, days]) => {
      const p = team.find(q => sh.keyOf(q) === k);
      if (!p || p.tier === 'owner') return;
      const r = sh.rangePay(p, days),
        mins = r.reg + r.ot;
      if (!mins || !r.pay) return;
      out.pay += r.pay;
      out.by.push({ n: String(p.n).replace(' (sample)', ''), mins, pay: r.pay });
    });
    return out;
  }
  // next 7 days on the schedule x pay rates, plus about 11% employer taxes. Dec 31 (r01): nobody on it this week but
  // shifts from Jan 3: the first 7 days from the first shift in the next 5 weeks (staff pay was left out)
  function scheduledPayroll() {
    const t0 = today(),
      now = schedPay(t0, addDays(t0, 7)).pay,
      first = now
        ? ''
        : (((S().shifts || {}).sched || {})[S().site] || []).reduce(
            (m, s) => (s.who && s.date >= t0 && s.date < addDays(t0, 35) && (!m || s.date < m) ? s.date : m),
            '',
          );
    return Math.round((now || (first ? schedPay(first, addDays(first, 7)).pay : 0)) * (1 + A.PAYROLL_TAX));
  }
  // No schedule for next week: a week of pay from the time clock (last full week's hours x pay rates, overtime at 1.5,
  // plus about 11% employer taxes). noRate: people clocked in but have no pay rate, so pay can't be figured.
  function clockPayroll() {
    const x = S().shifts,
      sh = window.SSShifts;
    if (!x || !sh || !sh.weekHours) return { amt: 0, hrs: 0, noRate: [] };
    const team = (x.team && x.team[S().site]) || [],
      t0 = today(),
      wk = addDays(t0, -new Date(t0 + 'T12:00:00').getDay() - 7);
    let sum = 0,
      mins = 0;
    const noRate = [];
    const dm = sh.dayMins ? sh.dayMins(S().site, wk) : {};
    Object.entries(sh.weekHours(S().site, wk)).forEach(([n, m]) => {
      const p = team.find(q => sh.keyOf(q) === n);
      if (!m || (p && p.tier === 'owner')) return;
      // Dec 28 (a09): each day at the rate in force that day (shifts.js payDays)
      const x = p && sh.payDays ? sh.payDays(p, dm[n], wk) : null,
        rate = x ? x.rate : 0;
      mins += m;
      if (!rate) return noRate.push(p ? p.n : n);
      sum += x.pay;
    });
    return { amt: Math.round(sum * (1 + A.PAYROLL_TAX)), hrs: Math.round(mins / 6) / 10, noRate };
  }
  // The next estimated income tax payment (owner only; the same figure as Tax year and Owner pay), loaded once a day.
  let taxNext = null;
  function loadTax() {
    const t = today();
    if (S().tier !== 'owner' || !A.books || !A.books.taxDue || (taxNext && taxNext.day === t)) return;
    taxNext = { day: t };
    A.books
      .taxDue()
      .then(d => {
        taxNext.d = d;
        return A.books.pastOwed ? A.books.pastOwed().then(p => ((taxNext.past = p), d)) : d;
      })
      .then(d => {
        // fixw35 (a04): a rough figure too (a new store's Jan 15 payment was left out of Big payments)
        if ((d.amount > 0 || d.rough > 0 || taxNext.past) && /cashflow|moneymap/.test(location.hash)) A.route();
      })
      .catch(() => {});
  }
  // fixp1 (p03): last year's sales by month (Tax year), so 90 days from December are not run at December's pace.
  // {'2026-01': 8200, ...}; loaded once a day, owner only (Tax year is the owner's).
  let season = null;
  function loadSeason() {
    const t = today();
    if (S().tier !== 'owner' || !A.books || !A.books.compute) return;
    if (season && season.day === t && season.site === S().site) return;
    const y = +t.slice(0, 4),
      me = (season = { day: t, site: S().site, by: {} });
    Promise.all([y - 1, y].map(n => A.books.compute(n, S().site).catch(() => null))).then(cs => {
      cs.forEach(c =>
        ((c && c.months) || []).forEach(m => {
          if (m.sales > 0 && !m.partial && m.k < t.slice(0, 7)) me.by[m.k] = m.sales;
        }),
      );
      if (Object.keys(me.by).length && /cashflow|moneymap/.test(location.hash)) A.route();
    });
  }
  // the month a year before day d ('2027-01-05' -> '2026-01'), and its days
  const lastYr = d => +d.slice(0, 4) - 1 + d.slice(4, 7);
  const monDays = k => new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate();
  function suggestBills() {
    // monthly-looking costs from the last 60 days of Expenses
    const since = addDays(today(), -60),
      have = new Set(C().bills.map(b => b.t.toLowerCase())),
      by = {};
    (S().exp || [])
      .filter(e => e.site === S().site && e.date >= since && RECURRING_CATS.includes(e.cat))
      .forEach(e => {
        (by[e.cat] = by[e.cat] || []).push(e);
      });
    const out = Object.entries(by)
      // a bill written as "Rent" is the "Rent or mortgage" of Expenses: not offered a second time
      .filter(([c]) => !have.has(c.toLowerCase()) && !C().bills.some(b => sameBill(b, c, null)))
      .map(([c, list]) => {
        const last = list.sort((a, b) => (a.date < b.date ? 1 : -1))[0];
        let due = next(last.date, 'month');
        while (due < today()) due = next(due, 'month', dayOf(last.date));
        return { t: c, amt: Math.round(Math.max(...list.map(e => +e.amt || 0))), every: 'month', next: due };
      });
    // fixp5 (p11): not open yet, no bills: the monthly costs typed on Opening a bookstore, not asked for again
    const op = A.openShop && A.openShop.notSelling() && !C().bills.length && A.openShop.data();
    if (op && +op.mo > 0 && !out.some(b => RENT_RE.test(b.t)))
      out.unshift({
        t: 'Monthly costs: rent, pay, bills',
        amt: Math.round(+op.mo),
        every: 'month',
        next: next(today().slice(0, 8) + '01', 'month'),
        from: 'from your opening plan',
      });
    return out;
  }
  // What moved since the day the bank balance was typed. The year run: recording $3,280 of sales tax took the bill off the
  // forecast and left the balance alone, so paying a tax made the store look $3,280 richer.
  function sinceBank(c) {
    const at = c.bankAt,
      t = today();
    if (c.bank == null || !at || at >= t) return null;
    const after = d => d > at && d <= t,
      add = (l, f) => l.reduce((a, x) => a + (+f(x) || 0), 0),
      D = A.daySales,
      days = Math.round((new Date(t + 'T12:00:00') - new Date(at + 'T12:00:00')) / 864e5),
      inn =
        shopSales > 0 && A.shopHere(S().site)
          ? ((shopSales || 0) / 7) * (days - 1)
          : D
            ? add(D.typed(addDays(at, 1), addDays(t, 1), S().site), x => (+x.total || 0) - (+x.refunds || 0))
            : 0,
      spent = add(
        (S().exp || []).filter(x => x.site === S().site && !x.notStore && after(x.date)),
        x => x.amt,
      ),
      tax =
        add(
          (((S().duties || {})[S().site] || {}).stPaid || []).filter(x => x.d && after(x.d)),
          x => x.amt,
        ) +
        add(
          ((S().payroll || {}).est || []).filter(x => x.date && after(x.date)),
          x => x.amt,
        );
    if (inn < 0.5 && spent < 0.5 && tax < 0.5) return null;
    return { at, inn, spent, tax, bank: Math.round((+c.bank + inn - spent - tax) * 100) / 100 };
  }
  function sinceLine(c) {
    const s = sinceBank(c);
    if (!s) return null;
    return h(
      'span',
      { class: 'cfsince', style: 'display:block' },
      'Since then: ' +
        [
          s.inn >= 0.5 && whole(s.inn) + ' of sales in',
          s.spent >= 0.5 && whole(s.spent) + ' in Expenses out',
          s.tax >= 0.5 && whole(s.tax) + ' of tax paid',
        ]
          .filter(Boolean)
          .join(', ') +
        '. The forecast starts from about ',
      h('b', null, whole(s.bank)),
      '.',
    );
  }
  const settings = () => {
    const c = C(),
      since = sinceBank(c),
      shopWk = A.shopHere(S().site) ? shopSales : 0, // two places: Shopify's sales count at the first
      typedWk = !shopWk && A.daySales ? A.daySales.weekly() : 0, // a usual week from the days typed on Today's sales
      typedPay = c.payroll != null && c.payroll !== '',
      sched = typedPay ? 0 : scheduledPayroll(),
      clock = typedPay || sched ? null : clockPayroll();
    return {
      payFrom: typedPay ? 'you' : sched ? 'schedule' : clock && clock.amt ? 'clock' : 'none',
      clock,
      tax: taxNext && taxNext.d && taxNext.d.date ? taxNext.d : null,
      taxPast: (taxNext && taxNext.past) || null,
      bank: since ? since.bank : +c.bank || 0,
      since,
      sales: c.sales != null && c.sales !== '' ? +c.sales : shopWk || typedWk || (A.demo ? 3200 : 0),
      salesFrom:
        c.sales != null && c.sales !== '' ? 'you' : shopWk ? 'shopify' : typedWk ? 'typed' : A.demo ? 'sample' : 'none',
      // w18 (a01): 55% is a bookstore's figure; any other kind starts at 0 (not typed) and the hint asks for its own
      // fixw34 (a04): food kinds start near 30%, other shops from the kind's usual margin (A.cogsGuess); a guess until typed
      restockPct: c.restockPct != null && c.restockPct !== '' ? +c.restockPct : restockGuess(),
      payroll: typedPay ? +c.payroll : sched || (clock ? clock.amt : 0),
      payEvery: c.payEvery || '2weeks',
      taxPct: (A.salesTax && A.salesTax(S().site)) || 0, // wave 9: the store's one rate (facts.js)
      cushion: c.cushion != null ? +c.cushion : 1000,
      // fixp1 (p03): the months a year back, when "a usual week" is not the owner's own number
      season:
        (c.sales == null || c.sales === '') && season && season.site === S().site && Object.keys(season.by).length
          ? season.by
          : null,
    };
  };

  A.billDates = (from, to) => {
    // every bill due from `from` up to (not including) `to`: [{d, t, amt}], for the master calendar
    const out = [];
    C().bills.forEach(b => {
      for (let d = b.next, n = 0; d && d < to && n < 200; d = next(d, b.every, b.day || dayOf(b.next)), n++) {
        if (d >= from) out.push({ d, t: b.t, amt: +b.amt || 0 });
        if (b.every === 'once') break;
      }
    });
    return out;
  };
  // The year run: a monthly bill typed in January still read "next Jan 15" in March. The day it next falls due, from today
  // (a one-time bill keeps its day).
  const nextOf = b => {
    let d = b.next;
    for (let n = 0; d && d < today() && b.every !== 'once' && n < 600; n++)
      d = next(d, b.every, b.day || dayOf(b.next));
    if (d && b.every !== 'once' && paidBill(b, d)) d = next(d, b.every, b.day || dayOf(b.next));
    return d;
  };
  // The year run: a bill paid on its day (logged in Expenses) still read "next Mar 15" on Mar 15, and left the bank twice.
  // The same amount, for the same kind of cost, in the ten days up to its due day (or already after it) is that payment.
  const words = t =>
    String(t || '')
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter(w => w.length > 3);
  const sameBill = (b, t, amt) =>
    (words(b.t).some(w => words(t).includes(w)) || (RENT_RE.test(b.t) && RENT_RE.test(t))) &&
    (amt == null || Math.abs((+b.amt || 0) - amt) <= Math.max(1, (+b.amt || 0) * 0.02));
  const paidBill = (b, d) =>
    d <= addDays(today(), 10) &&
    (S().exp || []).some(
      e =>
        e.site === S().site &&
        e.date >= addDays(d, -10) &&
        e.date <= today() &&
        sameBill(b, [e.cat, e.payee, e.note].join(' '), +e.amt || 0),
    );
  // Days since the bank number was typed, when that is over two weeks (else 0). In March the forecast still started from
  // January's balance and said "you can pay every bill" with only a small gray date above it.
  A.bankOld = () => {
    const at = C().bankAt,
      n = at ? Math.round((new Date(today() + 'T12:00:00') - new Date(at + 'T12:00:00')) / 864e5) : 0;
    return n > 14 ? n : 0;
  };
  A.loadShopSales = loadShopSales;

  // days with sales typed so far, when under 4 weeks of them (else 0)
  const typedDays = () => {
    const D = A.daySales,
      n = D ? new Set(D.typed('2000-01-01', addDays(today(), 1), S().site).map(x => x.d)).size : 0;
    return n < 28 ? n : 0;
  };
  // ---------- the forecast: day by day for 91 days ----------
  function forecast(o) {
    // o: settings + {salesAdj, buy, buyOn}
    const t0 = today(),
      days = [],
      events = [];
    let bal = o.bank,
      inn = 0,
      restock = 0;
    const payDay = (() => {
      const d = new Date();
      d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
      return isoDay(d);
    })(); // next Friday
    const dueByDay = {};
    C().bills.forEach(b => {
      let d = b.next;
      let guard = 0;
      while (d && d < addDays(t0, 91) && guard++ < 200) {
        if (d >= t0 && !paidBill(b, d)) (dueByDay[d] = dueByDay[d] || []).push(b);
        if (b.every === 'once') break;
        d = next(d, b.every, b.day || dayOf(b.next));
      }
    });
    // w18 (a01): sales tax leaves on the same periods and due dates as Money and Tax summary (A.daySales.stPeriods):
    // what each open period has collected so far, plus the rest of it at the forecast's sales
    const stDue = {},
      DS = A.daySales,
      end = addDays(t0, 91),
      daily = (((o.sales * (1 + o.salesAdj / 100)) / 7) * o.taxPct) / 100;
    if (DS && DS.stPeriods && DS.stPeriod) {
      // fixw36: the same schedule as Money's periods (the guess too), so a month is never also counted in a quarter
      const f = (DS.stFreqUse && DS.stFreqUse()) || (DS.stFreq && DS.stFreq()) || 'quarter',
        open = DS.stPeriods().filter(p => !p.paid),
        list = open.filter(p => p.due >= t0);
      // The year run: sales tax past its day and payroll tax not sent yet were left out of "You can pay every bill"
      open
        .filter(p => p.due < t0 && p.due >= addDays(t0, -366) && ((p.tax && p.tax.amt) || 0) >= 1)
        .forEach(p =>
          (stDue[t0] = stDue[t0] || []).push({
            t: 'Sales tax, ' + p.name + ' (was due ' + A.fmtDate(p.due) + ')',
            amt: p.tax.amt,
            st: 1,
          }),
        );
      for (let p = DS.stPeriod(t0, f), n = 0; p.from < end && n < 20; p = DS.stPeriod(p.to, f), n++)
        if (!list.some(x => x.from === p.from)) list.push(p);
      list
        .filter(p => p.due < end)
        .forEach(p => {
          const left = Math.max(
            0,
            Math.round((new Date(p.to + 'T12:00:00') - new Date((p.from > t0 ? p.from : t0) + 'T12:00:00')) / 864e5),
          );
          const so = (p.tax && p.tax.amt) || 0,
            more = daily * left,
            amt = so + more;
          // w35 (a04): Money says what is collected so far; this adds the rest of the period, so it says both parts
          const parts =
            so >= 1 && more >= 1
              ? ' (' +
                whole(so) +
                ' so far + about ' +
                whole(more) +
                ' expected by ' +
                A.fmtDate(addDays(p.to, -1)).replace(/, \d{4}$/, '') +
                ')'
              : '';
          if (amt > 0) (stDue[p.due] = stDue[p.due] || []).push({ t: 'Sales tax, ' + p.name + parts, amt, st: 1 });
        });
    }
    try {
      (A.payroll && A.payroll.taxDue ? A.payroll.taxDue() : [])
        .filter(e => e.k !== 'q' && e.amt >= 1 && e.due && e.due < end)
        .forEach(e => {
          const d = e.due < t0 ? t0 : e.due,
            n = { fed: 'federal deposit', wt6: 'state withholding', uct: 'state unemployment', 940: 'Form 940' }[e.k];
          (stDue[d] = stDue[d] || []).push({
            t: 'Payroll tax: ' + (n || 'to send') + ' on pay already given',
            amt: e.amt,
            st: 1,
          });
        });
    } catch (e) {} // no pay runs yet
    // w18 (a01): the next estimated income tax payment, and the one after it when it falls inside the 90 days
    const est = [];
    // last year's income tax that the estimates did not cover leaves with the return (Apr 15)
    if (o.taxPast && o.taxPast.amt >= 1) {
      const d = o.taxPast.due < t0 ? t0 : o.taxPast.due;
      if (d < end)
        est.push({
          d,
          amt: o.taxPast.amt,
          tax: 1,
          t: 'Rest of ' + o.taxPast.y + ' income tax, with your return (estimate)',
        });
    }
    if (o.tax) {
      const amt = o.tax.amount > 0 ? o.tax.amount : o.tax.rough > 0 ? o.tax.rough : 0,
        q2 = (o.tax.quarters || []).find(x => x.date > o.tax.date && x.date < end && !x.before);
      if (amt)
        est.push({
          d: o.tax.date,
          amt,
          tax: 1,
          t: 'Estimated income tax' + (o.tax.amount > 0 ? ' (estimate)' : ' (rough)'),
        });
      if (amt && q2 && q2.suggest > 0)
        est.push({ d: q2.date, amt: q2.suggest, tax: 1, t: 'Estimated income tax (estimate)' });
    }
    // fixw35 (a04): a payday on a weekend or bank holiday is paid the business day before (Fri Jan 1 -> Thu Dec 31)
    const PP = A.payPeriods,
      paidOn = d => {
        let x = d;
        for (
          let n = 0;
          n < 7 && ([0, 6].includes(new Date(x + 'T12:00:00').getDay()) || (PP && PP.bankHoliday(x)));
          n++
        )
          x = addDays(x, -1);
        return x < t0 ? d : x;
      };
    // fixw36 (a04): from the schedule, each payday pays only its own pay period: hours already worked (time clock) and
    // the shifts on the schedule from today, and says them ("Maria 32 h × $12.00 + … + employer taxes"). Days past the
    // schedule use a usual week. The pay schedule from Pay period when it is set, else every week or two from Friday.
    const len = o.payEvery === 'week' ? 7 : 14,
      pays = {},
      // fixp4 (p09): the saved pay schedule's paydays whatever the amount comes from (it ran every 2 weeks from Friday)
      PS = PP && PP.isSet && PP.isSet() ? PP : null,
      md = d => A.fmtDate(d).replace(/, \d{4}$/, ''),
      runs = ((S().payroll || {}).runs || []).filter(r => r.site === S().site && r.status === 'paid');
    const pers = [];
    if (PS)
      for (let per = PS.periodOf(addDays(t0, -45)), n = 0; n < 30; per = PS.periodOf(addDays(per.end, 1)), n++) {
        const pd = PS.payday(per);
        if (pd >= end) break;
        // fixp4 (p09): a period marked paid (run, outside the app or pay in Expenses) is not paid again
        if (pd >= t0 && !runs.some(r => r.start === per.start) && !(PS.paidOut && PS.paidOut(per, pd)))
          pers.push({ pd, from: per.start, to: per.end });
      }
    else
      for (let d = payDay, n = 0; d < end && n < 20; d = addDays(d, len), n++)
        pers.push({ pd: paidOn(d), from: addDays(d, -len), to: addDays(d, -1) });
    pers.forEach(x => {
      if (o.payFrom !== 'schedule') {
        // fixp4 (p09): a period's own days; with no number typed, the last pay run's pay for as many days
        const n = Math.round((new Date(x.to + 'T12:00:00') - new Date(x.from + 'T12:00:00')) / 864e5) + 1,
          last = o.payFrom === 'you' ? null : runs.slice().sort((a, b) => (a.end < b.end ? 1 : -1))[0],
          lastDays = last
            ? Math.round((new Date(last.end + 'T12:00:00') - new Date(last.start + 'T12:00:00')) / 864e5) + 1
            : 0,
          lastPay = last ? (last.rows || []).reduce((a, r) => a + (+r.gross || 0), 0) : 0;
        pays[x.pd] =
          lastPay > 0 && lastDays > 0
            ? {
                amt: Math.round(((lastPay * n) / lastDays) * (1 + A.PAYROLL_TAX)),
                how:
                  'Pay for ' +
                  md(x.from) +
                  ' to ' +
                  md(x.to) +
                  ': like the last pay run (' +
                  A.money(lastPay) +
                  ' for ' +
                  md(last.start) +
                  ' to ' +
                  md(last.end) +
                  ') + employer taxes.',
              }
            : { amt: Math.round(o.payroll * (PS ? n / 7 : len / 7)) };
        return;
      }
      const s0 = x.from > t0 ? x.from : t0,
        sp = s0 <= x.to ? schedPay(s0, addDays(x.to, 1)) : { pay: 0, by: [], last: '' },
        wk = x.from < t0 ? worked(x.from, x.to < t0 ? x.to : addDays(t0, -1)) : { pay: 0, by: [] },
        // a week with any shift in it is planned, and a day in it with no shift is not worked. A week with none is not
        // planned yet and counts at a usual week. The year run: four shifts typed for a week in August counted every
        // empty week before it as no pay, and the lowest point rose by $3,600.
        gone = emptyDays(s0, x.to),
        rest = (o.payroll / 7) * gone,
        tax = (sp.pay + wk.pay) * A.PAYROLL_TAX,
        amt = Math.round(sp.pay + wk.pay + tax + rest);
      const parts = wk.by
        .map(r => r.n + ' ' + A.fmtHrs(r.mins) + ' worked ' + A.money(r.pay))
        .concat(sp.by.map(r => r.n + ' ' + A.fmtHrs(r.mins) + ' × ' + A.money(r.rate)))
        .concat(rest >= 1 ? ['about ' + whole(rest) + ' for days not on the schedule yet (with employer taxes)'] : []);
      pays[x.pd] = {
        amt,
        how:
          'Pay for ' +
          md(x.from) +
          ' to ' +
          md(x.to) +
          ': ' +
          parts.join(' + ') +
          (tax >= 0.5 ? ' + ' + whole(tax) + ' employer taxes.' : '.'),
      };
    });
    for (let i = 0; i < 91; i++) {
      const d = addDays(t0, i);
      // fixw34 (a04): today's sales aren't made yet, so the lowest point is never above the balance typed today
      const ly = o.season && o.season[lastYr(d)],
        sales = i ? ((ly ? (ly / monDays(lastYr(d))) * 7 : o.sales) * (1 + o.salesAdj / 100)) / 7 : 0,
        tax = (sales * o.taxPct) / 100;
      bal += sales + tax - (sales * o.restockPct) / 100;
      inn += sales + tax;
      restock += (sales * o.restockPct) / 100;
      if (pays[d]) {
        const amt = pays[d].amt;
        if (amt) {
          bal -= amt;
          events.push({ d, t: 'Payroll', amt, how: pays[d].how, pay: 1 });
        }
      }
      (dueByDay[d] || []).forEach(b => {
        bal -= +b.amt || 0;
        events.push({ d, t: b.t, amt: +b.amt || 0 });
      });
      (stDue[d] || []).concat(est.filter(x => x.d === d)).forEach(x => {
        bal -= x.amt;
        events.push({ d, t: x.t, amt: x.amt, tax: x.tax || x.st });
      });
      if (o.buy && d === o.buyOn) {
        bal -= o.buy;
        events.push({ d, t: "The purchase you're thinking about", amt: o.buy, buy: 1 });
      }
      days.push({ d, bal });
    }
    const low = n => days.slice(0, n).reduce((m, x) => (x.bal < m.bal ? x : m), days[0]);
    // the months of these 90 days that used last year's sales ('January, February')
    const seasonMos = o.season
      ? [
          ...new Set(
            days
              .slice(1)
              .map(x => lastYr(x.d))
              .filter(k => o.season[k]),
          ),
        ].map(k => new Date(k + '-15T12:00:00').toLocaleString('en-US', { month: 'long' }))
      : [];
    return { days, events, low30: low(30), low60: low(60), low90: low(91), inn, restock, seasonMos };
  }

  // Dec 31 (r04): "✓ You can pay every bill" with only rent typed read as falsely cheerful. With no sales or no staff
  // pay in it, it says what it is based on: ", based only on what you've entered (rent)".
  function onlyOf(o, c) {
    if (o.sales > 0 && o.payroll > 0) return '';
    const l = (c.bills || []).map(b => String(b.t || '').toLowerCase()).filter(Boolean);
    if (o.sales > 0) l.push('sales');
    if (o.payroll > 0) l.push('staff pay');
    return l.length
      ? ", based only on what you've entered (" + l.slice(0, 4).join(', ') + (l.length > 4 ? ', …' : '') + ')'
      : '';
  }
  const buyNm = () => (A.bigBuyName ? A.bigBuyName() : 'spring');
  // ... and how long the bank balance lasts when more goes out than comes in (no what-if purchase in it):
  // "At about $1,850 a month going out, your $12,000 lasts about 6 months."
  function runway(o, f) {
    if (!(o.bank > 0)) return null;
    // The year run: $12,001 of late taxes, paid once, was spread as a monthly loss ("$3,005 a month more going out
    // than coming in", while every week of the chart went up). Late amounts are said apart.
    const once = e => /\(was due /.test(e.t) || /^Rest of \d{4} income tax/.test(e.t),
      late = f.events.filter(e => !e.buy && once(e)).reduce((a, e) => a + e.amt, 0),
      outs = f.events.filter(e => !e.buy && !once(e)).reduce((a, e) => a + e.amt, 0) + f.restock,
      net = ((outs - f.inn) / 91) * 30.4;
    if (net < 1) return null;
    const n = Math.max(0, o.bank - late) / net,
      say =
        n >= 24
          ? 'more than 2 years'
          : n < 1
            ? 'less than a month'
            : 'about ' + (n < 3 ? Math.round(n * 10) / 10 : Math.round(n)) + ' months';
    return h(
      'p',
      { class: 'small cfrunway' },
      'At about ' +
        whole(net) +
        ' a month ' +
        (f.inn >= 1 ? 'more going out than coming in' : 'going out') +
        ', your ' +
        whole(o.bank) +
        ' lasts ' +
        say +
        '.' +
        (late >= 1 ? ' Not counting ' + whole(late) + ' of late taxes, paid once.' : ''),
    );
  }

  // ---------- chart: balance at the end of each week, single series ----------
  function chart(f, cushion) {
    const weeks = [];
    for (let i = 6; i < 91; i += 7) weeks.push(f.days[i]);
    const W = 360,
      H = 190,
      padL = 46,
      padB = 22,
      padT = 14,
      vals = weeks.map(w => w.bal).concat([0, cushion]);
    const max = Math.max(...vals),
      min = Math.min(...vals),
      span = max - min || 1,
      y = v => padT + ((max - v) / span) * (H - padT - padB);
    const bw = (W - padL) / weeks.length,
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('class', 'cfchart');
    // a group, not one image: each bar below has its own name for a screen reader (zv263)
    svg.setAttribute('role', 'group');
    svg.setAttribute(
      'aria-label',
      'Cash at the end of each of the next 13 weeks, from ' +
        whole(weeks[0].bal) +
        ' to ' +
        whole(weeks[weeks.length - 1].bal) +
        '. The table below has every week.',
    );
    const el = (tag, at, txt) => {
      const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const k in at) e.setAttribute(k, at[k]);
      if (tag === 'text') e.setAttribute('aria-hidden', 'true'); // axis words; each bar says its own
      if (txt != null) e.textContent = txt;
      svg.append(e);
      return e;
    };
    // recessive grid: zero and the cushion
    el('line', { x1: padL, x2: W, y1: y(0), y2: y(0), class: 'cfzero' });
    if (cushion > 0) {
      el('line', { x1: padL, x2: W, y1: y(cushion), y2: y(cushion), class: 'cfcush' });
      el('text', { x: padL - 6, y: y(cushion) + 4, class: 'cfax', 'text-anchor': 'end' }, whole(cushion));
    }
    el('text', { x: padL - 6, y: y(0) + 4, class: 'cfax', 'text-anchor': 'end' }, '$0');
    el('text', { x: padL - 6, y: y(max) + 8, class: 'cfax', 'text-anchor': 'end' }, whole(max));
    weeks.forEach((w, i) => {
      const x = padL + i * bw + 2,
        top = Math.min(y(w.bal), y(0)),
        hgt = Math.max(2, Math.abs(y(w.bal) - y(0)));
      const cls = w.bal < 0 ? 'short' : w.bal < cushion ? 'thin' : 'ok';
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'cfbar ' + cls);
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'img');
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      t.textContent =
        'Week ending ' +
        A.fmtDate(w.d) +
        ': ' +
        whole(w.bal) +
        ' left' +
        (cls === 'short' ? ' (short)' : cls === 'thin' ? ' (below your cushion)' : '');
      g.setAttribute('aria-label', t.textContent);
      g.append(t);
      const hit = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      Object.entries({ x: x - 2, y: padT, width: bw, height: H - padT - padB, class: 'cfhit' }).forEach(([k, v]) =>
        hit.setAttribute(k, v),
      );
      g.append(hit);
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      Object.entries({ x, y: top, width: bw - 4, height: hgt, rx: 4 }).forEach(([k, v]) => r.setAttribute(k, v));
      g.append(r);
      svg.append(g);
      // not by color alone: a mark over weeks below the cushion or short
      if (cls !== 'ok')
        el(
          'text',
          {
            x: x + (bw - 4) / 2,
            y: Math.max(padT + 10, top - 4),
            class: 'cfax cfmark',
            'text-anchor': 'middle',
            'aria-hidden': 'true',
          },
          cls === 'short' ? '✕' : '!',
        );
      if (i % 3 === 0)
        el(
          'text',
          { x: x + (bw - 4) / 2, y: H - 8, class: 'cfax', 'text-anchor': 'middle' },
          new Date(w.d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        );
    });
    return { svg, weeks };
  }

  function cfAsks(c, o) {
    const rent = rentSet(c) ? null : suggestBills().find(b => /rent|mortgage/i.test(b.t)),
      w = A.words(),
      pIn = h('input', {
        type: 'number',
        min: '0',
        max: '100',
        step: '1',
        value: String(o.restockPct || ''),
        'aria-label': 'Stock cost as a share of sales, percent',
      }),
      done = () => {
        A.save();
        A.route();
      };
    const parts = [
      rentSet(c)
        ? null
        : h(
            'div',
            { class: 'cfask cfrent' },
            h('p', null, h('b', null, 'Rent: '), 'not in yet. '),
            h(
              'div',
              { class: 'row' },
              rent
                ? h(
                    'button',
                    {
                      class: 'btn sm',
                      type: 'button',
                      onclick: () => {
                        c.bills.push(Object.assign({ id: A.uid() }, rent));
                        done();
                      },
                    },
                    '+ ' + rent.t + ' ' + whole(rent.amt) + ' a month (' + (rent.from || 'from Expenses') + ')',
                  )
                : h(
                    'a',
                    {
                      class: 'btn sm ghost',
                      href: '#cfaddrent',
                      onclick: e => {
                        e.preventDefault();
                        const i = document.querySelector('.cfadd input[name=t]');
                        if (i) ((i.value = 'Rent'), i.focus());
                      },
                    },
                    'Add rent below',
                  ),
              h(
                'button',
                { class: 'btn sm ghost', type: 'button', onclick: () => ((c.noRent = true), done()) },
                'No rent',
              ),
            ),
          ),
      restockSet(c)
        ? null
        : h(
            'div',
            { class: 'cfask cfstock' },
            h(
              'label',
              { class: 'f' },
              (w.kind === 'food' ? 'Food and supplies cost' : 'Stock cost') + ' as a share of sales (%)',
              pIn,
              h(
                'span',
                { class: 'small muted' },
                o.restockPct
                  ? 'A guess for your kind of store. Use it or type your own.'
                  : 'Type what your stock usually costs for each $100 of sales.',
              ),
            ),
            h(
              'button',
              { class: 'btn sm', type: 'button', onclick: () => ((c.restockPct = +pIn.value || 0), done()) },
              'Use this',
            ),
          ),
    ].filter(Boolean);
    return parts.length
      ? h(
          'div',
          { class: 'card grid cfasks' },
          h('h2', null, parts.length > 1 ? 'Two things first' : 'One thing first'),
          ...parts,
        )
      : null;
  }
  function view(v) {
    v.append(
      head(
        'Money',
        'Can I pay my bills?',
        "Your cash for the next 90 days, week by week: money coming in from sales, and everything going out on the day it's due.",
      ),
    );
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'The cash forecast'));
      return;
    }
    loadShopSales();
    loadTax();
    loadSeason();
    // accounts on Bills and accounts with a due date are bills here too (made fresh, in case they changed elsewhere)
    if (window.SSBills && SSBills.syncForecast) SSBills.syncForecast();
    const c = C(),
      o = settings();
    // the one number to start from
    const bankIn = h('input', {
      type: 'number',
      step: '1',
      min: '0',
      value: c.bank != null ? c.bank : '',
      placeholder: 'e.g. 6200',
      'aria-label': 'Cash in the business bank account today',
    });
    const start = h(
      'div',
      { class: 'card grid' },
      h('h2', null, "Start here: what's in the business bank account today?"),
      h(
        'div',
        { class: 'row' },
        bankIn,
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              c.bank = +bankIn.value || 0;
              c.bankAt = today();
              A.save();
              A.route();
            },
          },
          'Use this',
        ),
      ),
      c.bankAt
        ? h(
            'p',
            { class: 'small muted' },
            'Last updated ' + A.fmtDate(c.bankAt) + '. Update it once a week for the best forecast.',
            sinceLine(c),
          )
        : h(
            'p',
            { class: 'small muted' },
            'Look at your bank app. Leave out your personal account. Type the number in this box and tap Use this: the forecast shows up below.',
          ),
    );
    v.append(start);
    if (c.bank == null) return;

    // fixw36 (a04): rent paid in Expenses fills the rent question by itself (it can be changed under the bills)
    if (!rentSet(c) && !c.rentAuto) {
      const r = suggestBills().find(b => RENT_RE.test(b.t));
      if (r) {
        c.bills.push(Object.assign({ id: A.uid(), auto: true }, r));
        c.rentAuto = true; // once: removed, it is not put back
        A.save();
      }
    }
    // fixw34 (a04): rent and the stock cost share, asked above the result (they move it most)
    const asks = cfAsks(c, o),
      rentAuto = c.bills.find(b => b.auto && RENT_RE.test(b.t || ''));
    if (asks) v.append(asks);
    if (rentAuto)
      v.append(
        h(
          'p',
          { class: 'small muted cfrentauto' },
          (rentAuto.from ? 'Monthly costs: ' : 'Rent: ') +
            whole(+rentAuto.amt || 0) +
            ' a month, ' +
            (rentAuto.from || 'from Expenses') +
            ', next due ' +
            A.fmtDate(rentAuto.next) +
            '. Wrong? Remove it under the bills below and add your own.',
        ),
      );
    // what-if state (not saved)
    const st = (view.st = view.st || { salesAdj: 0, buy: 0, buyOn: addDays(today(), 7) });
    // fixp16 (p36 #5): Buying budget's "Try it on Can I pay my bills?" brings its amount
    if (A.cfBuyPre > 0) {
      st.buy = Math.round(+A.cfBuyPre);
      A.cfBuyPre = null;
    }
    const box = h('div');
    const draw = () => {
      const f = forecast(Object.assign({}, o, st)),
        { svg, weeks } = chart(f, o.cushion);
      const worst = f.low90,
        ok = worst.bal >= 0,
        comfy = worst.bal >= o.cushion,
        unset = [!rentSet(c) && 'rent', !restockSet(c) && 'restocking'].filter(Boolean),
        // fixw35 (a04): a usual week from a few typed days is a guess: under 4 weeks of sales, say on how many days
        rough = o.salesFrom === 'typed' ? typedDays() : 0;
      const head2 = h(
        'div',
        {
          class:
            'card cfhead ' +
            (!(c.bills || []).length || (ok && unset.length) ? 'thin' : ok ? (comfy ? 'ok' : 'thin') : 'short'),
        },
        h(
          'p',
          { class: 'cfbig' },
          !(c.bills || []).length && !c.noRent
            ? "No bills are written down yet, so this can't tell if you can pay them. Add rent, utilities and loans below."
            : ok && unset.length
              ? 'Not sure yet: answer ' +
                (unset.length > 1 ? 'the two questions' : 'the question') +
                ' above (' +
                unset.join(' and ') +
                ').'
              : ok
                ? comfy
                  ? rough
                    ? 'Rough guess: you can pay every bill for the next 90 days.'
                    : '✓ You can pay every bill for the next 90 days' + onlyOf(o, c) + '.'
                  : '⚠ You can pay every bill, but it gets tight.'
                : "✕ You'd come up short.",
        ),
        rough
          ? h(
              'p',
              { class: 'small cfrough' },
              'Based on ' + rough + (rough === 1 ? ' day' : ' days') + ' of sales: rough until 4 weeks.',
            )
          : null,
        A.bankOld()
          ? h(
              'p',
              { class: 'msg cfold' },
              '⚠ This starts from a bank balance typed ' +
                A.bankOld() +
                ' days ago (' +
                whole(+C().bank || 0) +
                ' on ' +
                A.fmtDate(C().bankAt) +
                "). Type today's above before you trust it.",
            )
          : null,
        h(
          'p',
          null,
          'Lowest point: ',
          h('b', null, whole(worst.bal)),
          ' around ' + A.fmtDate(worst.d) + '.',
          !ok
            ? " That's " + whole(-worst.bal) + ' short.'
            : !comfy
              ? ' Below your ' + whole(o.cushion) + ' cushion.'
              : '',
        ),
        runway(o, f),
        f.seasonMos && f.seasonMos.length
          ? h(
              'p',
              { class: 'small cfseason' },
              'Sales for ' +
                f.seasonMos.join(', ').replace(/, ([^,]*)$/, ' and $1') +
                ": last year's same months, from Tax year (season), not a usual week.",
            )
          : null,
        o.tax && o.tax.date <= addDays(today(), 90)
          ? h(
              'p',
              { class: 'small' },
              (o.tax.amount > 0 || o.tax.rough > 0
                ? 'Counts the estimated income tax. '
                : A.books.notOpenYet && A.books.notOpenYet()
                  ? '' // fixp5 (p11): the text says it starts after the first sale
                  : 'Estimated income tax is not counted yet. ') + String(o.tax.text || '').replace(/\.?$/, '. '),
              h('a', { href: '#/ownerpay' }, 'Owner pay'),
            )
          : null,
      );
      const tiles = h(
        'div',
        { class: 'cftiles' },
        [
          ['Next 30 days', f.low30],
          ['Next 60 days', f.low60],
          ['Next 90 days', f.low90],
        ].map(([t, x]) =>
          h(
            'div',
            { class: 'tile stat' },
            h('span', null, t),
            h('b', null, whole(x.bal)),
            h('em', null, x.bal < 0 ? 'short' : 'lowest point'),
          ),
        ),
      );
      const table = h(
        'details',
        null,
        h('summary', null, 'See it as a table'),
        h(
          'table',
          { class: 'cftable' },
          h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Week ending'), h('th', { scope: 'col' }, 'Cash'))),
          h(
            'tbody',
            null,
            weeks.map(w => h('tr', null, h('td', null, A.fmtDate(w.d)), h('td', null, whole(w.bal)))),
          ),
        ),
      );
      // fixw35 (a04): the estimated income tax payment is always listed, whatever its size
      // Dec 31 (r01): sales tax collected and staff pay are always listed too, whatever their size
      // Twelve months of late sales tax filled the list and hid every payment still to come: more than two are one line
      const wasDue = e => /^Sales tax, .*\(was due /.test(e.t),
        lateL = f.events.filter(wasDue),
        nameOf = e => e.t.replace(/^Sales tax, | \(was due .*$/g, '');
      const big = (
        lateL.length > 2
          ? [
              {
                d: lateL[0].d,
                t:
                  'Sales tax not marked paid: ' +
                  lateL.length +
                  ' periods, ' +
                  nameOf(lateL[0]) +
                  ' to ' +
                  nameOf(lateL[lateL.length - 1]),
                amt: lateL.reduce((n, e) => n + e.amt, 0),
              },
            ]
          : lateL
      ).concat(f.events.filter(e => !wasDue(e) && (e.amt >= 200 || e.tax || e.pay)).slice(0, 12));
      box.replaceChildren(
        head2,
        tiles,
        // fixw36 (a04): until rent and the stock share are answered the chart is grey and says it is not a forecast yet
        h(
          'div',
          { class: 'card' + (unset.length ? ' cfnot' : '') },
          h(
            'h2',
            null,
            unset.length
              ? 'Not a forecast yet: ' + unset.length + (unset.length > 1 ? ' answers' : ' answer') + ' missing'
              : 'Cash at the end of each week',
          ),
          svg,
          h(
            'p',
            { class: 'small muted' },
            'Green: above your cushion. Gold with !: below it. Red with ✕: short. The dashed line is your cushion. Tap a bar for its number.',
          ),
          table,
        ),
        big.length
          ? h(
              'div',
              { class: 'card' },
              h('h2', null, 'Big payments coming'),
              h(
                'ul',
                { class: 'cfevents' },
                big.map(e =>
                  e.how
                    ? h(
                        'li',
                        { class: 'cfhow' },
                        h(
                          'details',
                          null,
                          h(
                            'summary',
                            null,
                            h('span', null, A.fmtDate(e.d) + ' · ' + e.t + ' ›'),
                            h('b', null, whole(e.amt)),
                          ),
                          h('p', { class: 'small' }, e.how),
                        ),
                      )
                    : h('li', null, h('span', null, A.fmtDate(e.d) + ' · ' + e.t), h('b', null, whole(e.amt))),
                ),
              ),
            )
          : '',
      );
    };
    // sliders: the hidden effect before you decide
    const salesOut = h('output', null, '');
    const salesR = h('input', {
      type: 'range',
      min: '-30',
      max: '30',
      step: '5',
      value: String(st.salesAdj),
      'aria-label': 'Sales compared with usual, percent',
    });
    const setSales = () => {
      st.salesAdj = +salesR.value;
      salesOut.textContent =
        (st.salesAdj > 0 ? '+' : '') + st.salesAdj + '% (' + whole(o.sales * (1 + st.salesAdj / 100)) + ' a week)';
      draw();
    };
    salesR.addEventListener('input', setSales);
    const buyIn = h('input', {
      type: 'number',
      min: '0',
      step: '50',
      value: st.buy || '',
      placeholder: 'e.g. 2500',
      'aria-label': 'One-time purchase amount',
    });
    // fixp16 (p36 #5): a typed date counts as soon as it is a whole date (not only on change), inside the 90 days shown
    const buyOn = h('input', {
      type: 'date',
      value: st.buyOn,
      min: today(),
      max: addDays(today(), 90),
      'aria-label': 'When you would pay it',
    });
    const buySay = h('span', { class: 'small muted cfbuysay', role: 'status' });
    const spSay = h('p', { class: 'small cfspring' });
    const sayBuy = () => {
      buySay.textContent = st.buy > 0 ? whole(st.buy) + ' on ' + A.fmtDate(st.buyOn) : '';
      const sp = A.springBudget && A.springBudget();
      spSay.replaceChildren(
        ...(sp
          ? ['Your spring buying budget: ' + whole(sp.amt) + '. ', h('a', { href: '#/buybudget' }, 'Buying budget ›')]
          : []),
      );
    };
    const upd = () => {
      st.buy = A.amt ? A.amt(buyIn.value) || 0 : +buyIn.value || 0;
      const d = buyOn.value;
      if (/^\d{4}-\d\d-\d\d$/.test(d) && d >= today() && d <= addDays(today(), 90)) st.buyOn = d;
      sayBuy();
      draw();
    };
    buyIn.addEventListener('input', upd);
    buyOn.addEventListener('input', upd);
    buyOn.addEventListener('change', upd);
    const spBtn =
      isMgr() && A.saveSpring
        ? h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => {
                if (!(st.buy > 0)) return toast('Type the purchase amount first');
                A.saveSpring(st.buy, st.buyOn);
                toast('Saved as your spring buying budget: ' + whole(st.buy) + ' ✓');
                sayBuy();
              },
            },
            'Save this as my ' + buyNm() + ' budget',
          )
        : null;
    sayBuy();
    v.append(
      box,
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'What if…'),
        h('label', { class: 'f' }, 'Sales compared with usual: ', salesOut, salesR),
        h(
          'div',
          { class: 'f' },
          h('span', null, 'Can I afford a one-time purchase? (a big order, equipment, a repair)'),
          h('div', { class: 'row' }, buyIn, buyOn, buySay),
        ),
        spBtn ? h('div', { class: 'row' }, spBtn) : null,
        spSay,
        h(
          'p',
          { class: 'small muted' },
          spBtn
            ? 'Moving these saves nothing. Save this as my ' + buyNm() + ' budget keeps the amount for Buying budget.'
            : "These don't save anything. Move them and watch the lowest point.",
        ),
      ),
    );
    setSales();

    // what goes into it
    const num = (k, label, val, help, step) => {
      const i = h('input', { type: 'number', step: step || '1', value: val, 'aria-label': label });
      i.addEventListener('change', () => {
        if (k === 'taxPct') A.setStoreTax(i.value === '' ? null : Math.min(20, Math.max(0, +i.value)));
        else c[k] = i.value === '' ? null : +i.value;
        A.save();
        A.route();
      });
      return h('label', { class: 'f' }, label, i, help ? h('span', { class: 'small muted' }, help) : null);
    };
    const from =
      {
        shopify: 'From Shopify, the last 4 weeks.',
        sample: 'Sample number for the demo.',
        you: 'Your number.',
        typed: "From the days typed on Today's sales, the last 4 weeks.",
        none: 'Connect Shopify, or type your usual week.',
      }[o.salesFrom] + (o.season ? " For months you had last year, the forecast uses that month's sales instead." : '');
    const typeIt =
      o.salesFrom === 'none' || o.salesFrom === 'sample'
        ? [' ', h('a', { href: '#/sales' }, 'Type your sales instead')]
        : null;
    const inputs = h(
      'details',
      { class: 'card' },
      h(
        'summary',
        null,
        h('b', null, 'What goes into the forecast'),
        h('span', { class: 'small muted' }, ' · tap to check or change'),
      ),
      h(
        'div',
        { class: 'grid' },
        num('sales', 'Sales in a usual week, before tax ($)', o.sales, [
          from + ' Clear the box to go back to it.',
          typeIt,
        ]),
        num(
          'restockPct',
          'Restocking, as a share of sales (%)',
          (c.restockPct == null || c.restockPct === '') && !bookish() ? '' : o.restockPct,
          'What you spend to put sold items back on the shelf. ' +
            (bookish()
              ? 'New books usually cost a store 54 to 60% of the cover price.'
              : c.restockPct != null && c.restockPct !== ''
                ? 'Your number.'
                : o.restockPct
                  ? 'Counting ' + o.restockPct + '%, a guess for your kind of store, until you type your own.'
                  : 'Type what your stock usually costs, as a share of sales. Until you do, the forecast counts no restocking.'),
        ),
        num(
          'payroll',
          'Payroll for a week, with employer taxes ($)',
          o.payroll,
          {
            you: 'Your number.',
            schedule: "From next week's schedule and pay rates.",
            clock: 'From last week on the time clock (' + (o.clock && o.clock.hrs) + ' hours) and pay rates.',
            none: 'Nothing on the schedule or the time clock yet. Type a usual week.',
          }[o.payFrom] +
            // wave 9 (zv325 #4): the employer taxes in it, said in dollars
            (o.payFrom === 'schedule' || o.payFrom === 'clock' ? ' ' + A.payTax(o.payroll) + '.' : '') +
            (o.clock && o.clock.noRate.length
              ? ' ⚠ ' +
                o.clock.noRate.join(', ') +
                ' clocked in but has no pay rate, so their pay is left out. Add it on Team.'
              : ''),
        ),
        h(
          'label',
          { class: 'f' },
          'Payday',
          (() => {
            const s = h(
              'select',
              { 'aria-label': 'How often you pay' },
              ['week', '2weeks'].map(k =>
                h('option', { value: k, selected: o.payEvery === k }, EVERY[k] + ' (Fridays)'),
              ),
            );
            s.addEventListener('change', () => {
              c.payEvery = s.value;
              A.save();
              A.route();
            });
            return s;
          })(),
        ),
        num(
          'taxPct',
          'Sales tax rate (%)',
          A.storeTax(S().site) ?? (A.salesTax(S().site) == null ? '' : o.taxPct),
          A.taxState().wi && !(window.STUBE && window.STUBE.other)
            ? 'Langlade County is 5.5%. Paid on the same due dates as on Money.'
            : 'State and local together. Paid on the same due dates as on Money.',
          '0.01',
        ),
        A.storeTax(S().site) == null && A.salesTax(S().site) == null
          ? A.taxSuggest(n => {
              A.setStoreTax(n);
              A.route();
            })
          : null,
        num(
          'cushion',
          'Your cushion ($)',
          o.cushion,
          'The least you want in the bank, for surprises. Many owners aim for two weeks of costs.',
        ),
      ),
    );
    // bills
    const sug = suggestBills();
    const bills = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Bills and due dates'),
      h(
        'p',
        { class: 'small muted' },
        'Rent, loan payments, insurance, utilities, vendor invoices: anything with a date. Prepaid orders count when you pay them. Cards, loans and vendor terms come in from ',
        h('a', { href: '#/bills' }, 'Bills and accounts'),
        '.',
      ),
      c.bills.length
        ? h(
            'ul',
            { class: 'cfbills' },
            c.bills
              .slice()
              .sort((a, b) => (a.next < b.next ? -1 : 1))
              .map(b =>
                h(
                  'li',
                  null,
                  h(
                    'span',
                    null,
                    h('b', null, b.t),
                    ' · ' + whole(+b.amt) + ' · ' + EVERY[b.every] + ', next ' + A.fmtDate(nextOf(b)),
                  ),
                  b.fromBills
                    ? h('a', { class: 'linkbtn small', href: '#/bills' }, 'In Bills and accounts')
                    : h(
                        'button',
                        {
                          class: 'linkbtn small',
                          type: 'button',
                          onclick: () => {
                            c.bills = c.bills.filter(x => x !== b);
                            A.save();
                            A.route();
                          },
                        },
                        'Remove',
                      ),
                ),
              ),
          )
        : h('p', null, 'No bills yet.'),
      sug.length
        ? h(
            'div',
            { class: 'cfsug' },
            h(
              'p',
              { class: 'small' },
              sug.some(b => b.from)
                ? 'These look like regular bills:'
                : 'From your Expenses, these look like regular bills:',
            ),
            sug.map(b =>
              h(
                'button',
                {
                  class: 'btn ghost sm',
                  type: 'button',
                  onclick: () => {
                    c.bills.push(Object.assign({ id: A.uid() }, b));
                    A.save();
                    A.route();
                  },
                },
                '+ ' + b.t + ' ' + whole(b.amt) + ' a month' + (b.from ? ' (' + b.from + ')' : ''),
              ),
            ),
          )
        : null,
    );
    const f2 = h(
      'form',
      { class: 'grid cfadd' },
      h(
        'label',
        { class: 'f' },
        'What',
        h('input', { name: 't', required: true, maxlength: '60', placeholder: 'Rent' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Amount ($)',
        h('input', { name: 'amt', type: 'number', min: '0', step: '1', required: true }),
      ),
      h(
        'label',
        { class: 'f' },
        'How often',
        h(
          'select',
          { name: 'every' },
          Object.entries(EVERY).map(([k, t]) => h('option', { value: k, selected: k === 'month' }, t)),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Next due',
        h('input', { name: 'next', type: 'date', required: true, value: addDays(today(), 7) }),
      ),
      h('button', { class: 'btn sm', type: 'submit' }, 'Add bill'),
    );
    f2.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f2);
      c.bills.push({
        id: A.uid(),
        t: String(d.get('t')).trim(),
        amt: +d.get('amt') || 0,
        every: d.get('every'),
        next: d.get('next'),
      });
      A.save();
      toast('Added');
      A.route();
    });
    bills.append(f2);
    v.append(
      bills,
      inputs,
      h(
        'p',
        { class: 'small muted' },
        'A forecast is a best guess from the numbers above, not a promise. Sales swing with the seasons; update the bank number weekly and it stays close.',
      ),
    );
  }

  // For Bills and accounts: the lowest cash point in 90 days if you also pay `amt` on `on`. null until the bank number is in.
  // For Buying budget: the whole 91-day forecast with a one-time outlay today and a sales change. null until the bank number is in.
  A.cashForecast = o => {
    const c = (S().cashflow || {})[S().site];
    if (!c || c.bank == null) return null;
    // fixp1 (p03): Where your money is had no Jan 15 estimated tax (it loaded only on this screen)
    loadTax();
    loadSeason();
    try {
      return forecast(Object.assign({}, settings(), { salesAdj: 0, buy: 0, buyOn: today() }, o || {}));
    } catch (e) {
      return null;
    }
  };
  // fixp4 (p09): the owner's "safe to take" cushion: bills and staff pay in the forecast for the next `days` days (taxes
  // are set aside on their own). {amt, pay, bills: how many bill dates}, or null.
  A.cashCushion = days => {
    try {
      const end = addDays(today(), days || 30),
        f = forecast(Object.assign({}, settings(), { bank: 0, salesAdj: 0, buy: 0, buyOn: today() })),
        ev = f.events.filter(e => e.d < end && !e.tax && !e.buy),
        pay = ev.filter(e => e.pay).reduce((a, e) => a + e.amt, 0);
      return {
        amt: Math.round(ev.reduce((a, e) => a + e.amt, 0)),
        pay: Math.round(pay),
        bills: ev.filter(e => !e.pay).length,
      };
    } catch (e) {
      return null;
    }
  };
  A.cashLowest = (amt, on) => {
    const c = (S().cashflow || {})[S().site];
    if (!c || c.bank == null) return null;
    try {
      return forecast(Object.assign({}, settings(), { salesAdj: 0, buy: +amt || 0, buyOn: on || today() })).low90;
    } catch (e) {
      return null;
    }
  };
  A.register({
    id: 'cashflow',
    name: 'Cash forecast',
    what: 'Can I pay my bills in 30, 60 and 90 days? Sales in, restocking, payroll, bills and sales tax out, with what-if sliders.',
    tiers: ['manager', 'owner'],
    views: { cashflow: { t: 'Can I pay my bills?', ic: '📆', render: view, area: 'money', group: "How it's going" } },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('cashflow')) t.modules.push('cashflow');
  });
  A.cashNumbers = () => settings(); // usual sales, restocking share and payroll, for the master calendar (plancal.js)
  if (window.SSAreas)
    SSAreas.needs.push(() => {
      if (!isMgr()) return [];
      const c = (S().cashflow || {})[S().site];
      if (!c || c.bank == null) return [];
      try {
        const f = forecast(Object.assign({}, settings(), { salesAdj: 0, buy: 0 }));
        return f.low30.bal < 0
          ? [{ t: 'Cash runs short around ' + A.fmtDate(f.low30.d), href: '#/cashflow', area: 'money' }]
          : [];
      } catch (e) {
        return [];
      }
    });
})();
