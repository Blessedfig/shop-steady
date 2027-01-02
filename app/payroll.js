// Payroll (OWNER ONLY): turns time clock hours into a pay run, hands it to a licensed payroll service that
// withholds and files the taxes, and keeps the records.
//   Why a service: federal income tax (IRS Pub 15-T), Social Security and Medicare, Wisconsin withholding (Pub W-166),
//   the tax deposits, Form 941 every quarter, 940, WT-6/WT-7, unemployment reports, W-2s and the new-hire report
//   all carry penalties when they are late or wrong. Gusto or QuickBooks Payroll do all of that from each person's
//   W-4 and WT-4 and pay staff by direct deposit. This screen does the part they can't: the hours.
//   Pay run   : pay periods (weekly, every two weeks, twice a month or monthly), hours per workweek from the time
//               clock, overtime at 1.5x after 40 hours in each Sunday to Saturday workweek (federal FLSA and Wisconsin
//               have no daily overtime), gross pay, a file for the payroll service, and the employer's cost.
//   Paid      : the owner types what the service actually charged and the run is locked; wages and employer taxes go
//               into Expenses (Payroll, Payroll taxes) so the Tax year screen and QuickBooks see them.
//   Setup     : the one-time accounts and the paperwork for each new hire, with what the law requires and when.
// Data lives in the 'payroll' area, which only the owner can read or save (supabase/payroll.sql). Hourly rates and
// the pay schedule stay in 'pay' (Team screen, payperiod.js) so managers can still see timesheets and pay periods.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, download, toCsv, isoDay, addDays, uid } = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner' && (A.demo || A.myRole === 'owner');
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('payroll')) t.modules.push('payroll');
  });

  // Rates that change by year. Checked Nov 2026; update each January (see the Setup tab for where).
  const SS_BASE = { 2026: 184500, 2027: 192300 }; // SSA; add each year
  const ssBaseFor = y => SS_BASE[y] || SS_BASE[Math.max(...Object.keys(SS_BASE).map(Number))];
  const RATES = {
    ss: 0.062,
    // Social Security, employee and employer each: this year's wage base (a pay run uses the year of its payday)
    get ssBase() {
      return ssBaseFor(new Date().getFullYear());
    },
    med: 0.0145, // Medicare, each (plus 0.9% employee-only over $200,000, the service handles it)
    futa: 0.006,
    futaBase: 7000, // federal unemployment after the 5.4% state credit, first $7,000 per person per year
    suiBase: 14000,
    suiNew: 3.05, // Wisconsin unemployment: first $14,000 per person per year; new-employer rate (%),
    // 2.90 to 3.25 by payroll size and industry. Use the rate on your DWD notice.
    minWage: 7.25, // Wisconsin and federal minimum wage per hour
  };
  const FREQ = {
    weekly: 'Every week',
    biweekly: 'Every two weeks',
    semimonthly: 'Twice a month (1st to 15th, 16th to end)',
    monthly: 'Once a month',
  };
  // Anchor 9 (a07): "We do payroll ourselves" and "Another service" change the steps (no Gusto file or deadline)
  const PROVIDERS = {
    gusto: 'Gusto',
    quickbooks: 'QuickBooks Payroll',
    self: 'We do payroll ourselves',
    other: 'Another payroll service',
  };

  // ---------- state ----------
  const P = () => {
    const s = S();
    s.payroll = s.payroll || {};
    const p = s.payroll;
    p.settings = p.settings || { provider: 'gusto', sui: RATES.suiNew };
    if (!p.settings.ownerMode) p.settings.ownerMode = 'draws'; // 'draws' (sole owner, partner) or 'salary' (S-corp or C-corp owner on payroll)
    p.runs = p.runs || [];
    p.bonuses = p.bonuses || [];
    p.people = p.people || {};
    p.check = p.check || {};
    p.est = p.est || [];
    return p;
  };
  const site = () => S().site;
  const team = () => ((S().shifts || {}).team || {})[site()] || [];
  const staff = () => team().filter(p => p.tier !== 'owner');
  const owners = () => team().filter(p => p.tier === 'owner');
  const salaryMode = () => P().settings.ownerMode === 'salary';
  const rateOn = (p, day) => +A.rateOn(p, day) || 0; // the rate in force on that day (shell.js)
  const rateOf = p => rateOn(p, today());
  const payName = p => (P().people[p.id] || {}).name || p.n.replace(/ \(sample\)$/, '');
  const r2 = n => Math.round(n * 100) / 100;
  // Hours in the files, to two decimals: hours x rate has to give the pay beside it (1.4 x $25.50 read 72 cents high)
  const hrs = m => Math.round(m / 0.6) / 100;
  const today = () => isoDay(new Date());
  const pct = x => +(x * 100).toFixed(2) + '%',
    usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const sunday = iso => {
    const d = new Date(iso + 'T12:00:00');
    return addDays(iso, -d.getDay());
  };

  // ---------- pay periods ----------
  // The pay schedule (how often, first day, payday) has one copy in the 'pay' area, so managers' Timesheets and
  // Pay period screens use the same periods (payperiod.js, wave 3 zv273). Weekly and every-two-weeks periods start on
  // a Sunday. w33: every period pays the days inside its own dates (figure, below).
  const PS = () => A.payPeriods.sched();
  const periodOf = iso => A.payPeriods.periodOf(iso);
  const payday = per => A.payPeriods.payday(per);

  // the pay run for a period, worked out fresh from the time clock
  // w33 (a07): a run pays the punches whose day is inside its own dates (SSShifts.rangeMins: the rule See the days,
  // Timesheets and Pay period use). It paid whole Sunday to Saturday weeks, so Dec 14-15 slid into the next run and
  // Dec 27 out of Dec 16-31. Workweeks only decide overtime: the hours after the 40th of the week, on the days they
  // fall. The store's local day, timed meal breaks of 30+ minutes unpaid, and the person by their team id (shifts.js).
  const weeksOf = per => {
    const out = [];
    for (let wk = sunday(per.start); wk <= per.end; wk = addDays(wk, 7)) out.push(wk);
    return out;
  };
  function figure(per) {
    const from = per.start,
      to = per.end,
      weeks = weeksOf(per),
      rows = [],
      T = window.SSShifts || {},
      dayOf = T.dayOf || (iso => iso.slice(0, 10));
    // still clocked in, or a break left running: reported, and the run waits
    // fixw39 (security): a clock-in marked "Not a real shift" counts 0 h, so it never holds the run
    const notReal = p => (T.notOff ? T.notOff(p) : !!p.notReal);
    const open = (((S().shifts || {}).punches || {})[site()] || []).filter(p => {
      const d = dayOf(p.in);
      return d >= from && d <= to && !notReal(p) && (!p.out || (T.brkOdd && T.brkOdd(p)));
    });
    // Paid sick time and time off, the way Pay period adds it (payperiod.js)
    const offIn = weeks.map(wk => (T.awayIn ? T.awayIn(wk) : []).filter(o => o.date >= from && o.date <= to));
    const dm = T.rangeMins ? T.rangeMins(site(), from, to) : {};
    // Dec 28 (a09): each day at the rate in force that day (A.rateOn), so a raise never reprices weeks already worked.
    // Two rates in one week: overtime's extra half at that week's average rate.
    const endDay = per.end < today() ? per.end : today();
    staff().forEach(p => {
      const rate = rateOn(p, endDay),
        k = T.keyOf ? T.keyOf(p) : p.n,
        days = dm[k] || {},
        x = T.rangePay ? T.rangePay(p, days) : { weeks: [] },
        by = {};
      x.weeks.forEach(w => {
        const ds = Object.keys(days)
            .sort()
            .filter(d => days[d].wk === w.wk && days[d].m > 0),
          otDay = w.ot ? ds.find(d => days[d].ot > 0) : '',
          // the 40th hour was passed in the run before: every hour here is overtime
          otBefore = !!otDay && w.wk < from && otDay === ds[0] && days[otDay].ot === days[otDay].m;
        by[w.wk] = Object.assign(
          {
            wk: w.wk,
            from: w.wk < from ? from : w.wk,
            to: addDays(w.wk, 6) > to ? to : addDays(w.wk, 6),
            reg: w.reg,
            ot: w.ot,
            off: 0,
            rate: w.rate,
            gross: w.pay,
          },
          w.rates.length > 1 ? { rates: w.rates } : {},
          otDay ? { otDay } : {},
          otBefore ? { otBefore } : {},
        );
      });
      weeks.forEach((wk, i) =>
        offIn[i]
          .filter(o => (T.awayFor ? T.awayFor(o, p) : o.who === p.n))
          .forEach(o => {
            const r = rateOn(p, o.date),
              w = (by[wk] = by[wk] || {
                wk,
                from: wk < from ? from : wk,
                to: addDays(wk, 6) > to ? to : addDays(wk, 6),
                reg: 0,
                ot: 0,
                off: 0,
                rate: r,
                gross: 0,
              });
            w.off += (+o.hours || 0) * 60;
            w.gross = r2(w.gross + (+o.hours || 0) * r);
            if (r !== w.rate && (w.reg || w.ot)) w.rates = [...new Set((w.rates || [w.rate]).concat(r))];
          }),
      );
      const wks = Object.keys(by)
        .sort()
        .map(wk => by[wk])
        .filter(w => w.reg || w.ot || w.off);
      if (!wks.length) return;
      const reg = wks.reduce((a, w) => a + w.reg, 0),
        ot = wks.reduce((a, w) => a + w.ot, 0),
        off = wks.reduce((a, w) => a + w.off, 0),
        gross = r2(wks.reduce((a, w) => a + w.gross, 0));
      const rates = [...new Set([].concat(...wks.map(w => w.rates || [w.rate])))];
      rows.push(
        Object.assign(
          { id: p.id, n: p.n, name: payName(p), rate: rates.length > 1 ? rate : rates[0], reg, ot, gross, weeks: wks },
          off ? { off } : {},
          rates.length > 1 ? { rates } : {},
        ),
      );
    });
    // Quest bonuses the owner OK'd (quests.js) are paid in the period they were OK'd, on top of the hours.
    (P().bonuses || [])
      .filter(b => b.site === site() && b.date >= per.start && b.date <= per.end)
      .forEach(b => {
        let row = rows.find(x => x.id === b.pid);
        if (!row) {
          const p = staff().find(x => x.id === b.pid);
          if (!p) return;
          row = { id: p.id, n: p.n, name: payName(p), rate: rateOf(p), reg: 0, ot: 0, gross: 0, weeks: [] };
          rows.push(row);
        }
        row.bonus = r2((row.bonus || 0) + b.amt);
        row.gross = r2(row.gross + b.amt);
        (row.bonusWhy = row.bonusWhy || []).push(b.why);
      });
    // w33 (a07): "Correction for Dec 1–15": hours an older saved run missed, added by the owner to this open run
    (P().corr || [])
      .filter(c => c.site === site() && c.into === per.start)
      .forEach(c =>
        c.rows.forEach(cr => {
          let row = rows.find(x => x.id === cr.id);
          if (!row) {
            const p = staff().find(x => x.id === cr.id);
            if (!p) return;
            row = { id: p.id, n: p.n, name: payName(p), rate: rateOf(p), reg: 0, ot: 0, gross: 0, weeks: [] };
            rows.push(row);
          }
          row.reg += cr.reg;
          row.ot += cr.ot;
          row.gross = r2(row.gross + cr.gross);
          (row.corr = row.corr || []).push({
            label: 'Correction for ' + A.payPeriods.span(c),
            reg: cr.reg,
            ot: cr.ot,
            gross: cr.gross,
          });
        }),
      );
    // An owner on salary is paid like any other worker: a set amount each pay period, not from the time clock.
    if (salaryMode())
      owners().forEach(p => {
        const g = r2(+P().settings.ownerSalary || 0);
        if (g > 0)
          rows.push({
            id: p.id,
            n: p.n,
            name: payName(p),
            rate: 0,
            reg: 0,
            ot: 0,
            gross: g,
            weeks: [],
            salaried: true,
          });
      });
    const unclear = T.unclear ? T.unclear(from, to).filter(x => x.kind !== 'shift') : [];
    return { weeks, rows, open, unclear };
  }

  // a07: the day a run's pay left the bank (Mark as paid); older runs: the payday they were for
  const paidOn = r => (r.paid && r.paid.on) || r.payday;
  // fixw39 (anchor 27, a07): a run paid after its payday says so, plainly (no payday-rule guide to link yet)
  const lateLine = r => {
    const n = Math.round((Date.parse(paidOn(r) + 'T12:00:00') - Date.parse(r.payday + 'T12:00:00')) / 864e5);
    return n > 0
      ? h('p', { class: 'small paidlate' }, 'Paid ' + n + ' day' + (n > 1 ? 's' : '') + ' after payday.')
      : null;
  };
  // a07: wages paid this year before the app, per person, typed on the Paid tab
  const before = (id, y) => +((P().people[id] || {}).before || {})[y] || 0;
  // Payroll expenses this year that no pay run here made (the old payroll, typed or imported)
  // fixw34 (a07): with q (1-4), only that quarter's
  const outsidePay = (y, q) =>
    r2(
      (S().exp || [])
        .filter(x => x.site === site() && x.cat === 'Payroll' && String(x.date || '').startsWith(String(y)))
        .filter(x => !q || Math.ceil(+String(x.date).slice(5, 7) / 3) === q)
        .filter(x => !String(x.src || '').startsWith('payroll:'))
        .reduce((a, x) => a + (+x.amt || 0), 0),
    );
  // ns4 (grace): "$30.00 paid before the app" was paid inside it. Of outsidePay, what is other pay on top of the clock
  // (weekly.js payKinds), and the rest, which may be from before the app.
  const extraPay = (from, to) => (A.typedPay ? A.typedPay(from, to).extra : []);
  const sumAmt = l => r2(l.reduce((a, x) => a + (+x.amt || 0), 0));
  const prePay = y => (outsidePay(y) > 0 ? r2(outsidePay(y) - sumAmt(extraPay(y + '-01-01', y + '-12-31'))) : 0);
  // Pay handed over in cash and typed in Expenses, then paid again on a pay run, counted twice. Expenses that look like
  // this run's pay: Payroll that no run made, from the period's first day to a week after payday, for what the run or
  // one person on it is owed. "Yes" makes it the run's own expense (src), so every screen counts it once.
  const samePay = run => {
    const no = run.notPay || [],
      gross = r2(run.rows.reduce((a, x) => a + x.gross, 0)),
      end = addDays([run.payday, (run.paid && run.paid.on) || ''].sort().pop(), 7),
      used = linkedPay(run).reduce((a, x) => a + (+x.amt || 0), 0),
      near = (a, b) => Math.abs(a - b) < 0.005;
    return (S().exp || []).filter(
      x =>
        x.site === site() &&
        x.cat === 'Payroll' &&
        !String(x.src || '').startsWith('payroll:') &&
        x.date >= run.start &&
        x.date <= end &&
        +x.amt > 0 &&
        +x.amt <= gross - used + 0.005 &&
        !no.includes(x.id) &&
        x.payIs !== 'extra' && // said on the Weekly summary already
        (near(+x.amt, gross) ||
          run.rows.some(
            r =>
              near(+x.amt, r.gross) ||
              (A.samePerson && [x.payee, x.note].some(n => n && A.samePerson(r.n, n))) ||
              (run.rows.length === 1 && String(x.src0 || x.src || '').startsWith('payout:')),
          )),
    );
  };
  // Expenses already tied to this run (the ones "Mark as paid" writes itself have ids starting pay-)
  const linkedPay = run =>
    !run.id
      ? []
      : (S().exp || []).filter(
          x => x.src === 'payroll:' + run.id && x.cat === 'Payroll' && !String(x.id).startsWith('pay-' + run.id),
        );
  function setWages(run) {
    // a run already marked paid: its own wages line keeps only what was not in Expenses before
    const w = (S().exp || []).find(x => x.id === 'pay-' + run.id + '-wages');
    if (!run.paid) return;
    const rest = r2(run.paid.gross - linkedPay(run).reduce((a, x) => a + (+x.amt || 0), 0));
    if (w && rest > 0.005) w.amt = rest;
    else if (w) S().exp = S().exp.filter(x => x !== w);
    else if (rest > 0.005)
      S().exp.push({
        id: 'pay-' + run.id + '-wages',
        site: site(),
        date: paidOn(run),
        cat: 'Payroll',
        amt: rest,
        payee: diy(run.provider) ? 'Payroll' : providerName(run.provider),
        note:
          'Payroll ' +
          run.start +
          ' to ' +
          run.end +
          (diy(run.provider) ? '' : ' (' + providerName(run.provider) + ')'),
        status: 'ok',
        src: 'payroll:' + run.id,
      });
  }
  const unlinkPay = run =>
    linkedPay(run).forEach(x => {
      if (x.src0) x.src = x.src0;
      else delete x.src;
      delete x.src0;
    });
  function samePayCard(run) {
    const l = samePay(run),
      got = linkedPay(run);
    if (!l.length && !got.length) return null;
    const redo = () => {
      setWages(run);
      A.save();
      A.route();
    };
    return h(
      'div',
      { class: 'card samepay' },
      l.map(x =>
        h(
          'div',
          null,
          h('h2', null, 'Is this ' + money(+x.amt) + ' the pay for this run?'),
          h(
            'p',
            null,
            'Expenses has ' +
              money(+x.amt) +
              ' of Payroll on ' +
              A.fmtDate(x.date) +
              (x.payee || x.note ? ' (' + [x.payee, x.note].filter(Boolean).join(', ') + ')' : '') +
              '. If it is the same pay, it counts once.',
          ),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn',
                type: 'button',
                onclick: () => {
                  if (x.src) x.src0 = x.src;
                  x.src = 'payroll:' + run.id;
                  toast('Counted once.');
                  redo();
                },
              },
              'Yes, same pay',
            ),
            h(
              'button',
              {
                class: 'btn ghost',
                type: 'button',
                onclick: () => {
                  run.notPay = (run.notPay || []).concat(x.id);
                  redo();
                },
              },
              'No, it is other pay',
            ),
          ),
        ),
      ),
      got.map(x =>
        h(
          'p',
          { class: 'small samepaid' },
          '✓ ' +
            money(+x.amt) +
            ' of this pay was already in Expenses (' +
            A.fmtDate(x.date) +
            '), so it is not added again. ',
          h(
            'button',
            {
              class: 'linkbtn',
              type: 'button',
              onclick: () => {
                if (x.src0) x.src = x.src0;
                else delete x.src;
                delete x.src0;
                redo();
              },
            },
            'Undo',
          ),
        ),
      ),
    );
  }
  // fixw37 (a06): a period marked "Paid outside the app" (payperiod.js), and the line said instead of an alarm for a
  // payday from before the schedule was saved: "Pay through Nov 30 is in Expenses ($38,983 in 2026)."
  const outside = per => (A.payPeriods.outsideOf ? A.payPeriods.outsideOf(per) : null);
  const beforeSched = per => !!PS().at && payday(per) < PS().at;
  // fixw39 (anchor 27, a07): the cut-off said is the last payroll expense's day ("Pay through Nov 30"), not the day the
  // schedule was saved, so it never sits next to "No pay recorded: Dec 1 to Dec 15" claiming to cover it
  function payBeforeSay() {
    // fixp4 (p09): a schedule saved Jan 1 looked only in the new year and said "not in Expenses yet" while the
    // December close counted $3,766 of pay logged. The year of the last pay logged before it is the one summed.
    const at = PS().at,
      all = (S().exp || [])
        .filter(x => x.site === site() && x.cat === 'Payroll' && !String(x.src || '').startsWith('payroll:'))
        .filter(x => x.date && x.date < at),
      last = all
        .map(x => x.date)
        .sort()
        .pop(),
      y = (last || at).slice(0, 4),
      amt = r2(all.filter(x => x.date.startsWith(y)).reduce((a, x) => a + (+x.amt || 0), 0));
    return amt > 0
      ? 'Pay through ' + A.fmtDate(last) + ' is in Expenses (' + money(amt) + ' in ' + y + ').'
      : 'Pay before ' + A.fmtDate(at) + ' is not in Expenses yet.';
  }
  // Year-to-date is known once the owner saved the before-the-app wages, or the app ran pay from the year's start.
  const ytdKnown = y => {
    if ((P().ytdSet || {})[site() + ':' + y]) return true;
    if (prePay(y) > 0.005) return false;
    const first = P()
      .runs.filter(r => r.site === site() && r.payday.slice(0, 4) === String(y))
      .sort((a, b) => a.start.localeCompare(b.start))[0];
    return !!first && first.start <= y + '-01-15';
  };
  // wages already paid this calendar year, by person (pay before the app, plus earlier pay runs), for the wage caps.
  // Dec 27 (a07): with a run, every run of the year paid before it counts, saved or paid, so a waiting run reaches
  // the caps too (it used to count only paid runs). The year is the payday's year: the caps start over each January.
  function ytd(year, run) {
    const by = {};
    Object.keys(P().people).forEach(id => {
      if (before(id, year)) by[id] = before(id, year);
    });
    const earlier = r =>
      run
        ? r !== run &&
          !(run.id && r.id === run.id) &&
          (r.payday < run.payday || (r.payday === run.payday && r.start < run.start))
        : r.status === 'paid';
    P()
      .runs.filter(r => r.site === site() && r.payday.slice(0, 4) === String(year) && earlier(r))
      .forEach(r =>
        r.rows.forEach(x => {
          by[x.id] = (by[x.id] || 0) + x.gross;
        }),
      );
    return by;
  }
  // fixp1 (p03): no pay run yet this year, but wages before the app are saved: the employer taxes on a usual week
  // from here on (the yearly caps already passed come off), so Money, Weekly and Tax year don't use a flat 11%.
  // A share of wages, or null (nothing saved to go by).
  function ytdTax(year) {
    const done = ytd(year);
    if (!Object.values(done).some(v => v > 0)) return null;
    const team = (((S().shifts || {}).team || {})[site()] || []).filter(p => p.tier !== 'owner'),
      rows = team.map(p => ({ id: p.id, gross: r2((A.rateOn ? A.rateOn(p) : 0) * 30) })).filter(x => x.gross > 0),
      g = rows.reduce((a, x) => a + x.gross, 0);
    return g > 0 ? employerCost(rows, year).total / g : null;
  }
  // State unemployment: {pct, base} (base: the pay a year it is on). Wisconsin has a figure to start from. Any other
  // state's is not known here until the owner types it (the 3.05 every store was saved with is Wisconsin's, so it does
  // not count as typed): pct null, and it is left out of every total. No wage limit typed: on all pay.
  function suiNow() {
    const st = P().settings,
      wi = A.taxState().wi;
    if (wi) return { pct: +st.sui || RATES.suiNew, base: RATES.suiBase };
    const own = st.suiSet || (+st.sui && +st.sui !== RATES.suiNew);
    return { pct: own ? +st.sui : null, base: +st.suiBase || Infinity };
  }
  const addSui = () => h('a', { href: '#/payrollsetup' }, "Add your state's unemployment rate ›");
  function employerCost(rows, year, run) {
    const done = ytd(year, run),
      su0 = suiNow(),
      sui = (su0.pct || 0) / 100;
    let fica = 0,
      futa = 0,
      suta = 0,
      held = 0;
    rows.forEach(x => {
      const before = done[x.id] || 0,
        g = x.gross;
      const inBase = base => Math.max(0, Math.min(before + g, base) - Math.min(before, base));
      fica += inBase(ssBaseFor(+year)) * RATES.ss + g * RATES.med;
      held += inBase(ssBaseFor(+year)) * RATES.ss + g * RATES.med;
      futa += inBase(RATES.futaBase) * RATES.futa;
      if (sui) suta += inBase(su0.base) * sui;
    });
    // fixw36 (a07): each line rounded first, then added, so the lines shown add up to the total ($141.30 vs $141.29)
    const f = r2(fica),
      fu = r2(futa),
      su = r2(suta);
    return { fica: f, futa: fu, suta: su, total: r2(f + fu + su), heldFica: r2(held) };
  }

  // ---------- files for the payroll service ----------
  // w33: a week split by two pay runs shows only this run's days of it
  const wkLabel = w => (w.from || w.wk) + ' to ' + (w.to || addDays(w.wk, 6));
  const hasOff = run => run.rows.some(x => x.off);
  const offCol = (run, m) => (hasOff(run) ? [m ? hrs(m) : ''] : []); // only when someone has paid time off
  function byWeekCsv(run) {
    // Gusto reads a workweek column to check overtime per week
    return toCsv([
      [
        'Employee',
        'Workweek',
        'Regular hours',
        'Overtime hours',
        ...(hasOff(run) ? ['Paid time off hours'] : []),
        'Hourly rate',
        'Gross pay',
      ],
      ...run.rows.flatMap(x =>
        x.salaried
          ? [[x.name, 'Salary ' + run.start + ' to ' + run.end, '', '', ...offCol(run), '', x.gross.toFixed(2)]]
          : x.weeks
              .map(w => [
                x.name,
                wkLabel(w),
                hrs(w.reg),
                hrs(w.ot),
                ...offCol(run, w.off),
                (w.rates || [w.rate != null ? w.rate : x.rate]).map(r => r.toFixed(2)).join(' / '),
                w.gross.toFixed(2),
              ])
              .concat(
                (x.corr || []).map(c => [
                  x.name,
                  c.label,
                  hrs(c.reg),
                  hrs(c.ot),
                  ...offCol(run),
                  '',
                  c.gross.toFixed(2),
                ]),
                x.bonus
                  ? [[x.name, 'Bonus ' + run.start + ' to ' + run.end, '', '', ...offCol(run), '', x.bonus.toFixed(2)]]
                  : [],
              ),
      ),
    ]);
  }
  function totalsCsv(run) {
    return toCsv([
      [
        'Employee',
        'Pay period start',
        'Pay period end',
        'Pay date',
        'Regular hours',
        'Overtime hours',
        ...(hasOff(run) ? ['Paid time off hours'] : []),
        'Hourly rate',
        'Bonus',
        'Gross pay',
      ],
      ...run.rows.map(x => [
        x.name,
        run.start,
        run.end,
        run.payday,
        x.salaried ? 'salary' : hrs(x.reg),
        x.salaried ? '' : hrs(x.ot),
        ...offCol(run, x.off),
        x.salaried ? '' : x.rate.toFixed(2),
        (x.bonus || 0).toFixed(2),
        x.gross.toFixed(2),
      ]),
    ]);
  }

  // ---------- screens ----------
  const card = (t, ...kids) => h('div', { class: 'card' }, h('h2', null, t), ...kids);
  const tabs = cur =>
    h(
      'div',
      { class: 'row' },
      [
        ['ownerpay', 'Owner pay'],
        ['payroll', 'Pay run'],
        ['payrollpaid', 'Paid'],
        ['payrollsetup', 'Setup and the law'],
      ].map(([id, t]) =>
        h(
          'a',
          {
            class: 'btn ' + (cur === id ? '' : 'quiet ') + 'sm',
            href: '#/' + id,
            'aria-current': cur === id ? 'page' : null,
          },
          t,
        ),
      ),
    );
  const ownerOnly = v => {
    if (isOwner()) return false;
    v.append(A.needLevel('owner', 'Payroll'));
    return true;
  };
  // a07: "I do it myself" is a choice, not a name: never paste it into a sentence
  const diy = pv => (pv || P().settings.provider) === 'self';
  // Dec 27 (a07): Gusto is only the stored default; until the owner picks, the app asks "Who pays your team?"
  const picked = () => {
    const st = P().settings;
    return !!st.picked || st.provider !== 'gusto' || P().runs.some(r => r.site === site() && r.status === 'paid');
  };
  const pick = (k, run) => {
    Object.assign(P().settings, { provider: k, picked: true });
    if (run) run.provider = k;
    A.save();
    A.route();
  };
  // Dec 27 (a07): a run saved before "Who pays your team?" holds the Gusto default: no name until one is picked
  const providerName = pv =>
    diy(pv)
      ? 'your own payroll'
      : (picked() ? pv || P().settings.provider : 'other') === 'other'
        ? 'your payroll service'
        : PROVIDERS[pv || P().settings.provider] || 'your payroll service';
  // Dec 27 (a07): said up front, in one line, with the way back to a service. run: the waiting run, if any.
  const diyNote = run => {
    const out = h(
      'p',
      { class: 'small diynote' },
      "Doing it yourself: the app works out pay before taxes and the store's share of taxes, not withholding (",
      h(
        'a',
        { href: 'https://www.irs.gov/publications/p15t', target: '_blank', rel: 'noopener' },
        'IRS Publication 15-T',
      ),
      ", your state's tables or your accountant). ",
    );
    const btn = h(
      'button',
      {
        class: 'linkbtn small',
        type: 'button',
        // fixp15 (p33 #7): it only focused the box, which still said "ourselves". Now it always shows the services;
        // a pick sets the setup box (and says to Save) or, on a pay run, saves at once.
        onclick: () => {
          const sel = document.querySelector('main select[name=provider]'),
            sp = svcPick(k => {
              if (!sel) return pick(k, run);
              sel.value = k;
              sel.dispatchEvent(new Event('change', { bubbles: true }));
              sel.focus();
              toast(PROVIDERS[k] + ' picked. Tap Save to keep it.');
            });
          btn.replaceWith(sp);
          sp.focus();
        },
      },
      'Use a payroll service instead',
    );
    out.append(btn);
    return out;
  };
  // Dec 27 (a07): the header follows the choice, also while the setup form is not saved yet
  const headLede = pv =>
    'Hours from the time clock become a pay run. ' +
    (diy(pv)
      ? 'You withhold the taxes, pay your team and file the forms; the app works out pay before taxes.'
      : providerName(pv).replace(/^y/, 'Y') + ' withholds the taxes, pays your team and files the forms.');
  // the payroll service picks, without "ourselves", for "Use a payroll service instead"
  const svcPick = onPick =>
    h(
      'select',
      { 'aria-label': 'Payroll service', onchange: e => e.target.value && onPick(e.target.value) },
      h('option', { value: '' }, 'Pick a service'),
      Object.entries(PROVIDERS)
        .filter(([k]) => k !== 'self')
        .map(([k, t]) => h('option', { value: k }, t)),
    );
  // a07: the service's submit deadline as a date, counted back in business days from payday
  const bizBefore = (iso, n) => {
    let d = iso;
    while (n > 0) {
      d = addDays(d, -1);
      const w = new Date(d + 'T12:00:00').getDay();
      if (w !== 0 && w !== 6 && !fedHoliday(d)) n--;
    }
    return d;
  };
  // Anchor 7 (a07): business days the service needs before payday; doing it yourself: none
  const leadOf = pv => (pv === 'gusto' ? 4 : pv === 'quickbooks' ? 1 : 0);
  // the fewest days after the period ends for payday so the submit day comes after the period is over
  const minLag = (end, pv) => {
    let n = 0;
    while (n < 31 && bizBefore(A.payPeriods.payOn(end, n), leadOf(pv)) <= end) n++;
    return n;
  };
  // the next few period ends for a schedule typed on a form (not saved yet)
  function endsFor(freq, anchor) {
    const out = [],
      t = today();
    if (freq === 'weekly' || freq === 'biweekly') {
      const len = freq === 'weekly' ? 7 : 14;
      let st = sunday(anchor || t);
      while (addDays(st, len - 1) < t) st = addDays(st, len);
      for (let i = 0; i < 6; i++) out.push(addDays(st, len * (i + 1) - 1));
    } else
      for (let i = 0; out.length < 6; i++) {
        const d = new Date(+t.slice(0, 4), +t.slice(5, 7) - 1 + i, 1, 12);
        if (freq === 'semimonthly') out.push(isoDay(new Date(d.getFullYear(), d.getMonth(), 15, 12)));
        out.push(isoDay(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)));
      }
    return out;
  }
  // the fewest days after the period ends that meet the service's lead for these period ends (0: none needed)
  const needLag = (pv, ends) => (leadOf(pv) && ends.length ? Math.max(...ends.map(e => minLag(e, pv))) : 0);
  // Anchor 8 (a07): the payday gap a new schedule starts with: the usual 5 days, or more when the service needs it.
  // Anchor 9 (a07): the one payday number. Pay period, Payroll's setup and its submit line all say this one.
  const lagFor = (pv, freq, anchor) => Math.max(5, needLag(pv, endsFor(freq, anchor)));
  // the service picked on Payroll (Gusto until the owner picks another), for screens that only read it
  const pvNow = () => ((S().payroll || {}).settings || {}).provider || 'gusto';
  // w30 (a07): the service the owner picked, or '' (none picked yet, or doing it yourself: no lead to warn about)
  const pvPicked = () => (S().payroll && picked() && !diy(pvNow()) ? pvNow() : '');
  // "With Gusto's 4-day lead, ..." or '' when the payday leaves time (or you do it yourself)
  // shown: the service is on screen (a form's choice), so it is named
  function leadSay(pv, lag, freq, anchor, shown) {
    const need = lagFor(pv, freq, anchor);
    return !leadOf(pv) || +lag >= needLag(pv, endsFor(freq, anchor))
      ? ''
      : 'With ' +
          // Dec 27 (a07): the stored Gusto default is not a choice: name no service until one is picked
          (shown || pv !== pvNow() || (S().payroll && picked())
            ? PROVIDERS[pv] + "'s "
            : "a payroll service's usual ") +
          leadOf(pv) +
          "-day lead, you'd have to submit before the period ends. Pick payday at least " +
          need +
          ' days after the period ends.';
  }
  // a box under a pay schedule form that says it as the owner types; pvOf: the payroll service picked
  function leadBox(f, pvOf) {
    const box = h('p', { class: 'small leadwarn', role: 'status' });
    const look = () => {
      const d = new FormData(f),
        pv = pvOf(),
        t = leadSay(
          pv || String(d.get('provider') || ''),
          d.get('lag'),
          String(d.get('freq')),
          String(d.get('anchor')),
          !pv,
        );
      box.className = 'small leadwarn' + (t ? ' msg warn' : '');
      box.replaceChildren(t);
    };
    f.addEventListener('input', look);
    f.addEventListener('change', look);
    setTimeout(look);
    return box;
  }
  const submitBy = (pv, payday, end) => {
    const by = bizBefore(payday, pv === 'gusto' ? 4 : 1),
      early = end && by <= end,
      late = by < today();
    return h(
      'li',
      null,
      'Submit by ',
      h('b', { class: late ? 'chip red' : null }, A.fmtDate(by)),
      pv === 'gusto'
        ? " (Gusto's usual deadline: 4 business days before payday, or the day before with next-day pay)."
        : ' at 5 PM Pacific (the business day before payday, for next-day direct deposit).',
      early
        ? h(
            'b',
            null,
            ' That is before this period ended. ' +
              leadSay(pv, -1, PS().freq, PS().anchor).replace(/^.*ends\. /, '') +
              ' Change it on ',
            h('a', { href: '#/payperiod' }, 'Pay period'),
            '. For this run, check in ' + PROVIDERS[pv] + ' when your team will be paid.',
          )
        : late
          ? h('b', null, ' That day has passed: check in ' + PROVIDERS[pv] + ' when your team will be paid.')
          : null,
    );
  };
  const ready = () => (window.SSShifts ? window.SSShifts.ensure() : Promise.resolve());
  // w33 (a07): a period picked on this page load; one kept from an earlier visit (or device) is not used
  const SESS = Math.random().toString(36).slice(2, 8),
    perPick = per => Object.assign({}, per, { sess: SESS });
  if (S() && S().payPer && !S().payPer.sess) delete S().payPer; // kept from before this page load
  function oldestDue() {
    const since = PS().at || '',
      paidOut = A.payPeriods.paidOut;
    let found = null;
    for (let i = 0, per = periodOf(addDays(periodOf(today()).start, -1)); i < 6; i++) {
      if (per.start < PS().anchor) break;
      const pd = payday(per),
        run = P().runs.find(r => r.site === site() && r.start <= per.end && per.start <= r.end);
      if ((run && run.status === 'paid') || (!run && outside(per))) break;
      // fixw37 (a07): a payday from before the schedule was saved never opens Payroll (‹ Earlier still reaches it)
      if (!run && pd < since) break;
      if (
        pd < today() &&
        (run
          ? run.start === per.start && run.end === per.end
          : (pd >= since || (paidOut && !paidOut(per, pd))) && figure(per).rows.length)
      )
        found = per;
      per = periodOf(addDays(per.start, -1));
    }
    return found;
  }

  let perParam = ''; // the #/payroll/per.<day> already opened (‹ Earlier and Later › move on from it)
  function runView(v) {
    v.append(
      head('Owner · ' + A.site().name, 'Payroll', headLede(picked() ? P().settings.provider : '')),
      tabs('payroll'),
    );
    if (ownerOnly(v)) return;
    if (A.backupNote) A.backupNote(v, 'each pay run (the payroll file and the hours)');
    ready().then(() => {
      const st = P().settings;
      if (!PS().anchor) return setupFirst(v);
      // Dec 27 (a07): days between the old pay and the new schedule: one pay run for exactly those days
      const br = A.payPeriods.bridge ? A.payPeriods.bridge() : null;
      if (br && A.param && A.param() === 'bridge') S().payPer = perPick(br);
      // fixw37 (a06): Today's "Payday has passed" line opens that period (#/payroll/per.2026-12-01)
      const pp0 = (A.param && A.param()) || '';
      if (!/^per\.\d{4}-\d\d-\d\d$/.test(pp0)) perParam = '';
      else if (pp0 !== perParam) S().payPer = perPick(periodOf((perParam = pp0).slice(4)));
      // w33 (a07): it reopened on the last period looked at, even after a reload or on another device. A period picked
      // in this visit stays; otherwise the oldest unpaid period whose payday passed, else the period to pay now.
      const pp = S().payPer,
        per = pp && pp.start && (!pp.sess || pp.sess === SESS) ? pp : oldestDue() || A.payPeriods.duePeriod();
      if (per !== pp) S().payPer = perPick(per); // stays put on this visit (Save, Mark as paid)
      if (br) v.append(bridgeCard(br, per));
      const pd = payday(per),
        done = P().runs.find(r => r.site === site() && r.start === per.start && r.end === per.end);
      const move = dir => {
        const p = dir < 0 ? periodOf(addDays(per.start, -1)) : periodOf(addDays(per.end, 1));
        S().payPer = perPick(p);
        A.save();
        A.route();
      };
      v.append(
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn quiet sm', type: 'button', onclick: () => move(-1) }, '‹ Earlier'),
          h(
            'b',
            null,
            A.fmtDate(per.start) + ' to ' + A.fmtDate(per.end) + ' · payday ' + A.fmtDate(pd),
            A.payPeriods.movedNote ? A.payPeriods.movedNote(per) : '',
            per.bridge ? ' · one-time pay run' : '',
          ),
          h('button', { class: 'btn quiet sm', type: 'button', onclick: () => move(1) }, 'Later ›'),
        ),
      );
      if (done) return runCard(v, done);
      const out = outside(per);
      if (out) return v.append(outsideCard(per, out));
      if (beforeSched(per)) v.append(h('p', { class: 'msg small paybefore' }, payBeforeSay()));
      // A changed pay schedule offered days that were already paid (stress test, Dec 24).
      // Dec 27 (a07): an old-schedule period next to the one-time run holds days paid before: it is switched off
      const clash =
        P().runs.find(r => r.site === site() && r.start <= per.end && per.start <= r.end) ||
        (br && !per.bridge && per.start < PS().anchor ? { old: true } : null);
      if (clash && clash.old)
        v.append(
          h(
            'div',
            { class: 'msg warn ppold' },
            'Before ' +
              A.fmtDate(PS().anchor) +
              ' you paid on a different schedule, so some of these days are paid already. Use the pay run for ' +
              A.payPeriods.span(br) +
              ' above.',
          ),
        );
      else if (clash)
        v.append(
          h(
            'div',
            { class: 'msg err', role: 'alert' },
            h('b', null, 'Some of these days are already in a pay run. '),
            A.fmtDate(clash.start) +
              ' to ' +
              A.fmtDate(clash.end) +
              ' is ' +
              (clash.status === 'paid' ? 'paid' : 'saved') +
              '. Saving this one would pay those days twice, so it is switched off. Set the first day of the new schedule to the day after that run ends.',
          ),
        );
      const f = figure(per),
        run = { start: per.start, end: per.end, payday: pd, rows: f.rows };
      const same = samePay(run);
      if (same.length && onlySame(run, same))
        v.append(
          h(
            'p',
            { class: 'msg small samepaywait' },
            'Expenses has ' +
              money(r2(same.reduce((a, x) => a + (+x.amt || 0), 0))) +
              ' of Payroll in these days. Save this pay run, and the next screen asks if it is the same pay.',
          ),
        );
      else A.add(v, beforeStep(pd.slice(0, 4), per.start));
      // fixp1 (p03): a period that ends on its payday can be saved that day (it stayed greyed out "not over yet")
      const payToday = per.end === today() && pd <= today(),
        notOver = per.end >= today() && !payToday;
      if (notOver)
        v.append(
          h('div', { class: 'card' }, h('p', null, 'This pay period is not over yet. These are the hours so far.')),
        );
      else if (payToday)
        v.append(
          h(
            'div',
            { class: 'card paytoday' },
            h('p', null, 'This pay period ends today, its payday. Save it once the last shift today is clocked out.'),
          ),
        );
      if (f.unclear.length) A.add(v, A.sameNameCard && A.sameNameCard(A.route));
      A.add(v, openLine(per));
      const T = window.SSShifts || {},
        still = f.open.filter(p => !(T.missedOut && T.missedOut(p))); // missed clock-outs: the line above
      if (still.length)
        v.append(
          h(
            'div',
            { class: 'card' },
            h('h2', null, 'Fix these first'),
            h(
              'p',
              null,
              'Still clocked in, or a break left running, so their hours are not right yet: ' +
                still
                  .map(p => p.who + (p.out ? ', a break that never ended on ' : ' since ') + A.fmtTime(p.in))
                  .join('; ') +
                '. Fix it on the ',
              h('a', { href: '#/timesheets' }, 'Timesheets'),
              ' screen.',
            ),
          ),
        );
      // fixw32 (a04): a person marked "Gets tips" on Team may be paid a tipped wage (Team asked when it was saved)
      const tipOk = x => (((S().pay || {}).people || {})[x.id] || {}).tipped && x.rate >= 2.13,
        // round 3 (an Oregon store paid $12.00 with only the federal $7.25 shown): the state's figure where it was checked
        stMin = (!A.taxState().wi && A.stateMinWage && A.stateMinWage()) || {},
        minW = stMin.r > RATES.minWage ? stMin.r : RATES.minWage,
        low = f.rows.filter(x => !x.salaried && x.rate < minW && !tipOk(x));
      if (low.length)
        v.append(
          h(
            'div',
            { class: 'card' },
            h(
              'p',
              null,
              h('b', null, 'Below minimum wage: '),
              low.map(x => x.n + ' at ' + money(x.rate) + '/h').join(', ') +
                (minW > RATES.minWage
                  ? '. ' + A.minWageSay()
                  : (A.taxState().wi ? '. The federal and Wisconsin minimum is ' : '. The federal minimum is ') +
                    money(RATES.minWage) +
                    ' an hour. Many states and some cities set a higher one: check yours.') +
                ' Change pay on the Team screen.',
              A.taxState().wi || !A.laborLink ? null : [' ', A.laborLink()],
            ),
          ),
        );
      v.append(table(run), costCard(run));
      const go = h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            disabled: !!clash || !f.rows.length || !!f.open.length || !!f.unclear.length || notOver,
            onclick: () => {
              P().runs.push({
                // the same period saved on two devices is one run, not two
                id: 'run-' + site() + '-' + per.start + '-' + per.end,
                site: site(),
                start: per.start,
                end: per.end,
                ...(per.bridge ? { bridge: true } : {}),
                rule: 'days', // w33: paid the days inside its dates (older runs paid whole workweeks)
                payday: pd,
                rows: f.rows,
                status: 'ready',
                made: new Date().toISOString(),
                provider: st.provider,
              });
              A.save();
              toast('Pay run saved');
              A.route();
            },
          },
          'Save this pay run',
        ),
        !f.rows.length
          ? h(
              'span',
              { class: 'small muted' },
              'No hours in this pay period yet: people clock in on the store tablet, or add punches on ',
              h('a', { href: '#/timesheets' }, 'Timesheets'),
              '.',
            )
          : null,
      );
      v.append(
        card(
          'Next',
          h(
            'p',
            { class: 'small muted' },
            'Saving keeps a copy of these hours even if a punch is changed later.' +
              (diy() ? '' : ' Then download the file for ' + providerName() + '.'),
          ),
          go,
          per.end < today() && !clash ? outsideForm(per) : null,
        ),
      );
    });
  }

  // fixw37 (a06): pay already made through a payroll service or the bank. "Save this pay run" was the only way out of
  // "Payday has passed", and saving would count pay already typed in Expenses twice. This marks the period paid and adds
  // nothing to Expenses.
  function outsideForm(per) {
    const pd = payday(per),
      f = h(
        'form',
        { class: 'row outsideform' },
        h(
          'label',
          { class: 'f' },
          'Paid outside the app (payroll service or bank) on',
          h('input', { type: 'date', name: 'on', value: pd <= today() ? pd : '', max: today(), required: true }),
        ),
        h('button', { class: 'btn ghost', type: 'submit' }, 'Mark it paid'),
      );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const on = String(f.elements.on.value || '');
      if (!on) return toast('Pick the day it was paid.');
      const x = {
        site: site(),
        start: per.start,
        end: per.end,
        on,
        by: (A.me && A.me()) || 'owner',
        at: new Date().toISOString(),
      };
      (P().outside = P().outside || []).push(x);
      A.save();
      A.route();
      A.undoToast('Marked paid outside the app: ' + A.payPeriods.span(per) + '. Nothing added to Expenses.', () => {
        P().outside = (P().outside || []).filter(o => o !== x);
        A.save();
        A.route();
      });
    });
    return h(
      'div',
      { class: 'outsidebox' },
      h('p', { class: 'small' }, h('b', null, 'Already paid through a payroll service or the bank?')),
      f,
      outsideCheck(per),
      h('p', { class: 'small muted' }, 'Nothing is added to Expenses, so pay you typed there never counts twice.'),
    );
  }
  // fixp4 (p09): marked paid outside the app, with pay in Expenses for the period that differs from the hours:
  // "Expenses show $1,883.25 paid for this period; hours say $1,658.58. Check it." (Payroll expenses from the day after
  // the period, or payday, to two weeks after payday: the paidOut rule)
  function outsideCheck(per) {
    const pd = payday(per),
      to = addDays(pd, 14),
      exp = r2(
        (S().exp || [])
          .filter(x => x.site === site() && x.cat === 'Payroll' && !String(x.src || '').startsWith('payroll:'))
          .filter(x => x.date && (x.date > per.end || x.date >= pd) && x.date <= to)
          .reduce((a, x) => a + (+x.amt || 0), 0),
      ),
      hrs = r2(figure(per).rows.reduce((a, x) => a + (+x.gross || 0), 0));
    if (!(exp > 0) || !(hrs > 0) || Math.abs(exp - hrs) < 1) return null;
    return h(
      'p',
      { class: 'small msg warn outsidecheck' },
      'Expenses show ' +
        money(exp) +
        ' paid for this period; hours say ' +
        money(hrs) +
        ' (before employer taxes). Check it.',
    );
  }
  function outsideCard(per, o) {
    return h(
      'div',
      { class: 'card outsidecard' },
      h(
        'p',
        null,
        h('span', { class: 'chip calm' }, 'Paid outside the app'),
        ' Paid ' + A.fmtDate(o.on) + '. Nothing was added to Expenses for it.',
      ),
      outsideCheck(per),
      beforeSched(per) ? h('p', { class: 'small muted' }, payBeforeSay()) : null,
      h(
        'button',
        {
          class: 'linkbtn small',
          type: 'button',
          onclick: () => {
            P().outside = (P().outside || []).filter(x => x !== o);
            A.save();
            A.route();
            toast('Not marked paid. Save a pay run for these days when you pay them.');
          },
        },
        'Not paid after all',
      ),
    );
  }

  // Dec 27 (a07): "1 pay period not paid: Dec 1–12", with its pay run one tap away, or "We paid these another way"
  const bridgeSay = br => '1 pay period not paid: ' + A.payPeriods.span(br);
  // fixw35 (a07): "Is that true, or just because I changed the schedule?" Say so, with the Payroll expenses checked
  function bridgeExp(br) {
    const l = A.payPeriods.bridgeChecked ? A.payPeriods.bridgeChecked(br) : [],
      md = d => A.fmtDate(d).replace(/, \d{4}$/, ''),
      mo = k => new Date(k + '-15T12:00:00').toLocaleString('en-US', { month: 'long' }),
      hit = l.filter(e => e.hit);
    return h(
      'div',
      { class: 'small ppbridgeexp' },
      h('p', null, 'This gap appeared when you changed the pay schedule.'),
      h(
        'p',
        null,
        !l.length
          ? 'No Payroll expense is logged from ' + md(addDays(br.end, -62)) + ' on, so none covers these days.'
          : hit.length
            ? 'Check these Payroll expenses: they may already cover some of these days.'
            : 'Payroll expenses checked: none covers ' + A.payPeriods.span(br) + '.',
      ),
      l.length
        ? h(
            'ul',
            null,
            l
              .slice(-5)
              .map(e =>
                h(
                  'li',
                  null,
                  md(e.x.date) +
                    ' · ' +
                    money(+e.x.amt || 0) +
                    (e.x.payee ? ' · ' + e.x.payee : '') +
                    (e.cov ? ' · for ' + mo(e.cov) : '') +
                    (e.hit ? ' · covers some of these days' : ''),
                ),
              ),
          )
        : null,
    );
  }
  function bridgeCard(br, per) {
    const here = per.bridge && per.start === br.start && per.end === br.end;
    return h(
      'div',
      { class: 'card ppbridge' },
      h('p', null, h('b', null, bridgeSay(br) + '. ')),
      h(
        'p',
        { class: 'small' },
        'Your pay schedule changed on ' +
          A.fmtDate(PS().anchor) +
          ' and the pay before it ended ' +
          A.fmtDate(addDays(br.start, -1)) +
          '. These days are in no pay period yet. One pay run pays exactly them.',
      ),
      bridgeExp(br),
      h(
        'div',
        { class: 'row' },
        here
          ? null
          : h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: () => {
                  S().payPer = perPick(br);
                  A.save();
                  A.route();
                },
              },
              'Open the pay run for ' + A.payPeriods.span(br),
            ),
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => {
              const was = S().pay.bridgeOff;
              S().pay.bridgeOff = br.start + '|' + br.end;
              if (here) delete S().payPer;
              A.save();
              A.route();
              A.undoToast
                ? A.undoToast('Noted: ' + A.payPeriods.span(br) + ' was paid another way.', () => {
                    S().pay.bridgeOff = was;
                    A.save();
                    A.route();
                  })
                : toast('Noted.');
            },
          },
          'We paid these another way',
        ),
      ),
    );
  }

  function table(run) {
    const tb = h('tbody');
    run.rows.forEach(x =>
      tb.append(
        h(
          'tr',
          null,
          h(
            'td',
            null,
            x.name,
            // Dec 27 (a07): the hours by day, on Timesheets
            !x.salaried && x.reg + x.ot > 0 && A.viewOn('timesheets')
              ? h(
                  'div',
                  { class: 'small' },
                  h('a', { href: '#/timesheets/who.' + x.id + '.' + run.start + '.' + run.end }, 'See the days ›'),
                )
              : null,
          ),
          h(
            'td',
            null,
            A.fmtHrs(x.reg),
            x.off ? h('span', { class: 'small muted' }, ' + ' + A.fmtHrs(x.off) + ' paid time off') : null,
          ),
          h('td', null, x.ot ? h('span', { class: 'chip amber' }, A.fmtHrs(x.ot)) : '0'),
          h('td', null, x.salaried ? 'Salary' : (x.rates || [x.rate]).map(money).join(' / ')),
          h(
            'td',
            null,
            money(x.gross),
            x.bonus
              ? h(
                  'span',
                  { class: 'small muted', title: (x.bonusWhy || []).join(', ') },
                  ' incl. ' + money(x.bonus) + ' bonus',
                )
              : null,
            ...(x.corr || []).map(c =>
              h('div', { class: 'small muted' }, 'incl. ' + money(c.gross) + ' ' + c.label.replace(/^C/, 'c')),
            ),
          ),
        ),
      ),
    );
    const total = r2(run.rows.reduce((a, x) => a + x.gross, 0));
    // w33 (a07): overtime in a workweek split between two pay runs is said on the run that pays it
    const md = d => A.fmtDate(d).replace(/, \d{4}$/, ''),
      split = [].concat(
        ...run.rows.map(x =>
          (x.weeks || [])
            .filter(w => w.ot && w.otDay && (w.wk < run.start || addDays(w.wk, 6) > run.end))
            .map(w =>
              h(
                'li',
                null,
                x.name +
                  ': the week of ' +
                  A.payPeriods.span({ start: w.wk, end: addDays(w.wk, 6) }) +
                  ' is split between two pay runs. ' +
                  (w.otBefore
                    ? 'It was over 40 h before ' + md(run.start) + ', so its ' + A.fmtHrs(w.ot) + ' here is overtime.'
                    : 'It went over 40 h on ' +
                      md(w.otDay) +
                      ', so its ' +
                      A.fmtHrs(w.ot) +
                      ' overtime is in this run.'),
              ),
            ),
        ),
      );
    return card(
      'Hours and gross pay',
      run.rows.length
        ? h(
            'div',
            { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Pay run' },
            h(
              'table',
              { class: 't' },
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  h('th', null, 'Person'),
                  h('th', null, 'Regular'),
                  h('th', null, 'Overtime'),
                  h('th', null, 'Rate'),
                  h('th', null, 'Gross pay'),
                ),
              ),
              tb,
            ),
          )
        : h('p', { class: 'muted' }, 'No hours on the time clock for this period.'),
      h('p', null, h('b', null, 'Gross pay: ' + money(total))),
      split.length ? h('ul', { class: 'small otsplit' }, split) : null,
      h(
        'p',
        { class: 'small muted' },
        'Overtime here is 1.5 times the rate after 40 hours in a Sunday to Saturday workweek, the ' +
          (A.taxState().wi ? 'federal and Wisconsin rule' : "federal rule (check your state's rule)") +
          '. ' +
          (A.dayOvertime && A.dayOvertime()
            ? A.dayOvertimeSay() +
              ': if anyone worked that long, this pay run is too low, so have your payroll service work out overtime.'
            : 'Some states, such as California, also owe overtime by the day: if yours does, this pay run is too low, so have your payroll service work out overtime.') +
          ' Breaks under 30 minutes are paid. Take-home pay is gross pay minus ' +
          (A.taxState().wi
            ? "federal and Wisconsin income tax (from each person's W-4 and WT-4)"
            : "federal and state income tax (from each person's W-4 and your state's form)") +
          ', 7.65% Social Security and Medicare, and any deductions.' +
          (diy(run.provider) ? '' : ' ' + providerName(run.provider) + ' works that out.'),
      ),
      diy(run.provider) && !run.status ? diyNote() : null, // a saved run says it under "1. Pay your team"
    );
  }

  function costCard(run) {
    const y = run.payday.slice(0, 4),
      c = employerCost(run.rows, y, run),
      gross = r2(run.rows.reduce((a, x) => a + x.gross, 0));
    // a07: until the year's earlier wages are in, the caps may look unreached
    const high = () =>
      ytdKnown(y)
        ? staff().some(m => beforeEst(m.id, y))
          ? h(
              'span',
              { class: 'small muted' },
              ' Earlier wages are a guess: ',
              h('a', { href: '#/payrollpaid' }, 'check them'),
            )
          : null
        : samePay(run).length && onlySame(run, samePay(run))
          ? null // asked on the saved run, not as pay from before the app
          : beforeAsk(y)
            ? h('b', { class: 'small' }, ' Not final until "Before this pay run" above is answered.')
            : h(
                'span',
                { class: 'small muted' },
                ' May be high: ',
                h('a', { href: '#/payrollpaid' }, 'add wages paid before the app'),
              );
    return card(
      'What it costs the store',
      h(
        'ul',
        null,
        h('li', null, 'Gross pay: ' + money(gross)),
        h('li', null, 'Your share of Social Security and Medicare (7.65%): ' + money(c.fica)),
        h(
          'li',
          null,
          'Federal unemployment (FUTA, usually 0.6% of the first $7,000 a year each' +
            (A.taxState().code === 'CA' ? '; 2.1% in California for 2026' : '') +
            '): ' +
            money(c.futa),
          high(),
        ),
        h(
          'li',
          null,
          ...(suiNow().pct == null
            ? ['State unemployment: not in the total yet. ', addSui()]
            : [
                (A.taxState().wi ? 'Wisconsin' : 'State') +
                  ' unemployment (' +
                  suiNow().pct +
                  '% of ' +
                  (isFinite(suiNow().base)
                    ? 'the first ' + money(suiNow().base).replace(/\.00$/, '') + ' a year each'
                    : 'all pay, until you add the yearly wage limit') +
                  '): ' +
                  money(c.suta),
                high(),
              ]),
        ),
      ),
      h(
        'p',
        null,
        h('b', null, 'About ' + money(gross + c.total) + ' in total'),
        suiNow().pct == null ? ', without state unemployment' : '',
        h(
          'span',
          { class: 'small muted' },
          (diy(run.provider) ? '' : ", plus the service's fee") +
            // Anchor 9 (a07): a payday already gone by asks "Already paid?" above instead
            (run.status && run.payday < today()
              ? '. Payday was ' + A.fmtDate(run.payday) + '.'
              : '. Have it in the bank account two business days before payday.'),
        ),
      ),
      // Anchor 8 (a07): a saved run says when these taxes are due, next to the amounts
      run.status ? taxDueLine(run) : null,
      // Dec 27 (a07): a payday in January counts toward the new year, so the wage limits start over
      run.payday.slice(0, 4) > run.end.slice(0, 4)
        ? h(
            'p',
            { class: 'small newyear' },
            'Payday is in ' +
              y +
              ', so this pay counts toward ' +
              y +
              ': the unemployment wage limits (' +
              (A.taxState().wi ? '$7,000 and $14,000' : "$7,000 federal, and your state's") +
              ') start over.',
          )
        : null,
      tipsLine(run),
    );
  }
  // Anchor 8 (a04): tips typed on Today's sales in the period never reached pay. Only the total: the split per person
  // waits on the owner's pick of how tips are shared.
  function tipsLine(run) {
    const t = A.daySales
      ? r2(A.daySales.typed(run.start, addDays(run.end, 1), site()).reduce((a, x) => a + (+x.tips || 0), 0))
      : 0;
    return t > 0
      ? h(
          'p',
          { class: 'small tipsline' },
          h('b', null, 'Tips to hand out and report this period: ' + money(t) + '. '),
          'Tips count as wages for payroll taxes. Give your payroll service the tips per person.',
        )
      : null;
  }

  // Anchor 9 (a07): how this store pays, picked right on the waiting run (the steps above follow it)
  const howPay = run =>
    h(
      'label',
      { class: 'f small howpay' },
      'How you pay',
      h(
        'select',
        {
          name: 'howpay',
          onchange: e => pick(e.target.value, run),
        },
        Object.entries(PROVIDERS).map(([k, t]) =>
          h('option', { value: k, selected: (run.provider || P().settings.provider) === k }, t),
        ),
      ),
    );
  // Dec 27 (a07): nothing picked yet: ask first, in place of steps written for Gusto
  const whoPick = run =>
    h(
      'div',
      null,
      h(
        'div',
        { class: 'row whopay' },
        Object.entries(PROVIDERS).map(([k, t]) =>
          h('button', { class: 'btn ghost sm', type: 'button', onclick: () => pick(k, run) }, t),
        ),
      ),
      h(
        'p',
        { class: 'small muted' },
        'The steps for this pay run follow your answer. Change it later under How you pay.',
      ),
    );
  const pastNo = {}; // runs whose payday has gone by where the owner said "Not yet" (this device, until a reload)
  // w33 (a07): runs saved before a run paid its own dates paid whole Sunday to Saturday weeks, so they may hold
  // another period's days or miss some of their own. A saved run never changes. This compares it with its dates:
  // only days no other saved run paid count, and the days outside its dates that it paid come off.
  const dayPay = (p, x, d) => ((x.m + 0.5 * x.ot) * rateOn(p, d)) / 60;
  function paidDays(r, id, d) {
    if (r.rule === 'days' || r.bridge) return d >= r.start && d <= r.end;
    const x = r.rows.find(y => y.id === id);
    return !!x && (x.weeks || []).some(w => w.wk === sunday(d));
  }
  function runGap(run) {
    const T = window.SSShifts || {};
    if (!T.rangeMins || !T.rangePay) return [];
    const fresh = figure(run).rows,
      others = P().runs.filter(r => r.site === site() && r !== run && r.id !== run.id),
      wks = [].concat(...run.rows.map(x => (x.weeks || []).map(w => w.wk))).sort(),
      lo = wks[0] && wks[0] < run.start ? wks[0] : run.start,
      hi = wks.length && addDays(wks[wks.length - 1], 6) > run.end ? addDays(wks[wks.length - 1], 6) : run.end,
      dm = T.rangeMins(site(), lo, hi);
    const out = [];
    staff().forEach(p => {
      const saved = run.rows.find(x => x.id === p.id && !x.salaried) || { reg: 0, ot: 0, gross: 0 },
        now = fresh.find(x => x.id === p.id) || { reg: 0, ot: 0, gross: 0 },
        dd = dm[T.keyOf ? T.keyOf(p) : p.n] || {};
      let reg = now.reg - saved.reg,
        ot = now.ot - saved.ot,
        gross = now.gross - saved.gross;
      Object.keys(dd).forEach(d => {
        const x = dd[d],
          inside = d >= run.start && d <= run.end;
        // inside its dates but paid by another run: not owed here. Outside its dates but paid by this run: paid already.
        if (inside ? others.some(r => paidDays(r, p.id, d)) : paidDays(run, p.id, d)) {
          const k = inside ? -1 : 1;
          reg += k * (x.m - x.ot);
          ot += k * x.ot;
          gross += k * dayPay(p, x, d);
        }
      });
      gross = r2(gross);
      if (Math.abs(reg) + Math.abs(ot) >= 1 && Math.abs(gross) >= 0.01)
        out.push({ id: p.id, name: payName(p), reg: Math.round(reg), ot: Math.round(ot), gross });
    });
    return out;
  }
  // the first period after a run with no saved run: where a correction is paid
  function nextOpen(run) {
    let per = periodOf(addDays(run.end, 1));
    for (let i = 0; i < 24 && P().runs.some(r => r.site === site() && r.start <= per.end && per.start <= r.end); i++)
      per = periodOf(addDays(per.end, 1));
    return per;
  }
  function gapCard(run) {
    const gap = runGap(run);
    if (!gap.length) return null;
    const span = A.payPeriods.span(run),
      done = (P().corr || []).find(c => c.site === site() && c.run === (run.id || run.start)),
      sum = (L, k) => L.reduce((a, x) => a + x[k], 0),
      savedH = sum(run.rows, 'reg') + sum(run.rows, 'ot'),
      fresh = figure(run).rows,
      nowH = sum(fresh, 'reg') + sum(fresh, 'ot'),
      owed = gap.filter(x => x.gross > 0),
      over = gap.filter(x => x.gross < 0),
      to = nextOpen(run),
      say = x =>
        x.name + ' ' + (x.gross > 0 ? '+' : '−') + A.fmtHrs(Math.abs(x.reg + x.ot)) + ', ' + money(Math.abs(x.gross));
    return h(
      'div',
      { class: 'card msg warn rungap' },
      h(
        'p',
        null,
        h(
          'b',
          null,
          'Saved with ' + A.fmtHrs(savedH) + '; the days in ' + span + ' add up to ' + A.fmtHrs(nowH) + '. ',
        ),
        'This run was saved before each pay run counted only its own days (or a time was fixed after it was saved).',
      ),
      owed.length ? h('p', { class: 'small' }, 'Not paid yet: ' + owed.map(say).join('; ') + '.') : null,
      over.length
        ? h(
            'p',
            { class: 'small' },
            'Paid for days that belong to another pay run: ' +
              over.map(say).join('; ') +
              '. Nothing is taken back here. Ask your payroll service if you want to.',
          )
        : null,
      done
        ? h(
            'p',
            { class: 'small' },
            '✓ Added to the ' + A.payPeriods.span({ start: done.into, end: periodOf(done.into).end }) + ' pay run.',
          )
        : owed.length
          ? h(
              'div',
              { class: 'row' },
              h(
                'button',
                {
                  class: 'btn sm',
                  type: 'button',
                  onclick: () => {
                    const c = {
                      id: 'corr-' + (run.id || run.start),
                      site: site(),
                      run: run.id || run.start,
                      start: run.start,
                      end: run.end,
                      into: to.start,
                      rows: owed.map(x => ({ id: x.id, reg: x.reg, ot: x.ot, gross: x.gross })),
                      at: new Date().toISOString(),
                      by: A.me ? A.me() : '',
                    };
                    (P().corr = P().corr || []).push(c);
                    A.save();
                    A.route();
                    A.undoToast(
                      'Added "Correction for ' + span + '" to the ' + A.payPeriods.span(to) + ' pay run.',
                      () => {
                        P().corr = P().corr.filter(y => y !== c);
                        A.save();
                        A.route();
                      },
                    );
                  },
                },
                'Pay the difference in the ' + A.payPeriods.span(to) + ' run',
              ),
            )
          : null,
    );
  }

  // w33 (a07): a missed clock-out in a run's dates counts 0 h until it is fixed: said on that run, the fix one tap away
  function openLine(per) {
    const T = window.SSShifts || {};
    if (!T.missedOut || !T.dayOf) return null;
    const L = (((S().shifts || {}).punches || {})[site()] || [])
      .filter(p => T.dayOf(p.in) >= per.start && T.dayOf(p.in) <= per.end && T.missedOut(p))
      .sort((a, b) => a.in.localeCompare(b.in));
    if (!L.length) return null;
    const who = [...new Set(L.map(p => String(T.whoOf ? T.whoOf(site(), p) : p.who).replace(/ \(sample\)$/, '')))];
    return h(
      'p',
      { class: 'msg warn small openline' },
      h('b', null, (L.length === 1 ? '1 open clock-in' : L.length + ' open clock-ins') + ' not counted'),
      ' (' +
        who.join(', ') +
        ', ' +
        A.fmtDate(T.dayOf(L[0].in)).replace(/, \d{4}$/, '') +
        (L.length > 1 ? ' and more' : '') +
        '): ',
      h('a', { href: '#/timesheets/fix.' + L[0].id }, 'Fix it ›'),
    );
  }

  function runCard(v, run) {
    const paid = run.status === 'paid';
    // Anchor 9 (a07): payday has gone by and the run is still waiting: ask first, before the steps
    const late = !paid && run.payday < today() && !pastNo[run.id];
    if (late)
      v.append(
        h(
          'div',
          { class: 'card pastpay' },
          h('h2', null, 'Payday was ' + A.fmtDate(run.payday) + '. Already paid?'),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn',
                type: 'button',
                onclick: () => {
                  const f = document.querySelector('main form.paidform');
                  if (!f) return;
                  f.scrollIntoView({ block: 'center' });
                  f.gross.focus(); // w33: the day stays today until changed ("It left on payday" is one tap)
                },
              },
              'Yes: mark it paid',
            ),
            h(
              'button',
              {
                class: 'btn ghost',
                type: 'button',
                onclick: () => {
                  pastNo[run.id] = true;
                  A.route();
                },
              },
              'Not yet',
            ),
          ),
          h(
            'p',
            { class: 'small muted' },
            'Yes: type what left the bank under "2. After payday". Not yet: the steps are below.',
          ),
        ),
      );
    else if (!paid && run.payday < today())
      v.append(h('p', { class: 'msg warn small pastpay' }, 'Not paid yet: pay your team as soon as you can.'));
    v.append(
      h(
        'div',
        { class: 'card' },
        h(
          'p',
          null,
          h('span', { class: 'chip ' + (paid ? 'calm' : 'amber') }, paid ? 'Paid' : 'Saved, not paid yet'),
          paid
            ? ' Paid ' +
                A.fmtDate(paidOn(run)) +
                (paidOn(run) !== run.payday ? ' (payday ' + A.fmtDate(run.payday) + ')' : '') +
                '. Locked.'
            : ' Saved ' + A.fmtTime(run.made) + '.',
        ),
        paid ? lateLine(run) : null,
        paid ? taxDueLine(run) : null, // not paid yet: under What it costs the store
      ),
    );
    A.add(v, gapCard(run), openLine(run));
    // pay for this run already in Expenses: asked first, and not read as wages from before the app meanwhile
    const same = samePay(run);
    A.add(v, samePayCard(run));
    if (!paid && !(same.length && onlySame(run, same))) A.add(v, beforeStep(run.payday.slice(0, 4), run.start));
    v.append(table(run));
    if (paid) {
      v.append(
        card(
          'Recorded',
          h(
            'p',
            null,
            'Wages ' +
              money(run.paid.gross) +
              ' · employer taxes ' +
              money(run.paid.tax) +
              depSay(run) +
              (run.paid.fee ? ' · fee ' + money(run.paid.fee) : '') +
              '. In Expenses as Payroll and Payroll taxes.',
          ),
        ),
      );
      if (diy(run.provider)) A.add(v, sentCard(run), takeHome(run));
      return;
    }
    v.append(costCard(run));
    const pv = picked() ? run.provider || P().settings.provider : '';
    v.append(
      card(
        !pv ? '1. Who pays your team?' : diy(pv) ? '1. Pay your team' : '1. Send the hours to ' + providerName(pv),
        pv === 'gusto'
          ? h(
              'ol',
              null,
              h('li', null, 'Download the file below.'),
              h(
                'li',
                null,
                'In Gusto: Pay, then Run payroll, then Import payroll data. Upload the file. Gusto matches the columns and checks overtime by workweek.',
              ),
              h(
                'li',
                null,
                'Check each name matches Gusto. If a name is different, set it under Setup (Names in the payroll service).',
              ),
              h('li', null, 'Review it in Gusto.'),
              submitBy('gusto', run.payday, run.end),
            )
          : pv === 'quickbooks'
            ? h(
                'ol',
                null,
                h('li', null, 'Download the totals file below.'),
                h(
                  'li',
                  null,
                  "In QuickBooks: Payroll, then Run payroll. Type each person's regular and overtime hours from the file.",
                ),
                submitBy('quickbooks', run.payday, run.end),
              )
            : pv === 'other'
              ? h(
                  'ol',
                  { class: 'paysteps' },
                  h('li', null, 'Download the totals file below.'),
                  h(
                    'li',
                    null,
                    "In your payroll service, type each person's regular and overtime hours from the file.",
                  ),
                  h(
                    'li',
                    null,
                    "Check your service's deadline before payday. It works out take-home pay and the taxes.",
                  ),
                )
              : h(
                  'div',
                  null,
                  // Anchor 9 (a07): doing it yourself: write the checks, gross per person
                  h(
                    'ol',
                    { class: 'paysteps' },
                    // Dec 27 (a07): one plain line, and a worked example in a fold
                    h(
                      'li',
                      null,
                      'Pay before taxes: ' +
                        run.rows.map(x => x.name + ' ' + money(x.gross)).join(', ') +
                        '. Under Take-home below, type the taxes you hold back from each pay.',
                      h(
                        'details',
                        { class: 'small diyeg' },
                        h('summary', null, 'Example ›'),
                        h(
                          'p',
                          null,
                          "Sam earns $500 before taxes. You hold back $30 federal tax, $15 state tax and $38.25 Social Security and Medicare (7.65%). Sam takes home $416.75. The check is for $416.75, and you send the $83.25, plus the store's own $38.25, to the tax offices.",
                        ),
                      ),
                    ),
                    ...(run.rows.every(whReady)
                      ? [
                          h('li', null, 'Write each check for the take-home pay.'),
                          h('li', null, 'Print each pay stub there and give it with the check.'),
                        ]
                      : [h('li', { class: 'whwait' }, whNotReady())]),
                  ),
                  diyNote(run),
                  h(
                    'p',
                    { class: 'small muted' },
                    A.taxState().wi
                      ? 'Work out federal withholding from each W-4 and Wisconsin withholding (DOR Publication W-166) from each WT-4, deposit the taxes on time and file 941, WT-6 and UCT-101. Setup has the list.'
                      : "Work out withholding from each W-4 and your state's form, deposit the taxes on time and file Form 941 and your state's forms. Setup has the list.",
                  ),
                ),
        pv ? howPay(run) : null,
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => download('payroll-by-workweek-' + run.start + '.csv', 'text/csv', byWeekCsv(run)),
            },
            'Download by workweek (.csv)',
          ),
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => download('payroll-totals-' + run.start + '.csv', 'text/csv', totalsCsv(run)),
            },
            'Download totals (.csv)',
          ),
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: () => {
                // Dec 27 (a07): it wiped typed take-home with no word. Say what goes, and Undo for a minute.
                const lost = [
                  'the saved hours',
                  run.rows.some(x => x.wh) && 'the take-home you typed',
                  run.provider && 'the pay choice on this run',
                ].filter(Boolean);
                const say = lost.length > 1 ? lost.slice(0, -1).join(', ') + ' and ' + lost.slice(-1) : lost[0];
                if (!confirm('Start this run over? This clears ' + say + '. The hours come again from the time clock.'))
                  return;
                const drop = () => (P().runs = P().runs.filter(r => r !== run && r.id !== run.id));
                unlinkPay(run);
                drop();
                A.save();
                A.route();
                A.undoToast(
                  'Pay run started over.',
                  () => {
                    drop();
                    P().runs.push(run);
                    A.save();
                    A.route();
                  },
                  60000,
                );
              },
            },
            'Start this run over',
          ),
        ),
      ),
    );
    if (!pv) v.lastChild.children[1].replaceWith(whoPick(run)); // the steps wait for the answer
    if (diy(pv)) v.append(takeHome(run));
    const est = employerCost(run.rows, run.payday.slice(0, 4), run),
      gross = r2(run.rows.reduce((a, x) => a + x.gross, 0));
    const f = h(
      'form',
      { class: 'grid paidform' },
      h(
        'label',
        { class: 'f' },
        diy(pv) ? 'Gross wages you paid ($)' : 'Gross wages from the payroll report ($)',
        h('input', { type: 'number', name: 'gross', step: '0.01', min: '0', value: gross.toFixed(2), required: true }),
      ),
      h(
        'label',
        { class: 'f' },
        diy(pv) ? "The store's share of payroll taxes ($)" : 'Employer taxes from the payroll report ($)',
        h('input', {
          type: 'number',
          name: 'tax',
          step: '0.01',
          min: '0',
          value: est.total.toFixed(2),
          required: true,
        }),
      ),
      h(
        'label',
        { class: 'f' },
        'Service fee this run, if any ($)',
        h('input', { type: 'number', name: 'fee', step: '0.01', min: '0', value: '' }),
      ),
      // w33 (a07): "Paid on" sits by the button, so the day is seen before the run locks. Payday passed: today, with
      // payday one tap away (it filled Dec 15 for pay marked on Dec 28). Before payday: empty (Dec 27, a07).
      h(
        'div',
        { class: 'row paidrow' },
        h(
          'label',
          { class: 'f' },
          'Paid to staff on',
          h('input', {
            type: 'date',
            name: 'on',
            value: run.payday <= today() ? today() : '',
            max: today(),
            required: true,
          }),
        ),
        // fixw37 (a07): the store's taxes often leave later (the federal deposit is due by the 15th of next month)
        h(
          'label',
          { class: 'f' },
          diy(pv) ? 'Federal deposit sent on (can be later)' : 'Taxes deposited on (can be later)',
          h('input', { type: 'date', name: 'taxOn', value: '' }),
        ),
        h('button', { class: 'btn', type: 'submit' }, 'Mark as paid'),
      ),
      h(
        'p',
        { class: 'small muted taxonsay' },
        // fixw39 (a07): empty meant "the pay day", so taxes not sent yet read as sent
        diy(pv)
          ? 'Empty: not deposited yet. The federal deposit is due by ' +
              A.fmtDate(taxDates(run).fed) +
              ". This is for the store's share of Social Security and Medicare. Unemployment taxes and the tax held back from pay are asked once the run is paid."
          : 'Empty: the same day as the pay. ' + providerName(pv) + ' usually takes the taxes on payday.',
      ),
      run.payday < today()
        ? h(
            'p',
            { class: 'small' },
            h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                onclick: e => {
                  e.target.closest('form').elements.on.value = run.payday;
                },
              },
              'It left on payday (' + A.fmtDate(run.payday).replace(/, \d{4}$/, '') + ')',
            ),
          )
        : null,
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        num = k => r2(+d.get(k) || 0),
        day = String(d.get('on') || '');
      if (samePay(run).length) {
        const c = document.querySelector('main .samepay');
        if (c) c.scrollIntoView({ block: 'center' });
        return toast('First answer at the top: is the pay in Expenses for this run?');
      }
      // Dec 27 (a07): before payday, ask: the day it left the bank sets the tax year
      if (
        day &&
        day < run.payday &&
        !confirm(
          'Paid early, on ' +
            A.fmtDate(day) +
            '? Payday is ' +
            A.fmtDate(run.payday) +
            '. This counts in ' +
            day.slice(0, 4) +
            (day.slice(0, 4) !== run.payday.slice(0, 4) ? ', not ' + run.payday.slice(0, 4) : '') +
            '.',
        )
      )
        return f.on.focus();
      // w33 (a07): paid in a later year than payday: the day sets the tax year, so ask
      if (
        day &&
        day.slice(0, 4) !== run.payday.slice(0, 4) &&
        day > run.payday &&
        !confirm(
          'Paid on ' +
            A.fmtDate(day) +
            '? Payday was ' +
            A.fmtDate(run.payday) +
            '. This counts in ' +
            day.slice(0, 4) +
            ', not ' +
            run.payday.slice(0, 4) +
            '.',
        )
      )
        return f.on.focus();
      // Anchor 9 (a07): what Money counted for these days before (the time-clock estimate), for its one "changed" line
      let was = null;
      try {
        was = A.laborDetail ? r2(A.laborDetail(run.start, run.end).cost) : null;
      } catch (e) {}
      run.status = 'paid';
      const on = String(d.get('on') || '') || today(),
        // fixw37 (a07): the day the store's taxes left the bank, when later than the pay (empty: the same day)
        // fixw39 (a07): doing payroll yourself, empty is "not deposited yet" (the expense keeps the pay day, marked)
        notSent = diy(pv) && !d.get('taxOn'),
        taxOn = String(d.get('taxOn') || '') || on;
      run.paid = { gross: num('gross'), tax: num('tax'), fee: num('fee'), on, at: new Date().toISOString(), was };
      if (d.get('taxOn') || taxOn !== on) run.paid.taxOn = taxOn; // the day typed always shows afterwards (depSay)
      if (notSent) run.paid.taxNot = true;
      const ex = (S().exp = S().exp || []),
        note = 'Payroll ' + run.start + ' to ' + run.end + (diy(pv) ? '' : ' (' + providerName(pv) + ')'),
        payee = diy(pv) ? 'Payroll' : providerName(pv);
      setWages(run); // less any of it already in Expenses (samePayCard)
      if (run.paid.tax)
        ex.push({
          id: 'pay-' + run.id + '-tax',
          site: site(),
          date: taxOn,
          cat: 'Payroll taxes',
          amt: run.paid.tax,
          payee,
          note,
          status: 'ok',
          src: 'payroll:' + run.id,
          notSent: notSent || undefined,
        });
      if (diy(pv) && d.get('taxOn')) splitTax(run); // the day typed is the federal deposit's
      if (run.paid.fee)
        ex.push({
          id: 'pay-' + run.id + '-fee',
          site: site(),
          date: on,
          cat: 'Software and subscriptions',
          amt: run.paid.fee,
          payee,
          note: note + ' fee',
          status: 'ok',
          src: 'payroll:' + run.id,
        });
      A.save();
      toast('Paid and recorded');
      A.route();
    });
    v.append(
      card(
        '2. After payday',
        h(
          'p',
          { class: 'small muted' },
          (diy(pv) ? 'Type what you paid' : 'Copy the totals from ' + providerName(pv) + "'s payroll summary") +
            ' so the books match what really left the bank. This locks the run and adds it to Expenses.',
        ),
        f,
      ),
    );
  }

  // ---------- doing payroll yourself: take-home and pay stubs (Dec 27, a07) ----------
  // The owner types each withholding (from Pub 15-T, the state's tables or the accountant): the app does not work
  // out income tax. Social Security and Medicare (7.65%, to the wage base) is filled in to check. Saved on the run's
  // rows (x.wh), in the owner-only payroll area.
  const WH = () => [
    ['fit', 'Federal income tax'],
    ['sit', A.taxState().wi ? 'Wisconsin income tax' : 'State income tax'],
    ['fica', 'Social Security and Medicare'],
    ['other', 'Other (health, garnishment)'],
  ];
  function empFica(run) {
    const y = +run.payday.slice(0, 4),
      done = ytd(y, run),
      base = ssBaseFor(y),
      out = {};
    run.rows.forEach(x => {
      const b = done[x.id] || 0,
        inB = Math.max(0, Math.min(b + x.gross, base) - Math.min(b, base));
      out[x.id] = r2(inB * RATES.ss + x.gross * RATES.med);
    });
    return out;
  }
  const whTotal = w => r2(WH().reduce((a, [k]) => a + (+(w || {})[k] || 0), 0));
  // Dec 27 (a07): a blank box is not $0. Take-home is final only once federal (and state, if it has income tax)
  // withholding was typed, or "No withholding" ticked on purpose (x.whOk, set on Save; older saves ask again).
  const whReady = x => !!(x.wh && x.whOk);
  const whNeed = () => {
    const ts = A.taxState();
    return ts.noIncome
      ? 'fill federal withholding (IRS Pub 15-T)'
      : ts.wi
        ? 'fill federal and Wisconsin withholding (IRS Pub 15-T, DOR Publication W-166)'
        : "fill federal and state withholding (IRS Pub 15-T, your state's tables)";
  };
  const whNotReady = () => 'Take-home not ready: ' + whNeed() + '.';
  const netOf = x => r2(x.gross - whTotal(x.wh));
  // a printable stub; every typed value is escaped
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  // Regular and overtime hours, each with its rate and pay, then paid time off and bonuses. Overtime is half again the
  // rate (the week's average rate when a raise fell inside it), so its pay is what is left of the week's pay.
  function stubHours(x) {
    if (x.salaried) return '';
    const tr = (t, n) => '<tr><td>' + esc(t) + '</td><td class="r">' + esc(money(n)) + '</td></tr>',
      rates = (x.rates || [x.rate]).filter(r => r > 0),
      at = rates.map(r => money(r)).join(' and ') + ' an hour',
      plain = rates.length === 1 && !(x.corr || []).length,
      two = m => String(Math.round(m / 0.6) / 100),
      regPay = r2((x.reg / 60) * x.rate),
      offPay = r2(((x.off || 0) / 60) * x.rate),
      otPay = r2(x.gross - regPay - offPay - (x.bonus || 0));
    if (!x.reg && !x.ot && !x.off && !x.bonus) return '';
    if (!plain)
      return (
        '<tr><td>' +
        esc(
          two(x.reg) +
            ' regular hours' +
            (x.ot ? ' and ' + two(x.ot) + ' overtime hours' : '') +
            (rates.length ? ', at ' + at : ''),
        ) +
        '</td><td class="r"></td></tr>' +
        (x.bonus ? tr('Bonus', x.bonus) : '')
      );
    return (
      (x.reg
        ? tr('Regular: ' + two(x.reg) + ' hours at ' + at, x.ot ? regPay : r2(x.gross - offPay - (x.bonus || 0)))
        : '') +
      (x.ot ? tr('Overtime: ' + two(x.ot) + ' hours at ' + money(x.rate * 1.5) + ' an hour', otPay) : '') +
      (x.off ? tr('Paid time off: ' + two(x.off) + ' hours', offPay) : '') +
      (x.bonus ? tr('Bonus', x.bonus) : '')
    );
  }
  // This year so far, with this pay: gross from the same sums as the wage limits; the taxes held back from the runs here
  function stubYear(run, x) {
    const y = run.payday.slice(0, 4),
      tr = (t, n) => '<tr><td>' + esc(t) + '</td><td class="r">' + esc(money(n)) + '</td></tr>',
      runs = P().runs.filter(
        r =>
          r.site === site() &&
          r.payday.slice(0, 4) === y &&
          r !== run &&
          r.id !== run.id &&
          (r.payday < run.payday || (r.payday === run.payday && r.start < run.start)),
      ),
      mine = runs.flatMap(r => r.rows.filter(z => z.id === x.id)),
      whole = ytdKnown(y) && !before(x.id, y),
      taxes = mine.every(z => z.wh)
        ? WH().map(([k, t]) => [t, r2(mine.concat(x).reduce((a, z) => a + (+(z.wh || {})[k] || 0), 0))])
        : [];
    return (
      '<h3>This year so far (' +
      y +
      ')</h3><table>' +
      tr('Pay before taxes', r2((ytd(y, run)[x.id] || 0) + x.gross)) +
      (before(x.id, y)
        ? ''
        : taxes
            .filter(t => t[1])
            .map(([t, n]) => tr('− ' + t, n))
            .join('')) +
      '</table>' +
      (whole || before(x.id, y) ? '' : '<p class="small">From the pay runs in this app only.</p>')
    );
  }
  function stubHtml(run, x) {
    const c = employerCost([x], run.payday.slice(0, 4), run),
      row = (t, n) => '<tr><td>' + esc(t) + '</td><td class="r">' + esc(money(n)) + '</td></tr>';
    return (
      '<h1>' +
      esc(A.site().name) +
      '</h1><h2>Pay stub: ' +
      esc(x.name) +
      '</h2><p>Pay period ' +
      esc(A.fmtDate(run.start)) +
      ' to ' +
      esc(A.fmtDate(run.end)) +
      ' · Pay date ' +
      esc(A.fmtDate(paidOn(run))) +
      '</p><table>' +
      stubHours(x) +
      row('Pay before taxes', x.gross) +
      WH()
        .filter(([k]) => +(x.wh || {})[k])
        .map(([k, t]) => row('− ' + t, +x.wh[k]))
        .join('') +
      '<tr class="net"><td>Take-home pay</td><td class="r">' +
      esc(money(netOf(x))) +
      '</td></tr></table>' +
      stubYear(run, x) +
      '<p class="small">The store also paid ' +
      esc(money(c.total)) +
      ' in employer taxes (Social Security and Medicare ' +
      esc(money(c.fica)) +
      ', unemployment ' +
      esc(money(r2(c.futa + c.suta))) +
      '). Not taken from your pay.</p>'
    );
  }
  function printStub(run, x) {
    const w = window.open('', '_blank', 'width=480,height=640');
    if (!w) return toast('Allow pop-ups to print the pay stub');
    w.document.write(
      '<!doctype html><html><head><meta charset="utf-8"><title>Pay stub</title><style>' +
        'body{font:14px system-ui,sans-serif;margin:24px}table{border-collapse:collapse;width:100%}' +
        'td{padding:4px 0;border-bottom:1px solid #ddd}.r{text-align:right}.net td{font-weight:700}.small{font-size:12px}' +
        '</style></head><body>' +
        stubHtml(run, x) +
        '</body></html>',
    );
    w.document.close();
    w.focus();
    setTimeout(() => {
      try {
        w.print();
      } catch (e) {}
    }, 250);
  }
  // filled: federal typed (and state, where it has income tax), or "No withholding" ticked
  const okOf = (d, x) => {
    const typed = k => String(d.get(x.id + ':' + k) || '').trim() !== '';
    return !!d.get(x.id + ':none') || (typed('fit') && (A.taxState().noIncome || typed('sit')));
  };
  function takeHome(run) {
    const fica = empFica(run),
      f = h('form', { class: 'takehome' });
    run.rows.forEach(x => {
      const w = x.wh || { fica: fica[x.id] },
        net = h('b', { class: 'net' }),
        box = h(
          'fieldset',
          { class: 'grid' },
          h('legend', null, x.name + ': ' + money(x.gross) + ' before taxes'),
          ...WH().map(([k, t]) =>
            h(
              'label',
              { class: 'f' },
              t + ' ($)',
              h('input', {
                type: 'number',
                name: x.id + ':' + k,
                step: '0.01',
                min: '0',
                value: w[k] != null && w[k] !== '' && (w[k] || x.whOk) ? (+w[k]).toFixed(2) : '',
                placeholder: k === 'fit' || (k === 'sit' && !A.taxState().noIncome) ? 'Type it' : '0',
              }),
            ),
          ),
          h(
            'label',
            { class: 'small' },
            h('input', { type: 'checkbox', name: x.id + ':none', checked: x.whNone ? '' : null }),
            ' No withholding: their W-4 says exempt',
          ),
          h('p', null, 'Take-home: ', net),
          whReady(x)
            ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => printStub(run, x) }, 'Print pay stub')
            : null,
        );
      const look = () => {
        const d = new FormData(f);
        net.textContent = okOf(d, x)
          ? money(r2(x.gross - WH().reduce((a, [k]) => a + (+d.get(x.id + ':' + k) || 0), 0)))
          : 'not ready';
      };
      box.addEventListener('input', look);
      f.append(box);
      setTimeout(look);
    });
    f.append(h('button', { class: 'btn', type: 'submit' }, 'Save take-home'));
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f);
      run.rows.forEach(x => {
        x.whOk = okOf(d, x);
        x.whNone = !!d.get(x.id + ':none');
        x.wh = {};
        WH().forEach(([k]) => (x.wh[k] = r2(+d.get(x.id + ':' + k) || 0)));
      });
      run.whAt = new Date().toISOString();
      A.save();
      toast('Take-home saved');
      A.route();
    });
    return card(
      'Take-home (from your tables or accountant)',
      h(
        'p',
        { class: 'small muted' },
        'Type what you take out of each pay. Social Security and Medicare (7.65%) is filled in: check it. ' +
          'Save, then print each pay stub.',
      ),
      run.rows.length ? f : null,
      run.whAt ? h('p', { class: 'small muted' }, 'Saved ' + A.fmtTime(run.whAt) + '.') : null,
    );
  }

  // a07: one due line for a saved run's taxes. Federal deposit by the store's IRS schedule (monthly: the 15th of
  // next month; semiweekly: Wed to Fri paydays by the next Wednesday, Sat to Tue by the next Friday), and
  // Form 941 by the last day of the month after the quarter. Sources: docs/improve/labor-sources.md.
  // Dec 27 (a07): the dates for a run's taxes, shared by the run's due line and Today's Needs you.
  // Wisconsin WT-6 (DOR Publication W-166, 4.E "Filing Due Dates"): monthly or quarterly, by the last day of the month
  // after the period; semimonthly, pay on the 1st to 15th by the month's last day, the 16th on by the 15th of next
  // month; yearly filers send no deposit report and pay with the WT-7 by January 31.
  // fixw39 (a07): " (deposited Jan 15)", " (to deposit by Jan 15, 2027)" for a day still ahead, or
  // " (not deposited yet; due by …)" when the day was left empty doing payroll yourself
  function depSay(run) {
    const p = run.paid || {};
    const c = employerCost(run.rows, run.payday.slice(0, 4), run),
      later = r2(c.futa + c.suta),
      // ns4 (grace 018): only Social Security and Medicare are due with the federal deposit
      parts = diy(run.provider) && later > 0 && later < p.tax && (p.taxNot || isSplit(run)),
      rest = parts ? '; ' + money(later) + ' of unemployment taxes go later, on their own days' : '';
    if (p.taxNot)
      return (
        ' (' +
        (parts ? money(p.tax - later) + ' of it ' : '') +
        'not deposited yet; due by ' +
        A.fmtDate(taxDates(run).fed) +
        rest +
        ')'
      );
    if (!p.taxOn) return '';
    return (
      ' (' +
      (parts ? money(p.tax - later) + ' of it ' : '') +
      (p.taxOn > today() ? 'to deposit by ' : 'deposited ') +
      A.fmtDate(p.taxOn) +
      rest +
      ')'
    );
  }
  // the day the store's own share was sent, when it has gone by ('' when not)
  const shareSent = r => {
    const p = r.paid || {};
    return p.taxOn && !p.taxNot && p.taxOn <= today() ? p.taxOn : '';
  };
  // ns4 (grace 016): the store's share goes out in three: Social Security and Medicare with the federal deposit, state
  // unemployment after the quarter, federal unemployment (FUTA) once a year. "I sent it" on the first one marked all of
  // it sent. Each is its own Payroll taxes expense once any of them is sent (the total stays the same).
  const taxExp = (run, k) => (S().exp || []).find(x => x.id === 'pay-' + run.id + '-' + k);
  function splitTax(run) {
    const e = taxExp(run, 'tax');
    if (!e || taxExp(run, 'sui') || taxExp(run, 'futa')) return;
    const c = employerCost(run.rows, run.payday.slice(0, 4), run);
    if (c.futa + c.suta > +e.amt) return;
    e.amt = r2(+e.amt - c.futa - c.suta);
    [
      ['sui', c.suta, 'state unemployment'],
      ['futa', c.futa, 'federal unemployment'],
    ].forEach(([k, amt, say]) => {
      if (!(amt > 0)) return;
      S().exp.push(
        Object.assign({}, e, {
          id: 'pay-' + run.id + '-' + k,
          amt,
          date: paidOn(run),
          note: e.note + ', ' + say,
          notSent: true,
        }),
      );
    });
  }
  const isSplit = run => !!(taxExp(run, 'sui') || taxExp(run, 'futa'));
  // A "Taxes deposited on" day from before the split: the owner said the whole share went, unemployment too
  const allSent = r => !!shareSent(r) && !isSplit(r) && (r.paid.shareAll || r.paid.taxOn !== r.paid.fedOn);
  // What was sent for a quarter's state unemployment ('sui:2027-1') or a year's FUTA ('940:2027'): [{on, amt}]
  const sentKey = k => site() + ':' + k;
  const sentFor = k => (P().taxSent || {})[sentKey(k)] || [];
  const runsIn = (y, q) =>
    P().runs.filter(
      r =>
        r.site === site() &&
        diy(r.provider) &&
        paidOn(r).slice(0, 4) === String(y) &&
        (!q || Math.ceil(+paidOn(r).slice(5, 7) / 3) === q),
    );
  function markSent(k, e, on) {
    const all = (P().taxSent = P().taxSent || {}),
      l = (all[sentKey(k)] = all[sentKey(k)] || []),
      [kind, when] = k.split(':'),
      [y, q] = when.split('-');
    if (on) l.push({ on, amt: e });
    else l.pop();
    (kind === 'more' ? [] : runsIn(y, +q || 0)).forEach(r => {
      splitTax(r);
      const x = taxExp(r, kind === '940' ? 'futa' : 'sui');
      if (!x) return;
      if (on && x.notSent) ((x.date = on), (x.sentAs = k + ':' + l.length), delete x.notSent);
      else if (!on && x.sentAs === k + ':' + (l.length + 1))
        ((x.date = paidOn(r)), (x.notSent = true), delete x.sentAs);
    });
    A.save();
    A.route();
  }
  // State unemployment: {y, q, due, all: the quarter's amount so far, left}. Due dates: Wisconsin (DWD UI Employer
  // Handbook) and Georgia (dol.georgia.gov "File Tax and Wage Reports and Make Payments": April 30, July 31, October 31
  // and January 31, next business day; checked Jan 2, 2027). Any other state's is not known here: due ''.
  function suiOf(y, q) {
    const own = suiNow(),
      out = outsidePay(y, q),
      runs = runsIn(y, q).filter(r => !(allSent(r) && !A.taxState().wi)),
      all = r2(
        runs.reduce((a, r) => a + employerCost(r.rows || [], r.payday.slice(0, 4), r).suta, 0) +
          (out * (own.pct || 0)) / 100,
      ),
      known = A.taxState().wi || A.taxState().code === 'GA';
    return {
      all,
      out,
      left: r2(all - sumAmt(sentFor('sui:' + y + '-' + q))),
      due: known ? nextBizDay(isoDay(new Date(+y, q * 3 + 1, 0, 12))) : '',
    };
  }
  // Social Security and Medicare on other pay typed in Expenses in one month (not on a pay run): with that month's
  // federal deposit. {pay, left, due}
  function moreOf(mo) {
    const y = +mo.slice(0, 4),
      m = +mo.slice(5),
      pay = sumAmt(extraPay(mo + '-01', isoDay(new Date(y, m, 0, 12))));
    return {
      pay,
      left: r2(r2(pay * 2 * (RATES.ss + RATES.med)) - sumAmt(sentFor('more:' + mo))),
      due: nextBizDay(isoDay(new Date(y, m, 15, 12))),
    };
  }
  function futaLeft(y) {
    const fy = futaYear(y),
      gone = runsIn(y)
        .filter(allSent)
        .reduce((a, x) => a + employerCost(x.rows, y, x).futa, 0);
    return Object.assign(fy, { left: r2(fy.amt - gone - sumAmt(sentFor('940:' + y))) });
  }
  // Doing payroll yourself: say when each part was sent, so it leaves "still to send" on Money and Today
  function sentCard(run) {
    const dp = depositOf(run),
      p = run.paid,
      share = shareSent(run),
      line = (k, name, amt) => {
        if (!(amt > 0)) return null;
        const day = h('input', { type: 'date', value: today(), max: today(), 'aria-label': name + ' sent on' }),
          set = v => {
            if (k === 'fedOn' && v && allSent(run)) p.shareAll = true; // the two can fall on one day
            if (v) p[k] = v;
            else delete p[k];
            if (k === 'fedOn' && v && p.taxNot) {
              // the store's Social Security and Medicare go with the same deposit; unemployment taxes do not
              splitTax(run);
              delete p.taxNot;
              p.taxOn = v;
              p.withFed = true;
              const e = taxExp(run, 'tax');
              if (e) ((e.date = v), delete e.notSent);
            } else if (k === 'fedOn' && !v && p.withFed) {
              delete p.withFed;
              delete p.taxOn;
              p.taxNot = true;
              const e = taxExp(run, 'tax');
              if (e) ((e.date = paidOn(run)), (e.notSent = true));
            }
            A.save();
            A.route();
          };
        return h(
          'div',
          { class: 'row sentrow' },
          p[k]
            ? [
                h('span', null, '✓ ' + name + ' ' + money(amt) + ': sent ' + A.fmtDate(p[k]) + '. '),
                h('button', { class: 'linkbtn', type: 'button', onclick: () => set('') }, 'Undo'),
              ]
            : [
                h('span', null, name + ' ' + money(amt) + ': sent on '),
                day,
                h(
                  'button',
                  {
                    class: 'btn ghost sm',
                    type: 'button',
                    onclick: () => (day.value ? set(day.value) : toast('Pick the day you sent it.')),
                  },
                  'I sent it',
                ),
              ],
        );
      },
      L = [
        line(
          'fedOn',
          share && !p.fedOn ? 'Federal tax held back from pay' : 'Federal deposit',
          share && !p.fedOn ? dp.held : dp.total,
        ),
        line('stOn', A.taxState().wi ? 'Wisconsin income tax held back' : 'State income tax held back', dp.state),
        unempLine('more', run),
        unempLine('sui', run),
        unempLine('940', run),
      ].filter(Boolean);
    return L.length
      ? card(
          'Taxes sent?',
          share
            ? h(
                'p',
                { class: 'small' },
                "The store's share of Social Security and Medicare " +
                  money(isSplit(run) || !allSent(run) ? dp.emp : p.tax) +
                  ': sent ' +
                  A.fmtDate(share) +
                  '.',
              )
            : null,
          dp.typed ? null : h('p', { class: 'small' }, 'Type what you held back under Take-home first.'),
          L,
        )
      : null;
  }
  // State unemployment for the run's quarter, and federal unemployment for its year: one payment for all its pay runs
  function unempLine(kind, run) {
    const t = taxDates(run),
      y = +t.on.slice(0, 4),
      fed = kind === '940',
      more = kind === 'more',
      mo = t.on.slice(0, 7),
      o = more ? moreOf(mo) : fed ? futaLeft(y) : suiOf(y, t.q),
      k = more ? 'more:' + mo : fed ? '940:' + y : 'sui:' + y + '-' + t.q,
      name = more
        ? 'Social Security and Medicare on the ' + money(o.pay) + ' of other pay in Expenses'
        : fed
          ? 'Federal unemployment (Form 940) for ' + y
          : (A.taxState().wi ? 'Wisconsin' : 'State') + ' unemployment for Q' + t.q,
      due = fed ? nextBizDay(y + 1 + '-01-31') : o.due,
      got = sentFor(k),
      day = h('input', { type: 'date', value: today(), max: today(), 'aria-label': name + ' sent on' });
    if (!(o.left > 0.005) && !got.length) return null;
    return h(
      'div',
      { class: 'row sentrow' },
      got.length
        ? [
            h(
              'span',
              null,
              '✓ ' + name + ' ' + got.map(g => money(g.amt) + ': sent ' + A.fmtDate(g.on)).join(', ') + '. ',
            ),
            h('button', { class: 'linkbtn', type: 'button', onclick: () => markSent(k, 0, '') }, 'Undo'),
          ]
        : null,
      o.left > 0.005
        ? [
            h(
              'span',
              null,
              (got.length ? 'Since then ' : name + (more ? ' ' : ', all pay runs so far ')) +
                money(o.left) +
                ', due by ' +
                (due ? A.fmtDate(due) : "your state's due date") +
                ': sent on ',
            ),
            day,
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => (day.value ? markSent(k, o.left, day.value) : toast('Pick the day you sent it.')),
              },
              'I sent it',
            ),
          ]
        : null,
    );
  }
  function taxDates(run) {
    const on = paidOn(run),
      y = +on.slice(0, 4),
      m = +on.slice(5, 7),
      q = Math.ceil(m / 3),
      dep = P().settings.dep,
      wt = P().settings.wt6 || 'monthly',
      eom = (yy, mm) => isoDay(new Date(yy, mm, 0, 12)); // mm 1-12, may run past 12
    let fed;
    if (dep === 'semiweekly') {
      const w = new Date(on + 'T12:00:00').getDay();
      fed = addDays(on, w >= 3 && w <= 5 ? (3 - w + 7) % 7 || 7 : (5 - w + 7) % 7 || 7);
    } else fed = m === 12 ? y + 1 + '-01-15' : y + '-' + String(m + 1).padStart(2, '0') + '-15';
    const f941 = eom(y, q * 3 + 1),
      wt6 =
        wt === 'quarterly'
          ? f941
          : wt === 'yearly'
            ? y + 1 + '-01-31'
            : wt === 'semimonthly'
              ? +on.slice(8, 10) <= 15
                ? eom(y, m)
                : isoDay(new Date(y, m, 15, 12))
              : eom(y, m + 1);
    return { on, q, fed: nextBizDay(fed), f941: nextBizDay(f941), wt6: nextBizDay(wt6), dep, wt };
  }
  // the federal deposit for a run doing it yourself: the store's half of Social Security and Medicare plus what the
  // owner typed (federal income tax, the person's Social Security and Medicare); state: the state income tax typed
  function depositOf(run) {
    const emp = employerCost(run.rows, run.payday.slice(0, 4), run).fica,
      typed = run.rows.some(x => x.wh),
      held = r2(run.rows.reduce((a, x) => a + (+(x.wh || {}).fit || 0) + (+(x.wh || {}).fica || 0), 0)),
      state = r2(run.rows.reduce((a, x) => a + (+(x.wh || {}).sit || 0), 0));
    return {
      emp,
      typed,
      held,
      state,
      total: r2(emp + held),
      hf: employerCost(run.rows, run.payday.slice(0, 4), run).heldFica,
      // fixw34 (a07): for Form 941: the federal income tax typed, and whether every row has its withholding typed
      fit: r2(run.rows.reduce((a, x) => a + (+(x.wh || {}).fit || 0), 0)),
      all: run.rows.every(x => x.wh),
    };
  }
  // fixw34 (a07): Form 940 counts every wage of the year, up to $7,000 a person: pay before the app (typed per
  // person on Payroll) and every pay run here. It said $1.58 from one run while $39k was paid before the app.
  // out: Payroll in Expenses not typed per person yet, so it can't be counted: said next to the amount.
  function futaYear(y) {
    const by = {};
    let pre = 0;
    Object.keys(P().people).forEach(id => {
      if (before(id, y)) ((by[id] = before(id, y)), (pre += before(id, y)));
    });
    P()
      .runs.filter(r => r.site === site() && r.payday.slice(0, 4) === String(y))
      .forEach(r => r.rows.forEach(x => (by[x.id] = (by[x.id] || 0) + x.gross)));
    // ns4 (grace 029): other pay typed in Expenses counts too ($971.14 on a pay run + $30.00 = $1,001.14 x 0.6%)
    const more = sumAmt(extraPay(y + '-01-01', y + '-12-31'));
    const amt =
      Object.values(by).reduce((a, g) => a + Math.min(g, RATES.futaBase) * RATES.futa, 0) +
      Math.min(more, RATES.futaBase) * RATES.futa;
    return { amt: r2(amt), pre: r2(pre), more, out: ytdKnown(y) ? 0 : prePay(y) };
  }
  // a07: one due line for a saved run's taxes. Federal deposit by the store's IRS schedule (monthly: the 15th of
  // next month; semiweekly: Wed to Fri paydays by the next Wednesday, Sat to Tue by the next Friday), and
  // Form 941 by the last day of the month after the quarter. Sources: docs/improve/labor-sources.md.
  function taxDueLine(run) {
    const t = taxDates(run),
      me = diy(run.provider),
      dp = me && run.rows ? depositOf(run) : null,
      wi = A.taxState().wi;
    return h(
      'p',
      { class: 'small taxdue' },
      h('b', null, 'Taxes for this pay: '),
      // Dec 27 (a07): doing it yourself, the deposit as a sum of the store's share and the withholding typed
      'federal deposit by ' +
        A.fmtDate(t.fed) +
        (t.dep ? '' : ' (monthly depositor: by the 15th of next month)') +
        (dp
          ? ': employer share ' +
            money(dp.emp) +
            (dp.typed
              ? ' + withholding you typed ' + money(dp.held) + ' = deposit ' + money(dp.total)
              : ' + the withholding (type it under Take-home)')
          : '') +
        (dp && wi && dp.state > 0
          ? ' · Wisconsin withholding ' +
            money(dp.state) +
            (t.wt === 'yearly' ? ' with the WT-7' : ' (WT-6)') +
            ' by ' +
            A.fmtDate(t.wt6)
          : '') +
        ' · Form 941 for Q' +
        t.q +
        ' by ' +
        A.fmtDate(t.f941) +
        // Anchor 7 (a07): the state unemployment report and payment too. Wisconsin: by the end of the month after the
        // quarter, next business day (DWD UI Employer Handbook, Part 4 Section 2). Other states: not in the app's data.
        (wi
          ? ' · Wisconsin unemployment (UCT-101 report and payment) for Q' + t.q + ' by ' + A.fmtDate(t.f941)
          : suiOf(+t.on.slice(0, 4), t.q).due
            ? ' · state unemployment for Q' + t.q + ' by ' + A.fmtDate(suiOf(+t.on.slice(0, 4), t.q).due)
            : ". Check your state's unemployment quarterly due date") +
        ' · Form 940 (federal unemployment) for ' +
        t.on.slice(0, 4) +
        ' by ' +
        A.fmtDate(nextBizDay(+t.on.slice(0, 4) + 1 + '-01-31')) +
        '.' +
        (me
          ? ' '
          : picked()
            ? ' ' + providerName(run.provider) + ' does these; check it did. '
            : ' Who files these follows your answer to "Who pays your team?". '),
      t.dep ? null : h('a', { href: '#/payrollsetup' }, 'Set your deposit schedule'),
    );
  }
  // Dec 27 (a07): doing payroll yourself, Today's Needs you lists the coming tax dates from the saved pay runs:
  // the federal deposit, the state withholding deposit, and the quarter's reports (941, state unemployment).
  // w31 (a07): the same dates and amounts as a list (Money's "Taxes still to pay" and Tax summary use it too):
  // [{due, amt, emp, held, typed, k, say}], soonest first. Runs done by a payroll service are left out (it files them).
  function taxDue() {
    if (!isOwner() || !S().payroll) return [];
    const by = {},
      t0 = today(),
      wi = A.taxState().wi,
      seen = {},
      add = (k, due, dp, amt, say) => {
        if (due && due < t0) return;
        const e = (by[k + due] = by[k + due] || { k, due, amt: 0, emp: 0, held: 0, typed: true, say });
        e.amt = r2(e.amt + amt);
        if (dp) {
          e.emp = r2(e.emp + dp.emp);
          e.held = r2(e.held + dp.held);
          e.typed = e.typed && dp.typed;
          e.all = e.all !== false && dp.all;
        }
      };
    P()
      .runs.filter(r => r.site === site() && diy(r.provider))
      .forEach(r => {
        const t = taxDates(r),
          dp = depositOf(r),
          pd = r.paid || {},
          // "Taxes deposited on" was for the store's share (the amount beside it), so only what was held back from pay
          // is still to send, until the whole deposit is marked sent (sentCard)
          left = shareSent(r) ? Object.assign({}, dp, { emp: 0, total: dp.held }) : dp;
        if (!pd.fedOn && (left.total > 0 || !dp.typed))
          add(
            'fed',
            t.fed,
            left,
            left.total,
            a => 'federal deposit ' + (dp.typed ? 'about ' + money(a) + ' ' : '') + 'by ' + A.fmtDate(t.fed),
          );
        // another state's income tax held back: its dates are not known here, so the amount is said without one
        if (!wi && dp.state > 0 && !pd.stOn)
          add('sit', '', null, dp.state, a => 'state income tax held back ' + money(a) + " by your state's due date");
        if (wi && !pd.stOn)
          add(
            'wt6',
            t.wt6,
            null,
            dp.state,
            a =>
              'Wisconsin withholding ' +
              (a ? money(a) + ' ' : '') +
              (t.wt === 'yearly' ? 'with the WT-7' : '(WT-6)') +
              ' by ' +
              A.fmtDate(t.wt6),
          );
        // fixw34 (a07): the quarter's forms with an amount. Form 941: Social Security and Medicare (both shares)
        // plus the income tax withheld, from this app's pay runs; pay in Expenses for the quarter is named, not guessed.
        // fixw38 (a07): the pay in Expenses for the quarter is counted in (it said "add the $6,954.50 of pay in
        // Expenses" and left the sum to the owner): both shares of Social Security and Medicare, and unemployment
        const y = +t.on.slice(0, 4),
          outQ = outsidePay(y, t.q),
          extraQ = sumAmt(extraPay(isoDay(new Date(y, t.q * 3 - 3, 1, 12)), isoDay(new Date(y, t.q * 3, 0, 12)))),
          first = !seen['q' + y + t.q],
          notHere = outQ > 0 ? ' (with the ' + money(outQ) + ' of pay in Expenses)' : '';
        seen['q' + y + t.q] = 1;
        const outFica = first ? r2(outQ * 2 * (RATES.ss + RATES.med)) : 0,
          // what of it went already, as a federal deposit
          gone = r2(
            (pd.fedOn ? dp.total : shareSent(r) ? dp.emp : 0) +
              (seen['x' + t.on.slice(0, 7)] ? 0 : sumAmt(sentFor('more:' + t.on.slice(0, 7)))),
          );
        // fixw35 (a07): with every row's withholding typed, the same sum as the deposit (it was a cent off: $304.27
        // deposit, 941 "about $304.26"), so both round once from the same numbers
        add(
          'q',
          t.f941,
          dp,
          r2((dp.all ? dp.total : r2(dp.emp + dp.hf + dp.fit)) + outFica),
          (a, e) =>
            'Form 941 for Q' +
            t.q +
            ' about ' +
            money(a) +
            // ns4 (grace 029): what was held back and typed is in the amount already
            ((e && !e.all) || outQ - extraQ > 0.005 ? ' + income tax withheld' : '') +
            notHere +
            ' by ' +
            A.fmtDate(t.f941) +
            (e && e.gone >= 0.01 ? ' (' + money(e.gone) + ' of it is already sent)' : '') +
            (!wi && suiNow().pct == null ? "; also your state's unemployment report" : ''),
        );
        const q = by['q' + t.f941];
        if (q) q.gone = r2((q.gone || 0) + gone);
        // Social Security and Medicare on other pay typed in Expenses: with the federal deposit for its month
        const mo = t.on.slice(0, 7),
          more = seen['x' + mo] ? null : moreOf(mo);
        seen['x' + mo] = 1;
        if (more && more.pay > 0 && more.left > 0.005)
          add(
            'more',
            more.due,
            null,
            more.left,
            a =>
              'Social Security and Medicare on ' +
              money(more.pay) +
              ' of other pay in Expenses ' +
              money(a) +
              ' by ' +
              A.fmtDate(more.due),
          );
        // ns4 (grace 016): state unemployment stands on its own, in every state, until it is marked sent
        if (first) {
          const su = suiOf(y, t.q),
            old = isoDay(new Date(y, t.q * 3 + 4, 0, 12)) < t0; // a state with no date here: not forever
          if (wi || su.due || !old)
            if (wi || su.left > 0.005)
              if (!(sentFor('sui:' + y + '-' + t.q).length && su.left < 0.005))
                add(
                  wi ? 'uct' : 'sui',
                  su.due,
                  null,
                  su.left,
                  a =>
                    (wi ? 'Wisconsin unemployment (UCT-101)' : 'state unemployment') +
                    ' for Q' +
                    t.q +
                    ' about ' +
                    money(a) +
                    notHere +
                    ' by ' +
                    (su.due ? A.fmtDate(su.due) : "your state's due date"),
                );
        }
        // fixw32 (a07): federal unemployment is counted in the cost, so it gets its due line: Form 940 once a year,
        // by Jan 31 (next business day). Once $500 or more builds up, it is deposited after that quarter instead (IRS due dates page).
        // fixw34 (a07): once a year, from the whole year's wages (futaYear)
        const f940 = nextBizDay(y + 1 + '-01-31');
        if (seen[y]) return;
        seen[y] = 1;
        const fy = futaLeft(y);
        if (fy.left < 0.005) return; // all of it is sent
        add(
          '940',
          f940,
          null,
          fy.left,
          a =>
            'Form 940 (federal unemployment) about ' +
            money(a) +
            ' for ' +
            y +
            (fy.out > 0
              ? ", from this app's pay runs only: add the " +
                money(fy.out) +
                ' paid before the app (type it on Payroll)'
              : fy.pre > 0
                ? ' (all ' + y + ' wages, with ' + money(fy.pre) + ' paid before the app)'
                : '') +
            ' by ' +
            A.fmtDate(f940),
        );
      });
    return Object.values(by).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  }
  // Dec 27 (a07): doing payroll yourself, Today's Needs you lists the coming tax dates from the saved pay runs:
  // the federal deposit, the state withholding deposit, and the quarter's reports (941, state unemployment).
  function taxNeeds() {
    // a year's Form 940 stood on Today from its first pay run, a year before it is due. From December it stands
    // with the other reports due the same day (941, state unemployment): at 30 days it joined them only in January
    const soon = addDays(today(), 60);
    return taxDue()
      .filter(e => e.k !== '940' || e.due <= soon)
      .map(e => ({
        dueOn: e.due <= today() ? e.due : '', // due today leads Needs you, with its date badge
        t: (e.k === 'fed' ? 'Payroll tax: ' : '') + e.say(e.amt, e),
        href: '#/payroll',
        area: 'people',
        first: !!e.due && e.due <= addDays(today(), 7), // fixw40 (r07): a tax due within 7 days leads Needs you
      }));
  }
  // w31 (a07): "Payroll taxes: federal deposit $381.18 by Jan 15 (employer share $122.13 + withheld $259.05) · Form 941
  // ... by Feb 1." for Money's tax list and Tax summary. null when no pay run of yours has taxes still to send.
  function taxSay() {
    const l = taxDue();
    if (!l.length) return null;
    return [
      h('b', null, 'Payroll taxes'),
      ' (from your saved pay runs): ' +
        l
          .map(
            e =>
              e.say(e.amt, e) +
              (e.k === 'fed'
                ? e.typed && !e.emp
                  ? " (held back from pay; the store's share is already sent)"
                  : e.typed
                    ? ' (employer share ' + money(e.emp) + ' + withheld ' + money(e.held) + ')'
                    : ' (employer share ' + money(e.emp) + ' + the withholding, once typed under Take-home)'
                : ''),
          )
          .join(' · ') +
        '. ',
      h('a', { href: '#/payroll' }, 'Payroll ›'),
    ];
  }

  function setupFirst(v) {
    const st = P().settings,
      ps = PS(),
      g = A.payPeriods.guess ? A.payPeriods.guess() : null, // Anchor 7 (a07): from past pay, not today
      sug = g ? g.anchor : sunday(today());
    const f = h(
      'form',
      { class: 'card grid' },
      h('h2', null, 'Set up pay periods'),
      h(
        'label',
        { class: 'f' },
        picked() ? 'Payroll service' : 'Who pays your team?',
        h(
          'select',
          { name: 'provider', required: true },
          picked() ? null : h('option', { value: '', selected: true }, 'Pick one'),
          Object.entries(PROVIDERS).map(([k, t]) =>
            h('option', { value: k, selected: picked() && st.provider === k }, t),
          ),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'How often you pay',
        h(
          'select',
          { name: 'freq' },
          Object.entries(FREQ).map(([k, t]) =>
            h('option', { value: k, selected: (g && g.freq ? g.freq : ps.freq) === k }, t),
          ),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'First day of a pay period (weekly or every two weeks: a Sunday)',
        h('input', { type: 'date', name: 'anchor', value: ps.anchor || sug, required: true }),
        g
          ? h('span', { class: 'small muted ppguess' }, 'A guess from ' + g.from + '. Change it if it is wrong.')
          : null,
      ),
      h(
        'label',
        { class: 'f' },
        'Payday: days after the period ends',
        h('input', {
          type: 'number',
          name: 'lag',
          min: '0',
          max: '31',
          // Dec 27 (a05): a guess from past pay keeps its payday (dated the period's last day: 0)
          value: String(
            ps.anchor && ps.lag != null
              ? ps.lag
              : g && g.lag != null
                ? g.lag
                : lagFor(pvPicked(), g && g.freq ? g.freq : ps.freq, sug), // Jan 2027: 9 here, 5 on Pay period, with no service picked yet
          ),
        }),
      ),
      h(
        'p',
        { class: 'small muted' },
        (A.taxState().wi
          ? 'Wisconsin law: pay at least once a month, within 31 days of the work. '
          : "Your state sets how often you must pay (some want twice a month): check your state's rule. ") +
          // Anchor 9 (a07): the "5 days" hint only when the service's lead allows it
          (lagFor(pvPicked(), g && g.freq ? g.freq : ps.freq, ps.anchor || sug) > 5
            ? ''
            : '5 days after the period ends is the Thursday, 6 is the Friday.'),
      ),
      h('button', { class: 'btn', type: 'submit' }, 'Save'),
    );
    f.insertBefore(
      leadBox(f, () => ''),
      f.querySelector('button[type=submit]'),
    );
    // Dec 27 (a07): days already paid that the new schedule would pay again, and paydays gone by with no pay
    if (A.payPeriods.splitBox) f.insertBefore(A.payPeriods.splitBox(f), f.querySelector('button[type=submit]'));
    // fixw37 (a07): a schedule guessed from past pay is asked in plain words first ("We think you pay on the 15th and
    // the last day. Right?"), before any pay run shows. Change opens the boxes.
    if (g && !ps.anchor) {
      const say = paySay(g),
        ask = h('div', { class: 'msg guessask' }),
        yes = () => {
          // fixw40: "Yes" confirms the payday shown in words, so Save keeps it without asking again (unless it was changed)
          if (String(f.lag.value) === String(g.lag)) lagKept = true;
          if (f.provider.value) return f.requestSubmit();
          ask.replaceChildren(h('p', null, '✓ You pay ' + say + '. Now pick who pays your team, then Save.'));
          f.provider.focus();
        },
        change = () => {
          ask.replaceChildren(h('p', { class: 'small' }, 'Change the boxes below to match your last paycheck.'));
          f.freq.focus();
        };
      ask.append(
        h('p', null, h('b', null, 'We think you pay ' + say + '. Right?')),
        h('p', { class: 'small muted' }, 'From ' + g.from + '.'),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn sm', type: 'button', onclick: yes }, 'Yes'),
          h('button', { class: 'btn ghost sm', type: 'button', onclick: change }, 'Change'),
        ),
      );
      f.querySelector('h2').after(ask);
    }
    // Dec 27 (a07): picking "ourselves" says what the app does and doesn't, and the header follows, before Save
    const diyBox = h('div', { class: 'diybox' });
    f.provider.closest('label').after(diyBox);
    const showPv = () => {
      const pv = f.provider.value,
        hd = v.querySelector('.head p.muted');
      diyBox.replaceChildren(diy(pv) ? diyNote() : '');
      if (hd && /^Hours from the time clock/.test(hd.textContent)) hd.textContent = headLede(pv);
    };
    f.provider.addEventListener('change', showPv);
    showPv();
    // fixw40 (r09): "Gusto needs 4 business days, so payday would be at least 10 days after the period ends. Use 10
    // days?" Keep mine / Use 10. Nothing changes until one is tapped. lagKept: the owner chose to keep theirs.
    let lagKept = false;
    const lagAsk = (pv, need, saving) => {
      if (!(need > +f.lag.value) || lagKept) return stays.replaceChildren();
      stays.replaceChildren(
        h(
          'b',
          null,
          (leadOf(pv) ? PROVIDERS[pv] + ' needs ' + leadOf(pv) + ' business days, so payday' : 'Payday') +
            ' would be at least ' +
            need +
            ' days after the period ends. Use ' +
            need +
            ' days?',
        ),
        ' ',
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              f.lag.value = String(need);
              f.lag.dispatchEvent(new Event('input', { bubbles: true }));
              stays.textContent = 'Payday is now ' + need + ' days after the period ends. Press Save to keep it.';
            },
          },
          'Use ' + need,
        ),
        ' ',
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              lagKept = true;
              stays.textContent = 'Kept at ' + f.lag.value + ' days. Press Save.';
            },
          },
          'Keep mine',
        ),
      );
      if (saving) stays.scrollIntoView({ block: 'center' });
    };
    // Anchor 8 (a07): until the owner types a payday gap, it follows the service picked (Gusto: enough days for its lead)
    let lagTyped = false;
    f.lag.addEventListener('input', () => (lagTyped = true));
    // Dec 27 (a07): a saved payday gap never changes on a service switch; say it stays, and what the service needs
    const kept = ps.anchor && ps.lag != null,
      stays = h('p', { class: 'small muted lagstays', role: 'status' });
    f.lag.closest('label').after(stays);
    f.addEventListener('change', e => {
      if (kept) {
        const pv = String(f.provider.value || ''),
          n = leadOf(pv),
          need = pv ? lagFor(pv, String(f.freq.value), String(f.anchor.value)) : +ps.lag;
        stays.textContent =
          need !== +ps.lag && e.target === f.provider
            ? 'Payday stays ' +
              ps.lag +
              ' days after (' +
              (n
                ? PROVIDERS[pv] + ' needs ' + n + ' business day' + (n === 1 ? '' : 's')
                : diy(pv)
                  ? 'yourself: any'
                  : 'check your service') +
              '). Change it above if you want.'
            : stays.textContent;
        return;
      }
      if (lagTyped || e.target === f.lag) return;
      const d = new FormData(f),
        pv = String(d.get('provider')) || 'gusto',
        was = f.lag.value,
        // fixw32 (a07): a payday guessed from past pay stays (Dec 15 stayed Dec 15 on "ourselves"); it moves only
        // when the service needs more days, and then says so
        need = needLag(pv, endsFor(String(d.get('freq')), String(d.get('anchor'))));
      // fixw40 (r09): a payday from past pay is the owner's number: never moved behind their back. Ask first.
      if (g && g.lag != null) {
        lagAsk(pv, need);
        return;
      }
      f.lag.value = String(lagFor(pv, String(d.get('freq')), String(d.get('anchor'))));
      stays.textContent =
        f.lag.value === was
          ? ''
          : 'Payday moved to ' +
            f.lag.value +
            ' days after the period ends' +
            (leadOf(pv) ? ' because ' + PROVIDERS[pv] + ' needs ' + leadOf(pv) + ' business days' : '') +
            '.';
      f.lag.dispatchEvent(new Event('input', { bubbles: true })); // the lead warning looks again
      lagTyped = false;
    });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f);
      // fixw40 (r09): the service's lead warning comes on the first Save, as a question, not after a quiet change
      if (g && g.lag != null && !lagKept) {
        const pv = String(d.get('provider')) || 'gusto',
          need = needLag(pv, endsFor(String(d.get('freq')), String(d.get('anchor'))));
        if (need > +f.lag.value) return lagAsk(pv, need, true);
      }
      // fixw40 (r09): a payroll service change shows in Changes
      const pvWas = picked() ? st.provider : '';
      st.provider = String(d.get('provider'));
      if (pvWas !== st.provider)
        st.log = (Array.isArray(st.log) ? st.log : [])
          .concat([
            {
              at: new Date().toISOString(),
              by: A.me(),
              t:
                (pvWas ? 'Changed who pays your team: ' + PROVIDERS[pvWas] + ' → ' : 'Picked who pays your team: ') +
                PROVIDERS[st.provider],
            },
          ])
          .slice(-50);
      st.picked = true;
      A.payPeriods.setSched({ freq: String(d.get('freq')), anchor: String(d.get('anchor')), lag: d.get('lag') });
      toast('Saved');
      A.route();
    });
    v.append(f);
  }

  // fixw37 (a07): a guessed pay schedule in plain words: "on the 15th and the last day of each month"
  function paySay(g) {
    const lag = +g.lag || 0,
      ord = n =>
        n +
        (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
    if (g.freq === 'semimonthly')
      return lag
        ? lag + ' days after the 15th and after the last day of each month'
        : 'on the 15th and the last day of each month';
    if (g.freq === 'monthly') return lag ? 'on the ' + ord(lag) + ' of each month' : 'on the last day of each month';
    const wd = new Date(g.day + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' });
    return (g.freq === 'weekly' ? 'every week' : 'every two weeks') + ', on ' + wd + 's';
  }

  function historyView(v) {
    v.append(
      head(
        'Owner · ' + A.site().name,
        'Paid pay runs',
        "Every pay run, what it cost, and each person's wages so far this year.",
      ),
      tabs('payrollpaid'),
    );
    if (ownerOnly(v)) return;
    if (A.backupNote) A.backupNote(v, 'your paid pay runs');
    const y = S().payYear || new Date().getFullYear(),
      runs = P()
        .runs.filter(r => r.site === site() && r.payday.slice(0, 4) === String(y))
        .sort((a, b) => b.payday.localeCompare(a.payday));
    v.append(
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => {
              S().payYear = y - 1;
              A.save();
              A.route();
            },
          },
          '‹ ' + (y - 1),
        ),
        h('b', null, String(y)),
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => {
              S().payYear = y + 1;
              A.save();
              A.route();
            },
          },
          y + 1 + ' ›',
        ),
      ),
    );
    v.append(
      card(
        'Pay runs',
        runs.length
          ? h(
              'div',
              { class: 'list' },
              runs.map(r =>
                h(
                  'div',
                  { class: 'item' },
                  h('b', null, 'Payday ' + A.fmtDate(r.payday)),
                  h(
                    'span',
                    { class: 'small muted' },
                    A.fmtDate(r.start) +
                      ' to ' +
                      A.fmtDate(r.end) +
                      ' · ' +
                      r.rows.length +
                      (r.rows.length === 1 ? ' person · ' : ' people · ') +
                      money(r.paid ? r.paid.gross : r.rows.reduce((a, x) => a + x.gross, 0)),
                  ),
                  h(
                    'span',
                    { class: 'chip ' + (r.status === 'paid' ? 'calm' : 'amber') },
                    r.status === 'paid' ? 'Paid' : 'Not paid yet',
                  ),
                  h(
                    'button',
                    {
                      class: 'btn quiet sm',
                      type: 'button',
                      onclick: () => {
                        S().payPer = perPick({ start: r.start, end: r.end });
                        A.save();
                        A.go('payroll');
                      },
                    },
                    'Open',
                  ),
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'No pay runs this year.'),
      ),
    );
    const by = {};
    runs
      .filter(r => r.status === 'paid')
      .forEach(r =>
        r.rows.forEach(x => {
          const e = (by[x.id] = by[x.id] || { name: x.name, reg: 0, ot: 0, gross: 0 });
          e.reg += x.reg;
          e.ot += x.ot;
          e.gross = r2(e.gross + x.gross);
        }),
      );
    // a07: pay from before the app this year, per person, so the totals and the wage caps are whole
    const who = staff().concat(salaryMode() ? owners() : []),
      known = ytdKnown(y),
      out = prePay(y);
    who.forEach(m => {
      const b = before(m.id, y);
      if (!b) return;
      const e = (by[m.id] = by[m.id] || { name: payName(m), reg: 0, ot: 0, gross: 0 });
      e.pre = b;
    });
    const rows = Object.values(by),
      q = {};
    runs
      .filter(r => r.status === 'paid')
      .forEach(r => {
        const k = 'Q' + Math.ceil(+paidOn(r).slice(5, 7) / 3);
        const e = (q[k] = q[k] || { gross: 0, tax: 0 });
        e.gross = r2(e.gross + r.paid.gross);
        e.tax = r2(e.tax + r.paid.tax);
      });
    v.append(
      card(
        known ? 'Wages so far this year' : 'Wages so far this year (pay runs in this app only)',
        rows.length
          ? h(
              'ul',
              null,
              rows.map(e =>
                h(
                  'li',
                  null,
                  e.name +
                    ': ' +
                    money(r2(e.gross + (e.pre || 0))) +
                    (e.pre ? ' (' + money(e.pre) + ' before the app; ' : ' (') +
                    A.fmtHrs(e.reg) +
                    ' regular, ' +
                    A.fmtHrs(e.ot) +
                    ' overtime)',
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'Nothing paid yet.'),
        Object.keys(q).length
          ? h(
              'p',
              { class: 'small muted' },
              (known && !rows.some(e => e.pre)
                ? 'By quarter (what Form 941 and the ' +
                  (A.taxState().wi ? 'Wisconsin UCT-101' : 'state unemployment') +
                  ' report): '
                : 'By quarter, pay runs in this app only (Form 941 and ' +
                  (A.taxState().wi ? 'UCT-101' : 'the state report') +
                  ' also count earlier pay): ') +
                Object.keys(q)
                  .sort()
                  .map(k => k + ' wages ' + money(q[k].gross) + ', employer taxes ' + money(q[k].tax))
                  .join(' · '),
            )
          : null,
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => download('payroll-' + y + '.csv', 'text/csv', yearCsv(y, runs, who)),
            },
            'Download the year (.csv)',
          ),
        ),
        beforeForm(y, who, known, out),
      ),
    );
  }
  // fixw34 (a07): the year's file for the accountant and W-2s: per person per run, withholding (blank until
  // typed, never a made-up $0), net, the store's taxes and the day the money left; wages before the app as a line each.
  function yearCsv(y, runs, who) {
    const f = n => (n == null || n === '' ? '' : (+n).toFixed(2)),
      wh = (x, k) => (x.wh ? f(+x.wh[k] || 0) : '');
    return toCsv([
      [
        'Pay date',
        'Paid on',
        'Period start',
        'Period end',
        'Employee',
        'Regular hours',
        'Overtime hours',
        'Rate',
        'Gross pay',
        'Federal income tax withheld',
        'State income tax withheld',
        'Social Security and Medicare withheld',
        'Other withheld',
        'Net pay',
        'Employer Social Security and Medicare',
        'Federal unemployment',
        'State unemployment',
        'Status',
      ],
      ...who
        .filter(m => before(m.id, y))
        .map(m => [
          '',
          '',
          y + '-01-01',
          '',
          payName(m),
          '',
          '',
          '',
          f(before(m.id, y)),
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          'Paid before the app (typed' + (beforeEst(m.id, y) ? ', a guess' : '') + ')',
        ]),
      ...runs.flatMap(r =>
        r.rows.map(x => {
          const c = employerCost([x], r.payday.slice(0, 4), r);
          return [
            r.payday,
            r.status === 'paid' ? paidOn(r) : '',
            r.start,
            r.end,
            x.name,
            hrs(x.reg),
            hrs(x.ot),
            x.rate != null ? (+x.rate).toFixed(2) : '',
            x.gross.toFixed(2),
            wh(x, 'fit'),
            wh(x, 'sit'),
            wh(x, 'fica'),
            wh(x, 'other'),
            whReady(x) ? f(netOf(x)) : '',
            f(c.fica),
            f(c.futa),
            f(c.suta),
            r.status === 'paid' ? 'Paid' : 'Not paid yet',
          ];
        }),
      ),
    ]);
  }
  // a07: "Wages paid this year before the app", per person. Saving (even all 0) marks the year as known.
  // the boxes, one per person; saving (even all 0) marks the year as known
  function beforeBoxes(y, who) {
    const f = h(
      'form',
      { class: 'grid' },
      ...who.map(m =>
        h(
          'label',
          { class: 'f' },
          payName(m),
          h('input', {
            type: 'number',
            name: m.id,
            step: '0.01',
            min: '0',
            value: before(m.id, y) ? String(before(m.id, y)) : '',
            placeholder: '0',
          }),
          // Dec 27 (a07): a guessed figure moves unemployment tax a lot: said by the box, not only in small text
          h('span', { class: 'msg warn small guesstag', hidden: !beforeEst(m.id, y) || null }, guessSay()),
        ),
      ),
      h('button', { class: 'btn sm', type: 'submit' }, 'Save wages before the app'),
    );
    // typing over a guess takes its label away
    f.addEventListener('input', e => {
      const t = e.target.closest('label') && e.target.closest('label').querySelector('.guesstag');
      if (t && e.target.name && r2(+e.target.value || 0) !== (f._guess || {})[e.target.name]) t.hidden = true;
    });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f);
      // Dec 27 (a07): a box still holding the guess stays marked "estimated" until the owner says it is right
      const g = f._guess || {};
      saveBefore(
        y,
        who.map(m => [m.id, +d.get(m.id) || 0]),
        who.filter(m => g[m.id] && r2(+d.get(m.id) || 0) === g[m.id]).map(m => m.id),
      );
    });
    return f;
  }
  const beforeEst = (id, y) => !!((P().people[id] || {}).beforeEst || {})[y];
  // w30 (a07): earlier wages only move the yearly wage limits of the unemployment taxes (federal $7,000, state's own)
  const GUESS_WHAT =
    "If it's off, only the unemployment tax lines change, usually by a few dollars. Pay and take-home don't.";
  const guessSay = how => 'Guess' + (how ? ': ' + how : '') + '. Type real year-to-date wages from your records.';
  function saveBefore(y, list, est) {
    list.forEach(([id, amt]) => {
      const pe = (P().people[id] = P().people[id] || {});
      pe.before = pe.before || {};
      pe.before[y] = r2(amt);
      if (est && est.includes(id)) (pe.beforeEst = pe.beforeEst || {})[y] = true;
      else if (pe.beforeEst) delete pe.beforeEst[y];
    });
    (P().ytdSet = P().ytdSet || {})[site() + ':' + y] = today();
    A.save();
    toast('Saved');
    A.route();
  }
  // Anchor 7 (a07): pay from clock-ins this year before the first pay run here, at today's rate (no overtime): a guess
  // upTo: the first day of the pay run being made (or of the first one here, when earlier)
  // Anchor 8 (a07): clock-ins alone came to $1,531 next to $38,983 of Payroll in Expenses. With Payroll expenses, the
  // guess splits that total by each person's share of clock-in hours x rate this year (the same for each, with no
  // clock-ins). Clock-ins alone only when there are no Payroll expenses. {g: [[id, amt]], upTo, out, even, since}
  function clockGuess(y, who, start) {
    const upTo = P()
        .runs.filter(r => r.site === site() && r.start.slice(0, 4) === String(y))
        .map(r => r.start)
        .concat(start)
        .sort()[0],
      T = window.SSShifts || {},
      mins = T.minutesOf || (p => Math.max(0, Math.round((new Date(p.out) - new Date(p.in)) / 60000))),
      dayOf = T.dayOf || (iso => iso.slice(0, 10)),
      by = {},
      all = {},
      byPay = {},
      allPay = {}; // Dec 28 (a09): dollars at the rate in force on each day
    let since = '';
    (((S().shifts || {}).punches || {})[site()] || []).forEach(p => {
      const d = dayOf(p.in);
      if (!p.out || !d.startsWith(y + '-')) return;
      const m = who.find(x => (T.keyOf ? T.keyOf(x) : x.n) === (T.whoKey ? T.whoKey(site(), p) : p.who));
      if (!m) return;
      all[m.id] = (all[m.id] || 0) + mins(p);
      allPay[m.id] = (allPay[m.id] || 0) + (mins(p) / 60) * rateOn(m, d);
      if (d >= upTo) return;
      by[m.id] = (by[m.id] || 0) + mins(p);
      byPay[m.id] = (byPay[m.id] || 0) + (mins(p) / 60) * rateOn(m, d);
      if (!since || d < since) since = d;
    });
    const out = prePay(y);
    if (out > 0) {
      const pay = Object.keys(by).length ? byPay : allPay,
        w = who.map(m => pay[m.id] || 0),
        tot = w.reduce((a, x) => a + x, 0),
        g = who.map((m, i) => [m.id, r2(tot > 0 ? (out * w[i]) / tot : out / who.length)]),
        big = g.reduce((a, x) => (x[1] > a[1] ? x : a), g[0]);
      big[1] = r2(big[1] + out - g.reduce((a, x) => a + x[1], 0)); // the cents left over, so it adds up to the total
      return { g, upTo, out, even: !(tot > 0) };
    }
    const g = who.map(m => [m.id, r2(byPay[m.id] || 0)]);
    return g.some(([, a]) => a > 0) ? { g, upTo, since } : null;
  }
  // Anchor 7 (a07): Expenses show payroll no pay run here made and the earlier wages are not typed: a step at the top
  // of the pay run, so unemployment tax stops at its wage limit (it was a small "May be high" line)
  // the year's pay no run made is all pay that looks like this run's
  const onlySame = (run, l) => {
    const y = run.payday.slice(0, 4);
    const ex = extraPay(y + '-01-01', y + '-12-31');
    return (
      prePay(y) - l.filter(x => x.date.startsWith(y) && !ex.includes(x)).reduce((a, x) => a + (+x.amt || 0), 0) < 0.005
    );
  };
  const beforeAsk = y => !ytdKnown(y) && prePay(y) > 0.005;
  function beforeStep(y, start) {
    const who = staff().concat(salaryMode() ? owners() : []);
    if (!who.length || !beforeAsk(y)) return null;
    const f = beforeBoxes(y, who),
      guess = clockGuess(y, who, start),
      lk = site() + ':' + y,
      later = !!(P().beforeLater || {})[lk];
    // fixw37 (a07): it came before the pay run, full of jargon. What it changes leads, and "Later" folds it away.
    const el = h(
      later ? 'details' : 'div',
      { class: 'card beforestep' + (later ? ' beforelater' : '') },
      later
        ? h('summary', null, h('b', null, 'Wages paid before the app'), ' (later) ›')
        : h('h2', null, 'Before this pay run'),
      h('p', { class: 'guesslead' }, GUESS_WHAT),
      h(
        'p',
        null,
        'Type what each person was paid earlier this year (from your old payroll or bank), so unemployment tax stops when it should.',
      ),
      h(
        'p',
        { class: 'small muted' },
        'Expenses show ' +
          money(prePay(y)) +
          ' of Payroll in ' +
          y +
          ' that no pay run here made. Gross pay, before taxes.',
      ),
      guess
        ? h(
            'p',
            { class: 'small' },
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => {
                  f._guess = {};
                  const how = guess.out
                    ? guess.even
                      ? 'the same for each'
                      : 'split by hours'
                    : 'clock-ins × pay rate';
                  guess.g.forEach(([id, a]) => {
                    const i = f.querySelector('input[name="' + id + '"]');
                    if (i) i.value = a ? a.toFixed(2) : '0';
                    f._guess[id] = r2(a);
                    const t = i && i.closest('label').querySelector('.guesstag');
                    if (t) {
                      t.textContent = guessSay(how);
                      t.hidden = false;
                    }
                  });
                },
              },
              'Fill in a guess',
            ),
            guess.out
              ? ' A split of the ' +
                  money(guess.out).replace(/\.00$/, '') +
                  ' in Expenses ' +
                  (guess.even ? 'the same for each person' : 'by hours') +
                  ': about right?'
              : ' Clock-ins before ' +
                  A.fmtDate(guess.upTo) +
                  ' × pay rate. This covers only the clock-ins in the app since ' +
                  A.fmtDate(guess.since) +
                  '.',
          )
        : null,
      f,
      h(
        'button',
        {
          class: 'linkbtn small',
          type: 'button',
          onclick: () =>
            saveBefore(
              y,
              who.map(m => [m.id, 0]),
            ),
        },
        'None of them were paid before',
      ),
      later
        ? null
        : [
            ' · ',
            h(
              'button',
              {
                class: 'linkbtn small beforeskip',
                type: 'button',
                onclick: () => {
                  (P().beforeLater = P().beforeLater || {})[lk] = today();
                  A.save();
                  A.route();
                  toast('OK, later. It waits folded on this page.');
                },
              },
              'Later',
            ),
          ],
    );
    return el;
  }
  function beforeForm(y, who, known, out) {
    if (!who.length) return null;
    const f = beforeBoxes(y, who);
    return h(
      'details',
      { class: 'item beforeapp', open: !known || who.some(m => beforeEst(m.id, y)) || null },
      h('summary', null, h('b', null, 'Wages paid in ' + y + ' before the app')),
      out > 0 && !who.some(m => before(m.id, y))
        ? h(
            'p',
            { class: 'small' },
            'Expenses show ' +
              money(out) +
              ' of Payroll in ' +
              y +
              ' that no pay run here made. Type what each person got before the app, so the totals and tax limits are right.',
          )
        : null,
      h('p', { class: 'small muted' }, 'Gross pay from your old payroll reports. Type 0 for anyone not paid before.'),
      estLine(y, who),
      f,
    );
  }
  // Dec 27 (a07): guessed earlier wages say so until one tap confirms them
  function estLine(y, who) {
    const est = who.filter(m => beforeEst(m.id, y));
    if (!est.length) return null;
    return h(
      'p',
      { class: 'msg warn small beforeest' },
      'Estimated, check against your old payroll: ' + est.map(m => payName(m)).join(', ') + '. ' + GUESS_WHAT + ' ',
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            est.forEach(m => delete P().people[m.id].beforeEst[y]);
            A.save();
            toast('Saved');
            A.route();
          },
        },
        'These are right',
      ),
    );
  }

  // one-time accounts and per-hire paperwork; what the law requires
  const ONCE = [
    [
      'ein',
      'Federal employer ID number (EIN)',
      'From the IRS (free, online at irs.gov). You need it before the first payday.',
    ],
    [
      'wt',
      'Wisconsin withholding account',
      'Register with the Department of Revenue (My Tax Account, form BTR-101). The DOR tells you how often to deposit (WT-6).',
    ],
    [
      'ui',
      'Wisconsin unemployment account',
      'Register with the Department of Workforce Development. Your rate notice gives the unemployment rate; type it below.',
    ],
    [
      'wc',
      "Workers' compensation insurance",
      'Required in Wisconsin once you have 3 or more employees, or pay $500 or more in wages to anyone in a calendar quarter.',
    ],
    [
      'svc',
      'Payroll service set up and bank verified',
      'Gusto or QuickBooks Payroll: add the EIN and both Wisconsin account numbers so they can deposit and file for you.',
    ],
    [
      'post',
      'Workplace posters up',
      'Federal minimum wage, OSHA, EEO, FMLA (50+ staff) and the Wisconsin posters (minimum wage, unemployment, fair employment). Free from DOL and DWD; your payroll service may supply them.',
    ],
  ];
  const HIRE = [
    [
      'w4',
      'Form W-4 (federal withholding)',
      'Before the first payday. Without one, withhold as single with no adjustments.',
    ],
    [
      'wt4',
      'Form WT-4 (Wisconsin withholding)',
      'Before the first payday. Without one, withhold as single with no exemptions.',
    ],
    [
      'i9',
      'Form I-9',
      'Section 1 on the first day; you check documents within 3 business days. Keep 3 years after hire or 1 year after they leave, whichever is later. (Also on the HR file screen.)',
    ],
    [
      'nh',
      'Wisconsin new-hire report',
      'Within 20 days of the start date (Iowa and some other states want it sooner: check yours). Gusto and QuickBooks Payroll file it for you; confirm it is on.',
    ],
    [
      'dd',
      'Direct deposit details',
      'Bank details go straight into the payroll service (the person can enter them there), never into this app.',
    ],
  ];
  // w18 (a03): the same lists in plain words for a store outside Wisconsin (the store's state: A.taxState, facts.js)
  const OTHER = {
    wt: [
      'State withholding account',
      'If your state has income tax: register with its tax department. It tells you how often to deposit.',
    ],
    ui: [
      'State unemployment account',
      "Register with your state's labor or workforce department. Your rate notice gives the unemployment rate; type it below.",
    ],
    wc: [
      "Workers' compensation insurance",
      'Your state sets when it is required. Many states need it from the first employee.',
    ],
    svc: [
      'Payroll service set up and bank verified',
      'Gusto or QuickBooks Payroll: add the EIN and your state account numbers so they can deposit and file for you.',
    ],
    post: [
      'Workplace posters up',
      "Federal minimum wage, OSHA, EEO, FMLA (50+ staff) and your state's posters. Free from the US Department of Labor and your state's labor department; your payroll service may supply them.",
    ],
    wt4: ["Your state's withholding form", 'If your state has income tax. Before the first payday.'],
    nh: [
      'New-hire report to your state',
      'Most states want it within 20 days of the start date: check yours. Gusto and QuickBooks Payroll file it for you; confirm it is on.',
    ],
  };
  const forState = list => (A.taxState().wi ? list : list.map(r => (OTHER[r[0]] ? [r[0], ...OTHER[r[0]]] : r)));
  function setupView(v) {
    v.append(
      head(
        'Owner · ' + A.site().name,
        'Payroll setup and the law',
        'Accounts to open once, paperwork for each new hire, and what is due when.',
      ),
      tabs('payrollsetup'),
    );
    if (ownerOnly(v)) return;
    ready().then(() => {
      const p = P(),
        st = p.settings;
      setupFirst(v);
      const ck = (k, t, why) =>
        h(
          'label',
          { class: 'checkrow' },
          h('input', {
            type: 'checkbox',
            checked: !!p.check[k],
            onchange: e => {
              p.check[k] = e.target.checked ? today() : null;
              A.save();
            },
          }),
          h('span', null, h('b', null, t), h('br'), h('span', { class: 'small muted' }, why)),
        );
      v.append(card('Once, before the first payday', ...forState(ONCE).map(([k, t, w]) => ck(k, t, w))));
      const uf = h(
        'form',
        { class: 'row' },
        h(
          'label',
          { class: 'f' },
          (A.taxState().wi ? 'Wisconsin' : 'State') + ' unemployment rate (%)',
          h('input', {
            type: 'number',
            name: 'sui',
            step: '0.01',
            min: '0',
            max: '15',
            value: suiNow().pct == null ? '' : String(suiNow().pct),
          }),
        ),
        A.taxState().wi
          ? null
          : h(
              'label',
              { class: 'f' },
              'Yearly wage limit per person ($)',
              h('input', {
                type: 'number',
                name: 'suiBase',
                step: '1',
                min: '0',
                value: st.suiBase ? String(st.suiBase) : '',
                placeholder: 'on the same notice',
              }),
            ),
        h('button', { class: 'btn ghost sm', type: 'submit' }, 'Save rate'),
      );
      uf.addEventListener('submit', e => {
        e.preventDefault();
        const d = new FormData(uf),
          typed = String(d.get('sui') || '').trim();
        st.sui = +typed || RATES.suiNew;
        if (!A.taxState().wi) {
          st.suiSet = typed !== '';
          if (typed !== '') st.sui = +typed;
          st.suiBase = +d.get('suiBase') || null;
        }
        A.save();
        toast('Saved');
      });
      v.append(
        card(
          'Unemployment rate',
          h(
            'p',
            { class: 'small muted' },
            A.taxState().wi
              ? 'New Wisconsin employers pay ' +
                  RATES.suiNew +
                  '% for their first years (it depends on payroll size and industry). It can change each January; use the number on your DWD rate notice.'
              : "Use the numbers on your state's rate notice. Until you type them, state unemployment is left out of what a pay run costs.",
          ),
          uf,
        ),
      );
      v.append(
        card(
          'Each new hire',
          h(
            'p',
            { class: 'small muted' },
            'Tick these per person. The forms themselves go to the payroll service or a locked folder, not this app (they hold Social Security numbers).',
          ),
          ...staff().map(m => {
            const e = (p.people[m.id] = p.people[m.id] || {}),
              done = e.hire || (e.hire = {});
            const nameIn = h('input', {
              type: 'text',
              value: e.name || '',
              'aria-label': 'Name in the payroll service for ' + m.n,
              placeholder: m.n.replace(/ \(sample\)$/, ''),
              onchange: ev => {
                e.name = ev.target.value.trim();
                A.save();
              },
            });
            return h(
              'details',
              { class: 'item' },
              h(
                'summary',
                null,
                h('b', null, m.n),
                ' ',
                h(
                  'span',
                  { class: 'small muted' },
                  HIRE.filter(([k]) => done[k]).length + ' of ' + HIRE.length + ' done',
                ),
              ),
              h('label', { class: 'f' }, 'Name in the payroll service (if different)', nameIn),
              ...forState(HIRE).map(([k, t, w]) =>
                h(
                  'label',
                  { class: 'checkrow' },
                  h('input', {
                    type: 'checkbox',
                    checked: !!done[k],
                    onchange: ev => {
                      done[k] = ev.target.checked ? today() : null;
                      A.save();
                    },
                  }),
                  h('span', null, h('b', null, t), h('br'), h('span', { class: 'small muted' }, w)),
                ),
              ),
            );
          }),
        ),
      );
      v.append(
        card(
          'What is due when',
          h(
            'p',
            { class: 'small muted' },
            'With Gusto or QuickBooks Payroll, the service files and pays all of these. You only check they did. Doing it yourself, these are yours.',
          ),
          // a07: each saved pay run shows its own federal deposit date from this
          h(
            'label',
            { class: 'f' },
            'Federal deposit schedule (the IRS tells you; new employers are usually monthly)',
            h(
              'select',
              {
                name: 'dep',
                onchange: e => {
                  st.dep = e.target.value;
                  A.save();
                  toast('Saved');
                },
              },
              [
                ['', 'Not sure'],
                ['monthly', 'Monthly'],
                ['semiweekly', 'Semiweekly'],
              ].map(([k, t]) => h('option', { value: k, selected: (st.dep || '') === k }, t)),
            ),
          ),
          // Dec 27 (a07): the Wisconsin withholding (WT-6) dates on each run and on Today follow this
          A.taxState().wi
            ? h(
                'label',
                { class: 'f' },
                'Wisconsin withholding schedule (on your DOR letter)',
                h(
                  'select',
                  {
                    name: 'wt6',
                    onchange: e => {
                      st.wt6 = e.target.value;
                      A.save();
                      toast('Saved');
                    },
                  },
                  [
                    ['monthly', 'Monthly (or not sure)'],
                    ['semimonthly', 'Twice a month'],
                    ['quarterly', 'Quarterly'],
                    ['yearly', 'Once a year'],
                  ].map(([k, t]) => h('option', { value: k, selected: (st.wt6 || 'monthly') === k }, t)),
                ),
              )
            : null,
          h(
            'ul',
            null,
            h(
              'li',
              null,
              h('b', null, 'Every payday: '),
              A.taxState().wi
                ? 'pay on time (Wisconsin: at least once a month; some states, like California, want it at least twice a month, so check yours); pay stubs (the service makes them); tax deposits (federal on the IRS monthly or semiweekly schedule, Wisconsin on the schedule the DOR gave you).'
                : "pay on time (your state sets how often; some want twice a month); pay stubs (the service makes them); tax deposits (federal on the IRS monthly or semiweekly schedule, your state's on the schedule it gave you).",
            ),
            h(
              'li',
              null,
              h('b', null, 'Each quarter (by Apr 30, Jul 31, Oct 31, Jan 31): '),
              A.taxState().wi
                ? 'IRS Form 941; Wisconsin unemployment report UCT-101.'
                : "IRS Form 941; your state's unemployment report.",
            ),
            h(
              'li',
              null,
              h('b', null, 'By January 31: '),
              '(when a federal date lands on a weekend or holiday it moves to the next business day: February 1 in 2027) W-2s to each person and to the government; ' +
                (A.taxState().wi
                  ? 'Wisconsin WT-7 reconciliation'
                  : "your state's year-end withholding form, if it has one") +
                '; IRS Form 940 (federal unemployment).',
            ),
            h(
              'li',
              null,
              h('b', null, 'When someone leaves: '),
              (A.taxState().wi ? 'in Wisconsin, final pay by the next regular payday. ' : '') +
                "Some states want final pay sooner, even the same day (California, when you let someone go). Check your state's rule before their last day.",
            ),
            h(
              'li',
              null,
              h('b', null, 'Keep: '),
              'time and pay records at least 4 years (IRS); ' +
                (A.taxState().wi ? 'Wisconsin requires 3.' : "check your state's rule."),
            ),
          ),
        ),
      );
      v.append(
        card(
          'Yearly figures in this screen',
          h(
            'p',
            { class: 'small muted' },
            'Social Security ' +
              pct(RATES.ss) +
              ' up to ' +
              usd(RATES.ssBase) +
              ', Medicare ' +
              pct(RATES.med) +
              ', FUTA ' +
              pct(RATES.futa) +
              ' of the first ' +
              usd(RATES.futaBase) +
              (A.taxState().wi ? ', Wisconsin unemployment wage base ' + usd(RATES.suiBase) : '') +
              ', federal minimum wage ' +
              money(RATES.minWage) +
              '. ' +
              (A.taxState().wi || !A.minWageSay ? '' : A.minWageSay() + ' ') +
              'Checked January 1, 2027. They change each January. Income tax withholding is not figured here: the payroll service uses the IRS and ' +
              (A.taxState().wi ? 'Wisconsin' : 'state') +
              ' tables. Sources: ',
            h(
              'a',
              { href: 'https://www.ssa.gov/oact/cola/cbb.html', target: '_blank', rel: 'noopener' },
              'Social Security wage cap',
            ),
            ', ',
            h(
              'a',
              { href: 'https://www.irs.gov/publications/p15', target: '_blank', rel: 'noopener' },
              'IRS Publication 15',
            ),
            A.taxState().wi || !A.laborLink ? null : [', ', A.laborLink()],
            '.',
          ),
        ),
      );
    });
  }

  // ---------- owner pay: draws and quarterly estimated tax ----------
  // A sole proprietor or single-member LLC owner can't be on payroll: they take draws (not a write-off) and pay
  // income tax plus self-employment tax (15.3% of 92.35% of profit; Social Security part stops at the wage base)
  // through quarterly estimates: federal 1040-ES and Wisconsin 1-ES. An S-corp owner instead needs a reasonable
  // W-2 salary through payroll (the Pay run tab).
  const DRAW = 'Owner draw or personal';
  const dueDates = y => [
    ['Q1', y + '-04-15', 'Jan to Mar'],
    ['Q2', y + '-06-15', 'Apr and May'],
    ['Q3', y + '-09-15', 'Jun to Aug'],
    ['Q4', y + 1 + '-01-15', 'Sep to Dec'],
  ];
  // Federal holidays that can touch these dates: a due date on one moves to the next business day, like a weekend.
  // The bank holidays live in payperiod.js (paydays move off them too); IRS dates also skip DC's Emancipation Day.
  // Dec 27 (a07): IRS legal holidays on a Saturday are kept the Friday before (Sunday ones the Monday after, as banks).
  const fedHoliday = iso =>
    A.payPeriods.bankHoliday(iso) ||
    (new Date(iso + 'T12:00:00').getDay() === 5 && A.payPeriods.fixedHoliday(addDays(iso, 1))) ||
    (+iso.slice(5, 7) === 4 && emancipation(+iso.slice(0, 4)) === +iso.slice(8, 10));
  // Emancipation Day (Washington, DC, April 16; Friday if Saturday, Monday if Sunday) also moves the April date.
  const emancipation = y => {
    const w = new Date(y, 3, 16).getDay();
    return w === 6 ? 15 : w === 0 ? 17 : 16;
  };
  const nextBizDay = iso => {
    let d = iso;
    for (;;) {
      const w = new Date(d + 'T12:00:00').getDay();
      if (w !== 0 && w !== 6 && !fedHoliday(d)) return d;
      d = addDays(d, 1);
    }
  };
  function ownerView(v) {
    v.append(
      head(
        'Owner · ' + A.site().name,
        'Owner pay',
        'What you take out of the store, and the quarterly tax that goes with it.',
      ),
      tabs('ownerpay'),
    );
    if (ownerOnly(v)) return;
    const y = S().payYear || new Date().getFullYear(),
      ys = String(y),
      p = P();
    v.append(
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => {
              S().payYear = y - 1;
              A.save();
              A.route();
            },
          },
          '‹ ' + (y - 1),
        ),
        h('b', null, ys),
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => {
              S().payYear = y + 1;
              A.save();
              A.route();
            },
          },
          y + 1 + ' ›',
        ),
      ),
    );
    // fixp4 (p09): "How much can I take home this month?" on top, for this year (daysales.js safeLine)
    if (ys === String(new Date().getFullYear()) && A.daySales && A.daySales.safeLine)
      v.append(card('What you can take out', A.daySales.safeLine()));
    const st = p.settings,
      sal = salaryMode();
    const pick = (val, t, why) =>
      h(
        'label',
        { class: 'checkrow' },
        h('input', {
          type: 'radio',
          name: 'om',
          value: val,
          checked: st.ownerMode === val,
          onchange: () => {
            st.ownerMode = val;
            A.save();
            A.route();
          },
        }),
        h('span', null, h('b', null, t), h('br'), h('span', { class: 'small muted' }, why)),
      );
    const sf = h(
      'form',
      { class: 'row' },
      h(
        'label',
        { class: 'f' },
        'Your salary each pay period, before tax ($)',
        h('input', { type: 'number', name: 's', step: '0.01', min: '0', value: String(st.ownerSalary || '') }),
      ),
      h('button', { class: 'btn sm', type: 'submit' }, 'Save salary'),
    );
    sf.addEventListener('submit', e => {
      e.preventDefault();
      st.ownerSalary = r2(+new FormData(sf).get('s') || 0);
      A.save();
      toast('Saved');
      A.route();
    });
    v.append(
      card(
        'How you get paid',
        pick(
          'draws',
          "Owner's draws (no salary)",
          'Sole owner, single-member LLC or partnership. You are not on payroll. A draw is not a write-off and has no tax taken out; you pay income and self-employment tax on the whole profit through quarterly estimates.',
        ),
        pick(
          'salary',
          'Salary through payroll',
          'S-corp (or corporation) owner. You are on payroll like your staff, with taxes withheld. Your salary is a wage expense, so it lowers the profit; what you take beyond it is a distribution, not an expense.',
        ),
        sal
          ? h(
              'div',
              null,
              sf,
              h(
                'p',
                { class: 'small muted' },
                'The IRS expects a reasonable salary for the work you do before any distributions. Each pay run adds you with this amount. ' +
                  (PS().anchor ? '' : 'Set up pay periods on the Pay run tab first.'),
              ),
            )
          : null,
        h(
          'details',
          null,
          h('summary', null, 'Not sure which you are? Ask your accountant'),
          h(
            'ul',
            { class: 'small' },
            h(
              'li',
              null,
              'Is the store a sole proprietorship, a single-member LLC, or an LLC taxed as an S-corp (Form 2553 filed)? Your last return shows it: Schedule C means sole owner; Form 1120-S means S-corp.',
            ),
            h('li', null, 'What should my four estimated payments be this year, ' + A.taxState().fedAnd + '?'),
            h(
              'li',
              null,
              'Does anyone I pay count as an employee (W-2) rather than a contractor (1099)? Employees need payroll; the Pay run tab handles them.',
            ),
            h(
              'li',
              null,
              'Would an S-corp election save me money at my profit level, after the cost of running payroll?',
            ),
          ),
        ),
      ),
    );
    // draws
    const draws = (S().exp || [])
      .filter(x => x.cat === DRAW && x.site === site() && String(x.date || '').startsWith(ys))
      .sort((a, b) => b.date.localeCompare(a.date));
    const drawn = r2(draws.reduce((a, x) => a + (+x.amt || 0), 0));
    const df = h(
      'form',
      { class: 'row' },
      // fixp12 (p28 #6): viewing a past year, the date starts on that year's Dec 31, not today
      h(
        'label',
        { class: 'f' },
        'Date',
        h('input', {
          type: 'date',
          name: 'd',
          value: ys < today().slice(0, 4) ? ys + '-12-31' : today(),
          required: true,
        }),
      ),
      h(
        'label',
        { class: 'f' },
        'Amount ($)',
        h('input', { type: 'number', name: 'a', step: '0.01', min: '0.01', required: true }),
      ),
      h(
        'label',
        { class: 'f' },
        'Note',
        h('input', { type: 'text', name: 'n', placeholder: 'Transfer to personal checking' }),
      ),
      h('button', { class: 'btn sm', type: 'submit' }, sal ? 'Add distribution' : 'Add draw'),
    );
    // fixp4 (p09): "Record this draw" (the safe-to-take line) fills the amount; the owner checks it and taps Add draw
    if (A.drawWant > 0) {
      df.elements.a.value = String(A.drawWant);
      A.drawWant = 0;
      setTimeout(() => df.isConnected && (df.scrollIntoView({ block: 'center' }), df.elements.a.focus()), 50);
    }
    df.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(df);
      (S().exp = S().exp || []).push({
        id: uid(),
        site: site(),
        date: String(d.get('d')),
        cat: DRAW,
        amt: r2(+d.get('a')),
        payee: 'Owner',
        note: String(d.get('n') || 'Owner draw'),
        status: 'ok',
      });
      A.save();
      toast('Draw added');
      A.route();
    });
    v.append(
      card(
        (sal ? 'Distributions in ' : 'Draws in ') + ys,
        h(
          'p',
          null,
          h('b', null, money(drawn)),
          ' taken out in ' + draws.length + (sal ? ' distribution' : ' draw') + (draws.length === 1 ? '' : 's') + '.',
        ),
        draws.length
          ? h(
              'ul',
              { class: 'small' },
              draws
                .slice(0, 12)
                .map(x => h('li', null, A.fmtDate(x.date) + ': ' + money(+x.amt) + (x.note ? ' · ' + x.note : ''))),
            )
          : null,
        df,
        h(
          'p',
          { class: 'small muted' },
          'Draws are saved in Expenses under "' + DRAW + '", which the Tax year screen leaves out of write-offs.',
        ),
      ),
    );
    // estimated tax
    const est = p.est.filter(x => x.y === y),
      paid = k => r2(est.filter(x => x.to === k).reduce((a, x) => a + x.amt, 0));
    const box = card(
      'Quarterly estimated tax',
      h('p', { class: 'small muted' }, 'Working it out from the Tax year screen…'),
    );
    v.append(box);
    const fill = c => {
      box.lastChild.remove();
      const ts = A.taxState(),
        // No sales typed or synced yet: the set-aside would read $0, which looks like "you owe nothing" (zv256)
        noSales = !c || !(c.salesTotal > 0),
        // wave 7 (zv308 F1): stock bought under a tenth of sales, so the profit is far too high to bill on
        unsure = !noSales && A.books.cogsLow && A.books.cogsLow(c);
      const profit = c ? Math.max(0, c.profit) : 0,
        rate = c ? c.rate : A.books && A.books.defaultRate ? A.books.defaultRate() : 0.29,
        setAside = r2(profit * rate);
      const se = sal ? 0 : r2(Math.min(profit * 0.9235, ssBaseFor(+ys)) * 0.124 + profit * 0.9235 * 0.029);
      const salYtd = r2(
        p.runs
          .filter(r => r.status === 'paid' && r.site === site() && r.payday.slice(0, 4) === ys)
          .reduce((a, r) => a + r.rows.filter(x => x.salaried).reduce((b, x) => b + x.gross, 0), 0),
      );
      // still to cover: the same "paid" as the tax headline (recorded here or typed on Year-end plan, plus withheld)
      const tot = r2(paid('fed') + paid('wi') + paid('both')),
        owe = r2(Math.max(0, setAside - (c && A.books.taxPaid ? A.books.taxPaid(c) : tot)));
      // w16 (a02): a short payment names who is still owed (an IRS payment leaves the state part short)
      const shortSay = (share, got, amt) => {
        const wi = r2(got.filter(x => x.to === 'wi').reduce((a, x) => a + x.amt, 0)),
          who = A.books.shortWho ? A.books.shortWho([{ suggest: share, paid: amt, paidSt: wi }]) : [];
        return who.length ? who.join(', ') : 'about ' + money(r2(share - amt));
      };
      // w16 (a02): this year's own lines go under this year's heading, before last year's block (taxHeadFor's more)
      const mine = [
        unsure
          ? h(
              'p',
              { class: 'nosales' },
              h('b', null, (A.books.supSay ? A.books.supSay() : A.books.SUPPLIERS) + '. '),
              'Your stock bought is under a tenth of your sales, so profit shows far too high. ',
              h('a', { href: '#/books', onclick: A.books.toStock }, 'Add stock bought by month on Tax year'),
            )
          : noSales
            ? h(
                'p',
                { class: 'nosales' },
                h('b', null, 'Add your sales first. '),
                "The set-aside is worked out from this year's profit, and no sales are in yet, so it can't say what to put away. ",
                h(
                  'a',
                  { href: '#/books', onclick: e => A.books.toMonths && A.books.toMonths(e) },
                  'Type your sales by month on Tax year',
                ),
              )
            : sal
              ? h(
                  'p',
                  null,
                  'Your salary paid so far: ' +
                    money(salYtd) +
                    ' (tax already withheld through payroll). Profit after salary ' +
                    money(profit) +
                    ' passes to your personal return with no self-employment tax: set aside about ' +
                    money(setAside) +
                    ' at ' +
                    Math.round(rate * 100) +
                    '% (Tax year rate).',
                )
              : h(
                  'p',
                  null,
                  'Profit so far ' +
                    money(profit) +
                    ' · set aside about ' +
                    money(setAside) +
                    ' at ' +
                    Math.round(rate * 100) +
                    '% (from Tax year) · of that, self-employment tax about ' +
                    money(se) +
                    '.',
                ),
        h(
          'p',
          null,
          h('b', null, 'Paid so far: ' + money(tot)),
          ' (federal ' +
            money(paid('fed')) +
            ', ' +
            (ts.noIncome && !paid('wi')
              ? 'no state income tax in ' + ts.label
              : (ts.wi ? 'Wisconsin ' : 'state ') + money(paid('wi'))) +
            (paid('both') ? ', not split ' + money(paid('both')) : '') +
            (noSales || unsure ? ')' : ') · '),
          noSales || unsure ? null : h('b', null, 'still to cover about ' + money(owe)),
        ),
        h(
          'ul',
          null,
          dueDates(y).map(([q, d, span], qi) => {
            // wave 8 (zv315): nothing is due for months before the store opened; unknown opening: no "was due"
            const opened = A.books && A.books.openedFor ? A.books.openedFor(y) : '0000',
              before = !!opened && A.books.taxDates(y)[qi].end <= opened;
            // wave 10 (zv333 #3): the year is spread over the payments due after opening, so the lines add up to it
            const nOpen = Math.max(1, A.books.taxDates(y).filter(x => !(opened && x.end <= opened)).length);
            const due = nextBizDay(d),
              got = est.filter(x => x.q === q),
              gotAmt = r2(got.reduce((a, x) => a + x.amt, 0)),
              share = before ? 0 : r2(setAside / nOpen),
              hide = noSales || unsure;
            return h(
              'li',
              null,
              h('b', null, q + ' due ' + A.fmtDate(due)),
              ' (profit earned ' +
                span +
                ')' +
                (got.length
                  ? // zv308 F8: a short payment says so
                    ': paid ' +
                    money(gotAmt) +
                    (!hide && due < today() && gotAmt < share - 1
                      ? ' of about ' + money(share) + ', short ' + shortSay(share, got, gotAmt)
                      : '')
                  : before
                    ? ': none due, the store was not open yet'
                    : due < today()
                      ? ': no payment recorded yet' +
                        (hide
                          ? ''
                          : opened
                            ? ', about ' + money(share) + ' was due'
                            : '. Due only if the store was open then')
                      : hide
                        ? ''
                        : ': about ' + money(share)),
            );
          }),
        ),
        h(
          'p',
          { class: 'small muted' },
          ts.wi
            ? "Pay federal at irs.gov/payments (Direct Pay or your IRS Online Account, Form 1040-ES) and Wisconsin at revenue.wi.gov (My Tax Account, Form 1-ES). Federal estimates are needed when you expect to owe $1,000 or more for the year; Wisconsin when $500 or more. To avoid an underpayment penalty, pay at least 90% of this year's tax or 100% of last year's (110% if your income was over $150,000), in four equal parts. EFTPS no longer takes payments from individuals. Your accountant can give you the four amounts."
            : "Pay federal at irs.gov/payments (Direct Pay or your IRS Online Account, Form 1040-ES). Federal estimates are needed when you expect to owe $1,000 or more for the year. To avoid an underpayment penalty, pay at least 90% of this year's tax or 100% of last year's (110% if your income was over $150,000), in four equal parts. EFTPS no longer takes payments from individuals. Your accountant can give you the four amounts. " +
                (ts.noIncome ? 'Federal only: ' + ts.label + ' has no state income tax.' : ts.check),
        ),
      ];
      const nextQ = (dueDates(y).find(([, d]) => nextBizDay(d) >= today()) || dueDates(y)[3])[0];
      // w18 (a02): "Paid on" starts on the picked payment's due day while that is past (a 2025 payment isn't paid today)
      const dueOf = q => nextBizDay((dueDates(y).find(x => x[0] === q) || [])[1] || today()),
        paidDef = q => (dueOf(q) < today() ? dueOf(q) : today()),
        paidOn = h('input', { type: 'date', name: 'd', value: paidDef(nextQ), required: true });
      paidOn.addEventListener('input', () => (paidOn.dataset.typed = '1'));
      const ef = h(
        'form',
        { class: 'row' },
        h('label', { class: 'f' }, 'Paid on', paidOn),
        h(
          'label',
          { class: 'f' },
          'To',
          h(
            'select',
            { name: 'to' },
            h('option', { value: 'fed' }, 'IRS (1040-ES)'),
            // wave 10 (zv334 #2): a state with no income tax gets no state line
            ts.noIncome ? null : h('option', { value: 'wi' }, ts.wi ? 'Wisconsin (1-ES)' : 'Your state'),
          ),
        ),
        h(
          'label',
          { class: 'f' },
          'For',
          h(
            'select',
            {
              name: 'q',
              onchange: e => {
                if (!paidOn.dataset.typed) paidOn.value = paidDef(e.target.value);
              },
            },
            // zv297 #5: starts on the next payment due, not Q1
            dueDates(y).map(([q, d]) =>
              h(
                'option',
                { value: q, selected: q === nextQ ? '' : null },
                q + ' (due ' + A.fmtDate(nextBizDay(d)) + ')',
              ),
            ),
          ),
        ),
        h(
          'label',
          { class: 'f' },
          'Amount ($)',
          h('input', { type: 'number', name: 'a', step: '0.01', min: '0.01', required: true }),
        ),
        h('button', { class: 'btn sm', type: 'submit' }, 'Record payment'),
      );
      ef.addEventListener('submit', e => {
        e.preventDefault();
        const d = new FormData(ef);
        const r = {
          id: uid(),
          y,
          q: String(d.get('q')),
          to: String(d.get('to')),
          date: String(d.get('d')),
          amt: r2(+d.get('a')),
          at: new Date().toISOString(), // when it was typed, for Recent changes (anchor 3, a05)
        };
        p.est.push(r);
        A.save();
        toast(A.books && A.books.estSaid ? A.books.estSaid(r) : 'Recorded');
        A.route();
      });
      mine.push(ef);
      if (est.length)
        mine.push(
          h(
            'ul',
            { class: 'small' },
            est
              .slice()
              .sort((a, b) => b.date.localeCompare(a.date))
              .map(x =>
                h(
                  'li',
                  null,
                  (x.date ? A.fmtDate(x.date) : 'Before the app') +
                    ' · ' +
                    (A.books && A.books.payTo
                      ? A.books.payTo(x)
                      : x.to === 'fed'
                        ? 'IRS'
                        : ts.wi
                          ? 'Wisconsin'
                          : 'State') +
                    ' ' +
                    x.q +
                    ' · ' +
                    money(x.amt) +
                    ' ',
                  h(
                    'button',
                    {
                      class: 'btn quiet sm',
                      type: 'button',
                      onclick: () => {
                        if (!confirm('Remove this payment record?')) return;
                        p.est = p.est.filter(z => z !== x);
                        A.save();
                        A.route();
                      },
                    },
                    'Remove',
                  ),
                ),
              ),
          ),
        );
      box.append(...(A.books && A.books.taxHeadFor ? [A.books.taxHeadFor(c, 'ownerpay', mine)] : mine));
    };
    (A.books && A.books.compute ? A.books.compute(y, 'all') : Promise.reject()).then(fill).catch(() => fill(null));
  }

  A.register({
    id: 'payroll',
    name: 'Payroll and owner pay',
    what: "Owner only. Owner's draws and quarterly estimated tax (1040-ES and your state's). Pay runs from the time clock with overtime by workweek, a file for Gusto or QuickBooks Payroll (they withhold and file the taxes), employer cost, paid runs in the books, and the new-hire paperwork and deadlines.",
    tiers: ['owner'],
    views: {
      payroll: { t: 'Payroll', ic: '💸', render: runView, min: 'owner' },
      ownerpay: { t: 'Owner pay', ic: '🧑‍💼', render: ownerView, min: 'owner' },
      payrollpaid: { t: 'Paid pay runs', ic: '🗂️', render: historyView, min: 'owner', hidden: true },
      payrollsetup: { t: 'Payroll setup', ic: '🧾', render: setupView, min: 'owner', hidden: true },
    },
  });

  // Home: the next payday and whether the last finished period still needs a pay run
  A.ownerHooks.push(v => {
    if (!isOwner()) return;
    ready().then(() => {
      const y = +today().slice(0, 4),
        // ns4: Tax year's rule (books.js nextTaxDate), so a store new this year has no January payment for last year
        nx = A.books && A.books.nextTaxDate ? A.books.nextTaxDate(today()) : null,
        next = nx
          ? ['Q' + nx.q, nx.date]
          : [...dueDates(y - 1), ...dueDates(y)].map(([q, d]) => [q, nextBizDay(d)]).find(([, d]) => d >= today());
      if (next)
        v.append(
          card(
            'Owner pay',
            h(
              'p',
              null,
              'Next estimated tax payment (' + next[0] + '): ' + A.fmtDate(next[1]) + ', ' + A.taxState().fedAnd + '. ',
              h('a', { href: '#/ownerpay' }, 'Open'),
            ),
          ),
        );
      if (!PS().anchor) return; // payroll for staff only once the owner sets up pay periods
      const last = periodOf(addDays(periodOf(today()).start, -1)),
        run = P().runs.find(r => r.site === site() && r.start === last.start);
      const due = payday(last),
        msg =
          (run && run.status === 'paid') || (!run && outside(last))
            ? 'Last payroll is paid. Next payday ' + A.fmtDate(payday(periodOf(today()))) + '.'
            : !run && beforeSched(last)
              ? payBeforeSay() + ' Next payday ' + A.fmtDate(payday(periodOf(today()))) + '.'
              : run
                ? diy(run.provider)
                  ? 'Pay run saved: pay your team by payday ' + A.fmtDate(due) + '.'
                  : 'Pay run saved: send it to ' + providerName(run.provider) + ' for payday ' + A.fmtDate(due) + '.'
                : 'The pay period ended ' +
                  A.fmtDate(last.end) +
                  (due < today() ? '. Payday was ' : '. Payday is ') +
                  A.fmtDate(due) +
                  ': save the pay run.';
      v.append(card('Payroll', h('p', null, msg + ' ', h('a', { href: '#/payroll' }, 'Open'))));
    });
  });
  // a07: a payday that passed with no pay run saved (or, before the schedule was set, no pay) tops Today's Needs you.
  function overdue() {
    if (!isOwner() || !A.payPeriods || !PS().anchor || !S().shifts) return [];
    const out = [];
    for (let i = 0, per = periodOf(addDays(periodOf(today()).start, -1)); i < 3; i++) {
      const pd = payday(per);
      if (P().runs.some(r => r.site === site() && r.start <= per.end && per.start <= r.end) || outside(per)) break;
      // Dec 27 (a07): a period that starts before the schedule's first day never existed (paid on the old schedule)
      if (per.start < PS().anchor) break;
      // fixw37 (a06): a payday from before the schedule was saved is never an alarm (it said "Pay your team" for pay
      // already made through a payroll service). Payroll says "Pay before Dec 28 is in Expenses ($X)" instead.
      if (beforeSched(per)) break;
      if (pd < today() && figure(per).rows.length)
        out.push({
          t:
            'Payday ' +
            A.fmtDate(pd) +
            ' has passed: no pay run saved for ' +
            A.fmtDate(per.start) +
            ' to ' +
            A.fmtDate(per.end) +
            '. Pay your team, or mark it paid outside the app.',
          href: '#/payroll/per.' + per.start,
          area: 'people',
          first: true,
        });
      per = periodOf(addDays(per.start, -1));
    }
    return out;
  }
  // Dec 27 (a07): a payday within 7 days with no pay run saved: "Payday Jan 3: save the pay run by Dec 28"
  function payNext() {
    if (!isOwner() || !A.payPeriods || !PS().anchor || !S().shifts) return [];
    const per = periodOf(addDays(periodOf(today()).start, -1)),
      pd = payday(per),
      pv = P().settings.provider;
    if (pd <= today() || pd > addDays(today(), 7)) return []; // payday today: Pay period's own line
    if (P().runs.some(r => r.site === site() && r.start <= per.end && per.start <= r.end) || outside(per)) return [];
    if (!figure(per).rows.length) return [];
    const by = bizBefore(pd, leadOf(pv)),
      day = d => A.fmtDate(d).replace(/, \d{4}$/, '');
    return [
      {
        t: 'Payday ' + day(pd) + ': save the pay run by ' + day(by < today() ? today() : by),
        href: '#/payroll',
        area: 'people',
      },
    ];
  }
  // Dec 27 (a07): a pay run saved, not marked paid: "Pay the team by Jan 5 · have $1,776 in the bank 2 business days
  // before" (wages plus the store's taxes, as What it costs the store says). Payday gone by: pay now.
  function payDue() {
    if (!isOwner() || !S().payroll) return [];
    const run = P()
      .runs.filter(r => r.site === site() && r.status !== 'paid' && r.payday && (r.rows || []).length)
      .sort((a, b) => a.payday.localeCompare(b.payday))[0];
    if (!run) return [];
    const gross = r2(run.rows.reduce((a, x) => a + (+x.gross || 0), 0)),
      tot = Math.round(gross + employerCost(run.rows, run.payday.slice(0, 4), run).total),
      day = A.fmtDate(run.payday).replace(/, \d{4}$/, '');
    return [
      {
        t:
          run.payday < today()
            ? 'Payday ' + day + ' has passed: pay the team, then mark the pay run paid'
            : 'Pay the team by ' +
              day +
              ' · have $' +
              tot.toLocaleString('en-US') +
              ' in the bank 2 business days before',
        href: '#/payroll',
        area: 'people',
        first: run.payday < today(),
      },
    ];
  }
  // Dec 27 (a07): days a schedule change left in no pay period lead Today until paid or "paid another way"
  function bridgeNeed() {
    if (!isOwner() || !A.payPeriods || !A.payPeriods.bridge || !S().shifts) return [];
    const br = A.payPeriods.bridge();
    return br ? [{ t: bridgeSay(br), href: '#/payroll/bridge', area: 'people', first: true }] : [];
  }
  // fixw32 (a06): Wisconsin workers' comp, once the rule applies: 3 or more employees, or one paid $500 or more in a
  // calendar quarter (DWD; the "wc" line on Payroll setup). Ticking that line there takes this away.
  function wcNeed() {
    if (!isOwner() || !A.taxState().wi || !S().shifts || P().check.wc) return [];
    const staff = ((S().shifts.team || {})[site()] || []).filter(p => !p.left && p.tier !== 'owner'),
      q = {};
    P()
      .runs.filter(r => r.site === site() && r.payday)
      .forEach(r =>
        (r.rows || []).forEach(x => {
          const k = x.id + '|' + r.payday.slice(0, 4) + 'Q' + Math.ceil(+r.payday.slice(5, 7) / 3);
          q[k] = (q[k] || 0) + (+x.gross || 0);
        }),
      );
    const why =
      staff.length >= 3
        ? staff.length + ' employees'
        : Object.values(q).some(g => g >= 500)
          ? '$500 in pay in a quarter'
          : '';
    return why
      ? [
          {
            t: "Workers' comp: Wisconsin requires it now (" + why + '). Do you have a policy?',
            href: '#/payrollsetup',
            area: 'people',
            hiddenOk: true,
          },
        ]
      : [];
  }
  // workers' comp is a standing question, not today's work: it goes after the day's lines (payday, drawer) (w32 suite)
  if (window.SSAreas && SSAreas.needs) {
    SSAreas.needs.unshift(bridgeNeed, overdue, payNext, payDue, taxNeeds);
    SSAreas.needs.push(wcNeed);
  }
  const ownerWeekly = () => {
    if (!S().payroll || !salaryMode()) return 0;
    const st = P().settings,
      days = { weekly: 7, biweekly: 14, semimonthly: 365 / 24, monthly: 365 / 12 }[PS().freq] || 14;
    return r2((((+st.ownerSalary || 0) * 7) / days) * owners().length);
  };
  A.payroll = {
    ownerWeekly,
    leadBox,
    leadSay,
    lagFor,
    pvNow,
    pvPicked,
    clockGuess,
    endsFor,
    mode: () => (S().payroll && S().payroll.settings && S().payroll.settings.ownerMode) || 'draws',
    periodOf,
    figure,
    employerCost,
    ytdTax,
    overdue,
    payNext,
    payDue,
    bridgeNeed,
    taxDueLine,
    taxDates,
    taxNeeds,
    taxDue,
    taxSay,
    fedHoliday,
    stubHtml,
    ytd,
    byWeekCsv,
    totalsCsv,
    // fixp12 (p28 #2): the Paid tab's year file and its paid runs, for Year-end for your accountant
    payWho: () => (S().payroll && picked() ? pvNow() : ''),
    PROVIDERS,
    yearRuns: y =>
      P().runs.filter(r => r.site === site() && r.payday.slice(0, 4) === String(y) && r.status === 'paid').length,
    yearFile: y =>
      yearCsv(
        y,
        P()
          .runs.filter(r => r.site === site() && r.payday.slice(0, 4) === String(y))
          .sort((a, b) => b.payday.localeCompare(a.payday)),
        staff().concat(salaryMode() ? owners() : []),
      ),
    RATES,
    suiNow,
  };
})();
