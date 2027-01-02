// Owner inbox on Home: every message from the team in one list, newest first. Team voice posts and check-ins,
// notes, "not done" reports and customer notes. The owner marks each one seen (or all at once).
// The person who sent it sees checkmarks next to their own posts:
//   ✓  Sent       the shared copy on the server has it (other devices can see it)
//   ✓✓ Seen       the owner marked it seen, with the time
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, toast } = A;
  const S = () => A.state();
  const STAFF = {
    idea: 'Idea',
    concern: 'Concern',
    want: 'Needs or wants',
    gripe: 'Gripe',
    question: 'Question',
    praise: 'Shout-out',
  };
  const NOTE = {
    update: 'Shift log',
    customer: 'Customer note',
    incident: 'Incident',
    staff: 'Employee file',
    task: 'Task not done',
    vendor: 'Vendor note',
    owner: 'Note to the owner',
  };
  const CUST = {
    asked: 'Customer asked for',
    passed: 'Customer passed on',
    disliked: 'Customer disliked',
    praised: 'Customer praised',
    question: 'Customer question',
  };
  const DAYS = 45;

  // every message, with where it lives (shared area) so the sender's checkmarks can tell if it reached the server
  function items() {
    const s = S(),
      site = s.site,
      since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10),
      out = [];
    const vo = s.voice || {};
    (vo.staff || []).forEach(x =>
      out.push({
        key: 'voice',
        x,
        at: x.at,
        kind: STAFF[x.kind] || 'Team voice',
        text: x.what,
        by: x.anon ? 'Anonymous' : x.by,
        href: '#/teamvoice',
      }),
    );
    (vo.checkins || []).forEach(x =>
      out.push({
        key: 'voice',
        x,
        at: x.at,
        kind: 'Check-in',
        text: (x.score ? 'Score ' + x.score + '/5. ' : '') + (x.a || []).filter(Boolean).join(' · '),
        by: x.by || 'Anonymous',
        href: '#/teamvoice',
      }),
    );
    (vo.cust || []).forEach(x =>
      out.push({
        key: 'voice',
        x,
        at: x.at,
        kind: CUST[x.kind] || 'Customer note',
        text: x.what,
        by: x.by,
        href: '#/custvoice',
      }),
    );
    (Array.isArray(s.staffnotes) ? s.staffnotes : []).forEach(x =>
      out.push({
        key: 'staffnotes',
        x,
        at: x.at,
        kind: NOTE[x.kind] || 'Note',
        text: (x.about ? x.about + ': ' : '') + x.text,
        by: x.by,
        href: '#/notes',
      }),
    );
    (Array.isArray(s.notes) ? s.notes : []).forEach(x =>
      out.push({
        key: 'notes',
        x,
        at: x.at,
        kind: NOTE[x.kind] || 'Note',
        text: (x.about ? x.about + ': ' : '') + x.text,
        by: x.by,
        href: '#/notes',
      }),
    );
    ((s.shifts && s.shifts.reports) || []).forEach(x =>
      out.push({
        key: 'shifts',
        x,
        at: x.at || x.date,
        kind: x.kind === 'repair' ? 'Repair' : 'Not done',
        text: x.task + (x.note ? ' · ' + x.note : ''),
        by: x.by,
        href: '#/checklists',
      }),
    );
    return out
      .filter(i => i.x && i.x.site === site && String(i.at || '') >= since)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  const when = at => (/T/.test(at || '') ? A.fmtTime(at) : A.fmtDate(at));
  const markSeen = list => {
    const t = new Date().toISOString(),
      by = A.me();
    list.forEach(i => {
      i.x.seen = { at: t, by };
    });
    A.save();
  };

  // sender side: checkmarks for one record in a shared area
  A.delivery = (key, x) => {
    const sent = A.demo || !A.sync || !A.sync.onServer ? true : A.sync.onServer(key, x.id);
    return h(
      'span',
      { class: 'small muted delivery' },
      x.seen
        ? h('span', { class: 'chip calm', title: 'Seen by the owner' }, '✓✓ Seen ' + A.fmtTime(x.seen.at))
        : sent
          ? h('span', { class: 'chip grey', title: 'Sent: on the shared copy' }, '✓ Sent')
          : h('span', { class: 'chip amber', title: 'Saved on this device, sends when online' }, 'Sending…'),
    );
  };

  A.ownerHooks.unshift(v => {
    const all = items(),
      unseen = all.filter(i => !i.x.seen),
      shown = (S().inboxAll ? all : unseen).slice(0, 40);
    const card = h(
      'div',
      { class: 'card', id: 'inboxcard' },
      h(
        'h2',
        null,
        'Inbox',
        unseen.length ? h('span', { class: 'chip amber', style: 'margin-left:.5rem' }, unseen.length + ' new') : null,
      ),
      h(
        'p',
        { class: 'small muted' },
        'Every message from the team. Mark each one seen; the person who sent it sees ✓✓.',
      ),
    );
    card.append(
      shown.length
        ? h(
            'div',
            { class: 'list' },
            shown.map(i =>
              h(
                'div',
                { class: 'item' },
                h(
                  'span',
                  { class: 'small muted' },
                  h('b', null, i.kind),
                  ' · ' + (i.by || 'Someone') + ' · ' + when(i.at),
                ),
                h('p', null, i.text),
                h(
                  'div',
                  { class: 'row' },
                  h('a', { class: 'small', href: i.href }, 'Open'),
                  i.x.seen
                    ? h('span', { class: 'chip calm' }, '✓✓ Seen')
                    : h(
                        'button',
                        {
                          class: 'btn sm',
                          type: 'button',
                          onclick: () => {
                            markSeen([i]);
                            A.route();
                          },
                        },
                        '✓ Seen',
                      ),
                ),
              ),
            ),
          )
        : h('p', { class: 'muted' }, all.length ? 'All caught up.' : 'No messages yet.'),
    );
    card.append(
      h(
        'div',
        { class: 'row' },
        unseen.length > 1
          ? h(
              'button',
              {
                class: 'btn quiet sm',
                type: 'button',
                onclick: () => {
                  markSeen(unseen);
                  toast('All marked seen');
                  A.route();
                },
              },
              'Mark all seen',
            )
          : null,
        h(
          'button',
          {
            class: 'linkbtn small',
            type: 'button',
            onclick: () => {
              S().inboxAll = !S().inboxAll;
              A.save(true);
              A.route();
            },
          },
          S().inboxAll ? 'Show only new' : 'Show seen ones too',
        ),
      ),
    );
    v.append(card);
  });

  // ---------- Changes (wave 7: zv306 #1, zv314 #3) ----------
  // "While you were away": one list of who changed what, newest first, from records the app already keeps: time fixes
  // and added clock-ins (punch edits), pay and PIN changes, people added, private notes, drawer reasons and corrections,
  // store rules, and (signed in) logins and settings from the server's change log. Owner and managers; a private note
  // to the owner shows to the owner only. Never the contents of pay or PINs beyond the rate itself.
  const bare = n => String(n || '').replace(/ \(sample\)$/, '');
  const first = n => bare(n).split(/[ @]/)[0].toLowerCase();
  // fixp8 (p19): "Who" listed the owner twice, by name and by login email. This login's email is this person's name.
  const whoOf = n => {
    const b = bare(n),
      em = String(A.myEmail || '').toLowerCase();
    return em && b.toLowerCase() === em ? bare(A.me()) : b;
  };
  const samePer = (a, b) => a === b || (A.samePerson ? A.samePerson(a, b) : first(a) === first(b));
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;
  const dayOf = t => A.fmtDate(A.dayOf(t));
  const tm = t => A.clockAt(t);
  // Dec 27 (a09): "(was 12:02 PM)" read as a moved start when the clock-out was what was missing. Name the end that changed.
  // now: what this edit made (the next edit's "was", or the punch as it is).
  function fixLine(p, e, now) {
    const w = e.was || {},
      on = bare(p.who) + ' on ' + dayOf(w.in || p.in),
      noOut = !w.out || w.out === w.in,
      inMoved = w.in && now.in && w.in !== now.in;
    if (noOut && now.out && now.out !== now.in)
      return (
        'Added missing clock-out ' +
        tm(now.out) +
        ' for ' +
        on +
        (inMoved
          ? ' (clock-in moved from ' + tm(w.in) + ' to ' + tm(now.in) + ')'
          : ' (clock-in ' + tm(w.in) + ' kept)')
      );
    const parts = [];
    if (inMoved) parts.push('clock-in ' + tm(w.in) + ' → ' + tm(now.in));
    if (!noOut && now.out && w.out !== now.out) parts.push('clock-out ' + tm(w.out) + ' → ' + tm(now.out));
    return parts.length
      ? 'Changed ' + parts.join(', ') + ' for ' + on
      : (w.brk !== undefined ? 'Fixed the break for ' : 'Checked the time for ') + on;
  }
  function changes() {
    const s = S(),
      site = s.site,
      out = [],
      add = (at, by, t, href, kind) => at && out.push({ at, by: whoOf(by) || 'Someone', t, href, kind });
    const x = s.shifts || {},
      team = (x.team || {})[site] || [];
    ((x.punches || {})[site] || []).forEach(p => {
      (p.edits || []).forEach((e, i, all) =>
        add(
          e.at,
          e.by,
          fixLine(p, e, (all[i + 1] || {}).was || p) + (e.why ? ': ' + e.why : ''),
          '#/timesheets',
          'time',
        ),
      );
      if (p.added)
        add(
          p.added.at,
          p.added.by,
          'Added a clock-in for ' + bare(p.who) + ' on ' + dayOf(p.in) + (p.added.why ? ': ' + p.added.why : ''),
          '#/timesheets',
          'time',
        );
    });
    // Wave 10 (zv332 #4): sick and time-off records, and shift adds and removes (shifts.js keeps the log)
    const OUT = { sick: 'out sick', off: 'off', other: 'out' };
    ((x.away || {})[site] || []).forEach(r =>
      add(
        r.at,
        r.by,
        'Marked ' + bare(r.who) + ' ' + (OUT[r.why] || 'out') + ' on ' + dayOf(r.date),
        '#/timesheets',
        'time',
      ),
    );
    ((x.log || {})[site] || []).forEach(l => add(l.at, l.by, l.t, '#/schedule', 'time'));
    // The year run: last October's payroll was changed in April and this list never said so
    if (['manager', 'owner'].includes(S().tier))
      (Array.isArray(s.exp) ? s.exp : [])
        .filter(x => x.site === site)
        .forEach(x =>
          (x.log || []).forEach(l => {
            const was = l.was || {},
              now = l.now || {},
              p = [];
            if (now.amt != null) p.push(A.money(+was.amt || 0) + ' to ' + A.money(+now.amt || 0));
            if (now.date) p.push('from ' + A.fmtDate(was.date) + ' to ' + A.fmtDate(now.date));
            if (now.cat) p.push(was.cat + ' to ' + now.cat);
            add(
              l.at,
              l.by,
              'Changed the ' + x.cat + ' expense of ' + A.fmtDate(x.date) + ': ' + (p.join(', ') || 'its words'),
              '#/expenses/m.' + String(x.date).slice(0, 7),
              'money',
            );
          }),
        );
    team.forEach(p => {
      if (p.added) add(p.added.at, p.added.by, 'Added ' + bare(p.n) + ' to the team', '#/team', 'people');
      if (p.pinSet && !(p.added && Math.abs(new Date(p.pinSet.at) - new Date(p.added.at)) < 6e4))
        add(p.pinSet.at, p.pinSet.by, 'Set a new PIN for ' + bare(p.n), '#/team', 'people');
      ((((s.pay || {}).people || {})[p.id] || {}).log || []).forEach(e =>
        add(
          e.at,
          e.by,
          'Changed pay for ' +
            bare(p.n) +
            ': ' +
            A.money(e.was) +
            ' to ' +
            A.money(e.now) +
            ' an hour' +
            (e.from ? ' from ' + A.fmtDate(e.from) : '') + // Dec 28 (a09): the day the new rate starts
            (e.undone ? ' (put back by ' + bare(e.undone.by) + ')' : ''),
          '#/team',
          'pay',
        ),
      );
    });
    (Array.isArray(s.staffnotes) ? s.staffnotes : [])
      .filter(n => n.site === site)
      .forEach(n => {
        if (n.kind === 'owner') {
          if (S().tier === 'owner')
            add(n.at, n.by, 'Wrote you a private note' + (n.seen ? '' : ' (not read yet)'), '#/handoff', 'note');
        } else add(n.at, n.by, 'Wrote an employee file note' + (n.about ? ' about ' + n.about : ''), '#/notes', 'note');
      });
    const st = s.till && s.till.sites && s.till.sites[site];
    if (st) {
      Object.keys(st.missFix || {}).forEach(d =>
        (st.missFix[d] || [])
          .filter(Boolean)
          .forEach(f =>
            add(
              f.at,
              f.by,
              (f.kind === 'late'
                ? 'Added a late drawer count for ' + dayOf(d) + ': ' + A.money(f.amt)
                : 'Gave a reason for no drawer count on ' + dayOf(d)) +
                ' (' +
                f.why +
                ')',
              '#/drawerlog',
              'drawer',
            ),
          ),
      );
      (st.sessions || []).forEach(z =>
        (Array.isArray(z.fixes) ? z.fixes : []).forEach(f =>
          add(
            f.at,
            f.by,
            'Corrected the drawer count-' +
              f.field +
              ' for ' +
              bare(z.who) +
              ': ' +
              A.money(f.was) +
              ' to ' +
              A.money(f.now) +
              ' (' +
              f.why +
              ')',
            '#/drawerlog',
            'drawer',
          ),
        ),
      );
    }
    // fixw40 (r09): the owner's setting changes: limits (this store), payroll service and pay schedule (owner only)
    ((((s.handbook || {})[site] || {}).away || {}).log || []).forEach(e => add(e.at, e.by, e.t, '#/away', 'settings'));
    if (S().tier === 'owner') {
      (((s.payroll || {}).settings || {}).log || []).forEach(e => add(e.at, e.by, e.t, '#/payrollsetup', 'settings'));
      ((s.pay || {}).setLog || []).forEach(e => add(e.at, e.by, e.t, '#/payrollsetup', 'settings'));
      // fixw41: Received or Damaged changed on a shipment after check-in (receive.js A.shipFix), owner only
      if (A.shipFix)
        (s.receiving || [])
          .filter(x => x.site === site)
          .forEach(x =>
            (Array.isArray(x.fixLog) ? x.fixLog : []).forEach(e =>
              add(
                e.at,
                e.by,
                'Changed shipment ' + x.ven + (x.ref ? ' ' + x.ref : '') + ' after check-in: ' + A.shipFix.say(e),
                '#/shipment/' + x.id,
                'stock',
              ),
            ),
          );
    }
    (((s.handbook || {})[site] || {}).rules || []).forEach(
      r => r && !r.draft && add(r.at, r.by, 'Wrote a store rule: ' + r.rule, '#/rules', 'rules'),
    );
    return out.filter(c => /T/.test(c.at)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  A.changesList = changes;
  // Server rows (signed in): logins, PINs, settings. Plain words from safety.js (A.changeWords).
  const TBL = {
    desk_members: 'a login',
    desk_pins: 'a tablet PIN',
    security_settings: 'a sign-in safety setting',
    store_facts: 'store facts',
    business_profile: 'business details',
    shopify_conn: 'the Shopify connection',
    phone_settings: 'the phone line',
  };
  const OP = { insert: 'Added', update: 'Changed', delete: 'Removed', restore: 'Put back' };
  let server = null;
  function loadServer() {
    if (A.demo || !A.sb || A.myRole !== 'owner' || server) return;
    server = [];
    A.sb.rpc('audit_recent', { p_limit: 80, p_tbl: null, p_ref: null }).then(({ data, error }) => {
      if (error) return;
      const W = A.changeWords || { plainWho: a => a, plainRef: r => r };
      server = (data || [])
        .filter(r => TBL[r.tbl] || r.note)
        .map(r => ({
          at: r.at,
          by: whoOf(W.plainWho(r.actor)),
          t:
            (OP[r.op] || r.op) +
            ' ' +
            (TBL[r.tbl] || W.plainRef(r.ref)) +
            (r.note === 'big removal' ? ' (a lot was taken out)' : '') +
            // wave 10 (zv335 #3): say what changed, in counts
            (r.tbl === 'app_docs' && W.counted && W.counted(r) ? ': ' + W.counted(r) : ''),
          href: '#/safety',
          kind: 'settings',
        }));
      if (/^#\/changes/.test(location.hash)) A.route();
    });
  }
  const allChanges = () =>
    changes()
      .concat(server || [])
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  // When the owner last opened the app: two days or more away gives "Changes while you were away" on Today.
  const LAST = 'shop-steady-last-open',
    AWAY = 'ss-away-from';
  A.awayFrom = () => {
    try {
      const had = sessionStorage.getItem(AWAY);
      if (had !== null) return had || null;
      const prev = +localStorage.getItem(LAST) || 0,
        from = prev && Date.now() - prev >= 2 * 864e5 ? new Date(prev).toISOString() : '';
      localStorage.setItem(LAST, String(Date.now()));
      sessionStorage.setItem(AWAY, from);
      return from || null;
    } catch (e) {
      return null;
    }
  };
  const notMine = c => first(c.by) !== first(A.me());
  A.changesLine = () => {
    if (S().tier !== 'owner') return null;
    const from = A.awayFrom();
    if (!from) return null;
    const n = allChanges().filter(c => c.at >= from && notMine(c)).length;
    return h(
      'p',
      { class: 'card soft awayline' },
      h('a', { href: '#/changes' }, h('b', null, 'Changes while you were away: ' + n), ' ›'),
      n ? null : h('span', { class: 'small muted' }, ' Nothing was changed.'),
    );
  };
  // "From your team": private notes and the Inbox, as links for the owner's one "Waiting on you" line on Today
  // (glance.js A.inboxLine). fixp9 (p19): counts of 0 are left out there; Asked of you is counted by that line.
  A.teamParts = () => {
    if (S().tier !== 'owner') return [];
    const notes = (Array.isArray(S().staffnotes) ? S().staffnotes : []).filter(
        n => n.kind === 'owner' && n.site === S().site && !n.seen,
      ),
      from = [...new Set(notes.map(n => bare(n.by)))],
      bits = [];
    if (notes.length)
      bits.push(
        h(
          'a',
          { href: '#/handoff' },
          notes.length + ' private note' + (notes.length > 1 ? 's' : '') + ' from ' + from.join(' and '),
        ),
      );
    // w28 (a06): the Inbox sat at the bottom of a long Today, under a closed "More on Today". One line here opens it.
    // (Not while Quick start or a first-days plan holds Today: More on Today, with the Inbox, isn't drawn then.)
    const inOn = !(A.quickStartLeft && A.quickStartLeft()) && !(window.SSRamp && SSRamp.focusing && SSRamp.focusing()),
      nIn = items().filter(i => !i.x.seen).length,
      toInbox = e => {
        const c = document.getElementById('inboxcard'),
          d = c && c.closest('details');
        if (!c) return;
        e.preventDefault();
        if (d) d.open = true;
        c.scrollIntoView({ block: 'start' });
      };
    if (inOn && nIn)
      bits.push(h('a', { href: '#/home', class: 'inboxline', onclick: toInbox }, 'Inbox: ' + nIn + ' new'));
    return bits;
  };
  let days = 7;
  const bareNm = n => String(n || '').replace(/ \(sample\)$/, '');
  // The year run: "what did Priya do since she started" said "0 changes on record" about three weeks of work. This list is
  // only corrections, so one person's view also counts what they did, each with the screen that shows it.
  function workCard(who, since) {
    const s = S(),
      site = s.site,
      by = n => n && samePer(n, who),
      day = A.isoDay(new Date(since)),
      SH = window.SSShifts,
      p = (((s.shifts || {}).team || {})[site] || []).find(x => samePer(bareNm(x.n), who)),
      mins =
        p && SH && SH.minutesOf && SH.keyOf
          ? (((s.shifts || {}).punches || {})[site] || [])
              .filter(q => q.in >= since && q.out && SH.whoKey(site, q) === SH.keyOf(p))
              .reduce((t, q) => t + SH.minutesOf(q), 0)
          : 0,
      n = l => (l || []).filter(Boolean).length,
      wants = n(((s.wants || {}).list || []).filter(x => x.site === site && x.at >= since && by(x.by))),
      orders = n(
        []
          .concat(...(((A.peopleData ? A.peopleData() : {}).customers || {})[site] || []).map(c => c.orders || []))
          .filter(x => String(x.at || '') >= day && by(x.by)),
      ),
      counts = n(
        (((s.till || {})[site] || {}).sessions || []).filter(x => x.closeAt && x.closeAt >= since && by(x.closedBy)),
      ),
      typed = n(Object.entries(((s.cashflow || {})[site] || {}).days || {}).filter(([d, x]) => d >= day && by(x.by))),
      rows = [
        mins ? [A.fmtHrs(mins) + ' on the clock', '#/timesheets'] : null,
        typed ? [typed + (typed === 1 ? ' day' : ' days') + ' of sales typed', '#/sales'] : null,
        counts ? [counts + ' drawer ' + (counts === 1 ? 'count' : 'counts'), '#/drawerlog'] : null,
        wants ? [wants + ' customer ' + (wants === 1 ? 'request' : 'requests') + ' written down', '#/wants'] : null,
        orders ? [orders + ' customer ' + (orders === 1 ? 'order' : 'orders') + ' taken', '#/orders'] : null,
      ].filter(x => x && A.viewOn(x[1].slice(2)));
    return h(
      'div',
      { class: 'workcard' },
      h('h3', null, 'What ' + who + ' did in that time'),
      rows.length
        ? h(
            'ul',
            { class: 'small' },
            rows.map(r => h('li', null, h('a', { href: r[1] }, r[0] + ' ›'))),
          )
        : h('p', { class: 'small' }, 'Nothing with their name on it.'),
      h(
        'p',
        { class: 'small muted' },
        'The list above is only for corrections: a time fixed, a pay rate or an expense changed. Everyday work is counted here.',
      ),
    );
  }
  function view(v) {
    v.append(A.head('Today', 'Changes', 'Who changed what in the app, newest first. For the owner and managers.'));
    if (!isMgr()) return v.append(A.needLevel('manager', 'Changes'));
    loadServer();
    const all = allChanges(),
      // everyone on the team is in the list, also someone who has changed nothing yet (the year run: a new manager)
      people = all
        .map(c => c.by)
        .concat((((S().shifts || {}).team || {})[S().site] || []).filter(p => !p.left).map(p => bareNm(p.n)))
        .reduce((L, n) => (!n || L.some(p => samePer(p, n)) ? L : L.concat(n)), [])
        .sort(),
      who = A.param() ? decodeURIComponent(A.param()) : '',
      from = S().tier === 'owner' ? A.awayFrom() : null,
      since = new Date(Date.now() - days * 864e5).toISOString(),
      list = all.filter(c => c.at >= since && (!who || samePer(c.by, who)));
    const daysPick = h(
      'select',
      {
        'aria-label': 'How far back',
        onchange: e => {
          days = +e.target.value;
          A.route();
        },
      },
      [2, 7, 30, 90].map(d => h('option', { value: d, selected: d === days || null }, 'Last ' + d + ' days')),
    );
    const whoPick = h(
      'select',
      {
        'aria-label': 'Who',
        onchange: e => (location.hash = '#/changes' + (e.target.value ? '/' + encodeURIComponent(e.target.value) : '')),
      },
      h('option', { value: '' }, 'Everyone'),
      people.map(n => h('option', { value: n, selected: (who && samePer(n, who)) || null }, n)),
    );
    v.append(
      h(
        'div',
        { class: 'card' },
        h(
          'div',
          { class: 'row' },
          h('label', { class: 'f' }, 'Show', daysPick),
          h('label', { class: 'f' }, 'Who', whoPick),
        ),
        from
          ? h(
              'p',
              { class: 'small' },
              'You were last here ' + (A.storeTime || A.fmtTime)(from) + '. Newer changes are marked New.',
            )
          : null,
        list.length
          ? h(
              'ul',
              { class: 'list changelist' },
              list.slice(0, 200).map(c =>
                h(
                  'li',
                  { class: 'item' },
                  h(
                    'span',
                    { class: 'small muted' },
                    (from && c.at >= from ? '🆕 New · ' : '') + c.by + ' · ' + (A.storeTime || A.fmtTime)(c.at), // store time (zv335)
                  ),
                  h('p', null, c.t),
                  h('a', { class: 'small', href: c.href }, 'Open ›'),
                ),
              ),
            )
          : h(
              'p',
              { class: 'muted' },
              (who ? who + ' changed nothing already on record' : 'No changes') + ' in the last ' + days + ' days.',
            ),
        who ? workCard(who, since) : null,
        h(
          'p',
          { class: 'small muted' },
          'Fixes never erase: the old number, who changed it and why stay on each record.',
        ),
      ),
    );
  }
  // Not on Today's top: a quiet line under More on Today.
  A.ownerHooks.push(v => {
    if (A.awayFrom()) return;
    const n = allChanges().filter(c => c.at >= new Date(Date.now() - 7 * 864e5).toISOString() && notMine(c)).length;
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Changes'),
        h('p', null, n + ' change' + (n === 1 ? '' : 's') + ' by others in the last 7 days. '),
        h('a', { href: '#/changes' }, 'See who changed what ›'),
      ),
    );
  });
  A.register({
    id: 'changes',
    name: 'Changes',
    what: 'Who changed what, newest first: time fixes, pay and PINs, people, notes, drawer reasons and store rules.',
    tiers: ['manager', 'owner'],
    views: { changes: { t: 'Changes', ic: '🕘', render: view, area: 'home', group: 'Start here', min: 'manager' } },
  });
  Object.values(A.D.BUSINESS_TYPES || {}).forEach(t => {
    if (Array.isArray(t.modules) && !t.modules.includes('changes')) t.modules.push('changes');
  });
  // Its "?" tip is in backroom-data.js (this file loads before the tips are ready).
})();
