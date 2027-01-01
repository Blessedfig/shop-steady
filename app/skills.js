// Skill levels per task (Dec 4 2026 review). New/Expert is one switch per person; real people are experts at some
// jobs and brand new at others. Each person has a level for each everyday task:
//   1 Show me      read or watched how it's done          (they mark it)
//   2 Help me      did it with someone beside them         (they mark it)
//   3 I can do it  did it alone, checked by a manager      (a store manager or the owner signs it off)
//   4 I can teach it  handles the odd cases and trains others (a store manager or the owner signs it off)
// Every task teaches three things: How (the screen or guide), Why (for you and the store), What if (when the normal way
// doesn't work), because handling the exceptions is most of what makes someone good at a job.
// Level 3+ on a task turns off the first-time tips on its screens for that person (ramp.js asks A.skills.knows()).
// Shared area 'skills' = {people:{<name>:{<task>:{lvl, at, by}}}}.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast } = A;
  const S = () => A.state();
  const K = () => {
    const s = S();
    s.skills = s.skills || {};
    s.skills.people = s.skills.people || {};
    return s.skills;
  };
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;
  const LV = ['Not started', 'Show me', 'Help me', 'I can do it', 'I can teach it'];
  const LV_ICON = ['○', '👀', '🤝', '✅', '🎓'];
  // [id, title, screens, why for you, why for the store, [what if...], minimum level that usually does it]
  const TASKS = [
    [
      'opening',
      'Open the store',
      ['checklists', 'kiosk'],
      'A calm opening means the first customer gets your full attention instead of a scramble.',
      'Doors open on time with the drawer, lights and floor ready, every day, whoever opens.',
      [
        "The register or card reader won't start: " + A.READER.full,
        "The person you open with doesn't show: open anyway, message the owner, and do the must-dos first (drawer, lights, sign).",
        'Something is broken or wet when you arrive: take a photo, keep customers away from it, and message the owner before you open.',
      ],
    ],
    [
      'closing',
      'Close the store',
      ['checklists', 'handoff'],
      "You leave on time and the next person doesn't inherit a mess with your name on it.",
      'Money is counted, doors are locked and nothing is left on that costs the store.',
      [
        'A customer is still shopping at closing time: let them finish kindly; lock the door so nobody new comes in.',
        "The drawer doesn't match: count it again, then write down the difference and what you think happened. Never cover it from your own pocket.",
        "You couldn't finish something: put it in the Note for the next shift instead of staying late.",
      ],
    ],
    // k08: work done at the customer's place (cleaning, lawn, contractor) has its own two jobs instead of the counter's
    [
      'job',
      'Do a full job',
      ['checklists', 'schedule'],
      'The same order every time means you finish on time and nothing gets missed.',
      'A job done right the first time is a client who stays and tells a neighbor.',
      [
        'You are running late: tell the next client and your boss before the time, not after.',
        'Something broke: stop, take a photo, tell your boss right away. Never hide it or fix it yourself.',
        'You cannot finish: say what is left and why, so your boss can tell the client.',
      ],
    ],
    [
      'clientcare',
      'Look after a client',
      ['away'],
      'Asking what matters first means you spend your time on the thing they will check.',
      'Most complaints are about one thing nobody asked about.',
      [
        'They ask for extra work: be kind, and let your boss say the price and the time.',
        'They are unhappy: listen, say sorry, and tell your boss the same day. Never promise money back yourself.',
        'You find money or something private: leave it where it is and tell your boss.',
      ],
    ],
    [
      'drawer',
      'Cash drawer',
      ['till'],
      'Counting the same way every time means a short drawer is never blamed on you.',
      'Cash is where small stores lose money quietly; a clean count catches mistakes the same day.',
      [
        'Short or over by more than $5: count again with someone watching, then log it. Mistakes happen; hiding them is the problem.',
        "A bill looks fake: politely say you can't take it and ask for another way to pay. Don't keep it, don't accuse anyone.",
        "Someone asks for change for a big bill without buying: it's OK to say no; it's a common trick.",
      ],
    ],
    [
      'returns',
      'Returns and exchanges',
      ['handbook'],
      'Knowing the rule lets you say yes or no kindly, without calling anyone.',
      'Fair, steady returns keep regulars coming back and stop the few who take advantage.',
      [
        "No receipt: look the sale up in the register by name or card; if you can't find it, offer store credit at today's price.",
        'The item was damaged by the customer: be kind, explain the rule, and let a manager decide on an exception.',
        "They want to return a special order: special orders usually can't come back; offer an exchange or store credit, or ask a manager.",
      ],
    ],
    [
      'receiving',
      'Check in a delivery',
      ['checkin', 'receiving'],
      "Checking boxes as you open them means you're never blamed for something that never arrived.",
      'Stores pay for what the invoice says; checking catches missing and wrong items while the vendor still fixes them.',
      [
        'A box is missing or crushed: take a photo before opening, note it on the delivery, and the store has days to claim it.',
        "An item isn't on the order: set it aside with a note; don't put it on the shelf until a manager checks.",
        'The invoice price is different from the order: write it down; a manager settles it with the vendor.',
      ],
    ],
    [
      'specialorders',
      'Special orders and pickups',
      ['jot', 'pickup'],
      'Writing it down right the first time means the customer gets exactly what they asked for.',
      'Special orders bring people back and earn a good margin, if nothing falls through the cracks.',
      [
        "The customer only remembers part of the title: write down every clue (cover color, author, what it's about); the owner can find it.",
        "It's out of print or very slow: say so honestly and offer to look for a used copy.",
        'Nobody picks up after the hold time: send one reminder, then the manager decides whether to shelve it.',
      ],
    ],
    [
      'ordering',
      'Place the weekly order',
      ['orders', 'inventory'],
      'You learn what sells, which makes you better at helping customers too.',
      'Buying right is the biggest money decision in a store: too little loses sales, too much ties up cash.',
      [
        'The budget is tight this week: order what sells fastest and what customers asked for first.',
        'A vendor is out of stock: check the other vendors before you wait.',
        "Something sold out right after a big event: reorder fast, it's likely to sell again.",
      ],
      'manager',
    ],
    [
      'schedule',
      'Make the schedule',
      ['schedule'],
      'A fair, early schedule means fewer swap requests and less stress for you.',
      'Labor is the biggest cost after stock; good schedules match people to busy hours.',
      [
        'Someone calls in sick: ask who can cover, never pressure; if nobody can, shorten hours and post a sign.',
        "A minor is on the schedule: the app checks the hour limits; don't override them.",
        'Two people want the same day off: first asked, first served, unless the owner says otherwise.',
      ],
      'manager',
    ],
    [
      'payroll',
      'Timesheets and payroll',
      ['timesheets', 'payroll'],
      'Getting people paid right and on time is the fastest way to earn their trust.',
      'Wage mistakes are expensive and stressful; a steady routine prevents them.',
      [
        'Someone forgot to clock out: fix it with them on Timesheets; the original time stays in the record.',
        'A paycheck is wrong: say sorry, fix it on the next run or pay the difference right away.',
        "Overtime shows up: check it's real; overtime must be paid even if it wasn't approved.",
      ],
      'owner',
    ],
    [
      'money',
      'The Monday money check',
      ['week'],
      'Five minutes a week and you always know whether the store is OK.',
      'Problems show up in the numbers weeks before they show up in the bank.',
      [
        'Sales are down: compare with the same week last year before you worry; seasons matter.',
        'Labor is over 30% of sales: look at the slowest hours on the schedule first.',
        'Items have no cost recorded: the profit looks better than it is; fill in costs when you can.',
      ],
      'owner',
    ],
  ];
  // A store that doesn't count a cash drawer isn't asked to sign anyone off on it.
  // Which jobs fit which kind of business (A.suits, shell.js); nothing listed = every kind.
  const SHOP = { not: ['nocounter'] };
  const AWAY = { only: ['nocounter'] };
  const FITS = {
    opening: SHOP,
    closing: SHOP,
    job: AWAY,
    clientcare: AWAY,
    returns: { not: ['nocounter', 'cafe'] },
    receiving: SHOP,
    specialorders: SHOP,
  };
  const tasks = () =>
    TASKS.filter(t => (t[0] !== 'drawer' || A.drawerOn()) && A.suits(FITS[t[0]])).map(t =>
      A.words().isBook ? t : ownTask(t),
    );
  // A line about finding a book by its cover is a bookstore's; everyone else gets the plain version.
  const PLAIN = {
    "The customer only remembers part of the title: write down every clue (cover color, author, what it's about); the owner can find it.":
      "The customer isn't sure of the exact name: write down every clue (the maker, the color, where they saw it); the owner can find it.",
    "It's out of print or very slow: say so honestly and offer to look for a used copy.":
      "It's not made any more or very slow: say so honestly and offer something close.",
  };
  const ownTask = t =>
    t.map((x, i) => (i === 5 ? x.map(y => A.ownWords(PLAIN[y] || y)) : i === 3 || i === 4 ? A.ownWords(x) : x));
  const view = A.VIEWS;
  const personName = () => A.me();
  const mine = who => (K().people[who] = K().people[who] || {});
  const lvlOf = (who, t) => ((K().people[who] || {})[t] || {}).lvl || 0;
  // Wave 3 (zv275): passing the Cash handling course is a different ladder from a lead's sign-off; say so on the row.
  const first = n =>
    String(n || '')
      .split(' ')[0]
      .toLowerCase();
  const cashPassed = who => {
    const tr = (S().till || {}).trained || {};
    return !!tr[who] || Object.keys(tr).some(k => tr[k] && A.samePerson(k, who));
  };
  function set(who, t, lvl) {
    mine(who)[t] = { lvl, at: new Date().toISOString(), by: personName() };
    A.save();
  }

  // the tasks a screen belongs to; known = level 3+ on any of them
  A.skills = {
    knows(screen) {
      const me = personName();
      return tasks().some(t => t[2].includes(screen) && lvlOf(me, t[0]) >= 3);
    },
    levelOf: lvlOf,
    get TASKS() {
      return tasks();
    },
    people() {
      return Object.keys(K().people);
    },
    // tasks where someone other than the owner can do it alone (for the "run without you" score)
    coveredBy(task) {
      return Object.entries(K().people)
        .filter(([n, m]) => (m[task] || {}).lvl >= 3)
        .map(([n]) => n);
    },
  };

  function levelBar(lvl) {
    return h(
      'span',
      { class: 'lvlbar', 'aria-label': 'Level: ' + LV[lvl] },
      [1, 2, 3, 4].map(i => h('i', { class: i <= lvl ? 'on' : '' })),
    );
  }
  function taskCard(t, who, canSign) {
    const [id, title, screens, whyYou, whyStore, whatIf] = t,
      lvl = lvlOf(who, id);
    const links = screens
      .filter(s => view[s] && A.viewOn(s))
      .map(s => h('a', { class: 'btn ghost sm', href: '#/' + s }, 'How: ' + view[s].t));
    const buttons = h('div', { class: 'row' });
    if (lvl < 1)
      buttons.append(
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              set(who, id, 1);
              toast("Marked: you've seen how");
              A.route();
            },
          },
          "👀 I've seen how",
        ),
      );
    if (lvl < 2)
      buttons.append(
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              set(who, id, 2);
              toast('Nice. Next: do it alone with a manager watching.');
              A.route();
            },
          },
          '🤝 I did it with help',
        ),
      );
    if (canSign && lvl < 3)
      buttons.append(
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              set(who, id, 3);
              toast(who + ' can do it alone now');
              A.route();
            },
          },
          '✅ Saw them do it alone',
        ),
      );
    if (canSign && lvl === 3)
      buttons.append(
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              set(who, id, 4);
              toast(who + ' can teach it');
              A.route();
            },
          },
          '🎓 Handles the odd cases and can teach it',
        ),
      );
    if (!canSign && lvl === 2)
      buttons.append(
        h('p', { class: 'small muted' }, 'Next step: do it alone while a store manager watches. They mark it here.'),
      );
    return h(
      'details',
      { class: 'card skill' },
      h(
        'summary',
        null,
        h('span', { class: 'skillt' }, LV_ICON[lvl] + ' ' + title),
        levelBar(lvl),
        h('span', { class: 'small muted' }, LV[lvl]),
        id === 'drawer' && lvl < 3 && cashPassed(who)
          ? h('span', { class: 'small skillnext' }, 'Course passed ✓. Next: do it once with a lead watching')
          : null,
      ),
      h('p', null, h('b', null, 'Why it helps you: '), whyYou),
      h('p', null, h('b', null, 'Why it matters to the store: '), whyStore),
      links.length ? h('div', { class: 'row' }, links) : null,
      h('h3', null, 'What if…'),
      h(
        'ul',
        { class: 'whatif' },
        whatIf.map(x => h('li', null, x)),
      ),
      id === 'returns' && A.limitsTable ? A.limitsTable() : null, // w33 (a08): the money limits, right here
      buttons,
    );
  }
  function skillsView(v) {
    const who = A.param() || personName(),
      canSign = isMgr() && who !== personName();
    v.append(
      head(
        'Training',
        who === personName() ? 'What I can do' : who + "'s skills",
        "Four steps for each job: Show me, Help me, I can do it, I can teach it. Tips stop on a job's screens once you can do it alone.",
      ),
    );
    const rank = A.RANK[S().tier] || 1,
      mineOnly = t => !t[6] || rank >= A.RANK[t[6]] || canSign;
    tasks()
      .filter(mineOnly)
      .forEach(t => v.append(taskCard(t, who, canSign || (isMgr() && who === personName() && S().tier === 'owner'))));
    if (isMgr()) {
      const team = (A.teamNow ? A.teamNow() : []).filter(p => !/\(sample\)/.test(p.n) || A.demo).map(p => p.n);
      const names = [...new Set(team.concat(Object.keys(K().people)))].filter(n => n !== personName());
      if (names.length) {
        const tbl = h(
          'table',
          { class: 'skillgrid' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', { scope: 'col' }, 'Person'),
              tasks().map(t => h('th', { scope: 'col' }, t[1])),
            ),
          ),
          h(
            'tbody',
            null,
            names.map(n =>
              h(
                'tr',
                null,
                h('th', { scope: 'row' }, h('a', { href: '#/skills/' + encodeURIComponent(n) }, n)),
                tasks().map(t => {
                  const l = lvlOf(n, t[0]);
                  return h('td', { title: LV[l] }, LV_ICON[l], h('span', { class: 'sr' }, ' ' + LV[l]));
                }),
              ),
            ),
          ),
        );
        v.append(
          h(
            'div',
            { class: 'card' },
            h('h2', null, 'The team at a glance'),
            h('p', { class: 'small muted' }, "Tap a name to sign off what you've seen them do alone."),
            h('div', { class: 'tablewrap' }, tbl),
          ),
        );
      }
    }
  }
  A.register({
    id: 'skills',
    name: 'Skill levels',
    what: "Each person's level on each everyday job (Show me, Help me, I can do it, I can teach it), with how, why and what if for every job.",
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: {
      skills: { t: 'What I can do', ic: '🪜', render: skillsView, area: 'people', group: 'Training and files' },
    },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('skills')) t.modules.push('skills');
  });
})();
