// Pay period (wave 3: zv273, zv263 F4): payday for the whole pay period, not one week at a time.
//   The pay schedule : how often the store pays (every week, every two weeks, twice a month or once a month), the
//                      first day of a period, and payday's distance from the period's end. One copy, kept in the
//                      'pay' area (managers and the owner can read it), so Timesheets, this screen and Payroll agree.
//                      Older Payroll setups kept it in the owner-only 'payroll' area; it moves here once.
//   The screen       : each person's hours, overtime, pay before taxes, time fixes (before and after) and days out
//                      sick or off, a period total, and one file for payroll. Managers see it: they often do payday.
//   Today            : on payday, "Payday today" leads the list for managers and the owner.
// Overtime is by Sunday to Saturday workweek (federal and Wisconsin). For twice a month and once a month, a workweek
// is paid in the period where it ends (its Saturday), the same rule Payroll uses. No tax math here: Payroll and the
// payroll service do that.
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
    const f = FREQ[x.freq] ? x.freq : 'biweekly';
    s.pay.period = {
      freq: f,
      anchor: ['weekly', 'biweekly'].includes(f) ? sunday(x.anchor) : x.anchor,
      lag: Math.max(0, Math.min(31, +x.lag || 0)),
    };
    delete s.payPer;
    A.save();
  }
  const isSet = () => !!sched().anchor;

  // Weekly and every-two-weeks periods start on a Sunday so each workweek sits wholly inside one period.
  function periodOf(iso) {
    const st = sched(),
      f = st.freq;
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
  const payday = per => addDays(per.end, +sched().lag || 0);
  function workweeks(per) {
    // Sundays of the workweeks paid in this period
    const out = [];
    if (['weekly', 'biweekly'].includes(sched().freq)) {
      for (let wk = sunday(per.start); addDays(wk, 6) <= per.end; wk = addDays(wk, 7))
        if (wk >= per.start) out.push(wk);
    } else
      for (let w = sunday(addDays(per.start, -6)); w <= per.end; w = addDays(w, 7)) {
        const sat = addDays(w, 6);
        if (sat >= per.start && sat <= per.end) out.push(w);
      }
    return out;
  }
  const lastPeriod = () => periodOf(addDays(periodOf(today()).start, -1));
  // Until payday has passed, the period to pay is the one that just ended; after that, the one running now.
  const duePeriod = () => (today() <= payday(lastPeriod()) ? lastPeriod() : periodOf(today()));

  // ---------- the numbers for one period ----------
  const X = () => S().shifts || {};
  const team = () => (X().team || {})[site()] || [];
  const rateOf = p => {
    const e = ((S().pay || {}).people || {})[p.id] || {};
    return e.rate != null ? +e.rate : +(p.rate || 0);
  };
  function figure(per) {
    const T = window.SSShifts,
      weeks = workweeks(per),
      from = weeks.length ? weeks[0] : per.start,
      to = weeks.length ? addDays(weeks[weeks.length - 1], 6) : per.end;
    const byWeek = weeks.map(wk => T.weekHours(site(), wk));
    const inRange = d => d >= from && d <= to;
    const punches = ((X().punches || {})[site()] || []).filter(p => inRange(T.dayOf(p.in)));
    const outs = ((X().sched || {})[site()] || []).filter(s => s.out && s.out.who && inRange(s.date));
    const rows = team()
      .filter(p => p.tier !== 'owner')
      .map(p => {
        const rate = rateOf(p);
        let reg = 0,
          ot = 0,
          pay = 0;
        byWeek.forEach(by => {
          const x = T.payFor(rate, by[p.n] || 0);
          reg += x.reg;
          ot += x.ot;
          pay += x.pay;
        });
        const mine = punches.filter(pu => T.whoOf(site(), pu) === p.n);
        return {
          p,
          rate,
          reg,
          ot,
          pay: Math.round(pay * 100) / 100,
          fixed: mine.filter(pu => pu.edits && pu.edits.length).sort((a, b) => a.in.localeCompare(b.in)),
          open: mine.filter(pu => !pu.out),
          out: outs.filter(s => s.out.who === p.n).sort((a, b) => a.date.localeCompare(b.date)),
        };
      })
      .filter(r => r.reg || r.ot || r.out.length || r.fixed.length || !(r.p.left || r.p.leaving));
    return { rows, from, to, total: Math.round(rows.reduce((t, r) => t + r.pay, 0) * 100) / 100 };
  }
  const outText = s =>
    (s.out.why === 'sick' ? 'Out sick' : 'Off') +
    ' ' +
    short(s.date) +
    (s.start && s.end ? ' (shift ' + tShort(s.start) + ' to ' + tShort(s.end) + ')' : '') +
    (s.out.why && s.out.why !== 'sick' ? ': ' + s.out.why : '');
  const fixLines = pu => (window.SSShifts.fixText ? window.SSShifts.fixText(pu) : []);

  // ---------- the pay schedule form ----------
  function schedForm(done) {
    const st = sched();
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
          Object.entries(FREQ).map(([k, t]) => h('option', { value: k, selected: st.freq === k }, t)),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'First day of a pay period (every week or every two weeks: a Sunday)',
        h('input', { type: 'date', name: 'anchor', value: st.anchor || sunday(today()), required: true }),
      ),
      h(
        'label',
        { class: 'f' },
        'Payday: days after the period ends',
        h('input', { type: 'number', name: 'lag', min: '0', max: '31', value: String(st.lag == null ? 5 : st.lag) }),
      ),
      h(
        'p',
        { class: 'small muted' },
        'Wisconsin: pay at least once a month, within 31 days of the work. Most stores pay every two weeks, on the Friday after (5 days).',
      ),
      h('button', { class: 'btn sm', type: 'submit' }, 'Save the pay schedule'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f);
      setSched({ freq: String(d.get('freq')), anchor: String(d.get('anchor')), lag: d.get('lag') });
      toast('Saved. Timesheets and Payroll use this pay schedule.');
      if (done) done();
      A.route();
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
        ? st.lag + ' day' + (+st.lag === 1 ? '' : 's') + ' after the period ends.'
        : 'the last day of the period.')
    );
  };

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
          'Payroll (sending pay to the payroll service) is the owner’s screen: People, then Pay. Download this file and give it to the owner, or to whoever runs payroll.',
        );
    if (!isSet()) {
      box.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'First, the pay schedule'),
          h('p', null, 'How often does the store pay? Pick it once. Timesheets and Payroll use the same one.'),
          h('p', { class: 'small muted' }, 'Not sure? Ask the owner. They can change it later.'),
          schedForm(),
        ),
      );
      return;
    }
    const ready = window.SSShifts ? window.SSShifts.ensure() : Promise.resolve();
    ready.then(() => {
      const per = shown || duePeriod(),
        pd = payday(per),
        due = duePeriod(),
        isDue = per.start === due.start;
      const move = dir => {
        shown = dir < 0 ? periodOf(addDays(per.start, -1)) : periodOf(addDays(per.end, 1));
        A.route();
      };
      const f = figure(per);
      const label =
        per.end >= today() && per.start <= today()
          ? 'This pay period (not over yet)'
          : isDue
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
            label + ': ' + short(per.start) + ' to ' + short(per.end) + ' · payday ' + short(pd),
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
      const any = f.rows.some(r => r.reg || r.ot);
      if (!any && per.end < today())
        box.append(
          h(
            'div',
            { class: 'card tsflags' },
            h(
              'p',
              null,
              h('b', null, 'No hours on the time clock for ' + short(per.start) + ' to ' + short(per.end) + '. '),
              'Did someone forget to clock in? Add the missing times on ',
              h('a', { href: '#/timesheets' }, 'Timesheets'),
              ', or ask them to send a time fix.',
            ),
          ),
        );
      const open = f.rows.filter(r => r.open.length);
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
            h('td', null, r.p.n),
            h('td', null, hrs(r.reg) + ' h'),
            h('td', null, r.ot ? h('span', { class: 'chip amber' }, hrs(r.ot) + ' h') : '0'),
            h('td', null, money(r.rate)),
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
              r.rate.toFixed(2),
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
                      .map(t => h('div', { class: 'small fixline' }, 'Time fix: ' + t)),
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
          { class: 'card' },
          h('summary', null, 'How these numbers work, and the pay schedule'),
          h(
            'p',
            { class: 'small' },
            'Hours come from the time clock. Overtime is 1.5× pay after 40 hours in a Sunday to Saturday week. ' +
              (['weekly', 'biweekly'].includes(sc.freq)
                ? ''
                : 'Paying twice a month or once a month, each week is paid in the period where its Saturday falls. ') +
              'Pay is before taxes; the payroll service takes out taxes.',
          ),
          h('p', { class: 'small' }, h('b', null, 'Pay schedule: '), schedLine()),
          isOwner() ? schedForm() : h('p', { class: 'small muted' }, 'Only the owner can change the pay schedule.'),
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
      return payday(per) === today()
        ? [
            {
              t: 'Payday today: check hours and pay for ' + short(per.start) + ' to ' + short(per.end),
              href: '#/payperiod',
              area: 'people',
            },
          ]
        : [];
    });

  A.payPeriods = { FREQ, sched, setSched, isSet, periodOf, payday, workweeks, duePeriod, figure };
})();
