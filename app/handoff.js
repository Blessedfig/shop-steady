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
  ];
  const why = 'Why it helps you: the next person starts knowing what you know, and nobody calls you on your day off.';

  function noteBody(n) {
    return h(
      'div',
      { class: 'handbody' },
      FIELDS.filter(([k]) => n[k]).map(([k, t]) => h('p', null, h('b', null, t + ': '), n[k])),
    );
  }
  // the newest note from someone else that this person hasn't marked as seen (within 3 days)
  function unseen() {
    const me = who(),
      cut = Date.now() - 3 * 864e5;
    return here().find(n => n.by !== me && new Date(n.at) > cut && !(n.seen || {})[me]) || null;
  }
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
      : 'Waiting: nobody has opened Today since. It stays at the top of their Today until they tap Got it.';
  }
  function card() {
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
    const dk = 'ss-handoff-draft:' + S().site;
    let draft = {};
    try {
      draft = JSON.parse(localStorage.getItem(dk) || '{}') || {};
    } catch (e) {}
    if (!(Date.now() - (draft._at || 0) < 12 * 36e5)) draft = {}; // a half note from an earlier day is not put back
    const keep = () => {
      const d = {};
      f.querySelectorAll('textarea').forEach(t => t.value.trim() && (d[t.name] = t.value));
      try {
        if (Object.keys(d).length) localStorage.setItem(dk, JSON.stringify(Object.assign(d, { _at: Date.now() })));
        else localStorage.removeItem(dk);
      } catch (e) {}
    };
    FIELDS.forEach(([k, t, ex]) =>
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
      n.seen[who()] = n.at;
      L().unshift(n);
      L().splice(60);
      A.save();
      try {
        localStorage.removeItem(dk);
      } catch (e) {}
      toast(
        'Passed on. It shows at the top of Today for the next person until they tap Got it. Your Today shows when it is seen.',
      );
      A.go('home');
    });
    v.append(f);
    const past = here().slice(0, 10);
    // Wave 5 (zv290): with no notes the section was missing, so "no note" looked the same as "can't find it"
    if (!past.length)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Recent notes'),
          h('p', { class: 'muted handnone' }, 'No notes yet.'),
        ),
      );
    else
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Recent notes'),
          past.map(n =>
            h(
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
    const n = unseen();
    return n ? { t: 'New note', hot: true } : null;
  };
})();
