// Hand-over: set the store up once so someone new can run it within days.
// Three ways in, picked on the first screen:
//   takeover  the manager quit (or the owner has lost touch): capture how the store really runs, pulling in what the app
//             already knows (Shopify products, vendors, expenses, customers, papers from Import records) so the old
//             manager's knowledge lands in the app, not in one person's head.
//   new       a brand-new store and a first-time owner: the plan holds their hand from paperwork to opening day (ramp.js).
//   newhire   a new person joining a store that already runs: straight to their first-days plan.
// What it writes:
//   handbook[site]  hours, the weekly rhythm, who to call, "things only the old manager knew" (everyone can read it)
//   handmoney[site] the money picture: sales, rent, payroll, bills, cash, loans (store manager and owner only,
//                   supabase/handover.sql keeps it off staff phones)
//   and into the screens that already own the data: opening/closing checklists (shifts.lists), vendors and regular
//   customers (people), so nothing is kept twice.
// "How this store runs" (#/handbook) reads it all back as one page for a new person, and for the Ask assistant.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, isoDay, uid, copy } = A;
  const S = () => A.state();
  const RANK = A.RANK;
  const isMgr = () => RANK[S().tier] >= RANK.manager;
  const isLead = () => RANK[S().tier] >= RANK.lead;
  // Everyone on the team reads these pages: a code or a combination typed here is refused, like on Keys and access.
  const hasCode = v =>
    !!(window.SSAccess && window.SSAccess.looksSecret(v)) ||
    /\b(alarm|safe|code|pin|combo\w*)\b[^.\n]{0,20}\b\d{4,6}\b/i.test(String(v || ''));
  const guide = (id, label) => {
    try {
      return A.guide ? A.guide(id, label) : null;
    } catch (e) {
      return null;
    }
  };

  // ---------- data ----------
  const DAYS = [
    ['mon', 'Monday'],
    ['tue', 'Tuesday'],
    ['wed', 'Wednesday'],
    ['thu', 'Thursday'],
    ['fri', 'Friday'],
    ['sat', 'Saturday'],
    ['sun', 'Sunday'],
  ];
  const DAYKEY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']; // Date.getDay() order
  function HB() {
    const s = S();
    s.handbook = s.handbook || {};
    const x = (s.handbook[s.site] = s.handbook[s.site] || {});
    x.rhythm = x.rhythm || [];
    x.contacts = x.contacts || [];
    x.know = x.know || [];
    return x;
  }
  function HM() {
    const s = S();
    s.handmoney = s.handmoney || {};
    const x = (s.handmoney[s.site] = s.handmoney[s.site] || {});
    x.bills = x.bills || [];
    return x;
  }
  const defaultHours = () => ({
    mon: ['10:00', '18:00'],
    tue: ['10:00', '18:00'],
    wed: ['10:00', '18:00'],
    thu: ['10:00', '18:00'],
    fri: ['10:00', '18:00'],
    sat: ['10:00', '16:00'],
    sun: null,
  });
  // Open hours are a store fact (facts.js, 'hours.week'): typed once, read by checklists, June, the handbook and Ask.
  // Dec 27 (a06): a week with only regular closed days in it (no open hours typed) is not hours yet
  const hoursOf = () => {
    const w = (A.facts ? A.facts.get('hours.week') : HB().hours) || null;
    return w && DAYKEY.some(k => w[k]) ? w : null;
  };
  const t12 = t => {
    if (!t) return '';
    const [hh, mm] = t.split(':').map(Number);
    return (hh % 12 || 12) + (mm ? ':' + String(mm).padStart(2, '0') : '') + (hh < 12 ? ' AM' : ' PM');
  };
  const hoursLine = d => {
    const x = (hoursOf() || {})[d];
    return x ? t12(x[0]) + ' to ' + t12(x[1]) : 'Closed';
  };
  // fixp18 (p40 #4): holiday hours for some dates only ("Nov 20 to Dec 23, open until 8"), kept beside the usual week:
  // handbook[site].hoursAlt = [{id, from, to, open, close}]. The usual week never changes.
  const hoursAlt = () => (Array.isArray(HB().hoursAlt) ? HB().hoursAlt : []);
  const hoursAltOn = day => hoursAlt().find(x => x.from <= day && day <= x.to && x.open && x.close) || null;
  // Today's open and close times in minutes, or null when closed (ramp.js uses this for "what next").
  function todayHours(date) {
    const d = date || new Date(),
      alt = hoursAltOn(isoDay(d)),
      x = alt ? [alt.open, alt.close] : (hoursOf() || {})[DAYKEY[d.getDay()]];
    if (!x) return null;
    const m = t => {
      const [hh, mm] = t.split(':').map(Number);
      return hh * 60 + mm;
    };
    return { open: m(x[0]), close: m(x[1]) };
  }

  // The weekly jobs a store forgets when the person who did them leaves. Tap one to add it, then pick its day.
  const RHYTHM_IDEAS = [
    { t: 'Deliveries usually arrive', href: '#/receiving' },
    { t: 'Place the weekly book order', href: '#/orders' },
    { t: 'Bank deposit', href: '#/safe' },
    { t: 'Post the schedule for two weeks out', href: '#/schedule' },
    { t: 'Approve timesheets and run payroll', href: '#/timesheets' },
    { t: 'Check special orders waiting for pickup', href: '#/pickup' },
    { t: 'Look at the weekly money summary', href: '#/week' },
    { t: 'Social post for the weekend', href: '#/social' },
    { t: 'Trash and recycling go out' },
    { t: 'Count a section of the shelves', href: '#/count' },
    { t: 'Pay bills', href: '#/expenses' },
    { t: 'Clean the windows and front door' },
  ];
  const CONTACT_ROLES = [
    'Landlord',
    'Alarm or security company',
    'Plumber or handyman',
    'Shopify or POS support',
    'Insurance agent',
    'Accountant or bookkeeper',
    'Bank',
    'Internet and phone',
    'Snow removal',
    'Trash pickup',
  ];
  // Questions that pull out what only the old manager knew. Also sent to them as one message, if they are willing.
  const KNOW_QS = [
    'Where are the spare keys, and who has a set?',
    'How do the alarm and the locks work at close? (Where the code is kept, not the code itself.)',
    'What breaks most often, and how do you fix it?',
    'How do you handle returns and exchanges?',
    'Which customers expect something special (a call when their series arrives, a discount, a hold)?',
    'Which vendor is slow, picky or easy to work with, and why?',
    'What sells best in each season, and when do you order for the holidays?',
    'What would you tell a new person on their first day?',
    'What did you do every week that nobody else knew about?',
    'Anything you were in the middle of when you left?',
  ];
  // Opening and closing steps a store forgets when the person who did them leaves.
  const MISSED = {
    open: [
      'Turn the alarm off within 60 seconds',
      'Check the phone and email for holds and orders',
      'Put the sidewalk sign out',
      'Check the restroom',
    ],
    close: [
      'Run the end-of-day report on the register',
      'Bring the sidewalk sign in',
      'Lock the back door and check it',
      'Turn off the space heater and coffee maker',
      'Take the bank deposit to the safe',
    ],
  };

  // What the app already knows that the hand-over can use (Shopify products, vendors, expenses, customers).
  function found() {
    const site = S().site,
      inv = (S().inv && S().inv[site]) || [],
      P = A.peopleData ? A.peopleData() : null;
    const vendors = P ? P.vendors[site] : [],
      custs = P ? P.customers[site] : [];
    const norm = s =>
      String(s || '')
        .toLowerCase()
        .replace(/\(.*?\)|[^a-z0-9]/g, '');
    const known = new Set(vendors.map(v => norm(v.name)));
    const fromStock = {};
    inv.forEach(i => {
      if (!i.vendor || /^consignor|^buyback/i.test(i.vendor)) return;
      const k = norm(i.vendor);
      if (!known.has(k) && ![...known].some(x => x && k && (x.includes(k) || k.includes(x))))
        fromStock[i.vendor] = (fromStock[i.vendor] || 0) + 1;
    });
    const sold = {};
    inv.forEach(i => {
      const v = vendors.find(x => {
        const a = norm(x.name),
          b = norm(i.vendor);
        return a && b && (a.includes(b) || b.includes(a));
      });
      if (v) sold[v.id] = (sold[v.id] || 0) + 1;
    });
    const notActive = vendors.filter(v => sold[v.id] && v.status !== 'Active');
    // Bills: the same category paid in two or more months looks like a regular bill.
    const exp = (S().exp || []).filter(x => x.site === site),
      BILL = /rent|utilit|insur|phone|internet|software|loan/i,
      byCat = {};
    exp
      .filter(x => BILL.test(x.cat))
      .forEach(x => {
        (byCat[x.cat] = byCat[x.cat] || []).push(x);
      });
    const have = new Set(HM().bills.map(b => b.t));
    const bills = Object.entries(byCat)
      .filter(([c]) => !have.has(c))
      .map(([c, l]) => ({
        t: c,
        amt: Math.round(
          l.reduce((t, x) => t + (+x.amt || 0), 0) / new Set(l.map(x => String(x.date).slice(0, 7))).size,
        ),
      }));
    const regulars = custs.filter(
      c => !c.regular && ((c.orders || []).length >= 1 || /regular|every|always/i.test(c.notes || '')),
    );
    return {
      newVendors: Object.entries(fromStock).map(([n, c]) => ({ n, c })),
      notActive,
      bills,
      regulars,
      inv: inv.length,
      vendors: vendors.length,
      custs: custs.length,
    };
  }

  // fixp1 (p04): a store that changed hands. "New owner since" is the owner's answer (Business details or the
  // Hand-over's first step), kept in the owner-only duties area: taxes before it were the previous owner's.
  const bare = n => String(n || '').replace(/ \(sample\)$/, '');
  const ownedFrom = () => ((S().duties || {})[S().site] || {}).ownedFrom || '';
  function setOwnedFrom(v) {
    if (S().tier !== 'owner') return false;
    if (v && !/^\d{4}-\d\d-\d\d$/.test(v)) return false;
    if (v > isoDay(new Date())) {
      toast('That day has not happened yet.');
      return false;
    }
    const s = S(),
      d = ((s.duties = s.duties || {})[s.site] = s.duties[s.site] || {});
    if (v) d.ownedFrom = v;
    else delete d.ownedFrom;
    A.save();
    return true;
  }
  // The store changed hands lately: a new owner in the last 120 days, or a store manager who left in the last 60.
  function takeoverRecent() {
    const t = isoDay(new Date()),
      own = ownedFrom(),
      team = ((S().shifts || {}).team || {})[S().site] || [],
      mgr = team.filter(p => p.tier === 'manager' && p.left && p.left >= A.addDays(t, -60)).pop();
    if (own && own >= A.addDays(t, -120)) return { own, who: mgr ? bare(mgr.n) : '' };
    return mgr ? { who: bare(mgr.n), left: mgr.left } : null;
  }
  // One line for screens that list what is still open (bills, the safe): the app only knows what it has seen.
  function takeoverNote(kind) {
    if (!takeoverRecent()) return null;
    return h(
      'p',
      { class: 'msg small takeovernote' },
      kind === 'safe'
        ? 'This is what the app has seen. The last manager may have kept the safe on paper: count it once and start from that.'
        : 'This is what the app has seen. The last manager may have kept others on paper or in email: check the holds shelf and the mail.',
    );
  }
  A.takeoverRecent = takeoverRecent;
  A.takeoverNote = takeoverNote;
  A.setOwnedFrom = setOwnedFrom;
  // Today, owner: a store manager left, and nobody has written down how the store runs yet
  if (window.SSAreas && SSAreas.needs)
    SSAreas.needs.push(() => {
      const r = S().tier === 'owner' ? takeoverRecent() : null;
      if (!r || !r.who || HB().handedAt || HB().pulled) return [];
      return [
        {
          t: 'Take over from ' + r.who + ': write down how the store runs (about 20 minutes) ›',
          href: '#/handover',
          area: 'home',
        },
      ];
    });

  // fixp1 (p04): what the store's own records say, for the steps a new owner can't answer from memory. Each one is
  // shown as "found in your records, check it", never saved until the step is saved.
  const FOUND_SAY = 'Found in your records: check it';
  async function fromRecords() {
    const out = {},
      DS = A.daySales;
    if (!DS || !DS.thisMonth) return out;
    // last month, whole, as Money adds it up (Shopify and typed days, Expenses and the time clock)
    const m = await DS.thisMonth(true).catch(() => null);
    if (!m) return out;
    const days = new Date(+m.end.slice(0, 4), +m.end.slice(5, 7), 0).getDate(),
      payExp = (S().exp || [])
        .filter(x => x.site === S().site && x.cat === 'Payroll' && x.date >= m.from && x.date <= m.end)
        .reduce((a, x) => a + (+x.amt || 0), 0);
    if (m.sales > 0 && !m.gap) out.sales = Math.round((m.sales * 7) / days);
    if (m.rent > 0) out.rent = Math.round(m.rent);
    if (payExp + (m.pay || 0) > 0) out.payroll = Math.round(payExp + (m.pay || 0));
    out.month = new Date(m.from + 'T12:00:00').toLocaleString('en-US', { month: 'long' });
    return out;
  }
  // Open hours from the schedule and the time clock (last 8 weeks): each day's first start and last finish, to the
  // half hour. null when fewer than 3 days of the week have any.
  function hoursFromShifts() {
    const t = isoDay(new Date()),
      from = A.addDays(t, -56),
      sh = S().shifts || {},
      site = S().site,
      span = {},
      mins = d => d.getHours() * 60 + d.getMinutes(),
      add = (day, a, b) => {
        if (!(b > a)) return;
        const k = DAYKEY[new Date(day + 'T12:00:00').getDay()],
          x = (span[k] = span[k] || [a, b]);
        x[0] = Math.min(x[0], a);
        x[1] = Math.max(x[1], b);
      },
      hm = v => {
        const [hh, mm] = String(v || '')
          .split(':')
          .map(Number);
        return hh * 60 + (mm || 0);
      };
    ((sh.sched || {})[site] || []).forEach(x => {
      if (x.date && x.date >= from && x.start && x.end) add(x.date, hm(x.start), hm(x.end));
    });
    ((sh.punches || {})[site] || []).forEach(p => {
      if (!p.in || !p.out) return;
      const a = new Date(p.in),
        b = new Date(p.out),
        day = isoDay(a);
      if (day >= from && day <= t && b - a < 16 * 3600e3 && isoDay(b) === day) add(day, mins(a), mins(b));
    });
    if (Object.keys(span).length < 3) return null;
    const tm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    const out = {};
    DAYKEY.forEach(k => {
      const x = span[k];
      out[k] = x ? [tm(Math.floor(x[0] / 30) * 30), tm(Math.min(23 * 60 + 30, Math.ceil(x[1] / 30) * 30))] : null;
    });
    return out;
  }
  // Who stock was bought from: Expenses (stock bought, by payee) and the products' vendors, most money first.
  function boughtFrom() {
    const site = S().site,
      year = A.addDays(isoDay(new Date()), -365),
      by = {};
    (S().exp || [])
      .filter(
        x =>
          x.site === site &&
          x.date >= year &&
          /^(inventory purchases|food and ingredients)$/i.test(x.cat || '') &&
          x.payee &&
          !/used book seller|buyback/i.test(x.payee),
      )
      .forEach(x => {
        const b = (by[x.payee] = by[x.payee] || { n: x.payee, amt: 0, items: 0 });
        b.amt += +x.amt || 0;
      });
    ((S().inv && S().inv[site]) || []).forEach(i => {
      if (!i.vendor || /^consignor|^buyback/i.test(i.vendor)) return;
      const b = (by[i.vendor] = by[i.vendor] || { n: i.vendor, amt: 0, items: 0 });
      b.items++;
    });
    return Object.values(by).sort((a, b) => b.amt - a.amt || b.items - a.items);
  }

  // ---------- the hand-over steps ----------
  const STEPS = {
    takeover: ['start', 'pull', 'hours', 'openclose', 'vendors', 'regulars', 'money', 'calls', 'done'],
    new: ['start', 'hours', 'money', 'done'],
    newhire: ['start', 'done'],
  };
  const TITLES = {
    start: 'Who is taking over?',
    pull: 'Bring in what is already written down',
    hours: 'Hours and the weekly rhythm',
    openclose: 'Opening and closing',
    vendors: 'Who you buy from',
    regulars: 'Your regulars',
    money: 'The money picture',
    calls: 'Who to call, and what only the old manager knew',
    done: 'Hand it over',
  };
  const ICONS = {
    start: '🤝',
    pull: '📥',
    hours: '🕰️',
    openclose: '🔑',
    vendors: '📦',
    regulars: '💛',
    money: '💰',
    calls: '📞',
    done: '🎉',
  };
  const modeOf = () => HB().mode || 'takeover';
  // The parts of the hand-over that are filled in (the step list ticks them, and Today's setup list counts them).
  function filled(step) {
    const hb = HB(),
      hm = (S().handmoney || {})[S().site] || {},
      sh = S().shifts || {};
    const P = A.peopleData ? A.peopleData() : null;
    return {
      start: !!hb.who,
      pull: !!hb.pulled,
      hours: !!hoursOf(),
      openclose:
        !!(sh.lists && sh.lists[S().site]) ||
        !!(A.facts && A.facts.ready() && A.facts.routines({ when: 'open' }).length),
      vendors:
        !!(P && P.vendors[S().site].some(v => v.status === 'Active' && (v.orderDay || v.how))) && !!hb.vendorsDone,
      regulars: !!(P && P.customers[S().site].some(c => c.regular)) || !!hb.regularsDone,
      money: !!(hm.sales || hm.rent || (hm.bills && hm.bills.length)),
      calls: hb.contacts.length > 0 || hb.know.some(k => k.a),
      done: !!hb.handedAt,
    }[step];
  }

  function handover(v) {
    const steps = STEPS[modeOf()],
      step = steps.includes(A.param()) ? A.param() : 'start',
      i = steps.indexOf(step);
    const next = () => {
      const now = STEPS[modeOf()],
        k = now.indexOf(step);
      A.go('handover/' + (now[k + 1] || 'done'));
    }; // the mode can change on the first step
    v.append(
      h(
        'div',
        { class: 'head' },
        h('span', { class: 'eyebrow' }, 'Hand-over · ' + A.site().name),
        h('h1', null, h('span', { 'aria-hidden': 'true' }, ICONS[step] + ' '), TITLES[step]),
      ),
    );
    // Where you are: every step at once, so it is plain how short this is. Each one can be opened in any order.
    if (step !== 'start')
      v.append(
        h(
          'ol',
          { class: 'hosteps', 'aria-label': 'Hand-over steps' },
          steps.map((s, k) =>
            h(
              'li',
              null,
              h(
                'a',
                {
                  href: '#/handover/' + s,
                  'aria-current': s === step ? 'step' : null,
                  class: filled(s) ? 'done' : null,
                  'aria-label': 'Step ' + (k + 1) + ': ' + TITLES[s] + (filled(s) ? ' (done)' : ''),
                },
                h('span', { class: 'dot', 'aria-hidden': 'true' }, filled(s) ? '✓' : String(k + 1)),
                h('span', { class: 'lbl' }, TITLES[s].split(',')[0]),
              ),
            ),
          ),
        ),
      );
    // A comic still for the first step (one per kind of start) and for the "what only the old manager knew" step.
    const still =
      A.sitcomAt &&
      (step === 'start'
        ? A.sitcomAt('ramp:' + modeOf(), 'now')
        : step === 'calls'
          ? A.sitcomAt('ramp:know', 'now')
          : null);
    if (still) v.append(still);
    const body = h('div', { class: 'grid hobody' });
    v.append(body);
    const foot = (label, onNext, o) =>
      h(
        'div',
        { class: 'row hofoot' },
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              if (onNext && onNext() === false) return;
              A.save();
              next();
            },
          },
          label || 'Save and keep going',
        ),
        o && o.noskip
          ? null
          : h('a', { class: 'btn quiet sm', href: '#/handover/' + (steps[i + 1] || 'done') }, 'Skip for now'),
      );
    (PAINT[step] || PAINT.start)(body, foot, next);
    // fixp1 (p04): the save bar sits just above the bottom tabs, however tall large text makes them
    requestAnimationFrame(() => {
      const n = document.querySelector('nav.side');
      if (n && getComputedStyle(n).position === 'fixed')
        document.documentElement.style.setProperty('--navh', n.offsetHeight + 'px');
    });
  }

  const PAINT = {};
  PAINT.start = (v, foot) => {
    const hb = HB(),
      team = (S().shifts && S().shifts.team && S().shifts.team[S().site]) || [];
    const modes = [
      [
        'takeover',
        '🏪',
        'Taking over a store that already runs',
        'The manager left, or you have lost touch with how things work. About 20 minutes here captures how the store really runs, then a 5-day plan gets the new person ahead of where the old manager was.',
      ],
      [
        'new',
        '🌱',
        'Starting a brand-new store',
        'A first-time owner. A step-by-step plan from paperwork and vendors to opening day, with the why behind every step. No business background needed.',
      ],
      [
        'newhire',
        '👋',
        'A new person is joining',
        "The store already runs. Give them a 3-day plan that teaches the counter, the register and the store's own ways.",
      ],
    ];
    const pick = h('div', { class: 'grid hopick', role: 'radiogroup', 'aria-label': 'How are you starting?' });
    const draw = () => {
      if (ownBox) ownBox.hidden = modeOf() !== 'takeover';
      pick.replaceChildren(
        ...modes.map(([id, ic, t, s]) =>
          h(
            'button',
            {
              type: 'button',
              role: 'radio',
              'aria-checked': String(modeOf() === id),
              class: 'hocard' + (modeOf() === id ? ' on' : ''),
              onclick: () => {
                hb.mode = id;
                if (id === 'new' && !hb.role) hb.role = 'owner';
                A.save();
                draw();
                roleSel.value = hb.role || defRole();
              },
            },
            h('span', { class: 'ic', 'aria-hidden': 'true' }, ic),
            h('b', null, t),
            h('span', { class: 'small' }, s),
          ),
        ),
      );
    };
    const defRole = () => (modeOf() === 'newhire' ? 'staff' : modeOf() === 'new' ? 'owner' : 'owner');
    const names = team.map(p => p.n.replace(' (sample)', ''));
    const who = h('input', {
      type: 'text',
      value: hb.who || '',
      maxlength: '60',
      placeholder: 'Their first name',
      list: 'hoteam',
      autocomplete: 'off',
    });
    const roleSel = h(
      'select',
      null,
      A.D.TIERS.slice()
        .reverse()
        .map(t => h('option', { value: t.id, selected: (hb.role || defRole()) === t.id }, A.tierName(t.id))),
    );
    const start = h('input', { type: 'date', value: hb.start || isoDay(new Date()) });
    // fixp1 (p04): the owner who bought the store says the day, so Money stops asking about the old owner's taxes
    const ownIn =
      S().tier === 'owner'
        ? h('input', { type: 'date', max: isoDay(new Date()), value: ownedFrom(), 'aria-label': 'New owner since' })
        : null;
    const ownBox = ownIn
      ? h(
          'label',
          { class: 'f hoowned' },
          'Did you buy this store? New owner since (leave empty if not)',
          ownIn,
          h(
            'span',
            { class: 'small muted' },
            "Taxes before this day were the previous owner's: Money won't ask you about them.",
          ),
        )
      : null;
    const expSel = h(
      'select',
      null,
      h('option', { value: 'new', selected: hb.exp !== 'expert' }, 'No, new to this: show them around'),
      h(
        'option',
        { value: 'expert', selected: hb.exp === 'expert' },
        "Yes: skip the basics, keep the store's own ways",
      ),
    );
    draw();
    v.append(
      h(
        'p',
        { class: 'muted' },
        'Set this up once. Whoever takes over gets a plan for their first days and one place that says how this store runs.',
      ),
      pick,
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Who is it for?'),
        h(
          'label',
          { class: 'f' },
          'Their name',
          who,
          h(
            'datalist',
            { id: 'hoteam' },
            names.map(n => h('option', { value: n })),
          ),
        ),
        h(
          'div',
          { class: 'grid g2' },
          h('label', { class: 'f' }, 'Their job', roleSel),
          h('label', { class: 'f' }, 'Their first day', start),
        ),
        h('label', { class: 'f' }, 'Have they done this kind of job before?', expSel),
        ownBox,
        h(
          'p',
          { class: 'small muted' },
          'Setting this up for yourself? Put your own name. You can add more people later on their plan screen.',
        ),
      ),
      foot(
        'Start',
        () => {
          const n = who.value.trim();
          if (!n) {
            toast('Add their name first');
            who.focus();
            return false;
          }
          if (ownIn && modeOf() === 'takeover' && ownIn.value !== ownedFrom() && !setOwnedFrom(ownIn.value))
            return false;
          Object.assign(hb, {
            who: n,
            role: roleSel.value,
            start: start.value || isoDay(new Date()),
            mode: modeOf(),
            exp: expSel.value,
          });
          A.save();
          if (modeOf() === 'newhire') {
            makePlan();
            A.go('ramp');
            return false;
          }
        },
        { noskip: true },
      ),
    );
  };

  PAINT.pull = (v, foot) => {
    const hb = HB(),
      f = found(),
      P = A.peopleData ? A.peopleData() : null;
    const row = (ic, t, s, done, act) =>
      h(
        'div',
        { class: 'item horow' },
        h('span', { class: 'ic', 'aria-hidden': 'true' }, done ? '✅' : ic),
        h('div', null, h('b', null, t), h('p', { class: 'small muted' }, s)),
        act || null,
      );
    v.append(
      h(
        'p',
        { class: 'muted' },
        "The old manager's knowledge is partly in your systems already. Bring it in, and the next steps fill themselves.",
      ),
    );
    v.append(
      h(
        'div',
        { class: 'card list' },
        row(
          '🛍️',
          'Shopify: products, stock, vendors and sales',
          f.inv
            ? f.inv + ' products are in the app. Their vendors are listed below.'
            : 'Connect it once and every product, its vendor and 60 days of sales come in.',
          f.inv > 0,
          f.inv ? null : h('a', { class: 'btn sm', href: '#/shopify' }, 'Connect Shopify'),
        ),
        row(
          '📁',
          'Papers and QuickBooks',
          "Drop the old manager's folder (invoices, the lease, insurance, QuickBooks exports). Each file is sorted into vendors, expenses and records for you to check.",
          false,
          h('a', { class: 'btn ghost sm', href: '#/importrec' }, 'Import records'),
        ),
        row(
          '✉️',
          'Email from vendors',
          "Forward invoices and shipping emails to the store's mailbox and shipments show up in Receiving by themselves.",
          false,
          guide('mailbox', 'How to set it up') ||
            h('a', { class: 'btn ghost sm', href: '#/receiving' }, 'Open Receiving'),
        ),
        row(
          '📒',
          'QuickBooks bills',
          'In QuickBooks, export the Vendor list and the Profit and Loss by month, then add both files in Import records.',
          false,
          guide('quickbooks', 'Where to find this'),
        ),
        // fixp1 (p04): empty pickup, order and bill screens read as "nothing open"; the app only knows what it saw
        row(
          '📬',
          'Holds, special orders and bills still open',
          'This is what the app has seen. The last manager may have kept others on paper or in email: check the holds shelf and the mail, then add what you find.',
          false,
          h(
            'span',
            { class: 'row' },
            h('a', { class: 'btn ghost sm', href: '#/pickup' }, 'Customer pickup'),
            h('a', { class: 'btn ghost sm', href: '#/bills' }, 'Bills'),
          ),
        ),
      ),
    );
    // What we found, one tap each.
    const box = h('div', { class: 'card grid' }, h('h2', null, 'Found in your data'));
    const acts = [];
    if (P && f.newVendors.length)
      acts.push([
        'Add ' + f.newVendors.length + ' vendor' + (f.newVendors.length > 1 ? 's' : '') + ' from your products',
        f.newVendors.map(x => x.n + ' (' + x.c + ')').join(', '),
        () => {
          f.newVendors.forEach(x =>
            P.vendors[S().site].push({
              id: uid(),
              name: x.n,
              covers: '',
              how: '',
              terms: '',
              lead: 0,
              status: 'Active',
              contact: '',
              email: '',
              phone: '',
              min: '',
              notes: 'Found in Shopify products',
            }),
          );
        },
      ]);
    if (f.notActive.length)
      acts.push([
        'Mark ' + f.notActive.length + ' vendor' + (f.notActive.length > 1 ? 's' : '') + ' you stock as "Active"',
        f.notActive.map(x => x.name).join(', '),
        () => {
          f.notActive.forEach(x => (x.status = 'Active'));
        },
      ]);
    if (isMgr() && f.bills.length)
      acts.push([
        'Add ' + f.bills.length + ' regular bill' + (f.bills.length > 1 ? 's' : '') + ' to the money picture',
        f.bills.map(b => b.t + ' about ' + money(b.amt) + '/month').join(', '),
        () => {
          f.bills.forEach(b => HM().bills.push({ id: uid(), t: b.t, amt: b.amt, due: '' }));
        },
      ]);
    if (f.regulars.length)
      acts.push([
        'Mark ' + f.regulars.length + ' customer' + (f.regulars.length > 1 ? 's' : '') + ' as regulars',
        f.regulars.map(c => c.n.replace(' (sample)', '')).join(', '),
        () => {
          f.regulars.forEach(c => (c.regular = true));
        },
      ]);
    if (!acts.length)
      box.append(
        h(
          'p',
          { class: 'small muted' },
          f.inv || f.vendors
            ? 'Everything we found is already in. Nice.'
            : 'Nothing to bring in yet. Connect Shopify or import records, then come back.',
        ),
      );
    else {
      acts.forEach(([t, s, fn]) =>
        box.append(
          h(
            'div',
            { class: 'item horow' },
            h('div', null, h('b', null, t), h('p', { class: 'small muted' }, s)),
            h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: () => {
                  fn();
                  A.save();
                  toast('Added');
                  A.route();
                },
              },
              'Add',
            ),
          ),
        ),
      );
      if (acts.length > 1)
        box.append(
          h(
            'button',
            {
              class: 'btn ghost',
              type: 'button',
              onclick: () => {
                acts.forEach(a => a[2]());
                A.save();
                toast('All added');
                A.route();
              },
            },
            'Add all of it',
          ),
        );
    }
    v.append(
      box,
      foot(null, () => {
        hb.pulled = true;
      }),
    );
  };

  function holidayHours() {
    const hb = HB(),
      y = isoDay(new Date()).slice(0, 4),
      from = h('input', { type: 'date', 'aria-label': 'Holiday hours from', value: y + '-11-20' }),
      to = h('input', { type: 'date', 'aria-label': 'Holiday hours to', value: y + '-12-23' }),
      o = h('input', { type: 'time', 'aria-label': 'Opens on those days', value: '10:00' }),
      c = h('input', { type: 'time', 'aria-label': 'Closes on those days', value: '20:00' }),
      list = h('div', { class: 'list hoaltlist' });
    const draw = () =>
      list.replaceChildren(
        ...hoursAlt().map(x =>
          h(
            'div',
            { class: 'item' },
            h('b', null, A.fmtDate(x.from) + ' to ' + A.fmtDate(x.to) + ': ' + t12(x.open) + ' to ' + t12(x.close)),
            h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                onclick: () => {
                  hb.hoursAlt = hoursAlt().filter(z => z.id !== x.id);
                  A.save();
                  toast('Holiday hours removed. The usual week is back on those days.');
                  draw();
                },
              },
              'Remove',
            ),
          ),
        ),
      );
    draw();
    return h(
      'div',
      { class: 'card grid hoalt' },
      h('h2', null, 'Holiday hours (some dates only)'),
      h('p', { class: 'small muted' }, 'Open longer for a few weeks? Set it here. Your usual week stays as it is.'),
      h('div', { class: 'grid g2' }, h('label', { class: 'f' }, 'From', from), h('label', { class: 'f' }, 'To', to)),
      h('div', { class: 'grid g2' }, h('label', { class: 'f' }, 'Opens', o), h('label', { class: 'f' }, 'Closes', c)),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              if (!from.value || !to.value || to.value < from.value)
                return toast('Pick the first and last day (the last on or after the first).');
              if (!o.value || !c.value) return toast('Type when you open and close on those days.');
              hb.hoursAlt = hoursAlt()
                .filter(z => z.to < from.value || z.from > to.value)
                .concat({ id: uid(), from: from.value, to: to.value, open: o.value, close: c.value })
                .sort((a, b) => a.from.localeCompare(b.from));
              A.save();
              toast(
                'Saved: ' +
                  A.fmtDate(from.value) +
                  ' to ' +
                  A.fmtDate(to.value) +
                  ', ' +
                  t12(o.value) +
                  ' to ' +
                  t12(c.value) +
                  '.',
              );
              draw();
            },
          },
          'Save holiday hours',
        ),
      ),
      list,
    );
  }
  PAINT.hours = (v, foot) => {
    // fixp1 (p04): with no hours saved, the schedule and clock-ins say when the store is really open (not 10 to 6)
    const seen = hoursOf() ? null : hoursFromShifts();
    const hb = HB(),
      hrs = hoursOf()
        ? JSON.parse(JSON.stringify(hoursOf()))
        : seen
          ? seen
          : A.facts && A.facts.weekFor
            ? A.facts.weekFor(defaultHours())
            : defaultHours();
    const grid = h('div', { class: 'hohours' });
    DAYS.forEach(([d, name]) => {
      const x = hrs[d];
      const o = h('input', { type: 'time', value: x ? x[0] : '10:00', 'aria-label': name + ' opens', disabled: !x }),
        c = h('input', { type: 'time', value: x ? x[1] : '18:00', 'aria-label': name + ' closes', disabled: !x });
      const sync = () => {
        hrs[d] = cb.checked ? [o.value || '10:00', c.value || '18:00'] : null;
        o.disabled = c.disabled = !cb.checked;
      };
      const cb = h('input', { type: 'checkbox', checked: !!x, onchange: sync });
      o.onchange = c.onchange = sync;
      grid.append(h('label', { class: 'checkrow' }, cb, name), o, c);
    });
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'When are you open?'),
        h(
          'p',
          { class: 'small muted' },
          'The app uses these to show the opening list in the morning and the closing list near close.',
        ),
        seen
          ? h(
              'p',
              { class: 'small msg hofound' },
              FOUND_SAY + '. From the schedule and clock-ins of the last 8 weeks: staff may come in before opening.',
            )
          : null,
        grid,
      ),
    );
    v.append(holidayHours());
    // The weekly rhythm
    const list = h('div', { class: 'list' }),
      ideas = h('div', { class: 'chips' });
    const daySel = r =>
      h(
        'select',
        {
          'aria-label': 'Which day for ' + r.t,
          onchange: e => {
            r.day = e.target.value;
            A.save();
          },
        },
        [['', 'Pick a day'], ...DAYS, ['daily', 'Every day']].map(([k, n]) =>
          h('option', { value: k, selected: r.day === k }, n),
        ),
      );
    const drawR = () => {
      list.replaceChildren(
        ...hb.rhythm.map(r =>
          h(
            'div',
            { class: 'item horow' },
            h('b', null, r.t),
            daySel(r),
            h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                'aria-label': 'Remove ' + r.t,
                onclick: () => {
                  hb.rhythm = hb.rhythm.filter(x => x.id !== r.id);
                  A.save();
                  drawR();
                },
              },
              'Remove',
            ),
          ),
        ),
      );
      if (!hb.rhythm.length)
        list.append(h('p', { class: 'small muted' }, 'Nothing yet. Tap the ideas below, or add your own.'));
      ideas.replaceChildren(
        ...RHYTHM_IDEAS.filter(x => !hb.rhythm.some(r => r.t === x.t)).map(x =>
          h(
            'button',
            {
              class: 'chip',
              type: 'button',
              onclick: () => {
                hb.rhythm.push({ id: uid(), t: x.t, href: x.href || '', day: '' });
                A.save();
                drawR();
              },
            },
            '+ ' + x.t,
          ),
        ),
      );
    };
    drawR();
    const own = h('input', { type: 'text', maxlength: '80', placeholder: 'Something else that happens every week' });
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'What happens every week?'),
        h(
          'p',
          { class: 'small muted' },
          'The jobs that quietly stop when the person who did them leaves. Each one shows up on Today on its day.',
        ),
        list,
        ideas,
        h(
          'form',
          {
            class: 'row',
            onsubmit: e => {
              e.preventDefault();
              const t = own.value.trim();
              if (!t) return;
              hb.rhythm.push({ id: uid(), t, day: '' });
              own.value = '';
              A.save();
              drawR();
            },
          },
          own,
          h('button', { class: 'btn ghost sm', type: 'submit' }, 'Add'),
        ),
      ),
    );
    if (A.facts) {
      const u = A.facts.usedLine('hours.week', 'handover');
      if (u) v.append(u);
    }
    v.append(
      foot(null, () => {
        if (A.facts && A.facts.ready()) A.facts.set('hours.week', hrs).catch(e => toast(e.message));
        else hb.hours = hrs;
      }),
    );
  };

  PAINT.openclose = (v, foot) => {
    const sh = S().shifts || (S().shifts = {});
    sh.lists = sh.lists || {};
    const cur = (window.SSShifts && window.SSShifts.lists ? window.SSShifts.lists() : sh.lists[S().site]) || {
      open: [],
      close: [],
    };
    const ta = {};
    const card = part => {
      const name = part === 'open' ? 'Opening' : 'Closing';
      ta[part] = h(
        'textarea',
        { rows: '7', 'aria-label': name + ' steps, one per line' },
        (cur[part] || []).join('\n'),
      );
      const chips = h(
        'div',
        { class: 'chips' },
        MISSED[part]
          .filter(x => !(cur[part] || []).includes(x))
          .map(x =>
            h(
              'button',
              {
                class: 'chip',
                type: 'button',
                onclick: e => {
                  ta[part].value = (ta[part].value.trim() ? ta[part].value.trim() + '\n' : '') + x;
                  e.target.remove();
                },
              },
              '+ ' + x,
            ),
          ),
      );
      return h(
        'div',
        { class: 'card grid' },
        h('h2', null, name),
        h('p', { class: 'small muted' }, 'One step per line. Keep it to the 5 to 9 that really matter.'),
        ta[part],
        h('p', { class: 'small' }, 'Often forgotten after a hand-over:'),
        chips,
      );
    };
    v.append(
      h(
        'p',
        { class: 'muted' },
        'Walk the store in your head, or with the old manager on the phone. These become the checklists the team taps through.',
      ),
      h('div', { class: 'grid g2' }, card('open'), card('close')),
    );
    v.append(
      foot(null, () => {
        const split = s =>
          String(s)
            .split('\n')
            .map(x => x.trim())
            .filter(Boolean);
        if (A.facts) {
          A.facts
            .setChecklist('open', split(ta.open.value))
            .then(() => A.facts.setChecklist('close', split(ta.close.value)))
            .catch(e => toast(e.message));
        } else sh.lists[S().site] = { open: split(ta.open.value), close: split(ta.close.value) };
      }),
    );
  };

  PAINT.vendors = (v, foot) => {
    const hb = HB(),
      P = A.peopleData ? A.peopleData() : null;
    if (!P) {
      v.append(h('div', { class: 'card' }, 'Vendors are switched off for this store.'));
      v.append(foot());
      return;
    }
    const list = P.vendors[S().site];
    v.append(
      h(
        'p',
        { class: 'muted' },
        'Tick the ones you really use. For each, how you order and on what day: that is the reorder rhythm the new person follows.',
      ),
    );
    // fixp1 (p04): the vendors the store really bought from (Expenses payees and the products' vendors) come first
    const norm = t =>
        String(t || '')
          .toLowerCase()
          .replace(/\(.*?\)|^faire: |[^a-z0-9]/g, ''),
      same = (a, b) => !!a && !!b && (a.includes(b) || b.includes(a)),
      bought = boughtFrom(),
      boughtOf = x => bought.find(b => same(norm(b.n), norm(x.name))),
      using = list.filter(x => x.status === 'Active'),
      seenL = list.filter(x => x.status !== 'Active' && boughtOf(x)),
      rest = list.filter(x => x.status !== 'Active' && !boughtOf(x)),
      newB = bought.filter(b => !list.some(x => same(norm(b.n), norm(x.name)))).slice(0, 8);
    const row = x => {
      const on = x.status === 'Active';
      const card = h(
        'div',
        { class: 'card grid hovendor' + (on ? ' on' : '') },
        h(
          'label',
          { class: 'checkrow' },
          h('input', {
            type: 'checkbox',
            checked: on,
            onchange: e => {
              x.status = e.target.checked ? 'Active' : x.status === 'Active' ? 'Paused' : x.status;
              A.save();
              A.route();
            },
          }),
          h('b', null, x.name),
        ),
        x.covers ? h('p', { class: 'small muted' }, x.covers) : null,
      );
      if (on) {
        card.append(
          h(
            'div',
            { class: 'grid g3' },
            h(
              'label',
              { class: 'f' },
              'How you order',
              h('input', {
                type: 'text',
                value: x.how || '',
                maxlength: '120',
                placeholder: 'Website, email to rep, Faire…',
                onchange: e => {
                  x.how = e.target.value.trim();
                  A.save();
                },
              }),
            ),
            h(
              'label',
              { class: 'f' },
              'Order day',
              h(
                'select',
                {
                  onchange: e => {
                    x.orderDay = e.target.value;
                    A.save();
                  },
                },
                [['', 'When needed'], ...DAYS, ['monthly', 'Once a month']].map(([k, n]) =>
                  h('option', { value: k, selected: (x.orderDay || '') === k }, n),
                ),
              ),
            ),
            h(
              'label',
              { class: 'f' },
              'Rep or contact',
              h('input', {
                type: 'text',
                value: [x.contact, x.email].filter(Boolean).join(' '),
                maxlength: '120',
                placeholder: 'Name, email or phone',
                onchange: e => {
                  x.contact = e.target.value.trim();
                  A.save();
                },
              }),
            ),
          ),
        );
        const g = A.guideFor
          ? (() => {
              try {
                return A.guideFor(x.name);
              } catch (e) {
                return null;
              }
            })()
          : null;
        if (g) card.append(g);
      }
      return card;
    };
    v.append(...using.map(row));
    if (seenL.length || newB.length)
      v.append(
        h(
          'div',
          { class: 'card grid hofoundv' },
          h('h2', null, 'You bought from these'),
          h(
            'p',
            { class: 'small msg hofound' },
            FOUND_SAY + ': from your products and the stock bought in Expenses. Tick the ones you still use.',
          ),
          ...seenL.map(row),
          newB.length
            ? h(
                'div',
                { class: 'chips' },
                newB.map(b =>
                  h(
                    'button',
                    {
                      class: 'chip',
                      type: 'button',
                      onclick: () => {
                        list.push({
                          id: uid(),
                          name: b.n,
                          covers: '',
                          how: '',
                          terms: '',
                          lead: 0,
                          status: 'Active',
                          contact: '',
                          email: '',
                          phone: '',
                          min: '',
                          notes: 'Found in your records',
                        });
                        A.save();
                        A.route();
                      },
                    },
                    '+ ' + b.n + (b.amt > 0 ? ' (' + money(b.amt) + ' this year)' : ''),
                  ),
                ),
              )
            : null,
        ),
      );
    if (rest.length)
      v.append(
        h(
          'details',
          { class: 'card' },
          h('summary', null, rest.length + ' more vendor' + (rest.length > 1 ? 's' : '') + ' you might use'),
          h('div', { class: 'grid' }, rest.map(row)),
        ),
      );
    v.append(
      h(
        'p',
        { class: 'small' },
        h('a', { href: '#/vendors' }, 'Full vendor list'),
        ' has terms, lead times and minimums.',
      ),
    );
    v.append(
      foot(null, () => {
        hb.vendorsDone = true;
      }),
    );
  };

  PAINT.regulars = (v, foot) => {
    const hb = HB(),
      P = A.peopleData ? A.peopleData() : null;
    if (!P) {
      v.append(foot());
      return;
    }
    const list = P.customers[S().site];
    v.append(
      h(
        'p',
        { class: 'muted' },
        'The people who walk in and expect to be known. A new person greeting them by name is the fastest way to keep them.',
      ),
    );
    const box = h('div', { class: 'list card' });
    list.forEach(c =>
      box.append(
        h(
          'div',
          { class: 'item horow' },
          h(
            'label',
            { class: 'checkrow' },
            h('input', {
              type: 'checkbox',
              checked: !!c.regular,
              onchange: e => {
                c.regular = e.target.checked;
                A.save();
              },
            }),
            h('b', null, c.n.replace(' (sample)', '')),
          ),
          h('input', {
            type: 'text',
            value: c.likes || '',
            maxlength: '120',
            'aria-label': 'What ' + c.n + ' likes',
            placeholder: 'What they like, what they expect',
            onchange: e => {
              c.likes = e.target.value.trim();
              A.save();
            },
          }),
        ),
      ),
    );
    if (!list.length)
      box.append(h('p', { class: 'small muted' }, 'No customers in the app yet. Add your regulars here.'));
    const n = h('input', { type: 'text', maxlength: '60', placeholder: 'Name' }),
      l = h('input', { type: 'text', maxlength: '120', placeholder: 'What they like or expect' });
    v.append(
      box,
      h(
        'form',
        {
          class: 'card grid',
          onsubmit: e => {
            e.preventDefault();
            if (!n.value.trim()) return;
            list.push({
              id: uid(),
              n: n.value.trim(),
              email: '',
              phone: '',
              bday: '',
              likes: l.value.trim(),
              consent: false,
              notes: '',
              orders: [],
              since: isoDay(new Date()),
              regular: true,
            });
            A.save();
            A.route();
          },
        },
        h('h2', null, 'Add a regular'),
        h('div', { class: 'grid g2' }, n, l),
        h('button', { class: 'btn ghost sm', type: 'submit' }, 'Add'),
      ),
    );
    v.append(
      foot(null, () => {
        hb.regularsDone = true;
      }),
    );
  };

  PAINT.money = (v, foot) => {
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'The money picture'));
      v.append(foot());
      return;
    }
    const m = HM(),
      founder = modeOf() === 'new',
      // fixp1 (p04): numbers the app already has (last month's sales, rent and staff pay), not asked again. They fill
      // the empty boxes once Money has added them up, marked "found in your records".
      took = {},
      boxes = {};
    const num = (k, label, hint) => {
      const inp = h('input', {
        type: 'number',
        min: '0',
        step: '1',
        inputmode: 'decimal',
        value: m[k] || '',
        placeholder: hint || '',
        onchange: e => {
          m[k] = e.target.value === '' ? '' : +e.target.value;
          delete took[k];
          A.save();
          drawSum();
        },
      });
      const lab = h('label', { class: 'f' }, label, inp);
      boxes[k] = [inp, lab];
      return lab;
    };
    if (!founder)
      fromRecords().then(rec => {
        ['sales', 'rent', 'payroll'].forEach(k => {
          const b = boxes[k];
          if (!b || !(rec[k] > 0) || b[0].value !== '' || !(m[k] === '' || m[k] == null) || !b[0].isConnected) return;
          b[0].value = rec[k];
          took[k] = b[0];
          b[1].append(
            h('span', { class: 'small hofound' }, FOUND_SAY + (rec.month ? ' (from ' + rec.month + ')' : '')),
          );
        });
      });
    v.append(
      h(
        'p',
        { class: 'muted' },
        founder
          ? 'Rough numbers are fine. This is the picture your first plan is checked against, and you can change it any time.'
          : 'Rough numbers are fine. A new owner who knows these five numbers already knows more than most managers.',
      ),
    );
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h(
          'div',
          { class: 'grid g2' },
          founder
            ? num('savings', 'Money you can put in to start ($)', 'e.g. 40000')
            : num('sales', "A normal week's sales ($)", 'From Shopify, or a guess'),
          num('rent', 'Rent each month ($)'),
          num('payroll', 'Staff pay each month ($)', 'Before taxes'),
          num('cash', 'Cash in the bank today ($)'),
          founder
            ? num('buildout', 'First stock and fixtures ($)', 'Shelves, register, first orders')
            : num('loan', 'Loan payments each month ($)'),
        ),
      ),
    );
    const bills = h('div', { class: 'list' });
    const drawB = () => {
      bills.replaceChildren(
        ...m.bills.map(b =>
          h(
            'div',
            { class: 'item horow' },
            h('b', null, b.t),
            h('input', {
              type: 'number',
              min: '0',
              value: b.amt || '',
              'aria-label': b.t + ' per month',
              onchange: e => {
                b.amt = +e.target.value || 0;
                A.save();
                drawSum();
              },
            }),
            h('input', {
              type: 'text',
              value: b.due || '',
              maxlength: '30',
              'aria-label': 'When ' + b.t + ' is due',
              placeholder: 'Due (e.g. the 1st)',
              onchange: e => {
                b.due = e.target.value.trim();
                A.save();
              },
            }),
            h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                onclick: () => {
                  m.bills = m.bills.filter(x => x.id !== b.id);
                  A.save();
                  drawB();
                  drawSum();
                },
              },
              'Remove',
            ),
          ),
        ),
      );
    };
    drawB();
    const bt = h('input', { type: 'text', maxlength: '60', placeholder: 'Bill (insurance, internet, POS…)' }),
      ba = h('input', { type: 'number', min: '0', placeholder: '$ a month' });
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Other monthly bills'),
        bills,
        h(
          'form',
          {
            class: 'row',
            onsubmit: e => {
              e.preventDefault();
              if (!bt.value.trim()) return;
              m.bills.push({ id: uid(), t: bt.value.trim(), amt: +ba.value || 0, due: '' });
              bt.value = ba.value = '';
              A.save();
              drawB();
              drawSum();
            },
          },
          bt,
          ba,
          h('button', { class: 'btn ghost sm', type: 'submit' }, 'Add'),
        ),
      ),
    );
    const sum = h('div', { class: 'card hosum' });
    v.append(sum);
    function drawSum() {
      const s = moneySummary();
      sum.replaceChildren(
        ...(s
          ? s.lines.map(l => h('p', null, l))
          : [h('p', { class: 'small muted' }, 'Add the numbers above and the plain-words picture shows here.')]),
      );
    }
    drawSum();
    // fixp1 (p04): numbers found in the records are saved with the step, as shown (or as changed)
    v.append(
      foot(null, () => {
        Object.entries(took).forEach(([k, inp]) => {
          if (inp.value !== '' && (m[k] === '' || m[k] == null)) m[k] = +inp.value;
        });
      }),
    );
  };
  // The money picture in plain words (used here and on the handbook page).
  const money = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US');
  function moneySummary() {
    const m = (S().handmoney || {})[S().site];
    if (!m) return null;
    const fixed =
      (+m.rent || 0) + (+m.payroll || 0) + (+m.loan || 0) + (m.bills || []).reduce((t, b) => t + (+b.amt || 0), 0);
    if (!fixed && !m.sales && !m.savings) return null;
    const lines = [],
      margin = 0.42; // a typical bookstore keeps about 42 cents of each sales dollar after the cost of the books
    if (fixed) lines.push('It costs about ' + money(fixed) + ' a month to keep the doors open, before buying stock.');
    if (fixed)
      lines.push(
        'At a typical ' +
          Math.round(margin * 100) +
          '% margin, that is about ' +
          money(fixed / margin / 4.33) +
          ' in sales every week just to break even.',
      );
    if (m.sales && fixed) {
      const left = m.sales * 4.33 * margin - fixed;
      lines.push(
        'At ' +
          money(+m.sales) +
          ' a week, about ' +
          money(Math.abs(left)) +
          ' a month is ' +
          (left >= 0 ? 'left over' : 'missing') +
          ' after costs.',
      );
    }
    if (m.cash && fixed)
      lines.push(
        'Cash in the bank covers about ' + Math.max(0, Math.round((+m.cash / fixed) * 10) / 10) + ' months of costs.',
      );
    if (m.savings)
      lines.push(
        'Starting money: ' +
          money(+m.savings) +
          (m.buildout
            ? ', with ' +
              money(+m.buildout) +
              ' for first stock and fixtures, leaving ' +
              money(+m.savings - +m.buildout) +
              ' to live through the first slow months.'
            : '.'),
      );
    return { fixed, lines };
  }

  PAINT.calls = (v, foot) => {
    const hb = HB();
    const box = h('div', { class: 'list' });
    const drawC = () => {
      box.replaceChildren(
        ...hb.contacts.map(c =>
          h(
            'div',
            { class: 'item horow' },
            h('b', null, c.role),
            h('input', {
              type: 'text',
              value: c.name || '',
              maxlength: '120',
              'aria-label': c.role + ': name and phone',
              placeholder: 'Name and phone',
              onchange: e => {
                if (hasCode(e.target.value))
                  return toast(
                    'Not saved: that looks like a code. Everyone on the team can read this page. Write who has it, not the code itself.',
                  );
                c.name = e.target.value.trim();
                A.save();
              },
            }),
            h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                onclick: () => {
                  hb.contacts = hb.contacts.filter(x => x.id !== c.id);
                  A.save();
                  drawC();
                  drawIdeas();
                },
              },
              'Remove',
            ),
          ),
        ),
      );
    };
    const ideas = h('div', { class: 'chips' });
    const drawIdeas = () =>
      ideas.replaceChildren(
        ...CONTACT_ROLES.filter(r => !hb.contacts.some(c => c.role === r)).map(r =>
          h(
            'button',
            {
              class: 'chip',
              type: 'button',
              onclick: () => {
                hb.contacts.push({ id: uid(), role: r, name: '' });
                A.save();
                drawC();
                drawIdeas();
              },
            },
            '+ ' + r,
          ),
        ),
      );
    drawC();
    drawIdeas();
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Who to call'),
        h(
          'p',
          { class: 'small muted' },
          'Tap a role to add it. No passwords or alarm codes here: keep those in a password manager.',
        ),
        box,
        ideas,
      ),
    );
    // Things only the old manager knew
    const qs = h('div', { class: 'grid' });
    KNOW_QS.forEach(q => {
      const x = hb.know.find(k => k.q === q);
      qs.append(
        h(
          'label',
          { class: 'f' },
          q,
          h(
            'textarea',
            {
              rows: '2',
              maxlength: '1000',
              onchange: e => {
                const a = e.target.value.trim();
                if (hasCode(a))
                  return toast(
                    'Not saved: that looks like a code. Everyone on the team can read this page. Write who has it, not the code itself.',
                  );
                const y = hb.know.find(k => k.q === q);
                if (y) y.a = a;
                else hb.know.push({ id: uid(), q, a });
                A.save();
              },
            },
            x ? x.a : '',
          ),
        ),
      );
    });
    const msg =
      "Hi! I'm taking over at " +
      A.site().name +
      '. Could you help me with a few things only you know? Short answers are perfect.\n\n' +
      KNOW_QS.map((q, k) => k + 1 + '. ' + q).join('\n') +
      '\n\nThank you so much.';
    const cb = h(
      'button',
      { class: 'btn ghost sm', type: 'button', onclick: () => copy(msg, cb) },
      'Copy the questions',
    );
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Things only the old manager knew'),
        h(
          'p',
          { class: 'small muted' },
          'Answer what you can. If the old manager is on good terms, send them the questions: most people are glad to help for 15 minutes.',
        ),
        h(
          'div',
          { class: 'row' },
          cb,
          h(
            'a',
            {
              class: 'btn ghost sm',
              href:
                'mailto:?subject=' +
                encodeURIComponent('A few questions about ' + A.site().name) +
                '&body=' +
                encodeURIComponent(msg),
            },
            'Email them',
          ),
        ),
        qs,
      ),
    );
    v.append(foot());
  };

  PAINT.done = v => {
    const hb = HB(),
      steps = STEPS[modeOf()].filter(s => s !== 'done' && s !== 'start');
    const left = steps.filter(s => !filled(s));
    v.append(
      h(
        'div',
        { class: 'card hodone' },
        h('h2', null, left.length ? 'Almost there' : 'The store is written down'),
        h(
          'p',
          null,
          hb.who
            ? hb.who +
                "'s plan is ready: " +
                (modeOf() === 'new'
                  ? 'six stages, from paperwork to opening day'
                  : RAMPLEN() + ' days, a few short jobs each day') +
                '. Each job ticks itself off when it is done in the app.'
            : 'Add who is taking over first.',
        ),
        left.length
          ? h(
              'p',
              { class: 'small' },
              'Still open (you can come back any time): ',
              left.map((s, k) => [k ? ', ' : '', h('a', { href: '#/handover/' + s }, TITLES[s].split(',')[0])]),
            )
          : null,
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => {
                hb.handedAt = new Date().toISOString();
                makePlan();
                A.save();
                A.go('ramp');
              },
            },
            hb.who ? 'Open ' + hb.who + "'s plan" : 'Open the plan',
          ),
          h('a', { class: 'btn ghost', href: '#/handbook' }, 'See "How this store runs"'),
        ),
      ),
    );
  };
  const RAMPLEN = () => {
    const t = window.SSRamp && window.SSRamp.TRACKS[trackFor(HB().role)];
    return t ? t.days.length : 5;
  };
  const trackFor = role =>
    modeOf() === 'new'
      ? 'founder'
      : role === 'staff'
        ? 'staff'
        : role === 'lead' || role === 'manager'
          ? 'manager'
          : 'owner';
  function makePlan() {
    const hb = HB();
    if (!hb.who || !window.SSRamp) return;
    window.SSRamp.add({
      who: hb.who,
      tier: hb.role || 'owner',
      track: trackFor(hb.role),
      start: hb.start || isoDay(new Date()),
      mode: hb.exp || 'new',
    });
  }

  // ---------- "How this store runs" ----------
  function handbook(v) {
    const hb = HB(),
      site = A.site(),
      sh = S().shifts || {};
    const lists =
      (window.SSShifts && window.SSShifts.lists ? window.SSShifts.lists() : null) ||
      (sh.lists && sh.lists[S().site]) ||
      null;
    const shown = t => !(window.SSShifts && SSShifts.stepOff && SSShifts.stepOff(t)); // no drawer steps where none is counted
    const P = A.peopleData && isLead() ? A.peopleData() : null;
    v.append(
      head(
        'Start here · ' + site.name,
        'How this store runs',
        'Everything a new person needs to know, in one place. The Ask button answers questions from it too.',
      ),
    );
    if (window.SSRamp) window.SSRamp.mark('handbook');
    const still = A.sitcomAt && A.sitcomAt('ramp:handbook', 'now');
    if (still) v.append(still);
    const edit = step =>
      isMgr() ? h('a', { class: 'linkbtn small noprint', href: '#/handover/' + step }, 'Edit') : null;
    const sec = (ic, t, step, ...kids) =>
      h(
        'section',
        { class: 'card grid hbsec' },
        h('div', { class: 'row' }, h('h2', null, h('span', { 'aria-hidden': 'true' }, ic + ' '), t), edit(step)),
        ...kids,
      );
    const today = DAYKEY[new Date().getDay()];
    if (hoursOf())
      v.append(
        sec(
          '🕰️',
          'Hours',
          'hours',
          h(
            'dl',
            { class: 'hbhours' },
            DAYS.map(([d, n]) => [
              h('dt', { class: d === today ? 'now' : null }, n),
              h('dd', { class: d === today ? 'now' : null }, hoursLine(d)),
            ]),
          ),
        ),
      );
    if (hb.rhythm.length) {
      const order = r => (r.day === 'daily' ? -1 : DAYS.findIndex(d => d[0] === r.day));
      v.append(
        sec(
          '🗓️',
          'Every week',
          'hours',
          h(
            'ul',
            { class: 'hblist' },
            hb.rhythm
              .slice()
              .sort((a, b) => order(a) - order(b))
              .map(r =>
                h(
                  'li',
                  null,
                  h(
                    'b',
                    null,
                    r.day === 'daily' ? 'Every day' : r.day ? DAYS.find(d => d[0] === r.day)[1] : 'Some day',
                    ': ',
                  ),
                  r.href ? h('a', { href: r.href }, r.t) : r.t,
                  r.who ? ' (' + r.who + ')' : '', // fixw40: an owner duty given to someone
                ),
              ),
          ),
        ),
      );
    }
    if (lists)
      v.append(
        sec(
          '🔑',
          'Opening and closing',
          'openclose',
          h(
            'div',
            { class: 'grid g2' },
            h(
              'div',
              null,
              h('h3', null, 'Opening'),
              h(
                'ol',
                null,
                (lists.open || []).filter(shown).map(x => h('li', null, x)),
              ),
            ),
            h(
              'div',
              null,
              h('h3', null, 'Closing'),
              h(
                'ol',
                null,
                (lists.close || []).filter(shown).map(x => h('li', null, x)),
              ),
            ),
          ),
          h('a', { class: 'btn ghost sm', href: '#/checklists' }, "Open today's checklist"),
        ),
      );
    if (P) {
      const vs = P.vendors[S().site].filter(x => x.status === 'Active');
      if (vs.length)
        v.append(
          sec(
            '📦',
            'Who we buy from',
            'vendors',
            h(
              'ul',
              { class: 'hblist' },
              vs.map(x =>
                h(
                  'li',
                  null,
                  h('b', null, x.name),
                  ': ',
                  [
                    x.how ? 'order by ' + x.how : 'how to order not written down yet',
                    x.orderDay
                      ? x.orderDay === 'monthly'
                        ? 'once a month'
                        : 'on ' + DAYS.find(d => d[0] === x.orderDay)[1] + 's'
                      : '',
                    x.lead ? 'arrives in about ' + x.lead + ' days' : '',
                    x.contact ? 'contact ' + x.contact : '',
                  ]
                    .filter(Boolean)
                    .join(', ') + '.',
                ),
              ),
            ),
          ),
        );
    }
    const regs = A.peopleData ? A.peopleData().customers[S().site].filter(c => c.regular) : [];
    if (regs.length)
      v.append(
        sec(
          '💛',
          'Our regulars',
          'regulars',
          h('p', { class: 'small muted' }, 'Greet them by name.'),
          h(
            'ul',
            { class: 'hblist' },
            regs.map(c => h('li', null, h('b', null, c.n.replace(' (sample)', '')), c.likes ? ': ' + c.likes : '')),
          ),
        ),
      );
    if (isMgr()) {
      const s = moneySummary();
      if (s)
        v.append(
          sec(
            '💰',
            'The money picture',
            'money',
            h('p', { class: 'small muted' }, 'Managers and the owner only.'),
            ...s.lines.map(l => h('p', null, l)),
          ),
        );
    }
    if (hb.contacts.some(c => c.name))
      v.append(
        sec(
          '📞',
          'Who to call',
          'calls',
          h(
            'ul',
            { class: 'hblist' },
            hb.contacts.filter(c => c.name).map(c => h('li', null, h('b', null, c.role + ': '), c.name)),
          ),
        ),
      );
    const kh = A.knowSection && A.knowSection();
    if (kh) v.append(kh);
    const know = hb.know.filter(k => k.a);
    if (know.length)
      v.append(
        sec(
          '🧠',
          'Good to know',
          'calls',
          h(
            'dl',
            { class: 'hbknow' },
            know.map(k => [h('dt', null, k.q), h('dd', null, k.a)]),
          ),
        ),
      );
    if (v.querySelectorAll('section').length === 0)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Nothing written down yet'),
          h(
            'p',
            null,
            isMgr() ? 'The hand-over takes about 20 minutes and fills this page.' : 'Ask a manager to fill this in.',
          ),
          isMgr()
            ? h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/handover' }, 'Start the hand-over'))
            : null,
        ),
      );
    v.append(
      h(
        'div',
        { class: 'row noprint' },
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => print() }, 'Print it'),
      ),
    );
  }

  A.handbook = { HB, HM, todayHours, hoursOf, hoursAltOn, DAYKEY, DAYS, moneySummary, filled, STEPS, modeOf };
  A.register({
    id: 'handover',
    name: 'Hand-over and first days',
    what: 'Set the store up once so someone new can run it within days: how the store runs (hours, weekly rhythm, opening and closing, vendors, regulars, the money picture, who to call), and a day-by-day plan for a new owner, manager, hire or first-time founder.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: {
      handover: { t: 'Hand-over', ic: '🤝', render: handover, min: 'manager', area: 'home', group: 'Start here' },
      handbook: { t: 'How this store runs', ic: '📖', render: handbook, area: 'home', group: 'Start here' },
    },
  });
})();
