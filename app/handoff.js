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
    // fixp17 (p37): "Tell the whole team" (owner or manager). No box in the shift form: its own form at the top.
    ['team', 'To the whole team', '', true],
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
  // fixp17 (p37): a note to the whole team stacks the same way, for 30 days, on everyone's Today until each taps Got it
  const ruleOnly = n =>
    !!(n.rule || n.soon || n.team) && FIELDS.every(([k]) => k === 'rule' || k === 'soon' || k === 'team' || !n[k]);
  const boss = () => A.RANK[S().tier] >= A.RANK.manager;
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
      .filter(
        n =>
          ruleOnly(n) &&
          n.by !== me &&
          new Date(n.at) > (n.team ? Date.now() - 30 * 864e5 : cut) &&
          !(n.seen || {})[me],
      )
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
      h('h2', null, n.team ? '📣 To the whole team' : n.rule ? '📌 New store rule' : '📅 Coming up'),
      h('p', { class: 'small muted' }, n.by + ' · ' + A.fmtTime(n.at)),
      n.team ? h('p', { class: 'teamtext' }, n.team) : null,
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
    const n = here().find(x => new Date(x.at) > cut && !x.team);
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
        : 'Waiting: nobody has opened Today since. It stays at the top of their Today until they tap Got it.';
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
      // fixp17 (p37): the writer's own note to the whole team: who has seen it, until they tap OK
      const tm = here().find(x => x.team && x.by === who() && !x.wok && new Date(x.at) > Date.now() - 7 * 864e5);
      if (!m && tm && !preview())
        return h(
          'div',
          { class: 'card soft handoffmine teammine', role: 'status' },
          h('b', null, '📣 Your note to the whole team'),
          teamSeen(tm),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn quiet sm',
                type: 'button',
                onclick: () => {
                  // fixp18 (p37 #5): one OK closes every note of mine to the team (a second one popped up next)
                  const at = new Date().toISOString();
                  here()
                    .filter(x => x.team && x.by === who() && !x.wok)
                    .forEach(x => (x.wok = at));
                  A.save();
                  A.route();
                },
              },
              'OK',
            ),
            h('a', { class: 'btn ghost sm', href: '#/handoff/team' }, 'See it'),
          ),
        );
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
  // fixp17 (p37): "Tell the whole team": one note on every team member's Today until each taps Got it, and who has seen
  // it (by the names on the team list; same names are told apart with A.samePerson). Owner and managers only.
  const teamNames = () => (window.SSShifts && SSShifts.teamNames ? SSShifts.teamNames() : []);
  const seenOf = (n, name) => Object.keys(n.seen || {}).find(k => A.samePerson(k, name));
  function teamSeen(n) {
    const all = teamNames().filter(x => !A.samePerson(x, n.by)),
      yes = all.filter(x => seenOf(n, x)),
      no = all.filter(x => !seenOf(n, x));
    return h(
      'p',
      { class: 'small teamseen' },
      yes.length ? '✓ Seen by ' + yes.map(x => x + ' (' + A.fmtTime(n.seen[seenOf(n, x)]) + ')').join(', ') + '. ' : '',
      no.length
        ? 'Not seen yet: ' + no.join(', ') + '.'
        : yes.length
          ? 'Everyone has seen it.'
          : 'Nobody has seen it yet.',
    );
  }
  function teamForm() {
    const ta = h('textarea', {
        name: 'team',
        rows: '3',
        maxlength: '600',
        'aria-label': 'Note to the whole team',
        placeholder: 'e.g. From now on, when a special order is late, we call or text the customer the same day.',
      }),
      sent = here()
        .filter(n => n.team)
        .slice(0, 3);
    const box = h(
      'div',
      { class: 'card teamtell', id: 'teamtell' },
      h('h2', null, '📣 Tell the whole team'),
      h(
        'p',
        { class: 'small muted' },
        "It shows on everyone's Today until each person taps Got it. You see who has seen it.",
      ),
      ta,
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          onclick: () => {
            const t = ta.value.trim();
            if (!t) return toast('Write the note first');
            const n = {
              id: A.uid(),
              site: S().site,
              at: new Date().toISOString(),
              by: who(),
              team: t.slice(0, 600),
              seen: {},
            };
            n.seen[who()] = n.at;
            L().unshift(n);
            L().splice(60);
            A.save();
            toast("Sent to the whole team ✓ It stays on each person's Today until they tap Got it.", { first: true });
            A.route();
          },
        },
        'Tell the whole team',
      ),
      sent.map(n =>
        h(
          'div',
          { class: 'item teamsent' },
          h('span', { class: 'small muted' }, A.fmtTime(n.at) + ' · ' + n.by),
          h('p', null, n.team),
          teamSeen(n),
        ),
      ),
    );
    if (A.param && A.param() === 'team') setTimeout(() => ta.focus(), 50);
    return box;
  }
  function view(v) {
    v.append(
      head(
        'Today',
        'Note for the next shift',
        'A minute at closing saves the next person (and the owner) a lot of guessing. Fill in only what applies.',
      ),
    );
    if (boss()) v.append(teamForm());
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
        const x = Object.assign({}, n, { kind: 'owner', text: textOf(n), when: A.dayOf(n.at) });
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
                      (seenBy(n).length
                        ? 'seen by ' + seenBy(n).join(', ')
                        : Date.now() - new Date(n.at) < 3 * 864e5
                          ? 'waiting for the next shift'
                          : 'nobody tapped Got it'),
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
    SN().unshift(Object.assign(n, { kind: 'owner', text: textOf(n), when: A.dayOf(n.at) }));
    A.save();
    return true;
  };
  A.register({
    id: 'handoff',
    name: 'Note for the next shift',
    what: 'At closing, pass on unfinished work, customer promises, deliveries coming and anything odd; the next shift sees it first thing on Today.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: { handoff: { t: 'Note for next shift', ic: '🔁', render: view, area: 'home', group: 'Run the shift' } },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('handoff')) t.modules.push('handoff');
  });
  A.badges.handoff = () => {
    const n = ownerUnseen() || unseen();
    return n
      ? { t: 'New note', hot: true }
      : rulesUnseen().length
        ? { t: rulesUnseen()[0].team ? 'Team note' : rulesUnseen()[0].rule ? 'New store rule' : 'Coming up', hot: true }
        : null;
  };
})();
