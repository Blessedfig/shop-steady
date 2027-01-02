// Note for the next shift (Dec 4 2026 review): what the closing person passes on, so the next person doesn't have to
// text the owner. Four prompts, all optional: unfinished work, promises made to customers, deliveries coming, anything odd.
// The next shift sees it at the top of Today (Front desk too) until they tap "Got it"; the writer sees it waiting or seen.
// Shared area 'handoff' = [{id, site, at, by, left, promised, coming, odd, seen:{<name>:at}}], newest first, 60 kept.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast } = A;
  const S = () => A.state();
  const L = () => {
    const s = S();
    s.handoff = Array.isArray(s.handoff) ? s.handoff : [];
    return s.handoff;
  };
  const here = () => L().filter(n => n.site === S().site);
  const who = () => A.me();
  const FIELDS = [
    ['left', 'Not finished yet', 'Half the new boxes are still in the back; the window display needs its sign'],
    [
      'promised',
      'Promised a customer',
      "Mrs. Olson picks up her order Thursday; told a man we'd call about the sequel",
    ],
    ['coming', 'Coming in', 'Two boxes from the distributor tomorrow morning'],
    ['odd', 'Anything odd', 'The card reader dropped twice; the back door sticks'],
    ['numbers', "Today's numbers", 'Cash sales $212.40 (14 sales); drawer balanced'],
    // w25 (a06): a "Shift log update" saved in Notes (notes.js), shown to the next shift too. No box of its own here.
    ['log', 'From the shift log', '', true],
    // fixp7 (p17): "Tell the team ›" after a Store rule is saved (referee.js). No box of its own here.
    ['rule', 'New store rule', '', true],
    // fixp9 (p22): "Tell the team ›" on a planned event (events.js). No box of its own here.
    ['soon', 'Coming up', '', true],
  ];
  const why = 'Why it helps you: the next person starts knowing what you know, and nobody calls you on your day off.';
  // Wave 6 (zv302 #1, council r124 B12): a manager covering for the owner needs a private line up. "Owner only" saves the
  // note in 'staffnotes', which the database keeps from staff phones (sync.js PRIVATE), and the app shows it only to
  // the owner and the person who wrote it: on this page, at the top of the owner's Today and in the owner's Inbox.
  const isOwner = () => S().tier === 'owner';
  const canPrivate = () => S().tier === 'manager' && (A.demo || ['manager', 'owner'].includes(A.myRole));
  const SN = () => {
    const s = S();
    if (!Array.isArray(s.staffnotes)) s.staffnotes = [];
    return s.staffnotes;
  };
  const toOwner = () => SN().filter(x => x.kind === 'owner' && x.site === S().site && (isOwner() || x.by === who()));
  const ownerUnseen = () => (isOwner() ? toOwner().find(x => !x.seen) || null : null);
  const textOf = n =>
    FIELDS.filter(([k]) => n[k])
      .map(([k, t]) => t + ': ' + n[k])
      .join(' · ');

  function noteBody(n) {
    return h(
      'div',
      { class: 'handbody' },
      FIELDS.filter(([k]) => n[k]).map(([k, t]) => h('p', null, h('b', null, t + ': '), n[k])),
    );
  }
  // fixp8 (p17): a note that is only a new store rule (Tell the team) stacks on its own on Today until Got it, so a
  // later shift note doesn't push it out. Shift notes work as before.
  // fixp9 (p22): an event's "Coming up" note stacks the same way
  const ruleOnly = n => !!(n.rule || n.soon) && FIELDS.every(([k]) => k === 'rule' || k === 'soon' || !n[k]);
  // the newest note from someone else that this person hasn't marked as seen (within 3 days)
  function unseen() {
    const me = who(),
      cut = Date.now() - 3 * 864e5;
    return here().find(n => !ruleOnly(n) && n.by !== me && new Date(n.at) > cut && !(n.seen || {})[me]) || null;
  }
  // new store rules from someone else not marked seen (within 14 days), oldest first
  const rulesUnseen = () => {
    const me = who(),
      cut = Date.now() - 14 * 864e5;
    return here()
      .filter(n => ruleOnly(n) && n.by !== me && new Date(n.at) > cut && !(n.seen || {})[me])
      .reverse();
  };
  const gotIt = n =>
    h(
      'button',
      {
        class: 'btn sm',
        type: 'button',
        onclick: () => {
          n.seen = n.seen || {};
          n.seen[who()] = new Date().toISOString();
          A.save();
          A.route();
        },
      },
      'Got it',
    );
  const ruleCard = n =>
    h(
      'div',
      { class: 'card handoff handrule', role: 'note' },
      h('h2', null, n.rule ? '📌 New store rule' : '📅 Coming up'),
      h('p', { class: 'small muted' }, n.by + ' · ' + A.fmtTime(n.at)),
      n.rule ? h('p', null, n.rule) : null,
      n.soon ? h('p', null, n.soon) : null,
      h(
        'div',
        { class: 'row' },
        gotIt(n),
        n.rule ? h('a', { class: 'btn ghost sm', href: '#/rules' }, 'All store rules') : null,
      ),
    );
  // Wave 1 (zv260, council r119 item 1): the writer never saw it on Today (it's for the next person), so it looked lost.
  // The writer now sees their own newest note's state on Today: waiting, or who saw it and when, until they tap OK.
  const seenBy = n => Object.keys(n.seen || {}).filter(x => x !== n.by);
  function mine() {
    const me = who(),
      cut = Date.now() - 3 * 864e5;
    const n = here().find(x => new Date(x.at) > cut);
    return n && n.by === me && !n.wok ? n : null;
  }
  // "View as" a lower level on your own login shows your note the way the next person sees it (nothing is marked)
  const preview = () => !!(A.myRole && A.RANK && (A.RANK[S().tier] || 0) < (A.RANK[A.myRole] || 0));
  function seenLine(n) {
    const by = seenBy(n);
    return by.length
      ? '✓ Seen by ' + by.map(x => x + ' (' + A.fmtTime(n.seen[x]) + ')').join(', ')
      : A.offline && A.offline.notSent('handoff', n.id) // pass 3 (p05)
        ? 'Not sent yet: saved on ' + A.offline.where() + '. It goes to the next shift when the signal is back.'
        : 'Nobody has tapped Got it yet. It stays at the top of their Today until they do.';
  }
  function ownerCard(x) {
    return h(
      'div',
      { class: 'card handoff ownernote', role: 'note' },
      h('h2', null, '🔒 Note to you from ' + x.by),
      h('p', { class: 'small muted' }, A.fmtTime(x.at) + ' · Only you and ' + x.by + ' can see this.'),
      noteBody(x),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              x.seen = { at: new Date().toISOString(), by: who() };
              A.save();
              A.route();
            },
          },
          'Got it',
        ),
      ),
    );
  }
  function card() {
    const rs = rulesUnseen().map(ruleCard),
      one = card1();
    if (!rs.length) return one;
    const fr = document.createDocumentFragment();
    fr.append(...rs);
    if (one) fr.append(one);
    return fr;
  }
  function card1() {
    const o = ownerUnseen();
    if (o) return ownerCard(o);
    const n = unseen();
    if (!n) {
      const m = mine();
      if (!m) return null;
      if (preview())
        return h(
          'div',
          { class: 'card handoff', role: 'note' },
          h('h2', null, '🔁 From the last shift'),
          h('p', { class: 'small muted' }, 'Preview: the next person sees your note like this, at the top of Today.'),
          noteBody(m),
        );
      const seen = seenBy(m).length > 0;
      return h(
        'div',
        { class: 'card soft handoffmine', role: 'status' },
        h('b', null, '🔁 Your note for the next shift'),
        h('p', { class: 'small' + (seen ? '' : ' muted') }, seenLine(m)),
        h(
          'div',
          { class: 'row' },
          seen
            ? h(
                'button',
                {
                  class: 'btn quiet sm',
                  type: 'button',
                  onclick: () => {
                    m.wok = new Date().toISOString();
                    A.save();
                    A.route();
                  },
                },
                'OK',
              )
            : null,
          h('a', { class: 'btn ghost sm', href: '#/handoff' }, 'See or add to it'),
        ),
      );
    }
    return h(
      'div',
      { class: 'card handoff', role: 'note' },
      h('h2', null, '🔁 From the last shift'),
      h('p', { class: 'small muted' }, n.by + ' · ' + A.fmtTime(n.at)),
      noteBody(n),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              n.seen = n.seen || {};
              n.seen[who()] = new Date().toISOString();
              A.save();
              A.route();
            },
          },
          'Got it',
        ),
        h('a', { class: 'btn ghost sm', href: '#/handoff' }, 'Leave one back'),
      ),
    );
  }
  function view(v) {
    v.append(
      head(
        'Today',
        'Note for the next shift',
        'A minute at closing saves the next person (and the owner) a lot of guessing. Fill in only what applies.',
      ),
    );
    const f = h('form', { class: 'card grid' }, h('p', { class: 'small muted' }, why));
    // Wave 4 (zv284): the first box typed came back empty after a redraw. What is typed is kept on this device until
    // Pass it on, and put back when the page draws again.
    // Dec 24: one draft per person. On the store tablet the next person saw the last one's half note. With nobody tapped in
    // there is no telling whose it is, so nothing is kept.
    const old = 'ss-handoff-draft:' + S().site,
      dk = A.sharedTablet() && !A.whoNow() ? null : old + ':' + who();
    let draft = {};
    try {
      localStorage.removeItem(old); // from before, when everyone shared one
      draft = (dk && JSON.parse(localStorage.getItem(dk) || '{}')) || {};
    } catch (e) {}
    if (!(Date.now() - (draft._at || 0) < 12 * 36e5)) draft = {}; // a half note from an earlier day is not put back
    const keep = () => {
      if (!dk) return;
      const d = {};
      f.querySelectorAll('textarea').forEach(t => t.value.trim() && (d[t.name] = t.value));
      // Dec 27 anchor 9 (a08): "Owner only" is kept too, so a redraw never turns a private note into one for everyone
      const to = f.querySelector('input[name=to]:checked');
      if (to && to.value === 'owner') d._to = 'owner';
      try {
        if (Object.keys(d).length) localStorage.setItem(dk, JSON.stringify(Object.assign(d, { _at: Date.now() })));
        else localStorage.removeItem(dk);
      } catch (e) {}
    };
    FIELDS.filter(x => !x[3]).forEach(([k, t, ex]) =>
      f.append(
        h(
          'label',
          { class: 'f' },
          t,
          h(
            'textarea',
            { name: k, rows: '2', maxlength: '400', placeholder: 'e.g. ' + ex, oninput: keep },
            draft[k] || '',
          ),
        ),
      ),
    );
    const priv = canPrivate()
      ? h(
          'fieldset',
          { class: 'f whosees' },
          h('legend', null, 'Who sees this'),
          h(
            'label',
            { class: 'checkrow' },
            h('input', { type: 'radio', name: 'to', value: 'shift', checked: draft._to !== 'owner', onchange: keep }),
            h('span', null, 'Next shift (everyone who opens Today)'),
          ),
          h(
            'label',
            { class: 'checkrow' },
            h('input', { type: 'radio', name: 'to', value: 'owner', checked: draft._to === 'owner', onchange: keep }),
            h('span', null, 'Owner only (the owner and you)'),
          ),
        )
      : null;
    if (priv) f.append(priv);
    else if (!isOwner())
      f.append(
        h(
          'p',
          { class: 'small muted' },
          'Just for the owner? Use ',
          h('a', { href: '#/needowner' }, 'I need the owner'),
          '.',
        ),
      );
    f.append(h('button', { class: 'btn', type: 'submit' }, 'Pass it on'));
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        n = { id: A.uid(), site: S().site, at: new Date().toISOString(), by: who(), seen: {} };
      FIELDS.forEach(([k]) => {
        const x = String(d.get(k) || '').trim();
        if (x) n[k] = x.slice(0, 400);
      });
      if (!FIELDS.some(([k]) => n[k])) return toast('Write at least one thing, or skip it today');
      if (priv && d.get('to') === 'owner') {
        const x = Object.assign({}, n, { kind: 'owner', text: textOf(n), when: n.at.slice(0, 10) });
        delete x.seen;
        SN().unshift(x);
        A.save();
        try {
          localStorage.removeItem(dk);
        } catch (e) {}
        // fixw38 (anchor 26, a08): the confirmation comes first, before anything the next page shows
        toast(
          "Sent to the owner ✓ Only the owner sees it, not the next shift. It shows on the owner's Today until they tap Got it.",
          { first: true },
        );
        A.go('home');
        return;
      }
      n.seen[who()] = n.at;
      L().unshift(n);
      L().splice(60);
      A.save();
      try {
        localStorage.removeItem(dk);
      } catch (e) {}
      toast(
        'Passed on ✓ It shows at the top of Today for the next person until they tap Got it. Your Today shows when it is seen.',
        { first: true },
      );
      A.go('home');
    });
    v.append(f);
    // Wave 9 (zv329 #4): the sender reads an "Owner only" note again under Recent notes, as "Sent to the owner".
    // Nobody else sees it. The owner keeps the card below.
    const mineUp = isOwner() ? toOwner().slice(0, 10) : [],
      sent = isOwner() ? [] : toOwner();
    if (mineUp.length)
      v.append(
        h(
          'div',
          { class: 'card ownernotes' },
          h('h2', null, '🔒 Notes to the owner'),
          h(
            'p',
            { class: 'small muted' },
            isOwner() ? 'Only you and the person who wrote each one see these.' : 'Only you and the owner see these.',
          ),
          mineUp.map(x =>
            h(
              'div',
              { class: 'item' },
              h(
                'span',
                { class: 'small muted' },
                x.by +
                  ' · ' +
                  A.fmtTime(x.at) +
                  ' · ' +
                  (x.seen ? 'seen by the owner ' + A.fmtTime(x.seen.at) : 'the owner has not seen it yet'),
              ),
              noteBody(x),
            ),
          ),
        ),
      );
    const past = here()
      .concat(sent)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .slice(0, 10);
    // Wave 5 (zv290): with no notes the section was missing, so "no note" looked the same as "can't find it"
    if (!past.length)
      v.append(
        h(
          'div',
          { class: 'card handrecent' },
          h('h2', null, 'Recent notes'),
          h('p', { class: 'muted handnone' }, 'No notes yet.'),
        ),
      );
    else
      v.append(
        h(
          'div',
          { class: 'card handrecent' },
          h('h2', null, 'Recent notes'),
          past.map(n =>
            n.kind === 'owner'
              ? h(
                  'div',
                  { class: 'item senttoowner' },
                  h(
                    'span',
                    { class: 'small muted' },
                    '🔒 Sent to the owner · ' +
                      A.fmtTime(n.at) +
                      ' · ' +
                      (n.seen ? 'seen by the owner ' + A.fmtTime(n.seen.at) : 'the owner has not seen it yet') +
                      '. Only you and the owner see it.',
                  ),
                  noteBody(n),
                )
              : h(
                  'div',
                  { class: 'item' },
                  h(
                    'span',
                    { class: 'small muted' },
                    n.by +
                      ' · ' +
                      A.fmtTime(n.at) +
                      ' · ' +
                      (seenBy(n).length ? 'seen by ' + seenBy(n).join(', ') : 'waiting for the next shift'),
                  ),
                  noteBody(n),
                ),
          ),
        ),
      );
    // Dec 27 anchor 11 (a12): the opening step "Check messages" opens here to read: the last notes first, the form under them
    const rc = v.querySelector('.handrecent');
    if (A.param && A.param() === 'read' && rc) f.before(rc);
  }
  A.handoffCard = card;
  A.handoffNotes = here; // wave 5: the ? box answers "did anyone leave me a note?" from the same list
  // Round 20 (council r31): Cash drawer's count-out passes the day's numbers on in one tap.
  A.handoffAdd = fields => {
    const n = { id: A.uid(), site: S().site, at: new Date().toISOString(), by: who(), seen: {} };
    FIELDS.forEach(([k]) => {
      if (fields[k]) n[k] = String(fields[k]).slice(0, 400);
    });
    n.seen[who()] = n.at;
    L().unshift(n);
    L().splice(60);
    A.save();
    return n;
  };
  // fixp12 (p26): Notes' "For the owner" saves the same "Owner only" note (a manager). False when this login can't.
  A.ownerNote = t => {
    if (!canPrivate() || !String(t || '').trim()) return false;
    const n = { id: A.uid(), site: S().site, at: new Date().toISOString(), by: who(), log: String(t).slice(0, 400) };
    SN().unshift(Object.assign(n, { kind: 'owner', text: textOf(n), when: n.at.slice(0, 10) }));
    A.save();
    return true;
  };
  // ---------- How it went (#/recap/<from>.<to>, managers and the owner; round 3, theo) ----------
  // An owner who was away got a note with shifts and clock fixes and no sales; "how did her day go" took four screens.
  // One page for a day, a week or a trip, from what the app already keeps: sales, left over, the drawer, refunds and
  // credits, hours, steps not ticked, what broke. To read, copy or print. Left over only where Weekly shows it.
  const day = d => A.fmtDate(d).replace(/, \d{4}$/, '');
  const span = (a, b) => (a === b ? day(a) : day(a) + ' to ' + day(b));
  const short = t =>
    String(t)
      .split(/ \(|: /)[0]
      .slice(0, 70);
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;
  const drawerSay = x =>
    Math.abs(x.diff) < 0.005 ? 'matched' : A.money(Math.abs(x.diff)) + (x.diff > 0 ? ' over' : ' short');
  // One person's page, "How did Sky do?" (round 4, sky): what they did first, then what was left. Facts only, no grade.
  const recapOne = (id, from, to) => {
    const r = A.recapOne ? A.recapOne(id, from, to) : null;
    if (!r) return null;
    const S0 = S(),
      site = S0.site,
      is = by => by && A.samePerson(String(by), r.n),
      inR = at => at && A.isoDay(new Date(at)) >= from && A.isoDay(new Date(at)) <= to,
      on = at => day(A.isoDay(new Date(at))) + ': ',
      cut = t => {
        const s = String(t || '').replace(/^TODAY: /, '');
        return s.length > 160 ? s.slice(0, 157) + '…' : s;
      },
      out = [],
      add = (t, l, none) => out.push({ t, l: l.length ? l : [none] });
    add(
      'Clock',
      r.clock.map(x => day(x.d) + ': ' + x.t),
      'No clock-in on these days',
    );
    const part = x => day(x.d) + ', ' + (x.part === 'open' ? 'opening' : 'closing');
    add(
      'List steps ' + r.n + ' did',
      r.steps
        .filter(x => x.by.length)
        .map(x => part(x) + ', ' + x.by.length + ' of ' + x.total + ': ' + x.by.map(short).join('; ')),
      'None ticked under this name',
    );
    const left = r.steps.filter(x => x.left.length);
    if (left.length)
      add(
        'Steps nobody ticked',
        left.map(
          x => part(x) + ': ' + x.left.map(short).join('; ') + (x.others ? ' (others worked that day too)' : ''),
        ),
      );
    if (A.drawerOn && A.drawerOn()) {
      const ss = ((((S0.till || {}).sites || {})[site] || {}).sessions || []).filter(x => inR(x.inAt || x.closeAt)),
        l = [];
      ss.forEach(x => {
        if (x.inAt && is(x.who) && x.inTotal != null) l.push(on(x.inAt) + 'counted in, ' + A.money(x.inTotal));
        if (x.closeAt && x.diff != null && is(x.closedBy || x.who))
          l.push(on(x.closeAt) + 'counted out, ' + drawerSay(x));
      });
      const today = A.isoDay(new Date()),
        shut = new Set(ss.filter(x => x.closeAt).map(x => A.isoDay(new Date(x.closeAt))));
      r.days.filter(d => d < today && !shut.has(d)).forEach(d => l.push(day(d) + ': nobody counted the drawer out'));
      add('Cash drawer', l, 'Not counted by ' + r.n + ' on these days');
    }
    const told = (
      ((S0.knowhow || {}).asks || []).filter(a => a.site === site && !a.back && is(a.by) && inR(a.at)) || []
    )
      .map(a => ({ at: a.at, t: '“' + cut(a.q) + '”' + (a.done ? '' : ' (waiting for an answer)') }))
      .concat(
        (((S0.shifts || {}).reports || []).filter(x => x.site === site && is(x.by) && inR(x.at)) || []).map(x => ({
          at: x.at,
          t:
            cut(x.task) +
            (x.note ? ' (' + cut(x.note) + ')' : '') +
            (x.status === 'open' ? ', still open' : ', handled'),
        })),
        L()
          .filter(n => n.site === site && is(n.by) && inR(n.at))
          .map(n => ({ at: n.at, t: 'Note for the next shift: ' + cut(textOf(n)) })),
      )
      .sort((a, b) => a.at.localeCompare(b.at));
    add(
      'What ' + r.n + ' told you',
      told.map(x => on(x.at) + x.t),
      'Nothing written down',
    );
    const cust = (((S0.people || {}).customers || {})[site] || []).flatMap(c =>
        (c.orders || [])
          .filter(o => is(o.by) && inR(o.at))
          .map(o => ({ at: o.at, t: (o.item || 'An order') + ' for ' + c.n })),
      ),
      wants = ((S0.wants || {}).list || [])
        .filter(x => x.site === site && is(x.by) && inR(x.at))
        .map(x => ({ at: x.at, t: cut(x.title || x.text || 'A request') + (x.name ? ' for ' + x.name : '') }));
    add(
      'What customers asked ' + r.n + ' for',
      cust
        .concat(wants)
        .sort((a, b) => a.at.localeCompare(b.at))
        .map(x => on(x.at) + x.t),
      'No requests written down',
    );
    return { n: r.n, parts: out };
  };
  // [{t: heading, l: [lines]}]; a part with nothing to say says so, so an empty one never reads as "not looked at"
  A.recapParts = async (from, to) => {
    const D = A.daySales,
      m = A.money,
      next = A.addDays(to, 1),
      out = [],
      add = (t, l, none) => out.push({ t, l: l.length ? l : [none] });
    if (D) {
      const shop = await D.shopDays(from, next),
        ty = D.typed(from, next, S().site, shop.days),
        total = ty.reduce((a, x) => a + x.net, 0) + (+shop.net || 0),
        n = new Set([...ty.map(x => x.d), ...shop.days]).size,
        have = new Set([...ty.map(x => x.d), ...shop.days]),
        gap = (A.recapStaff ? A.recapStaff(from, to).days : []).filter(d => !have.has(d)),
        l = [];
      if (n) l.push(m(total) + ' before sales tax, ' + n + ' day' + (n === 1 ? '' : 's') + ' with sales');
      if (n > 1) ty.forEach(x => l.push(day(x.d) + ': ' + m(x.net)));
      if (gap.length) l.push('No sales in the app yet for ' + gap.map(day).join(', ') + ', and someone worked');
      add('Sales', l, 'No sales in the app for these days');
    }
    // Weekly's own number for the week, so the two never differ; not under one day
    if (from !== to && A.weekLeftAt && A.VIEWS.week && A.viewOn('week')) {
      const l = [];
      for (let w = A.weekOf(from); w <= to; w = A.addDays(w, 7)) {
        const e = A.addDays(w, 6);
        const v = await A.weekLeftAt(w).catch(() => null);
        if (v != null)
          l.push(
            'Week of ' +
              day(w) +
              (e >= A.isoDay(new Date()) ? ' so far' : '') +
              ': ' +
              (v < 0 ? '−' : '') +
              m(Math.abs(v)),
          );
      }
      if (l.length) add('Left over after costs (Weekly summary)', l);
    }
    const inR = at => at && A.isoDay(new Date(at)) >= from && A.isoDay(new Date(at)) <= to;
    if (A.drawerOn && A.drawerOn()) {
      const ss = ((((S().till || {}).sites || {})[S().site] || {}).sessions || []).filter(
        x => x.closeAt && inR(x.closeAt) && x.diff != null,
      );
      // a day someone worked and nobody counted the drawer is said too (round 4, omar); today may still be counted
      const counted = new Set(ss.map(x => A.isoDay(new Date(x.closeAt)))),
        today = A.isoDay(new Date()),
        not = (A.recapStaff ? A.recapStaff(from, to).days : []).filter(d => d < today && !counted.has(d));
      add(
        'Cash drawer',
        ss
          .map(x => ({ d: A.isoDay(new Date(x.closeAt)), t: drawerSay(x) }))
          .concat(not.map(d => ({ d, t: 'not counted out' })))
          .sort((a, b) => a.d.localeCompare(b.d))
          .map(x => day(x.d) + ': ' + x.t),
        'Not counted out on these days',
      );
    }
    const dec = A.awayDecided ? A.awayDecided(from) : [],
      late = A.awayDecided ? A.awayDecided(next).length : 0; // oldest first, so the later ones are the tail
    add('Refunds, credits and discounts', dec.slice(0, dec.length - late), 'None written down');
    if (A.recapStaff) {
      const r = A.recapStaff(from, to);
      add(
        'Who worked',
        r.hours.map(x => x.n + ': ' + A.fmtHrs(x.min)),
        'Nobody clocked in',
      );
      const gaps = r.gaps
        .map(
          x => day(x.d) + ': ' + x.n + ' clocked in at ' + A.clockAt(x.at) + ' and never clocked out (0 h until fixed)',
        )
        .concat(r.noIn.map(x => day(x.d) + ': ' + x.n + ' was planned ' + x.s + ' and did not clock in'));
      if (gaps.length) add('Clock times to fix (Timesheets)', gaps);
      if (r.days.length)
        add(
          'Opening and closing steps not ticked',
          r.missed.map(
            x =>
              day(x.d) +
              ', ' +
              (x.part === 'open' ? 'opening' : 'closing') +
              (x.done
                ? ' ' + x.done + ' of ' + x.total + ' ticked. Left: ' + x.left.map(short).join('; ')
                : ': none of ' + x.total + ' ticked'),
          ),
          'All ticked',
        );
      const hurt = ((S().knowhow || {}).asks || []).filter(a => a.hurt && a.site === S().site && !a.back && inR(a.at));
      if (hurt.length)
        out.unshift({
          t: 'Safety',
          l: hurt.map(
            a =>
              day(A.isoDay(new Date(a.at))) + ': ' + String(a.q).replace(/^TODAY: (Safety: )?/, '') + ' (' + a.by + ')',
          ),
        });
      add(
        'Broken or not done',
        r.reports.map(
          x => day(A.isoDay(new Date(x.at))) + ': ' + x.task + (x.status === 'open' ? ' (still open)' : ' (handled)'),
        ),
        'Nothing reported',
      );
    }
    return out;
  };
  const recapText = (from, to, parts, n) =>
    (n ? n + "'s work, " : 'How it went, ') +
    span(from, to) +
    '\n' +
    parts.map(p => '\n' + p.t + '\n' + p.l.map(x => '- ' + x).join('\n')).join('\n');
  function recap(v) {
    const today = A.isoDay(new Date()),
      q = String(A.param() || '').match(/^(\d{4}-\d\d-\d\d)(?:\.(\d{4}-\d\d-\d\d))?(?:\.([\w-]+))?$/) || [],
      pid = q[3] || '',
      left = A.ownerAwayFrom ? A.ownerAwayFrom() : '',
      from = q[1] && q[1] <= today ? q[1] : today,
      to = q[1] ? (q[2] && q[2] >= from && q[2] <= today ? q[2] : q[2] ? today : from) : today;
    v.append(
      head(
        'Today',
        'How it went',
        'One day or many on one page: sales, the drawer, refunds, who worked and what was missed.',
      ),
    );
    if (!isMgr()) return v.append(A.needLevel('manager', 'How it went'));
    const go = (a, b) => '#/recap/' + a + '.' + b + (pid ? '.' + pid : ''),
      link = (t, a, b) => h('a', { class: 'btn sm' + (a === from && b === to ? '' : ' ghost'), href: go(a, b) }, t),
      f = h('input', { type: 'date', value: from, max: today, 'aria-label': 'From' }),
      u = h('input', { type: 'date', value: to, max: today, 'aria-label': 'To' }),
      jump = () => f.value && u.value && (location.hash = go(f.value, u.value < f.value ? f.value : u.value));
    f.onchange = u.onchange = jump;
    v.append(
      h(
        'div',
        { class: 'card noprint' },
        h(
          'div',
          { class: 'row' },
          link('Today', today, today),
          link('Yesterday', A.addDays(today, -1), A.addDays(today, -1)),
          link('Last 7 days', A.addDays(today, -6), today),
          left && left < today ? link('Since ' + day(left), left, today) : null,
        ),
        h('div', { class: 'row' }, h('label', { class: 'f' }, 'From', f), h('label', { class: 'f' }, 'To', u)),
      ),
    );
    const box = h('div', { class: 'card recap' }, h('p', { class: 'muted', role: 'status' }, 'Adding it up…'));
    v.append(box);
    const SH = window.SSShifts;
    Promise.resolve(SH && SH.ensure ? SH.ensure() : null)
      .catch(() => null)
      .then(async () => {
        const one = pid ? recapOne(pid, from, to) : null;
        return one || { parts: await A.recapParts(from, to) };
      })
      .then(
        ({ parts, n }) =>
          box.replaceChildren(
            h('h2', null, (n ? 'How did ' + n + ' do? ' : A.site().name + ', ') + span(from, to)),
            n
              ? h(
                  'p',
                  { class: 'small' },
                  'What the app has written down, not a grade. There may be a good reason for anything left open: ask ' +
                    n +
                    ' first.',
                )
              : '',
            ...parts.map(p =>
              h(
                'section',
                null,
                h('h3', null, p.t),
                h(
                  'ul',
                  { class: 'small' },
                  p.l.map(x => h('li', null, x)),
                ),
              ),
            ),
            h(
              'div',
              { class: 'row noprint' },
              h(
                'button',
                {
                  class: 'btn sm',
                  type: 'button',
                  onclick: e => A.copy(recapText(from, to, parts, n), e.currentTarget),
                },
                'Copy it',
              ),
              h('button', { class: 'btn ghost sm', type: 'button', onclick: () => window.print() }, 'Print'),
            ),
            h('p', { class: 'small muted' }, 'Steps are checked against the list as it is now.'),
            n
              ? h('p', { class: 'small noprint' }, h('a', { href: '#/recap/' + from + '.' + to }, 'The whole store ›'))
              : '',
          ),
        e => box.replaceChildren(h('p', null, 'Could not add it up: ' + (A.plain ? A.plain(e.message) : e.message))),
      );
  }
  A.register({
    id: 'handoff',
    name: 'Note for the next shift',
    what: 'At closing, pass on unfinished work, customer promises, deliveries coming and anything odd; the next shift sees it first thing on Today.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: {
      handoff: { t: 'Note for next shift', ic: '🔁', render: view, area: 'home', group: 'Run the shift' },
      recap: { t: 'How it went', ic: '🗓️', render: recap, hidden: true, min: 'manager', area: 'home' },
    },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('handoff')) t.modules.push('handoff');
  });
  A.badges.handoff = () => {
    const n = ownerUnseen() || unseen();
    return n
      ? { t: 'New note', hot: true }
      : rulesUnseen().length
        ? { t: rulesUnseen()[0].rule ? 'New store rule' : 'Coming up', hot: true }
        : null;
  };
})();
