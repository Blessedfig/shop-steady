// "Could the store run without you?" (Dec 4 2026 review). Makes "a new person learns it in days" measurable: for each
// part of running the store, is it written down, and can someone other than the owner do it alone?
// Built from what the app already knows: skill levels (skills.js), the hand-over book (takeover.js), the cash forecast
// (cashflow.js). Each missing piece is one tap away. Useful for a day off, a vacation, a second store, or selling one day.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head } = A;
  const S = () => A.state();
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;
  const owners = () =>
    (A.teamNow ? A.teamNow() : [])
      .filter(p => p.tier === 'owner')
      .map(p => p.n)
      .concat([A.tierName('owner')]);
  const team = () => (A.teamNow ? A.teamNow() : []);
  // someone other than the owner can do this job alone (level 3+), optionally at least this level
  function covered(task, minTier) {
    if (!A.skills) return [];
    const own = owners(),
      rank = n => {
        const p = team().find(x => x.n === n);
        return p ? A.RANK[p.tier] || 1 : 1;
      };
    return A.skills.coveredBy(task).filter(n => !own.includes(n) && (!minTier || rank(n) >= A.RANK[minTier]));
  }
  const hbFilled = k => {
    try {
      return !!(A.handbook && A.handbook.filled(k));
    } catch (e) {
      return false;
    }
  };
  const cf = () => (S().cashflow || {})[S().site] || {};
  // fixw40 (r06): an owner duty given to someone (Owner duties > Give to) counts. The weekly rhythm holds it, which
  // everyone reads; the owner's other duties stay owner only.
  function given() {
    const hb = ((S().handbook || {})[S().site] || {}).rhythm || [],
      g = A.dutiesGiven ? A.dutiesGiven() : hb.filter(r => r.duty && r.who); // fixw41: only copies that still reach someone
    return {
      t: 'Your daily or weekly jobs are given to someone',
      ok: g.length > 0,
      note: g.length ? g.map(r => r.t + ': ' + r.who).join(' · ') : 'Only you',
      fix: ['Give one away', '#/duties/all'],
    };
  }
  // [area, [check, done(), how to fix (text, href)]]
  function checks() {
    const job = (task, t, minTier) => {
      const who = covered(task, minTier);
      return {
        t: t,
        ok: who.length > 0,
        two: who.length > 1,
        note: who.length ? 'Can do it alone: ' + who.join(', ') : 'Only you',
        fix: ['Sign someone off', '#/skills'],
      };
    };
    return [
      [
        'Opening and closing',
        [
          job('opening', 'Someone else can open'),
          job('closing', 'Someone else can close'),
          ...(A.drawerOn() ? [job('drawer', 'Someone else counts the drawer')] : []),
          {
            t: 'Opening and closing steps are written down',
            ok: hbFilled('openclose'),
            fix: ['Make the checklist yours', '#/checklists'],
          },
        ],
      ],
      [
        'Customers',
        [
          job('returns', 'Someone else handles returns'),
          job('specialorders', 'Someone else takes special orders'),
          {
            t: 'Your regulars are written down',
            ok: hbFilled('regulars'),
            fix: ['Add your regulars', '#/handover/regulars'],
          },
        ],
      ],
      [
        'Stock',
        [
          job('receiving', 'Someone else checks in deliveries'),
          job('ordering', 'Someone else can place the order', 'lead'),
          {
            t: 'How each vendor works is written down',
            ok: hbFilled('vendors'),
            fix: ['Write down your vendors', '#/handover/vendors'],
          },
        ],
      ],
      [
        'People',
        [
          job('schedule', 'Someone else can make the schedule', 'lead'),
          given(),
          {
            t: 'Who to call when something breaks is written down',
            ok: hbFilled('calls'),
            fix: ['Add who to call', '#/handover/calls'],
          },
        ],
      ],
      [
        'Money',
        [
          job('money', 'Someone else reads the Monday money check', 'manager'),
          {
            t: 'Bills and due dates are in the cash forecast',
            ok: !!(cf().bills && cf().bills.length),
            fix: ['Add your bills', '#/cashflow'],
          },
          {
            t: 'Payroll can run without you',
            ok: covered('payroll').length > 0,
            note: 'Many owners keep this one; a payroll service that runs on its own counts too',
            fix: ['Sign someone off', '#/skills'],
          },
        ],
      ],
    ];
  }
  function score() {
    const all = checks().flatMap(([, c]) => c);
    return { done: all.filter(c => c.ok).length, total: all.length };
  }
  const VERDICT = p =>
    p >= 0.85
      ? ['Yes, for two weeks', 'Your team can run the store and the rest is written down.']
      : p >= 0.55
        ? ['Mostly', 'The everyday runs without you; a few things still need you.']
        : p >= 0.25
          ? ['Partly', 'Routine days work, but several key jobs still depend on you.']
          : ['Not yet', 'Most of the store still lives in your head. Every step below takes that weight off you.'];

  function view(v) {
    v.append(
      head(
        'People',
        'Could the store run without you?',
        'For a day off, a vacation, a second store, or selling one day. Each check is either written down or someone else can do it alone.',
      ),
    );
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'This check'));
      return;
    }
    const chargeNow = () => ((((S().handbook || {})[S().site] || {}).away || {}).charge || '').trim();
    const sc = score(),
      p = sc.total ? sc.done / sc.total : 0,
      [verdict, line] = VERDICT(p);
    v.append(
      h(
        'div',
        { class: 'card indep' },
        h('p', { class: 'indepbig' }, verdict),
        h('p', null, line),
        h(
          'div',
          { class: 'meter', role: 'img', 'aria-label': sc.done + ' of ' + sc.total + ' checks done' },
          h('i', { style: 'width:' + Math.round(p * 100) + '%' }),
        ),
        h('p', { class: 'small muted' }, sc.done + ' of ' + sc.total + ' checks done.'),
        // fixw40 (r06): going away? one tap to who's in charge and the dates
        S().tier === 'owner' && A.VIEWS.away && A.viewOn('away')
          ? h(
              'p',
              { class: 'small goinglink' },
              // fixp13 (p30): once someone is picked, this says who instead of asking again
              chargeNow() ? chargeNow() + ' is in charge when you are away. ' : 'Going away? ',
              h('a', { href: '#/away/going' }, chargeNow() ? 'Change ›' : "Pick who's in charge ›"),
            )
          : null,
      ),
    );
    // the next three steps, so it's never a wall of red
    const todo = checks()
      .flatMap(([a, c]) => c.filter(x => !x.ok).map(x => Object.assign({ a }, x)))
      .slice(0, 3);
    if (todo.length)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Do these next'),
          h(
            'ol',
            null,
            todo.map(x => h('li', null, x.t + ' ', h('a', { href: x.fix[1] }, x.fix[0]))),
          ),
        ),
      );
    checks().forEach(([area, list]) => {
      const n = list.filter(x => x.ok).length;
      v.append(
        h(
          'details',
          { class: 'card indeparea' },
          h(
            'summary',
            null,
            h('b', null, area),
            h(
              'span',
              { class: 'chip ' + (n === list.length ? 'calm' : n ? 'amber' : 'grey') },
              n + ' of ' + list.length,
            ),
          ),
          h(
            'ul',
            { class: 'setuplist' },
            list.map(x =>
              h(
                'li',
                null,
                h(
                  'span',
                  { class: 'done' + (x.ok ? '' : ' todo') },
                  h('span', { class: 'tick', 'aria-hidden': 'true' }, x.ok ? '✓' : ''),
                  h(
                    'span',
                    null,
                    x.t,
                    h('span', { class: 'sr' }, x.ok ? ' (yes)' : ' (not yet)'),
                    x.note ? h('span', { class: 'small muted' }, ' · ' + x.note) : null,
                    !x.ok ? [' · ', h('a', { href: x.fix[1] }, x.fix[0])] : null,
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    });
    v.append(
      h(
        'p',
        { class: 'small muted' },
        'Tip: a job counts once a store manager has watched someone do it alone (What I can do). Two people per job is even better: sick days happen.',
      ),
    );
  }
  A.register({
    id: 'independence',
    name: 'Run without you',
    what: 'How much of the store depends on the owner: written down, and who else can do each job alone.',
    tiers: ['manager', 'owner'],
    views: {
      independence: {
        t: 'Could it run without you?',
        ic: '🏝️',
        render: view,
        area: 'people',
        group: 'Training and files',
      },
    },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('independence')) t.modules.push('independence');
  });
  A.independence = { score };
})();
