// Note for the next shift (Dec 4 2026 review): what the closing person passes on, so the next person doesn't have to
// text the owner. Four prompts, all optional: unfinished work, promises made to customers, deliveries coming, anything odd.
// The next shift sees it at the top of Today (Front desk too) until they tap "Got it".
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
  function card() {
    const n = unseen();
    if (!n) return null;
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
    FIELDS.forEach(([k, t, ex]) =>
      f.append(
        h(
          'label',
          { class: 'f' },
          t,
          h('textarea', { name: k, rows: '2', maxlength: '400', placeholder: 'e.g. ' + ex }),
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
      toast('Passed on. The next shift sees it on Today.');
      A.go('home');
    });
    v.append(f);
    const past = here().slice(0, 10);
    if (past.length)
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
                  (Object.keys(n.seen || {}).filter(x => x !== n.by).length
                    ? ' · seen by ' +
                      Object.keys(n.seen)
                        .filter(x => x !== n.by)
                        .join(', ')
                    : ''),
              ),
              noteBody(n),
            ),
          ),
        ),
      );
  }
  A.handoffCard = card;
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
