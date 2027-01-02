// Store trial (Dec 4 2026 review): learn from real use before building more.
//   - "This confused me" at the foot of every screen: one tap (plus an optional word) logs the screen, the level and why.
//   - Screen use counts: how often each screen opens, per device (no names), so the owner can see what nobody uses.
//   - Trial targets: first useful result in under 10 minutes, owner's daily check under 3 minutes, 2+ hours a week saved.
// Shared area 'trial' = {notes:[{id, at, v, tier, who, kind, note, done}], uses:{<device>:{<view>:n}}, days:{<device>:{<day>:{<view>:n}}}, setup:{start, done}}.
// Each device only writes its own branch of uses/days, so phones never overwrite each other's counts.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, isoDay } = A;
  const S = () => A.state();
  const T = () => {
    const s = S();
    s.trial = s.trial || {};
    const t = s.trial;
    t.notes = t.notes || [];
    t.uses = t.uses || {};
    t.days = t.days || {};
    return t;
  };
  const DEV_KEY = 'stube-device';
  const dev = () => {
    let d = '';
    try {
      d = localStorage.getItem(DEV_KEY) || '';
      if (!d) {
        d = 'd' + Math.random().toString(36).slice(2, 8);
        localStorage.setItem(DEV_KEY, d);
      }
    } catch (e) {
      d = 'd0';
    }
    return d;
  };
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;
  const KINDS = [
    ['find', "I couldn't find it"],
    ['words', "I didn't understand it"],
    ['steps', 'Too many steps'],
    ['broke', "Something didn't work"],
    ['other', 'Something else'],
  ];
  const kindName = k => (KINDS.find(x => x[0] === k) || [k, k])[1];
  const title = v => (A.VIEWS[v] && A.VIEWS[v].t) || v;

  // ---------- counting (no names: device and screen only) ----------
  let lastCount = '';
  function count(v) {
    const k = v + '|' + Math.floor(Date.now() / 20000);
    if (k === lastCount) return;
    lastCount = k; // a re-draw isn't a visit
    const t = T(),
      d = dev(),
      day = isoDay(new Date());
    t.uses[d] = t.uses[d] || {};
    t.uses[d][v] = (t.uses[d][v] || 0) + 1;
    t.days[d] = t.days[d] || {};
    t.days[d][day] = t.days[d][day] || {};
    t.days[d][day][v] = (t.days[d][day][v] || 0) + 1;
    // keep 60 days per device
    const keep = Object.keys(t.days[d]).sort().slice(-60);
    Object.keys(t.days[d]).forEach(x => {
      if (!keep.includes(x)) delete t.days[d][x];
    });
    A.save(true);
    A.trialDirty = true;
  }
  // counts go to the shared copy with the next real save, or every few minutes
  setInterval(() => {
    if (A.trialDirty) {
      A.trialDirty = false;
      A.save();
    }
  }, 180000);
  function totals() {
    const out = {};
    Object.values(T().uses).forEach(m => Object.entries(m).forEach(([v, n]) => (out[v] = (out[v] || 0) + n)));
    return out;
  }

  // ---------- the people who make the app ----------
  // Notes from "Tell us" stay in the store, so a new store had nobody to ask (Jan 2027). One address, from config.js.
  // Nothing is sent from here: the link opens the person's own email. The home store has its own people: no line there.
  A.helpEmail = () => {
    const e = String((window.APP_HELP || {}).email || '').trim();
    return window.STUBE && window.STUBE.other && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : '';
  };
  A.helpWhat = () =>
    'Say what you were trying to do, what happened, and your store code (' +
    window.STUBE.code +
    '). A picture of the screen helps. Leave out passwords and customers’ details.';
  A.helpMailto = (who, screen) =>
    'mailto:' +
    A.helpEmail() +
    '?subject=' +
    encodeURIComponent('Help with Downtown Stube') +
    '&body=' +
    encodeURIComponent(
      'What I was trying to do:\n\nWhat happened instead:\n\n\nStore code: ' +
        window.STUBE.code +
        (screen ? '\nScreen: ' + screen : '') +
        (who ? '\nI am: ' + who : ''),
    );
  // null in the home store and the demo
  A.helpCard = (title, screen) =>
    !A.helpEmail()
      ? null
      : h(
          'div',
          { class: 'card soft helpmail' },
          title ? h('h2', null, title) : null,
          h(
            'p',
            null,
            'Stuck, or something looks wrong? Email the people who make the app. A shop owner reads it and writes back.',
          ),
          h('p', { class: 'small' }, A.helpWhat()),
          h(
            'p',
            null,
            h('a', { class: 'btn ghost sm', href: A.helpMailto(S().tier, screen) }, '✉️ Email us'),
            ' ',
            h('span', { class: 'helpaddr', style: 'user-select:all;overflow-wrap:anywhere' }, A.helpEmail()),
          ),
        );

  // ---------- "This confused me" ----------
  function confusedBox(view, v) {
    if (v === 'trial') return;
    let open = null;
    const btn = h(
      'button',
      { class: 'linkbtn small confusedbtn', type: 'button', 'aria-expanded': 'false' },
      h('span', { 'aria-hidden': 'true' }, '😕 '), // fixp2 (p06): read as "Something here confusing? Tell us"
      'Something here confusing? Tell us',
    );
    btn.addEventListener('click', () => {
      if (open) {
        open.remove();
        open = null;
        btn.setAttribute('aria-expanded', 'false');
        return;
      }
      let kind = '';
      const note = h('textarea', {
        rows: '2',
        maxlength: '400',
        placeholder: 'A few words help (optional)',
        'aria-label': 'What was confusing',
      });
      const chips = h(
        'div',
        { class: 'row' },
        KINDS.map(([k, t]) => {
          const c = h(
            'button',
            {
              class: 'chip pick',
              type: 'button',
              'aria-pressed': 'false',
              onclick: () => {
                kind = k;
                chips
                  .querySelectorAll('button')
                  .forEach(b => b.setAttribute('aria-pressed', b === c ? 'true' : 'false'));
              },
            },
            t,
          );
          return c;
        }),
      );
      // fixp4 (p09): the owner is the one who reads these (Store trial), so it never says "goes to the owner" to them
      const own = S().tier === 'owner';
      open = h(
        'div',
        {
          class: 'card confusedcard',
          role: 'group',
          'aria-label': own ? 'Note what was confusing' : 'Tell the owner what was confusing',
        },
        h(
          'p',
          { class: 'small' },
          own
            ? A.helpEmail()
              ? 'This note stays in your store, on your own list. To get an answer, email us below.'
              : 'Saved to your own list on Store trial, with the screen you were on, so you can see what to fix or ask about.'
            : 'Thanks. This goes to the owner so the app gets easier. It says which screen you were on.',
        ),
        chips,
        note,
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                T().notes.unshift({
                  id: A.uid(),
                  at: new Date().toISOString(),
                  v,
                  tier: S().tier,
                  who: A.me ? A.me() : '',
                  kind: kind || 'other',
                  note: note.value.trim().slice(0, 400),
                });
                T().notes.splice(500);
                A.save();
                toast(own ? 'Saved to your list on Store trial.' : 'Sent. Thank you!');
                open.remove();
                open = null;
                btn.setAttribute('aria-expanded', 'false');
              },
            },
            'Send',
          ),
          h('button', { class: 'btn ghost sm', type: 'button', onclick: () => btn.click() }, 'Cancel'),
        ),
        A.helpCard('', (A.VIEWS[v] || {}).t || v),
      );
      btn.after(open);
      btn.setAttribute('aria-expanded', 'true');
      note.focus();
    });
    view.append(h('div', { class: 'confusedwrap' }, btn));
  }

  // ---------- the owner's trial screen ----------
  const TARGETS = [
    [
      'first',
      'A new store gets its first useful result in under 10 minutes',
      'Timed from the first time the owner opens the app to the end of the setup path.',
    ],
    ['daily', "The owner's daily check takes under 3 minutes", 'Open Today, look at Needs you, done.'],
    [
      'train',
      'A routine task can be taught in under 15 minutes',
      'Pick one (opening, receiving) and time it with a new person.',
    ],
    [
      'saved',
      'At least 2 hours a week saved',
      'Measured on Time back, not estimated: ticks itself once the measured time back reaches 2 hours a week.',
    ],
    ['support', 'Under 30 minutes of your help per store per month', 'For outside stores later.'],
  ];
  function minutes(a, b) {
    return a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)) : null;
  }
  // measured time back per week this month (timing.js), or null while nothing is measured yet
  function savedWeek() {
    if (!A.timing || !window.SSTiming) return null;
    const d = new Date(),
      from = isoDay(new Date(d.getFullYear(), d.getMonth(), 1));
    const res = A.timing.compute((S().timing || {}).recs, { from });
    if (!res.total) return null;
    return res.total.mid / Math.max(1, (Date.now() - new Date(from).getTime()) / (7 * 86400000));
  }
  function trialView(v) {
    v.append(
      head(
        'Settings',
        'What people find confusing',
        'Notes your team sends from the "Something here confusing?" link at the bottom of every screen, and which screens get used.',
      ),
    );
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'The notes on confusing screens'));
      return;
    }
    const t = T(),
      open = t.notes.filter(n => !n.done),
      done = t.notes.filter(n => n.done);
    // notes
    const list = h(
      'div',
      { class: 'card' },
      h(
        'h2',
        null,
        open.length
          ? open.length + ' thing' + (open.length > 1 ? 's' : '') + ' people found confusing'
          : 'Nothing confusing reported yet',
      ),
    );
    if (!t.notes.length)
      list.append(
        h(
          'p',
          { class: 'muted' },
          'Ask everyone to tap "Something here confusing?" whenever they get stuck, even for small things. Small things are what make an app feel easy.',
        ),
      );
    const row = n =>
      h(
        'div',
        { class: 'item' },
        h('b', null, kindName(n.kind) + ' · ', h('a', { href: '#/' + n.v }, title(n.v))),
        n.note ? h('p', null, n.note) : null,
        h(
          'span',
          { class: 'small muted' },
          A.tierName(n.tier) + (n.who && n.who !== A.tierName(n.tier) ? ' · ' + n.who : '') + ' · ' + A.fmtTime(n.at),
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => {
                n.done = !n.done;
                A.save();
                A.route();
              },
            },
            n.done ? 'Reopen' : 'Fixed or answered',
          ),
        ),
      );
    open.forEach(n => list.append(row(n)));
    if (done.length)
      list.append(h('details', null, h('summary', null, done.length + ' fixed or answered'), done.map(row)));
    // where people get stuck most
    const byView = {};
    open.forEach(n => (byView[n.v] = (byView[n.v] || 0) + 1));
    const hot = Object.entries(byView)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    // use
    const tot = totals(),
      used = Object.entries(tot).sort((a, b) => b[1] - a[1]);
    const listedViews = Object.keys(A.VIEWS).filter(x => A.VIEWS[x].mod && !A.VIEWS[x].hidden && A.viewOn(x));
    const never = listedViews.filter(x => !tot[x]);
    const useCard = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Which screens get used'),
      used.length
        ? h(
            'ol',
            { class: 'small' },
            used
              .slice(0, 12)
              .map(([x, n]) =>
                h('li', null, h('a', { href: '#/' + x }, title(x)), ' · opened ' + n + ' time' + (n > 1 ? 's' : '')),
              ),
          )
        : h('p', { class: 'muted' }, 'Counts start as people use the app.'),
      never.length && used.length
        ? h(
            'details',
            null,
            h('summary', null, never.length + ' screens nobody has opened yet'),
            h('p', { class: 'small muted' }, 'After two weeks, these are the first candidates to hide or simplify.'),
            h('p', { class: 'small' }, never.map(title).join(' · ')),
          )
        : null,
      h(
        'p',
        { class: 'small muted' },
        'Counted per device, with no names, on ' +
          Object.keys(t.uses).length +
          ' device' +
          (Object.keys(t.uses).length === 1 ? '' : 's') +
          '.',
      ),
    );
    // targets
    const first = minutes(t.setup && t.setup.start, t.setup && t.setup.done);
    t.targets = t.targets || {};
    const tg = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Goals for the app'),
      h(
        'ul',
        { class: 'setuplist' },
        TARGETS.map(([k, txt, how]) => {
          const done =
            k === 'first' ? first != null && first <= 10 : k === 'saved' ? savedWeek() >= 7200 : !!t.targets[k];
          return h(
            'li',
            null,
            h(
              'label',
              { class: 'checkrow' },
              h('input', {
                type: 'checkbox',
                checked: done,
                disabled: k === 'first' || k === 'saved',
                onchange: e => {
                  t.targets[k] = e.target.checked;
                  A.save();
                },
              }),
              h(
                'span',
                null,
                txt,
                h(
                  'span',
                  { class: 'small muted' },
                  ' · ' +
                    (k === 'first' && first != null
                      ? 'took ' + first + ' min'
                      : k === 'saved' && savedWeek() != null
                        ? 'measured: about ' + window.SSTiming.hrs(savedWeek()) + ' a week'
                        : how),
                ),
              ),
            ),
          );
        }),
      ),
    );
    A.add(
      v,
      list,
      hot.length
        ? h(
            'div',
            { class: 'card' },
            h('h2', null, 'Where people get stuck most'),
            h(
              'ol',
              null,
              hot.map(([x, n]) => h('li', null, h('a', { href: '#/' + x }, title(x)), ' · ' + n)),
            ),
          )
        : null,
      window.STUBE && window.STUBE.other ? null : tg, // goals for the app's makers, not for another store's owner
      useCard,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () =>
              A.download(
                'confusing-screens.csv',
                'text/csv',
                A.toCsv(
                  [['When', 'Screen', 'Level', 'Who', 'What', 'Note', 'Fixed']].concat(
                    t.notes.map(n => [
                      n.at,
                      title(n.v),
                      A.tierName(n.tier),
                      n.who || '',
                      kindName(n.kind),
                      n.note || '',
                      n.done ? 'yes' : '',
                    ]),
                  ),
                ),
              ),
          },
          'Download the notes (CSV)',
        ),
      ),
    );
  }

  A.register({
    id: 'trial',
    name: 'What people find confusing',
    what: 'A "Something here confusing?" link on every screen, private screen-use counts and goals for the app, so real use decides what to fix, keep or cut.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: {
      // fixw40 (r06): screen-use counts and trial targets are for the app's makers, not the owner's Today: Settings
      trial: {
        t: 'What people find confusing',
        ic: '😕',
        render: trialView,
        min: 'manager',
        area: 'settings',
        group: 'This store',
      },
    },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('trial')) t.modules.push('trial');
  });
  if (window.SSAreas)
    SSAreas.needs.push(() => {
      if (!isMgr()) return [];
      const n = T().notes.filter(x => !x.done).length;
      return n
        ? [{ t: n + ' "this confused me" note' + (n > 1 ? 's' : '') + ' from the team', href: '#/trial', area: 'home' }]
        : [];
    });
  // called by shell.js after every screen it draws
  const trialOn = () => {
    const m = (S().mods[S().site] || {}).trial;
    return !m || m.on;
  };
  A.trial = {
    decorate(view, v) {
      try {
        // Settings, Ask and the billing screen: who to write to
        const mail =
          ['settings', 'ask', 'billing'].includes(v) &&
          A.helpCard('Need a person?', A.VIEWS[v] ? A.VIEWS[v].t : 'Settings');
        if (mail) view.append(mail);
        if (trialOn()) {
          count(v);
          confusedBox(view, v);
        }
      } catch (e) {
        console.error(e);
      }
    },
    setupStart() {
      const t = T();
      t.setup = t.setup || {};
      if (!t.setup.start) {
        t.setup.start = new Date().toISOString();
        A.save();
      }
    },
    setupDone() {
      const t = T();
      t.setup = t.setup || {};
      if (t.setup.start && !t.setup.done) {
        t.setup.done = new Date().toISOString();
        A.save();
      }
    },
  };
})();
