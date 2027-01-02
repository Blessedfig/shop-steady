// This year next to last year (#/yearsofar), from the year run (Jan 2027): "did we do better than last year?" needed
// Tax year opened twice and a calculator, and a new manager could not see the year at all.
// Month by month, both years in dollars, and one total for the months that are over in both. A month still going is
// shown and left out of the total. Managers see the sales typed or rung up this year; last year's month totals and the
// profit come from the tax books, which are the owner's (#/books, books_years is owner-only on the server).
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, isoDay, addDays, money } = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const isMgr = () => ['manager', 'owner'].includes(S().tier);
  const r2 = n => Math.round(n * 100) / 100;
  const whole = n => (n < 0 ? '−' : '') + '$' + Math.round(Math.abs(n)).toLocaleString('en-US');
  const mName = k => new Date(k + '-15T12:00:00').toLocaleString('en-US', { month: 'long' });
  let pick = null; // the year shown, kept only while the screen is open
  window.addEventListener('hashchange', () => {
    if (!/^#\/yearsofar/.test(location.hash)) pick = null;
  });
  // {months: {k: {sales, profit}}, owner} for one year
  async function yearOf(y) {
    const out = {};
    if (isOwner() && A.books && A.books.compute) {
      const c = await A.books.compute(y, S().site);
      (c.months || []).forEach(m => {
        if (m.sales != null) out[m.k] = { sales: +m.sales || 0, profit: A.books.monthProfit(c, m).profit };
      });
      // months with no rent in them, when rent is usual: the profit reads too high until it is added
      const G = A.daySales && A.daySales.gapLine,
        t = isoDay(new Date()).slice(0, 7),
        gaps = G
          ? (c.months || [])
              .filter(m => m.sales != null && m.k < t)
              .map(m => G(m.k, /rent|mortgage/i, () => !!(m.costs && m.costs.rentTypedBy && m.costs.rentTypedBy.counts)))
              .filter(Boolean)
          : [];
      return { m: out, gaps };
    }
    A.daySales.typed(y + '-01-01', y + 1 + '-01-01', S().site).forEach(x => {
      const k = x.d.slice(0, 7);
      (out[k] = out[k] || { sales: 0, profit: null }).sales += x.net;
    });
    return { m: out, gaps: [] };
  }
  // both years side by side: {y, rows, full: {n, a, b, pct, pa, pb}, now, soFar, last}
  async function compareYears(y) {
    const t = isoDay(new Date()),
      [a, b] = [await yearOf(y), await yearOf(y - 1)],
      rows = [];
    for (let i = 1; i <= 12; i++) {
      const mm = String(i).padStart(2, '0'),
        k = y + '-' + mm,
        // the month still going, unless today is its last day and today's sales are in
        going = k === t.slice(0, 7) && !(addDays(t, 1).slice(0, 7) !== k && A.daySales.typed(t, addDays(t, 1), S().site).length);
      if (k > t.slice(0, 7)) break;
      rows.push({ k, a: a.m[k] || null, b: b.m[y - 1 + '-' + mm] || null, going });
    }
    const both = rows.filter(r => r.a && r.b && !r.going),
      sum = (l, who, f) => r2(l.reduce((n, r) => n + (+r[who][f] || 0), 0)),
      sa = sum(both, 'a', 'sales'),
      sb = sum(both, 'b', 'sales'),
      hasP = isOwner() && both.length && both.every(r => r.a.profit != null && r.b.profit != null);
    return {
      y,
      rows,
      gaps: a.gaps,
      soFar: r2(rows.reduce((n, r) => n + (r.a ? r.a.sales : 0), 0)),
      last: r2(Object.values(b.m).reduce((n, x) => n + x.sales, 0)),
      lastN: Object.keys(b.m).length,
      full: both.length
        ? {
            n: both.length,
            from: both[0].k,
            to: both[both.length - 1].k,
            a: sa,
            b: sb,
            pct: sb > 0 ? Math.round((sa / sb - 1) * 1000) / 10 : null,
            pa: hasP ? sum(both, 'a', 'profit') : null,
            pb: hasP ? sum(both, 'b', 'profit') : null,
          }
        : null,
    };
  }
  const spanSay = f => (f.n === 1 ? mName(f.from) : f.n === 12 ? 'The whole year' : mName(f.from) + ' to ' + mName(f.to));
  const pctSay = p => (p == null ? '' : p === 0 ? 'the same' : (p > 0 ? 'up ' : 'down ') + Math.abs(p) + '%');
  // one sentence, for Ask the app
  async function say() {
    const t = isoDay(new Date()),
      y = +t.slice(0, 4),
      c = await compareYears(y);
    if (!c.full && !(c.soFar > 0)) return null;
    return (
      y + ' so far: ' + money(c.soFar) + ' in sales. ' +
      (c.full
        ? spanSay(c.full) + ': ' + money(c.full.a) + ', against ' + money(c.full.b) + ' in the same months of ' + (y - 1) + ' (' + pctSay(c.full.pct) + ').'
        : isOwner()
          ? 'No finished month has sales in both years yet.'
          : "Last year's months are in the owner's tax books.")
    );
  }
  async function view(v) {
    v.append(head('Money · ' + A.site().name, 'This year next to last year', 'Sales month by month, both years in dollars.'));
    if (!isMgr()) return v.append(A.needLevel('manager', 'This year next to last year'));
    const t = isoDay(new Date()),
      y0 = +t.slice(0, 4),
      y = pick || (t.slice(5, 7) === '01' ? y0 - 1 : y0),
      box = h('div', { class: 'ysf' }, h('p', { class: 'muted' }, 'Adding it up…'));
    v.append(
      h(
        'label',
        { class: 'f' },
        'Year ',
        h(
          'select',
          { 'aria-label': 'Year', onchange: e => ((pick = +e.target.value), A.route()) },
          [y0, y0 - 1, y0 - 2].map(n => h('option', { value: n, selected: n === y || null }, String(n))),
        ),
      ),
      box,
    );
    let c;
    try {
      c = await compareYears(y);
    } catch (e) {
      box.replaceChildren(h('p', { class: 'msg warn' }, 'Could not add this up just now. Check the internet and open it again.'));
      return;
    }
    const f = c.full,
      own = isOwner(),
      hasLast = c.rows.some(r => r.b);
    box.replaceChildren(
      h(
        'div',
        { class: 'card ysfhead' },
        f
          ? [
              h('h2', null, spanSay(f) + ': ' + (f.pct == null ? whole(f.a) : f.pct === 0 ? 'the same sales as ' + (y - 1) : pctSay(f.pct) + ' on ' + (y - 1))),
              h('p', null, h('b', null, money(f.a)), ' in sales in ' + y + ', ', h('b', null, money(f.b)), ' in the same months of ' + (y - 1) + ': ' + (f.a >= f.b ? money(r2(f.a - f.b)) + ' more.' : money(r2(f.b - f.a)) + ' less.')),
              f.pa != null
                ? h('p', { class: 'ysfprofit' }, 'Estimated profit, same months: ', h('b', null, whole(f.pa)), ' in ' + y + ', ', h('b', null, whole(f.pb)), ' in ' + (y - 1) + '. ', h('span', { class: 'small muted' }, 'Before income tax, and only as full as the costs logged in each year.'))
                : null,
              f.pa != null ? c.gaps : null,
            ]
          : [
              h('h2', null, y + ': ' + whole(c.soFar) + ' in sales' + (y === y0 ? ' so far' : '')),
              h('p', { class: 'small' }, own ? 'No finished month has sales in both years yet.' : "Last year's months are in the owner's tax books, so only this year shows here."),
            ],
        own && y >= y0 - 1 && c.lastN < 12 && hasLast === false
          ? h('p', { class: 'small' }, 'Type ' + (y - 1) + "'s monthly sales on ", h('a', { href: '#/books' }, 'Tax year'), ' (from your return or register) to compare.')
          : null,
      ),
      h(
        'div',
        { class: 'card' },
        h(
          'div',
          { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Sales by month' },
          h(
            'table',
            { class: 't' },
            h('thead', null, h('tr', null, h('th', null, 'Month'), h('th', null, String(y)), hasLast ? h('th', null, String(y - 1)) : null, hasLast ? h('th', null, 'Change') : null)),
            h(
              'tbody',
              null,
              c.rows.map(r =>
                h(
                  'tr',
                  null,
                  h('td', null, mName(r.k) + (r.going ? ' (so far)' : '')),
                  h('td', null, r.a ? money(r2(r.a.sales)) : '—'),
                  hasLast ? h('td', null, r.b ? money(r2(r.b.sales)) + (r.going ? ' (whole month)' : '') : '—') : null,
                  hasLast ? h('td', null, r.a && r.b && !r.going && r.b.sales > 0 ? pctSay(Math.round((r.a.sales / r.b.sales - 1) * 1000) / 10) : '—') : null,
                ),
              ),
              h(
                'tr',
                null,
                h('th', { scope: 'row' }, y === y0 ? 'So far' : 'Year'),
                h('td', null, h('b', null, money(c.soFar))),
                hasLast ? h('td', null, h('b', null, money(c.last)), y === y0 ? ' (whole year)' : '') : null,
                hasLast ? h('td') : null,
              ),
            ),
          ),
        ),
        c.rows.some(r => r.going) ? h('p', { class: 'small muted' }, 'A month still going is left out of the comparison at the top.') : null,
        h('p', { class: 'small' }, own ? [h('a', { href: '#/books' }, 'Tax year: costs and profit by month ›'), ' · '] : null, h('a', { href: '#/season' }, 'Last holiday season ›'), ' · ', h('a', { href: '#/sales' }, "Today's sales ›")),
      ),
    );
  }
  A.yearSay = say;
  A.compareYears = compareYears;
  A.register({
    id: 'yearsofar',
    name: 'This year next to last year',
    what: 'Sales month by month, this year and last year in dollars, with one total for the months that are over in both. Managers see this year; the owner sees both, and profit.',
    tiers: ['manager', 'owner'],
    views: {
      yearsofar: { t: 'This year next to last year', ic: '📆', render: view, area: 'money', group: "How it's going", min: 'manager' },
    },
  });
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => {
    if (t.modules && !t.modules.includes('yearsofar')) t.modules.push('yearsofar');
  });
  if (window.SSWhy)
    Object.assign(SSWhy.screens, {
      yearsofar: ['The same months, a year apart, show whether the store is growing. One good week does not.', 'decisions'],
    });
  const B = window.SSBasicsData;
  if (B) B.learnAt = Object.assign(B.learnAt || {}, { yearsofar: ['records', 'pivot'] });
  if (A.addScreenTips)
    A.addScreenTips({ yearsofar: 'Read the top line first. It counts only the months that are over in both years.' });
})();
