// Pay period (wave 3: zv273, zv263 F4): payday for the whole pay period, not one week at a time.
//   The pay schedule : how often the store pays (every week, every two weeks, twice a month or once a month), the
//                      first day of a period, and payday's distance from the period's end. One copy, kept in the
//                      'pay' area (managers and the owner can read it), so Timesheets, this screen and Payroll agree.
//                      Older Payroll setups kept it in the owner-only 'payroll' area; it moves here once.
//   The screen       : each person's hours, overtime, pay before taxes, time fixes (before and after) and days out
//                      sick or off, a period total, and one file for payroll. Managers see it: they often do payday.
//   Today            : on payday, "Payday today" leads the list for managers and the owner.
// Each period pays the days inside its own dates (w33: SSShifts.rangeMins, the rule Payroll uses). Overtime is by
// Sunday to Saturday workweek (federal and Wisconsin): the hours after the 40th of the week, on the days they fall.
// No tax math here: Payroll and the payroll service do that.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, download, toCsv, isoDay, addDays } = A;
  const S = () => A.state();
  const FREQ = {
    weekly: 'Every week',
    biweekly: 'Every two weeks',
    semimonthly: 'Twice a month (1st to 15th, 16th to end)',
    monthly: 'Once a month',
  };
  const MGR = ['manager', 'owner'];
  const isMgr = () => MGR.includes(S().tier);
  const isOwner = () => S().tier === 'owner';
  const site = () => S().site;
  const today = () => isoDay(new Date());
  const hrs = m => Math.round(m / 6) / 10;
  const sunday = iso => addDays(iso, -new Date(iso + 'T12:00:00').getDay());
  const lastDay = (y, m) => isoDay(new Date(y, m, 0, 12)); // m is 1-12
  const short = iso => A.fmtDate(iso).replace(/, \d{4}$/, '');
  const tShort = t => {
    const [a, b] = String(t).split(':').map(Number);
    return (a % 12 || 12) + (b ? ':' + String(b).padStart(2, '0') : '') + (a < 12 ? 'am' : 'pm');
  };

  // ---------- the pay schedule (one source) ----------
  function sched() {
    const s = S();
    s.pay = s.pay || {};
    const old = s.payroll && s.payroll.settings;
    if (!s.pay.period && old && old.anchor)
      s.pay.period = { freq: old.freq || 'biweekly', anchor: old.anchor, lag: old.lag == null ? 5 : +old.lag };
    if (s.pay.period && old) ['freq', 'anchor', 'lag'].forEach(k => delete old[k]);
    return s.pay.period || { freq: 'biweekly', anchor: '', lag: 5 };
  }
  function setSched(x) {
    const s = S();
    s.pay = s.pay || {};
    const was = s.pay.period ? Object.assign({}, s.pay.period) : null;
    const f = FREQ[x.freq] ? x.freq : 'biweekly';
    s.pay.period = {
      freq: f,
      anchor: ['weekly', 'biweekly'].includes(f) ? sunday(x.anchor) : x.anchor,
      lag: Math.max(0, Math.min(31, +x.lag || 0)),
      by: A.me ? A.me() : '',
      at: today(),
      // Wave 7 (zv311 #3): a manager's schedule is a guess until the owner confirms it; until then they can change it.
      ok: isOwner(),
    };
    delete s.payPer;
    // fixw40 (r09): a schedule change shows in Changes, in words
    const now = s.pay.period,
      say = o => FREQ[o.freq] + ', from ' + short(o.anchor) + ', payday ' + o.lag + ' days after',
      t =
        !was || !was.anchor
          ? 'Set the pay schedule: ' + say(now)
          : say(was) !== say(now)
            ? 'Changed the pay schedule: ' + say(was) + ' → ' + say(now)
            : '';
    if (t)
      s.pay.setLog = (Array.isArray(s.pay.setLog) ? s.pay.setLog : [])
        .concat([{ at: new Date().toISOString(), by: A.me ? A.me() : '', t }])
        .slice(-50);
    A.save();
  }
  const isSet = () => !!sched().anchor;

  // Weekly and every-two-weeks periods start on a Sunday, so each workweek sits wholly inside one period.
  const periodOf = iso => perFor(sched(), iso);
  // Dec 27 (a07): the same for a schedule typed on the form, not saved yet
  function perFor(st, iso) {
    const f = st.freq;
    if (f === 'weekly' || f === 'biweekly') {
      const len = f === 'weekly' ? 7 : 14,
        anchor = sunday(st.anchor || '2026-01-04');
      const diff = Math.round((new Date(iso + 'T12:00:00') - new Date(anchor + 'T12:00:00')) / 864e5),
        start = addDays(anchor, Math.floor(diff / len) * len);
      return { start, end: addDays(start, len - 1) };
    }
    const y = +iso.slice(0, 4),
      m = +iso.slice(5, 7),
      ym = iso.slice(0, 7);
    if (f === 'monthly') return { start: ym + '-01', end: lastDay(y, m) };
    return +iso.slice(8, 10) <= 15 ? { start: ym + '-01', end: ym + '-15' } : { start: ym + '-16', end: lastDay(y, m) };
  }
  // Bank holidays (Federal Reserve): no direct deposit lands on these days. The IRS dates in payroll.js use them too.
  const nth = (y, m, n, wd) => 1 + ((wd - new Date(y, m, 1).getDay() + 7) % 7) + (n - 1) * 7;
  // Dec 27 (a07): the fixed-date ones (Jan 1, Jun 19, Jul 4, Nov 11, Dec 25) on a Sunday close banks the Monday after
  // (Jul 4, 2027 is a Sunday: Monday Jul 5 is off). On a Saturday banks don't move them. Source: Federal Reserve
  // holiday schedule (federalreserve.gov/aboutthefed/k8.htm).
  const fixedHoliday = iso => ['01-01', '06-19', '07-04', '11-11', '12-25'].includes(iso.slice(5, 10));
  const wdOf = iso => new Date(iso + 'T12:00:00').getDay();
  const bankHoliday = iso => onHoliday(iso) || (wdOf(iso) === 1 && fixedHoliday(addDays(iso, -1)));
  const onHoliday = iso => {
    const [y, m, d] = iso.split('-').map(Number);
    return (
      (m === 1 && (d === 1 || d === nth(y, 0, 3, 1))) || // New Year's Day, Martin Luther King Jr. Day
      (m === 2 && d === nth(y, 1, 3, 1)) || // Presidents Day
      (m === 5 && d + 7 > 31 && new Date(y, 4, d).getDay() === 1) || // Memorial Day
      (m === 6 && d === 19) ||
      (m === 7 && d === 4) ||
      (m === 9 && d === nth(y, 8, 1, 1)) || // Labor Day
      (m === 10 && d === nth(y, 9, 2, 1)) || // Columbus Day
      (m === 11 && (d === 11 || d === nth(y, 10, 4, 4))) || // Veterans Day, Thanksgiving
      (m === 12 && d === 25)
    );
  };
  const offDay = iso => [0, 6].includes(new Date(iso + 'T12:00:00').getDay()) || bankHoliday(iso);
  // Dec 27 (a07): a payday on a weekend or bank holiday moves to the business day before (Sunday Jan 3 paid
  // Thursday Dec 31). If that would be inside the period, it moves to the next business day instead.
  function payOn(end, lag) {
    const raw = addDays(end, +lag || 0),
      floor = +lag ? addDays(end, 1) : end;
    let d = raw;
    while (offDay(d)) d = addDays(d, -1);
    if (d < floor) for (d = raw; offDay(d);) d = addDays(d, 1);
    return d;
  }
  const payday = per => payOn(per.end, sched().lag);
  // " (moved from Sun, Jan 3: a weekend)" when payday moved, else ''; with the year when it moved into another one
  function movedNote(per, lag) {
    const l = lag == null ? sched().lag : lag,
      raw = addDays(per.end, +l || 0),
      pd = payOn(per.end, l);
    if (pd === raw) return '';
    const wk = new Date(raw + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' });
    return (
      ' (moved from ' +
      wk +
      ', ' +
      short(raw) +
      (bankHoliday(raw) ? ': a bank holiday' : ': a weekend') +
      (pd.slice(0, 4) !== raw.slice(0, 4) ? '; this pay counts in ' + pd.slice(0, 4) : '') +
      ')'
    );
  }
  const lastPeriod = () => periodOf(addDays(periodOf(today()).start, -1));
  // Until payday has passed, the period to pay is the one that just ended; after that, the one running now.
  // fixp4 (p09): a period whose payday was yesterday stays the one to pay while nothing says it was paid (Jan 1 opened
  // Jan 1-15 with Dec 16-31, paid on the 31st, not marked yet)
  const duePeriod = () => {
    const L = lastPeriod(),
      pd = payday(L);
    return today() <= pd || (pd >= addDays(today(), -1) && !paidOut(L, pd)) ? L : periodOf(today());
  };

  // ---------- the numbers for one period ----------
  const X = () => S().shifts || {};
  const team = () => (X().team || {})[site()] || [];
  const rateOf = p => +A.rateOn(p, today()) || 0; // today's rate (a raise can start later: shell.js)
  function figure(per) {
    // w33 (a07): the punches whose day is inside the period (SSShifts.rangeMins), the same rule as Payroll, Timesheets
    // and See the days; workweeks only decide overtime (the hours after the 40th of the week)
    const T = window.SSShifts,
      from = per.start,
      to = per.end,
      weeks = [];
    for (let wk = sunday(from); wk <= to; wk = addDays(wk, 7)) weeks.push(wk);
    const dm = T.rangeMins ? T.rangeMins(site(), from, to) : {};
    const inRange = d => d >= from && d <= to;
    const punches = ((X().punches || {})[site()] || []).filter(p => inRange(T.dayOf(p.in)));
    // Wave 4 (zv281): out sick and time off from both places (Timesheets' list and shifts marked out), once each,
    // and paid sick or time off hours added to pay the way Timesheets does.
    const outs = T.awayIn ? [].concat(...weeks.map(wk => T.awayIn(wk))).filter(o => inRange(o.date)) : [];
    const lastOf = p => (typeof p.left === 'string' && p.left) || p.leaving || '';
    const rows = team()
      .filter(p => p.tier !== 'owner')
      .map(p => {
        let rate = rateOf(p);
        // Dec 28 (a09): each day at the rate in force that day, so a raise never reprices weeks already worked
        const x = T.rangePay(p, dm[T.keyOf(p)]),
          rates = new Set(x.reg || x.ot ? x.rates : []);
        const reg = x.reg,
          ot = x.ot;
        let pay = x.pay;
        if (rates.size === 1) rate = [...rates][0];
        const mine = punches.filter(pu => T.whoKey(site(), pu) === T.keyOf(p));
        const out = outs.filter(o => T.awayFor(o, p)),
          off = out.reduce((t, o) => t + (+o.hours || 0), 0);
        pay += out.reduce((t, o) => t + (+o.hours || 0) * (+A.rateOn(p, o.date) || 0), 0);
        return {
          p,
          rate,
          ...(rates.size > 1 ? { rates: [...rates] } : {}),
          reg,
          ot,
          off,
          last: lastOf(p),
          pay: Math.round(pay * 100) / 100,
          fixed: mine.filter(pu => pu.added || (pu.edits && pu.edits.length)).sort((a, b) => a.in.localeCompare(b.in)),
          open: mine.filter(pu => !pu.out || (T.missedOut && T.missedOut(pu))),
          out,
        };
      })
      // Someone who left stays through the period with their last day, so their last hours get paid (wave 4, zv286).
      .filter(
        r =>
          r.reg ||
          r.ot ||
          r.out.length ||
          r.fixed.length ||
          !(r.p.left || r.p.leaving) ||
          (r.last && r.last >= per.start),
      );
    return { rows, from, to, total: Math.round(rows.reduce((t, r) => t + r.pay, 0) * 100) / 100 };
  }
  const WHY = { sick: 'Out sick', off: 'Time off', other: 'Out' };
  const outText = o =>
    (WHY[o.why] || 'Out') +
    ' ' +
    short(o.date) +
    (o.start && o.end ? ' (shift ' + tShort(o.start) + ' to ' + tShort(o.end) + ')' : '') +
    (o.hours ? ', ' + A.fmtHrs(o.hours * 60) + ' paid' : '') +
    (o.why && !WHY[o.why] ? ': ' + o.why : '');
  // a07: each fix says which shift it was on ("shift Dec 10: Out 9:06 PM → 8:00 PM, by …")
  const fixLines = pu =>
    window.SSShifts.fixText
      ? window.SSShifts.fixText(pu).map(t => 'shift ' + short(window.SSShifts.dayOf(pu.in)) + ': ' + t)
      : [];

  // Anchor 7 (a07): a store that paid people before the app: guess the first day from the last pay run, else from
  // the last two Payroll expenses (paydays; the gap between them gives how often), at the usual 5 days after.
  function guess() {
    const runs = ((S().payroll || {}).runs || []).filter(r => r.site === site()).map(r => r.end),
      days = (S().exp || [])
        .filter(x => x.site === site() && x.cat === 'Payroll' && /^\d{4}-\d\d-\d\d$/.test(String(x.date || '')))
        .map(x => x.date)
        .filter((d, i, a) => d <= today() && a.indexOf(d) === i)
        .sort();
    if (runs.length) return { anchor: addDays(runs.sort().pop(), 1), from: 'your last pay run' };
    if (!days.length) return null;
    const d = days[days.length - 1],
      gap = days.length > 1 ? Math.round((new Date(d) - new Date(days[days.length - 2])) / 864e5) : 14,
      freq = gap <= 9 ? 'weekly' : gap <= 14 ? 'biweekly' : gap <= 17 ? 'semimonthly' : 'monthly',
      len = freq === 'weekly' ? 7 : 14;
    // Dec 27 (a05): twice a month or once a month, payday from the past dates (pay dated the 15th and 30th: the
    // period's last day, 0 days after), not the service's usual gap
    const dd = +d.slice(8),
      semi = freq === 'semimonthly',
      lag =
        !semi && freq !== 'monthly'
          ? null
          : d === lastDay(+d.slice(0, 4), +d.slice(5, 7)) || (semi && dd === 15)
            ? 0
            : semi && dd > 15
              ? dd - 15
              : dd;
    return {
      freq,
      anchor: ['weekly', 'biweekly'].includes(freq) ? sunday(addDays(d, -5 - (len - 1))) : d.slice(0, 8) + '01',
      from: 'your Payroll expense on ' + A.fmtDate(d) + (lag === 0 ? ' (paid on the period’s last day)' : ''),
      day: d,
      lag,
    };
  }

  // Anchor 10 (a07): the guess said "Twice a month" for a store that pays every two weeks. Each choice shows its last
  // finished period and payday in real dates, so the owner can match it to their last paycheck.
  function lastPer(freq, anchor, lag) {
    const t = today();
    let start, end;
    if (freq === 'weekly' || freq === 'biweekly') {
      const len = freq === 'weekly' ? 7 : 14,
        a = sunday(anchor || addDays(sunday(t), -14)),
        diff = Math.round((new Date(t + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
      start = addDays(a, Math.floor(diff / len) * len - len);
      end = addDays(start, len - 1);
    } else if (freq === 'monthly') {
      end = addDays(t.slice(0, 8) + '01', -1);
      start = end.slice(0, 8) + '01';
    } else if (+t.slice(8) > 15) {
      start = t.slice(0, 8) + '01';
      end = t.slice(0, 8) + '15';
    } else {
      end = addDays(t.slice(0, 8) + '01', -1);
      start = end.slice(0, 8) + '16';
    }
    const span =
      start.slice(0, 7) === end.slice(0, 7) ? short(start) + '–' + +end.slice(8) : short(start) + '–' + short(end);
    // w30 (a07): lag: days from the period's end to the payday shown (a Saturday end paid Monday: 2)
    const pd = payOn(end, lag);
    return {
      start,
      span,
      pay: short(pd),
      lag: Math.round((new Date(pd + 'T12:00:00') - new Date(end + 'T12:00:00')) / 864e5),
    };
  }
  function datesPick(f, g, lag) {
    const d = g && g.day,
      ank = {
        weekly: g && g.freq === 'weekly' ? g.anchor : d ? sunday(addDays(d, -11)) : '',
        biweekly: g && g.freq === 'biweekly' ? g.anchor : d ? sunday(addDays(d, -18)) : '',
      };
    return h(
      'fieldset',
      { class: 'ppdates' },
      h('legend', { class: 'small' }, 'Which one matches your last paycheck?'),
      // Dec 27 (a07): every two weeks can run on either week, so both are offered (it showed Dec 6-19 only, for a
      // store whose last period was Dec 13-26)
      Object.keys(FREQ)
        .flatMap(k =>
          k === 'biweekly'
            ? [
                [k, ank[k]],
                [k, addDays(lastPer(k, ank[k], lag).start, 7)],
              ]
            : [[k, ank[k]]],
        )
        .map(([k, a]) => {
          const x = lastPer(k, a, lag),
            r = h('input', { type: 'radio', name: 'ppd', checked: g && g.freq === k && a === ank[k] ? '' : null });
          if (r.checked && x.lag >= 0 && f.elements.lag) f.elements.lag.value = String(x.lag); // w30 (a07)
          r.onchange = () => {
            f.elements.freq.value = k;
            f.elements.anchor.value = x.start;
            if (x.lag >= 0) f.elements.lag.value = String(x.lag); // w30 (a07): the days box says the payday this line shows
            f.elements.anchor.dispatchEvent(new Event('input', { bubbles: true }));
          };
          return h(
            'label',
            { class: 'small', style: 'display:block' },
            r,
            ' ' + FREQ[k].replace(/ \(.*\)$/, '') + ': ' + x.span + ', payday ' + x.pay,
          );
        }),
    );
  }

  // Dec 27 (a07): did pay go out for this period? A pay run on any of its days, or a Payroll expense from the day after
  // it ends to two weeks after payday (pay typed in Expenses, made outside the app).
  function paidOut(per, pd) {
    const runs = ((S().payroll || {}).runs || []).filter(r => r.site === site());
    if (runs.some(r => r.start <= per.end && per.start <= r.end) || outsideOf(per)) return true;
    const to = addDays(pd, 14),
      mos = [per.start.slice(0, 7), per.end.slice(0, 7)],
      monthly = loggedMonthly(addDays(pd, 15));
    // fixw37 (a06): pay dated payday counts when payday is the period's last day (paid the 15th for the 1st to 15th)
    if (
      (S().exp || []).some(
        x => x.site === site() && x.cat === 'Payroll' && (x.date > per.end || x.date >= pd) && x.date <= to,
      )
    )
      return true;
    // Dec 27 (a07): pay typed in Expenses once a month counts for its month ("This covers", else the day's month)
    return outPay().some(x => (monthly || x.covers) && mos.includes(monthOf(x)));
  }
  // fixw37 (a06): a period marked "Paid outside the app" on Payroll (a payroll service or the bank paid it; no expense
  // is added, so pay typed in Expenses never counts twice). S().payroll.outside: [{site, start, end, on, by, at}]
  const outsideOf = per =>
    ((S().payroll || {}).outside || []).find(o => o.site === site() && o.start <= per.end && per.start <= o.end);
  // Payroll expenses no pay run here made (pay typed in Expenses or imported)
  const outPay = () =>
    (S().exp || []).filter(
      x => x.site === site() && x.cat === 'Payroll' && !/^payroll:/.test(String(x.src || '')) && x.date,
    );
  const monthOf = x => (/^\d{4}-\d\d$/.test(x.covers || '') ? x.covers : String(x.date).slice(0, 7));
  // the last two Payroll expenses typed before this day are about a month apart: pay was logged monthly
  const loggedMonthly = before => {
    const ds = outPay()
      .map(x => x.date)
      .filter(d => d < before)
      .sort();
    return ds.length > 1 && Math.round((new Date(ds.pop()) - new Date(ds.pop())) / 864e5) >= 25;
  };
  const span = per =>
    short(per.start) + '–' + (per.start.slice(0, 7) === per.end.slice(0, 7) ? +per.end.slice(8) : short(per.end));
  // someone clocked in during these days (a period nobody worked needs no pay)
  const worked = per => {
    const dayOf = (window.SSShifts || {}).dayOf || (iso => String(iso).slice(0, 10));
    return ((X().punches || {})[site()] || []).some(p => p.in && dayOf(p.in) >= per.start && dayOf(p.in) <= per.end);
  };
  // Dec 27 (a07): for a schedule (saved or typed), the last finished periods whose payday passed with no pay recorded,
  // newest first, and the days of the last pay run that a new schedule would put in two periods
  function splitOf(st) {
    const t = today(),
      lag = +st.lag || 0,
      missed = [];
    let before = '';
    for (let i = 0, per = perFor(st, addDays(perFor(st, t).start, -1)); i < 3; i++) {
      const pd = payOn(per.end, lag);
      // Dec 27 (a07): a period that starts before the schedule's first day never existed: no alarm, one line instead
      if (st.anchor && per.start < st.anchor) {
        if (pd < t && (worked(per) || paidOut(per, pd))) before = st.anchor;
      } else if (pd < t && !paidOut(per, pd) && worked(per))
        missed.push({ per, pd, monthly: loggedMonthly(per.start) });
      per = perFor(st, addDays(per.start, -1));
    }
    const last = ((S().payroll || {}).runs || [])
        .filter(r => r.site === site())
        .sort((a, b) => a.end.localeCompare(b.end))
        .pop(),
      nxt = last && perFor(st, addDays(last.end, 1)),
      twice = nxt && nxt.start <= last.end ? { from: nxt.start, to: last.end, run: last } : null;
    return { missed, twice, before };
  }
  // Dec 27 (a07): a switched schedule leaves days no pay covers: from the day after the last pay (a saved run, or a
  // Payroll expense typed before the new schedule's first payday) to the day before the schedule's first day.
  // {start, end, bridge: true}, or null (none, nobody worked then, over a month, or "We paid these another way").
  function bridge(st) {
    st = st || sched();
    if (!st.anchor || st.anchor > today() || addDays(st.anchor, 62) < today()) return null; // a recent switch only
    const first = payOn(perFor(st, st.anchor).end, st.lag),
      runs = ((S().payroll || {}).runs || []).filter(r => r.site === site() && r.start < st.anchor),
      cov = x => (/^\d{4}-\d\d$/.test(x.covers || '') ? lastDay(+x.covers.slice(0, 4), +x.covers.slice(5)) : x.date),
      last = runs
        .map(r => r.end)
        .concat(
          outPay()
            .filter(x => x.date < first)
            .map(cov),
        )
        .sort()
        .pop();
    if (!last) return null;
    const per = { start: addDays(last, 1), end: addDays(st.anchor, -1), bridge: true };
    if (per.start > per.end || addDays(per.start, 31) <= per.end || !worked(per)) return null;
    return (S().pay || {}).bridgeOff === per.start + '|' + per.end ? null : per;
  }
  // fixw35 (a07): the Payroll expenses the bridge looked at (the last 62 days before its end), each with the days it
  // covers, and whether one covers any of the bridge's days: [{x, cov, hit}]
  function bridgeChecked(per) {
    const from = addDays(per.end, -62),
      cov = x => (/^\d{4}-\d\d$/.test(x.covers || '') ? x.covers : '');
    return outPay()
      .filter(x => x.date >= from && x.date <= addDays(per.end, 31))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(x => {
        const c = cov(x),
          a = c ? c + '-01' : x.date,
          z = c ? lastDay(+c.slice(0, 4), +c.slice(5)) : x.date;
        return { x, cov: c, hit: a <= per.end && z >= per.start };
      });
  }
  // the line under the schedule form, as the owner types
  function splitBox(f) {
    const box = h('div', { class: 'small ppsplit', role: 'status' });
    const look = () => {
      const d = new FormData(f),
        st = { freq: String(d.get('freq')), anchor: String(d.get('anchor')), lag: d.get('lag') };
      if (!st.anchor) return box.replaceChildren();
      if (['weekly', 'biweekly'].includes(st.freq)) st.anchor = sunday(st.anchor);
      const x = splitOf(st),
        lines = [];
      if (x.twice)
        lines.push(
          'In two pay periods: ' +
            short(x.twice.from) +
            ' to ' +
            short(x.twice.to) +
            ' is already in the pay run ' +
            short(x.twice.run.start) +
            ' to ' +
            short(x.twice.run.end) +
            '. Start the new schedule the day after it ends.',
        );
      x.missed.forEach(m =>
        lines.push(
          m.monthly
            ? 'Earlier pay was logged monthly; check it covers ' + span(m.per) + '.'
            : 'No pay recorded: ' +
                short(m.per.start) +
                ' to ' +
                short(m.per.end) +
                ', payday ' +
                short(m.pd) +
                ' passed.' +
                // fixw37 (a06): paid by a payroll service or the bank: one tap on Payroll, no expense added
                (isOwner() ? ' Paid outside the app? Mark it on Payroll.' : ''),
        ),
      );
      box.className = 'small ppsplit' + (lines.length ? ' msg warn' : '');
      box.replaceChildren(
        ...lines.map(t => h('p', null, t)),
        x.before
          ? h('p', { class: 'ppbefore' }, 'Before ' + short(x.before) + ' you paid on a different schedule.')
          : '',
        // Dec 27 (a07): the days between the old pay and the new schedule
        bridge(st)
          ? h(
              'p',
              { class: 'ppbridge' },
              'Not paid yet: ' + span(bridge(st)) + '. Payroll offers one pay run for those days.',
            )
          : '',
      );
    };
    f.addEventListener('input', look);
    f.addEventListener('change', look);
    setTimeout(look);
    return box;
  }

  // ---------- the pay schedule form ----------
  function schedForm(done) {
    const st = sched(),
      g = st.anchor ? null : guess(),
      // Anchor 8/9 (a07): the payday gap the payroll service needs (Payroll's one number), 0 before Payroll loads
      need =
        A.payroll && A.payroll.lagFor
          ? A.payroll.lagFor(
              A.payroll.pvPicked(), // w30 (a07): only a service the owner picked has a lead
              g && g.freq ? g.freq : st.freq,
              st.anchor || (g ? g.anchor : sunday(today())),
            )
          : 0,
      // Dec 27 (a05): a guess from past pay keeps its payday (pay dated the period's last day: 0 days after)
      lag0 = g && g.lag != null ? g.lag : !st.anchor && need ? need : st.lag == null ? 5 : +st.lag;
    const f = h(
      'form',
      { class: 'grid' },
      h(
        'label',
        { class: 'f' },
        'How often you pay',
        h(
          'select',
          { name: 'freq' },
          Object.entries(FREQ).map(([k, t]) =>
            h('option', { value: k, selected: (g && g.freq ? g.freq : st.freq) === k }, t),
          ),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'First day of a pay period (every week or every two weeks: a Sunday)',
        h('input', {
          type: 'date',
          name: 'anchor',
          value: st.anchor || (g ? g.anchor : sunday(today())),
          required: true,
        }),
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
          // Anchor 8 (a07): a first schedule starts with a payday gap that meets the payroll service's lead
          value: String(lag0),
        }),
      ),
      h(
        'p',
        { class: 'small muted' },
        (A.taxState && A.taxState().wi
          ? 'Wisconsin: pay at least once a month, within 31 days of the work.'
          : "How often you must pay is your state's rule (some want twice a month): check it. ") +
          // Periods end on a Saturday: 5 days after is a Thursday, 6 is the Friday (it said Friday for 5; Jan 2027)
          // Anchor 9 (a07): "5 days" only when the payroll service's lead allows it (one payday number)
          (need > 5 ? '' : ' 5 days after is the Thursday, 6 is the Friday.'),
      ),
      h('button', { class: 'btn sm', type: 'submit' }, 'Save the pay schedule'),
    );
    if (!st.anchor) f.prepend(datesPick(f, g, lag0));
    f.insertBefore(splitBox(f), f.querySelector('button[type=submit]'));
    // Anchor 7 (a07): the payroll service's lead time against the payday (Payroll, once it has loaded)
    if (A.payroll && A.payroll.leadBox)
      f.insertBefore(
        A.payroll.leadBox(f, () => A.payroll.pvPicked()), // w30 (a07): no warning until a service is picked
        f.querySelector('button[type=submit]'),
      );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        x = { freq: String(d.get('freq')), anchor: String(d.get('anchor')), lag: d.get('lag') },
        fin = msg => {
          setSched(x);
          toast(msg || 'Saved. Timesheets and Payroll use this pay schedule.');
          if (done) done();
          A.route();
        };
      // w36 (a07): the change leaves days no pay covers: asked now, not found later as "Not paid yet"
      const br =
        isOwner() && x.anchor
          ? bridge({
              freq: x.freq,
              anchor: ['weekly', 'biweekly'].includes(x.freq) ? sunday(x.anchor) : x.anchor,
              lag: Math.max(0, Math.min(31, +x.lag || 0)),
            })
          : null;
      if (!br) return fin();
      f.querySelectorAll('.ppbridgeask').forEach(n => n.remove());
      const ask = h(
        'div',
        { class: 'msg small warn ppbridgeask', role: 'alert' },
        h('p', null, "Your team hasn't been paid for " + span(br) + '. Pay it in its own run first?'),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                setSched(x);
                toast('Saved. Here is the pay run for ' + span(br) + '.');
                location.hash = '#/payroll/bridge';
                A.route();
              },
            },
            'Pay it in its own run',
          ),
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => {
                S().pay = S().pay || {};
                S().pay.bridgeOff = br.start + '|' + br.end;
                fin('Saved. ' + span(br) + ' noted as paid another way.');
              },
            },
            'Already paid another way',
          ),
        ),
      );
      f.querySelector('button[type=submit]').before(ask);
      ask.scrollIntoView({ block: 'center' });
    });
    return f;
  }
  const schedLine = () => {
    const st = sched();
    return (
      FREQ[st.freq].replace(/ \(.*\)$/, '').toLowerCase() +
      (['weekly', 'biweekly'].includes(st.freq) ? ', starting on Sundays' : '') +
      '. Payday is ' +
      (+st.lag
        ? st.lag + ' day' + (+st.lag === 1 ? '' : 's') + ' after the period ends'
        : 'the last day of the period') +
      ' (on a weekend or bank holiday, the business day ' +
      (+st.lag ? 'before).' : 'after).')
    );
  };

  // Wave 4 (zv281): a manager who set the schedule is told so, and who changes it now.
  // Dec 27 (a09): only the owner changes it (a manager's schedule from before stays until the owner confirms it).
  const plain = x => String(x || '').replace(/ \(sample\)$/, '');
  const mineSet = st => !!st.by && !!A.me && plain(st.by) === plain(A.me());
  const setByLine = st => {
    const by = plain(st.by),
      on = st.at ? ' on ' + A.fmtDate(st.at) : '';
    return (
      (by ? 'Set by ' + (mineSet(st) ? 'you' : by) + on + '. ' : '') +
      (st.ok === false ? 'Not confirmed by the owner yet. ' : st.ok ? 'The owner confirmed it. ' : '') +
      'To change it, ask the owner.'
    );
  };
  function confirmSched() {
    const p = S().pay && S().pay.period;
    if (!p) return;
    p.ok = true;
    p.okBy = A.me ? A.me() : '';
    A.save();
    toast('Confirmed. Only you change the pay schedule now.');
    A.route();
  }

  // ---------- final pay for someone who left (wave 4, zv286; council r122 item 19) ----------
  // The leaving checklist's "Final pay and their file" opens this: last day, hours not paid yet, pay before taxes.
  function finalCard(name) {
    const p = team().find(x => x.n === name || x.n.replace(/ \(sample\)$/, '') === name);
    if (!p) return h('div', { class: 'card' }, h('p', null, 'Nobody called ' + name + ' on the team here.'));
    const last = (typeof p.left === 'string' && p.left) || p.leaving || today();
    // every period up to their last day whose payday is today or later: those hours are not paid yet
    const pers = [];
    for (let per = periodOf(last), i = 0; i < 4; per = periodOf(addDays(per.start, -1)), i++) {
      if (payday(per) < today()) break;
      if (per.start <= last) pers.unshift(per);
    }
    const lines = pers.map(per => {
      const r = figure(per).rows.find(x => x.p === p) || { reg: 0, ot: 0, off: 0, pay: 0 };
      return { per, r };
    });
    const tot = Math.round(lines.reduce((t, x) => t + x.r.pay, 0) * 100) / 100,
      hTot = lines.reduce((t, x) => t + x.r.reg + x.r.ot, 0);
    return h(
      'div',
      { class: 'card finalpay' },
      h('h2', null, 'Final pay: ' + p.n.replace(/ \(sample\)$/, '')),
      h('p', null, h('b', null, 'Last day: '), p.left || p.leaving ? A.fmtDate(last) : 'not set yet (mark it on Team)'),
      lines.length
        ? h(
            'ul',
            null,
            lines.map(({ per, r }) =>
              h(
                'li',
                null,
                short(per.start) +
                  ' to ' +
                  short(per.end) +
                  ' (payday ' +
                  short(payday(per)) +
                  '): ' +
                  A.fmtHrs(r.reg + r.ot) +
                  (r.ot ? ' (' + A.fmtHrs(r.ot) + ' overtime)' : '') +
                  (r.off ? ' + ' + A.fmtHrs(r.off * 60) + ' paid sick or off' : '') +
                  ', ' +
                  money(r.pay),
              ),
            ),
          )
        : h('p', { class: 'small' }, 'Their last pay period has been paid already.'),
      h(
        'p',
        null,
        h('b', null, 'Not paid yet: ' + A.fmtHrs(hTot) + ', about ' + money(tot)),
        h('span', { class: 'small muted' }, ' before taxes.'),
      ),
      h(
        'ol',
        { class: 'small' },
        h('li', null, 'Check their hours above. Fix any wrong time on Timesheets first.'),
        h('li', null, 'Pay them with the next regular payroll, or sooner if the rule says so.'),
        h('li', null, 'Keep their file: hire papers, pay records and time sheets. Keep pay records at least 4 years.'),
      ),
      h(
        'p',
        { class: 'small' },
        h('span', { class: 'chip amber' }, 'Starter: owner to confirm'),
        ' When final pay is due depends on the state. ' +
          (A.taxState && A.taxState().wi
            ? 'Wisconsin: by the next regular payday. Check the rule before payday.'
            : 'Some want it sooner than the next payday. ') +
          (A.taxState && A.taxState().wi ? '' : 'Ask ' + stateNm() + '’s labor office today: '),
        laborLink(),
      ),
      isOwner()
        ? h('p', { class: 'small' }, 'Then send it from ', h('a', { href: '#/payroll' }, 'Payroll'), '.')
        : h(
            'p',
            { class: 'small muted' },
            'Payroll is the owner’s screen. Give this to the owner, or to whoever runs payroll.',
          ),
    );
  }

  const stateNm = () => (A.taxState && A.taxState().picked ? A.taxState().label : 'your state');
  // every state's labor office, on the US Department of Labor's own list
  const laborLink = () =>
    A.taxState && A.taxState().wi
      ? null
      : h(
          'a',
          { href: 'https://www.dol.gov/agencies/whd/state/contacts', target: '_blank', rel: 'noopener' },
          'Find it ↗',
        );
  // Jan 2027: with no pay schedule yet, "Final pay" opened a blank schedule form and never said what the person is owed.
  // The hours since the last pay typed or run, times their pay. No schedule is needed for that.
  function owedCard(name) {
    const p = team().find(x => x.n === name || x.n.replace(/ \(sample\)$/, '') === name),
      T = window.SSShifts;
    if (!p || !T || !T.minutesOf) return '';
    const last = (typeof p.left === 'string' && p.left) || p.leaving || today(),
      runs = (((S().payroll || {}).runs || []).filter(r => r.site === site() && r.end) || []).map(r => r.end).sort(),
      paid = runs[runs.length - 1] || '',
      ps = ((X().punches || {})[site()] || []).filter(
        u => u.in && T.whoKey(site(), u) === T.keyOf(p) && T.dayOf(u.in) > paid && T.dayOf(u.in) <= last,
      ),
      open = ps.some(u => !u.out),
      rate = d => +(A.rateOn ? A.rateOn(p, d) : 0) || 0,
      days = [...new Set(ps.map(u => T.dayOf(u.in)))].sort(),
      mins = ps.reduce((t, u) => t + T.minutesOf(u), 0),
      pay = Math.round(ps.reduce((t, u) => t + (T.minutesOf(u) / 60) * rate(T.dayOf(u.in)), 0) * 100) / 100,
      wks = {};
    ps.forEach(u => {
      const k = sunday(T.dayOf(u.in));
      wks[k] = (wks[k] || 0) + T.minutesOf(u);
    });
    const ot = Object.values(wks).some(m => m > 40 * 60),
      r1 = rate(last);
    return h(
      'div',
      { class: 'card finalpay owednow' },
      h('h2', null, 'Final pay: ' + p.n.replace(/ \(sample\)$/, '')),
      h('p', null, h('b', null, 'Last day: '), p.left || p.leaving ? A.fmtDate(last) : 'not set yet (mark it on Team)'),
      h(
        'p',
        null,
        !mins
          ? 'No clocked hours ' + (paid ? 'since the last pay run.' : 'in the app.')
          : [
              h('b', null, 'Owed: ' + A.fmtHrs(mins) + (r1 ? ' × ' + money(r1) + ' = about ' + money(pay) : '')),
              h('span', { class: 'small muted' }, r1 ? ' before taxes.' : ' No pay rate is set: add it on Team.'),
            ],
      ),
      mins
        ? h(
            'p',
            { class: 'small' },
            'Hours clocked ' +
              (days.length > 1 ? short(days[0]) + ' to ' + short(days[days.length - 1]) : 'on ' + short(days[0])) +
              (paid
                ? ', after the last pay run (to ' + short(paid) + ').'
                : '. No pay run is in the app yet: take off anything you already paid.') +
              (ot ? ' A week here is over 40 hours: overtime is owed on top.' : '') +
              (open ? ' They are still clocked in: fix that first.' : '') +
              ' Check them on ',
            h('a', { href: '#/timesheets' }, 'Timesheets'),
            ' first. Tips, sick or vacation pay you promised are not in this.',
          )
        : null,
      h(
        'p',
        { class: 'small' },
        'When final pay is due depends on the state. ' +
          (laborLink() ? 'Some want it sooner than the next payday. Ask ' + stateNm() + '’s labor office today: ' : ''),
        laborLink() || 'Wisconsin: by the next regular payday.',
      ),
      h('p', { class: 'small' }, 'Keep their file: hire papers, pay records and time sheets, at least 4 years.'),
    );
  }

  // Dec 27 (a09): each person's hours for some days, from the time clock (no schedule set: the last 14 days)
  function recentCard(from, to) {
    const T = window.SSShifts;
    if (!T || !T.minutesOf) return '';
    const ps = ((X().punches || {})[site()] || []).filter(p => p.in && T.dayOf(p.in) >= from && T.dayOf(p.in) <= to),
      rows = team()
        .filter(p => p.tier !== 'owner')
        .map(p => [p.n, ps.filter(pu => T.whoKey(site(), pu) === T.keyOf(p)).reduce((t, pu) => t + T.minutesOf(pu), 0)])
        .filter(([, m]) => m);
    return h(
      'div',
      { class: 'card pprecent' },
      h('h2', null, 'Hours, ' + short(from) + ' to ' + short(to)),
      rows.length
        ? h(
            'ul',
            null,
            rows.map(([n, m]) => h('li', null, n.replace(/ \(sample\)$/, '') + ': ' + A.fmtHrs(m))),
          )
        : h('p', { class: 'small muted' }, 'No clock-ins in these days.'),
      h('p', { class: 'small muted' }, 'The last 14 days, until the owner sets the pay schedule.'),
    );
  }

  // ---------- the screen ----------
  let shown = null; // the period you browse to, kept only while you stay (like Timesheets)
  window.addEventListener('hashchange', () => {
    if (!/^#\/payperiod/.test(location.hash)) shown = null;
  });
  function view(v) {
    v.append(
      head(
        'Pay · ' + A.site().name,
        'Pay period',
        "Everyone's hours and pay for the whole pay period, in one place, for payday.",
      ),
    );
    // Round 56 style (zv259): the numbers sit right under the title, before the help and lessons added after.
    const box = h('div', { class: 'pp-top' });
    v.append(box);
    if (!isMgr()) return v.append(A.needLevel('manager', 'Pay period'));
    const where = isOwner()
      ? h(
          'p',
          { class: 'small' },
          'Next: send it from ',
          h('a', { href: '#/payroll' }, 'Payroll'),
          '. Payroll adds any bonuses you OK’d and works out what the store pays on top.',
        )
      : h(
          'p',
          { class: 'small' },
          'Payroll (paying the team and the payroll taxes) is the owner’s screen: People, then Pay. Download this file and give it to the owner, or to whoever runs payroll.',
        );
    // Dec 27 (a09): the pay schedule is the owner's call. A manager sees hours only: no picker, no pay-missing alarm.
    if (!isSet() && !isOwner()) {
      box.append(
        h(
          'div',
          { class: 'card ppnotset' },
          h('p', null, h('b', null, "The owner hasn't set the pay schedule yet.")),
          // Dec 27 (a09): a way to ask, with the note written for them
          h(
            'button',
            {
              class: 'btn sm ppask',
              type: 'button',
              onclick: () =>
                A.needOwnerDraft
                  ? A.needOwnerDraft(
                      'Please set the pay schedule (People, then Hours for this pay period), so I can check hours for payday.',
                      true,
                    )
                  : (location.hash = '#/needowner'),
            },
            'Ask the owner to set it',
          ),
          h('p', { class: 'small' }, "Each week's hours are on ", h('a', { href: '#/timesheets' }, 'Timesheets'), '.'),
        ),
      );
      // Dec 27 (a09): the last 14 days' hours anyway, so the hours can be checked before payday
      const ready = window.SSShifts ? window.SSShifts.ensure() : Promise.resolve();
      ready.then(() => box.append(recentCard(addDays(today(), -13), today())));
      return;
    }
    if (!isSet()) {
      const par = (A.param && A.param()) || '',
        who = /^final:/.test(par) ? par.slice(6) : '',
        owedAt = h('div');
      if (who) {
        box.append(owedAt);
        (window.SSShifts ? window.SSShifts.ensure() : Promise.resolve()).then(() => owedAt.append(owedCard(who)));
      }
      box.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, who ? 'The pay schedule (for everyone else’s pay)' : 'First, the pay schedule'),
          h('p', null, 'How often does the store pay? Pick it once. Timesheets and Payroll use the same one.'),
          h('p', { class: 'small muted' }, 'You can change it later, at the bottom of this screen.'),
          schedForm(),
        ),
      );
      return;
    }
    const ready = window.SSShifts ? window.SSShifts.ensure() : Promise.resolve();
    ready.then(() => {
      const fin = /^final:/.test((A.param && A.param()) || '') ? A.param().slice(6) : '';
      if (fin) box.append(finalCard(fin));
      const per = shown || duePeriod(),
        pd = payday(per),
        due = duePeriod(),
        isDue = per.start === due.start;
      const move = dir => {
        shown = dir < 0 ? periodOf(addDays(per.start, -1)) : periodOf(addDays(per.end, 1));
        A.route();
      };
      const f = figure(per);
      const any = f.rows.some(r => r.reg || r.ot),
        old = A.bringHours && A.bringHours(per.start, per.end); // hours from the old system: a record, not pay to run here
      const label =
        per.end >= today() && per.start <= today()
          ? 'This pay period (not over yet)'
          : isDue && !(old && !any)
            ? 'The pay period to pay now'
            : 'Pay period';
      box.append(
        h(
          'div',
          { class: 'row ppnav' },
          h('button', { class: 'btn quiet sm', type: 'button', onclick: () => move(-1) }, '‹ Earlier'),
          h(
            'b',
            null,
            label + ': ' + short(per.start) + ' to ' + short(per.end) + ' · payday ' + short(pd) + movedNote(per),
            pd === today() ? ' (today)' : '',
          ),
          h('button', { class: 'btn quiet sm', type: 'button', onclick: () => move(1) }, 'Later ›'),
          isDue
            ? null
            : h(
                'button',
                {
                  class: 'linkbtn',
                  type: 'button',
                  onclick: () => {
                    shown = null;
                    A.route();
                  },
                },
                'Back to the period to pay now',
              ),
        ),
      );
      if (old) box.append(old.el);
      if (!any && per.start <= today())
        box.append(
          h(
            'div',
            { class: 'card tsflags' },
            h(
              'p',
              null,
              h('b', null, 'No clock-ins in ' + short(per.start) + ' to ' + short(per.end) + '. '),
              old ? 'Those weeks were kept in your old system. ' : 'Was the time clock in use then? ',
              'If someone forgot to clock in, add the missing times on ',
              h('a', { href: '#/timesheets' }, 'Timesheets'),
              ', or ask them to send a time fix.',
            ),
            // Wave 7 (zv311 #3): on payday the period to pay was empty, and nothing said where this week's hours are.
            per.end < today() && periodOf(today()).start !== per.start
              ? h(
                  'p',
                  { class: 'small' },
                  // fixp4 (p09): "the next" only when it is the next one (an earlier open period said it too)
                  "This week's hours are in " +
                    (periodOf(addDays(per.end, 1)).start === periodOf(today()).start
                      ? 'the next pay period, '
                      : 'a later pay period, ') +
                    short(periodOf(today()).start) +
                    ' to ' +
                    short(periodOf(today()).end) +
                    ' (payday ' +
                    short(payday(periodOf(today()))) +
                    '). ',
                  h(
                    'button',
                    {
                      class: 'linkbtn',
                      type: 'button',
                      onclick: () => {
                        shown = periodOf(today());
                        A.route();
                      },
                    },
                    'See that period',
                  ),
                )
              : null,
          ),
        );
      // w33 (a07): a missed clock-out counts 0 h until fixed: "1 open clock-in not counted: Fix it ›" on its period
      const T = window.SSShifts || {},
        missed = [].concat(...f.rows.map(r => r.open.filter(pu => T.missedOut && T.missedOut(pu)))),
        open = f.rows.filter(r => r.open.some(pu => !(T.missedOut && T.missedOut(pu))));
      if (missed.length)
        box.append(
          h(
            'p',
            { class: 'msg warn small openline' },
            h(
              'b',
              null,
              (missed.length === 1 ? '1 open clock-in' : missed.length + ' open clock-ins') + ' not counted',
            ),
            ' (' +
              [...new Set(missed.map(pu => String(T.whoOf(site(), pu)).replace(/ \(sample\)$/, '')))].join(', ') +
              '): ',
            h('a', { href: '#/timesheets/fix.' + missed[0].id }, 'Fix it ›'),
          ),
        );
      if (open.length)
        box.append(
          h(
            'div',
            { class: 'card tsflags' },
            h(
              'p',
              null,
              h('b', null, 'Still clocked in: '),
              open.map(r => r.p.n).join(', ') + '. Their hours keep counting until the clock-out is fixed on ',
              h('a', { href: '#/timesheets' }, 'Timesheets'),
              '.',
            ),
          ),
        );
      const tb = h('tbody');
      f.rows.forEach(r =>
        tb.append(
          h(
            'tr',
            null,
            h(
              'td',
              null,
              r.p.n,
              r.out.length
                ? h(
                    'div',
                    { class: 'small muted' },
                    r.out.map(o => (WHY[o.why] || 'Out') + ' ' + short(o.date)).join(', ') +
                      (r.off ? ' · ' + A.fmtHrs(r.off * 60) + ' paid' : ''),
                  )
                : null,
              r.last
                ? h(
                    'div',
                    { class: 'small muted' },
                    'Last day ' + short(r.last) + ' · ',
                    h('a', { href: '#/payperiod/final:' + encodeURIComponent(r.p.n) }, 'Final pay'),
                  )
                : null,
            ),
            h('td', null, A.fmtHrs(r.reg)),
            h('td', null, r.ot ? h('span', { class: 'chip amber' }, A.fmtHrs(r.ot)) : '0'),
            h('td', null, (r.rates || [r.rate]).map(money).join(' / ')),
            h('td', null, money(r.pay)),
          ),
        ),
      );
      const csv = () =>
        download(
          'payroll-' + per.start + '-to-' + per.end + '.csv',
          'text/csv',
          toCsv([
            [
              'Pay period start',
              'Pay period end',
              'Payday',
              'Name',
              'Regular hours',
              'Overtime hours',
              'Paid sick or time off hours',
              'Rate',
              'Gross pay',
              'Out sick or off',
              'Time fixes',
            ],
            ...f.rows.map(r => [
              per.start,
              per.end,
              pd,
              r.p.n,
              hrs(r.reg),
              hrs(r.ot),
              hrs(r.off * 60),
              (r.rates || [r.rate]).map(x => x.toFixed(2)).join(' / '),
              r.pay.toFixed(2),
              r.out.map(outText).join('; '),
              [].concat(...r.fixed.map(fixLines)).join('; '),
            ]),
          ]),
        );
      box.append(
        h(
          'div',
          { class: 'card' },
          h(
            'div',
            { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Pay period' },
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
                  h('th', null, 'Pay before taxes'),
                ),
              ),
              tb,
            ),
          ),
          h(
            'p',
            null,
            h('b', null, 'Period total: ' + money(f.total)),
            h('span', { class: 'small muted' }, ' before taxes.'),
          ),
          // fixw37 (a06): OK the period's hours, stamped with name and time (staff see it on their hours)
          A.hoursOk && any && per.start <= today() ? A.hoursOk.box(per.start, per.end) : null,
          h(
            'div',
            { class: 'row' },
            h('button', { class: 'btn sm', type: 'button', onclick: csv }, 'Download for payroll (.csv)'),
          ),
          where,
        ),
      );
      // Each person: fixes (before and after) and days out sick or off, so payday questions have answers.
      const notes = f.rows.filter(r => r.fixed.length || r.out.length);
      box.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Fixes and days off this period'),
          notes.length
            ? h(
                'div',
                { class: 'list' },
                notes.map(r =>
                  h(
                    'div',
                    { class: 'item' },
                    h('b', null, r.p.n),
                    ...r.out.map(s => h('div', { class: 'small' }, outText(s))),
                    ...[]
                      .concat(...r.fixed.map(fixLines))
                      .map(t =>
                        h(
                          'div',
                          { class: 'small fixline' },
                          'Time fix, ' + r.p.n.replace(/ \(sample\)$/, '') + ', ' + t,
                        ),
                      ),
                  ),
                ),
              )
            : h('p', { class: 'small muted' }, 'No time fixes and nobody out sick or off this period.'),
        ),
      );
      const sc = sched();
      box.append(
        h(
          'details',
          // Wave 7 (zv311 #3): open while the owner has yet to confirm the schedule, so the owner and the setter see it.
          { class: 'card', open: sc.ok === false ? true : null },
          h('summary', null, 'How these numbers work, and the pay schedule'),
          h(
            'p',
            { class: 'small' },
            'Hours come from the time clock. Overtime is 1.5× pay after 40 hours in a Sunday to Saturday week. ' +
              (['weekly', 'biweekly'].includes(sc.freq)
                ? ''
                : 'A week split between two pay periods: each day is paid in the period it falls in, and overtime starts after the 40th hour of the week. ') +
              'Pay is before taxes; the payroll service takes out taxes.',
          ),
          h('p', { class: 'small' }, h('b', null, 'Pay schedule: '), schedLine()),
          isOwner() && sc.ok === false && sc.by
            ? h(
                'p',
                { class: 'small ppconfirm' },
                h('span', { class: 'chip amber' }, 'Set by ' + plain(sc.by) + ': owner to confirm'),
                ' ',
                h('button', { class: 'btn sm', type: 'button', onclick: confirmSched }, 'Confirm this pay schedule'),
              )
            : null,
          isOwner() ? null : h('p', { class: 'small muted' }, setByLine(sc)),
          isOwner() ? schedForm() : null,
        ),
      );
    });
  }

  // The view sits with the time clock (module shifts), so it is on wherever Timesheets is.
  A.register({
    id: 'shifts',
    name: 'Shifts and time clock',
    what: 'Weekly schedule, store-mode tablet with PINs, clock in and out, timesheets with overtime and a payroll export.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: { payperiod: { t: 'Pay period', ic: '💵', render: view, min: 'manager' } },
  });

  // Today: payday leads the list for managers and the owner.
  if (window.SSAreas && SSAreas.needs)
    SSAreas.needs.unshift(() => {
      if (!isMgr() || !isSet()) return [];
      let per = periodOf(today());
      for (let i = 0; i < 4 && payday(per) !== today(); i++) per = periodOf(addDays(per.start, -1));
      // Wave 7 (zv311 #3): "Payday today" only when the period has hours to pay.
      const hasHours = () => {
        try {
          return !!(S().shifts && S().shifts.v === 1) && figure(per).rows.some(r => r.reg || r.ot || r.off);
        } catch (e) {
          return false;
        }
      };
      return payday(per) === today() && hasHours()
        ? [
            {
              t: 'Payday today: check hours and pay for ' + short(per.start) + ' to ' + short(per.end),
              href: '#/payperiod',
              area: 'people',
            },
          ]
        : [];
    });

  A.payPeriods = {
    FREQ,
    sched,
    setSched,
    isSet,
    periodOf,
    payday,
    payOn,
    movedNote,
    bankHoliday,
    fixedHoliday,
    duePeriod,
    figure,
    guess,
    paidOut,
    outsideOf,
    outPay,
    loggedMonthly,
    splitOf,
    splitBox,
    bridge,
    bridgeChecked,
    span,
  };
})();
