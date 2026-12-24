// What a planned week of shifts really costs the store: the math behind the master calendar (plancal.js).
// Pure functions, no screen and no saved data, so the same numbers can be checked in tests/plancal-test.js.
//
// Wages alone make a schedule look cheaper than it is. For each person, in the order they work the week:
//   wages             hours x their pay rate
//   overtime extra    half their rate again on every hour past 40 in the Sunday to Saturday workweek (federal FLSA and
//                     Wisconsin; no daily overtime), landing on the shift that goes past 40
//   Social Security and Medicare   the store's matching share, 7.65%
//   unemployment tax  federal on each person's first $7,000 of the year, Wisconsin on the first $14,000, so the same
//                     shift costs more in January than in December
//   workers' comp     priced per $100 of pay; the policy has the real rate
// The owner's own hours cost no wages (owner's draws), and an open shift is estimated, never hidden.
(function () {
  const RATES = {
    ss: 0.062,
    ssBase: 184500,
    med: 0.0145,
    futa: 0.006,
    futaBase: 7000,
    suiBase: 14000,
    suiNew: 3.05,
    wc: 1,
    otAfter: 40,
    otTimes: 1.5,
  };
  const toMin = t => {
    const [a, b] = String(t || '0:0')
      .split(':')
      .map(Number);
    return a * 60 + (b || 0);
  };
  const shiftMin = s => {
    const d = toMin(s.end) - toMin(s.start);
    return d <= 0 ? d + 1440 : d;
  };
  const inBase = (before, pay, base) => Math.max(0, Math.min(before + pay, base) - Math.min(before, base));

  // o: { shifts: one workweek's [{id, date, start, end, who}], people: [{n, rate, owner}], ytd: {name: wages already
  //      earned this calendar year}, rates: this year's figures (payroll.js), sui: %, wc: $ per $100, raise: $ an hour }
  function weekCost(o) {
    const R = Object.assign({}, RATES, o.rates || {}),
      sui = (o.sui != null && o.sui !== '' ? +o.sui : R.suiNew) / 100,
      wc = (o.wc != null && o.wc !== '' ? +o.wc : R.wc) / 100,
      person = {};
    o.people.forEach(p => (person[p.n] = p));
    const out = {
      min: 0,
      otMin: 0,
      wages: 0,
      otExtra: 0,
      fica: 0,
      unemployment: 0,
      wc: 0,
      total: 0,
      byWho: {},
      byDay: {},
      byShift: {},
      noRate: [],
      open: { n: 0, min: 0, about: 0 },
    };
    const inOrder = o.shifts.slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    inOrder.forEach(s => {
      const min = shiftMin(s);
      if (!s.who) {
        out.open.n++;
        out.open.min += min;
        return;
      }
      const p = person[s.who] || { n: s.who, rate: 0 },
        rate = p.owner ? 0 : (+p.rate || 0) + (+p.rate ? +o.raise || 0 : 0),
        w = (out.byWho[s.who] = out.byWho[s.who] || { min: 0, otMin: 0, gross: 0, total: 0, owner: !!p.owner });
      if (!rate && !p.owner && !out.noRate.includes(s.who)) out.noRate.push(s.who);
      const cap = R.otAfter * 60,
        ot = Math.max(0, w.min + min - cap) - Math.max(0, w.min - cap),
        wages = (rate * min) / 60,
        extra = (rate * (R.otTimes - 1) * ot) / 60,
        gross = wages + extra,
        before = ((o.ytd || {})[s.who] || 0) + w.gross,
        fica = inBase(before, gross, R.ssBase) * R.ss + gross * R.med,
        unemployment = inBase(before, gross, R.futaBase) * R.futa + inBase(before, gross, R.suiBase) * sui,
        comp = gross * wc, // on all pay; a touch high if the insurer leaves the overtime extra out
        total = gross + fica + unemployment + comp;
      w.min += min;
      w.otMin += ot;
      w.gross += gross;
      w.total += total;
      out.min += min;
      out.otMin += ot;
      out.wages += wages;
      out.otExtra += extra;
      out.fica += fica;
      out.unemployment += unemployment;
      out.wc += comp;
      out.total += total;
      out.byShift[s.id] = total;
      out.byDay[s.date] = (out.byDay[s.date] || 0) + total;
    });
    // Open shifts: what they add if someone at the team's usual cost takes them.
    const paid = Object.values(out.byWho).filter(w => !w.owner && w.total),
      paidMin = paid.reduce((a, w) => a + w.min, 0);
    if (out.open.min) {
      const rates = o.people.filter(p => !p.owner && +p.rate).map(p => +p.rate),
        usual = rates.length ? (rates.reduce((a, b) => a + b, 0) / rates.length) * (1 + R.ss + R.med + wc) : 0,
        perMin = paidMin ? out.total / paidMin : usual / 60;
      out.open.about = out.open.min * perMin;
    }
    return out;
  }

  // Sales the week has to bring in before it leaves anything: each $1 of sales keeps only what restocking doesn't take.
  function salesNeeded(costs, restockPct) {
    const keep = 1 - Math.min(95, Math.max(0, +restockPct || 0)) / 100;
    return costs / keep;
  }

  const api = { RATES, toMin, shiftMin, weekCost, salesNeeded };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.SSPlanCost = api;
})();
