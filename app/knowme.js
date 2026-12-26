// Know yourself (owner only, #/knowme): a free 20-question Big Five, one question at a time. Optional, stop any time.
// Content and scoring rules: knowme-data.js. The onboarding game uses the same calls and draws its own scene:
//   A.knowMe.items / .scale          the 20 statements [{id, t}] in order, and the five answers [[1, words], ...]
//   A.knowMe.answer(id, n)           save one answer; .next() the first unanswered item, or null; .count() answered
//   A.knowMe.status()                'new' | 'part' | 'done' | 'skipped'; .skip(), .clear()
//   A.knowMe.result()                null until all 20 are in, then five of {id, name, score, level, good, watch, hire}
//   A.knowMe.suggest()               app settings that may suit them: {id, t, why, on, set(on)}, or {id, t, why, href}
// PRIVATE: kept on this device only, under the signed-in owner's own key. It is never put in A.state(), so it never
// syncs, never reaches staff, the AI or a hiring score. (The store's
// usage count does note that the screen was opened, as it does for every screen.) Signing out wipes it (sync.js forget). On a shared tablet it
// answers only while the owner is the one tapped in.
(function () {
  const A = window.SSApp,
    D = window.SSKnowMeData;
  if (!A || !D) return;
  const { h, head } = A;
  const PRE = 'ss-knowme-';
  const mine = () => A.tierHere() === 'owner';
  const key = () => PRE + (localStorage.getItem('shop-steady-who') || 'demo');
  function read() {
    if (!mine()) return { a: {} };
    try {
      const x = JSON.parse(localStorage.getItem(key()) || 'null');
      return x && x.a ? x : { a: {} };
    } catch (e) {
      return { a: {} };
    }
  }
  function write(x) {
    if (!mine()) return;
    try {
      localStorage.setItem(key(), JSON.stringify(x));
    } catch (e) {
      A.toast("This device wouldn't save that");
    }
  }

  const items = D.ITEMS.map(({ id, t }) => ({ id, t }));
  function answer(id, n) {
    if (!D.ITEMS.some(i => i.id === id) || ![1, 2, 3, 4, 5].includes(+n)) return;
    const x = read();
    x.a[id] = +n;
    delete x.skipped;
    write(x);
  }
  const next = () => {
    const { a } = read();
    return items.find(i => !a[i.id]) || null;
  };
  const count = () => Object.keys(read().a).length;
  function status() {
    const x = read(),
      n = Object.keys(x.a).length;
    return n === items.length ? 'done' : x.skipped ? 'skipped' : n ? 'part' : 'new';
  }
  const skip = () => write(Object.assign(read(), { skipped: true }));
  function clear() {
    try {
      if (mine()) localStorage.removeItem(key());
    } catch (e) {
      /* nothing was saved */
    }
  }
  const levelOf = score => (score <= 2.5 ? 'low' : score >= 3.5 ? 'high' : 'mid');
  function result() {
    if (status() !== 'done') return null;
    const { a } = read();
    return D.TRAITS.map(tr => {
      const own = D.ITEMS.filter(i => i.trait === tr.id);
      const score = own.reduce((sum, i) => sum + (i.rev ? 6 - a[i.id] : a[i.id]), 0) / own.length,
        level = levelOf(score);
      return Object.assign({ id: tr.id, name: tr.name, score, level }, tr[level]);
    });
  }

  // Small guesses at what may suit them. Nothing changes until they tap.
  function suggest() {
    const r = result();
    if (!r) return [];
    const lv = Object.fromEntries(r.map(x => [x.id, x.level])),
      out = [];
    if (A.setHelpLevel && lv.calm === 'low')
      out.push({
        id: 'steps',
        t: 'Show me every step',
        why: 'Full steps on each screen, so nothing is left to guess on a hard day.',
        on: A.helpLevel() === 'new',
        set: on => A.setHelpLevel(on ? 'new' : 'expert'),
      });
    else if (A.setHelpLevel && lv.order === 'high')
      out.push({
        id: 'short',
        t: 'Short checklists',
        why: 'Just the list. "Explain this" is still there when you want it.',
        on: A.helpLevel() === 'expert',
        set: on => A.setHelpLevel(on ? 'expert' : 'new'),
      });
    if (lv.order === 'low')
      out.push({
        id: 'alerts',
        t: 'Reminders on this device',
        why: 'A nudge when something is due, so you do not have to keep it in your head.',
        href: '#/alerts',
      });
    return out;
  }
  A.knowMe = { items, scale: D.SCALE, answer, next, count, status, skip, clear, result, suggest };

  // ---------- the plain screen ----------
  let back = null; // the question they stepped back to
  let going = false;
  const privacy = () =>
    h(
      'p',
      { class: 'small muted' },
      '🔒 Only you see this. It stays on this device, and signing out erases it. It is not shared with staff, sent to an AI or used in hiring.',
    );

  function intro(v) {
    const n = count();
    v.append(
      h(
        'div',
        { class: 'card', id: 'km-intro' },
        h('h2', null, n ? 'Pick up where you left off' : 'Twenty quick questions'),
        h(
          'p',
          null,
          'About three minutes. You get what you are good at, what to watch for, and the kind of person to hire beside you.',
        ),
        h('p', null, 'There are no right answers. Go with your first thought.'),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => {
                going = true;
                A.route();
              },
            },
            n ? 'Keep going (' + n + ' of ' + items.length + ' done)' : 'Start',
          ),
          h(
            'button',
            {
              class: 'btn quiet',
              type: 'button',
              onclick: () => {
                skip();
                location.hash = '#/home';
              },
            },
            'Skip it',
          ),
        ),
        privacy(),
      ),
    );
  }

  function question(v, item) {
    const at = items.findIndex(i => i.id === item.id),
      cur = read().a[item.id];
    const title = h('h2', { tabindex: '-1' }, item.t);
    v.append(
      h(
        'div',
        { class: 'card', id: 'km-q' },
        h('p', { class: 'small muted' }, 'Question ' + (at + 1) + ' of ' + items.length),
        h(
          'div',
          { class: 'bar', 'aria-hidden': 'true' },
          h('i', { style: 'width:' + (at / items.length) * 100 + '%' }),
        ),
        title,
        h(
          'div',
          { class: 'kmscale', role: 'group', 'aria-label': 'How much is this you?' },
          D.SCALE.map(([n, t]) =>
            h(
              'button',
              {
                class: 'btn quiet',
                type: 'button',
                'aria-pressed': String(cur === n),
                onclick: () => {
                  answer(item.id, n);
                  back = null;
                  A.route();
                },
              },
              t,
            ),
          ),
        ),
        h(
          'div',
          { class: 'row' },
          at
            ? h(
                'button',
                {
                  class: 'linkbtn',
                  type: 'button',
                  onclick: () => {
                    back = items[at - 1].id;
                    A.route();
                  },
                },
                '← Back',
              )
            : null,
          h(
            'button',
            {
              class: 'linkbtn',
              type: 'button',
              onclick: () => {
                going = false;
                back = null;
                location.hash = '#/home';
              },
            },
            'Stop for now',
          ),
        ),
      ),
    );
    setTimeout(() => title.isConnected && title.focus({ preventScroll: true }), 0);
  }

  function results(v, r) {
    v.append(
      h('p', null, 'Neither end is better. This shows where your own answers fell.'),
      ...r.map(x =>
        h(
          'div',
          { class: 'card', 'data-trait': x.id },
          h('h2', null, x.name),
          h(
            'div',
            { class: 'bar', 'aria-hidden': 'true' },
            h('i', { style: 'width:' + ((x.score - 1) / 4) * 100 + '%' }),
          ),
          h('p', { class: 'small muted' }, D.LEVEL[x.level] + ' (' + x.score.toFixed(1) + ' of 5)'),
          h('p', null, h('b', null, 'Good at: '), x.good),
          h('p', null, h('b', null, 'Watch for: '), x.watch),
          h('p', null, h('b', null, 'Hire beside you: '), x.hire + '.'),
        ),
      ),
    );
    const sug = suggest();
    if (sug.length)
      v.append(
        h(
          'div',
          { class: 'card', id: 'km-suggest' },
          h('h2', null, 'How the app could work with you'),
          h('p', { class: 'small muted' }, 'Our guesses. Nothing changes until you tap, and you can change it back.'),
          sug.map(s =>
            s.href
              ? h(
                  'div',
                  null,
                  h('p', null, h('b', null, s.t + '. '), s.why),
                  h('a', { class: 'btn quiet sm', href: s.href }, 'Set it up'),
                )
              : h(
                  'label',
                  { class: 'checkrow' },
                  h('input', {
                    type: 'checkbox',
                    checked: s.on,
                    onchange: e => {
                      s.set(e.target.checked);
                      A.route();
                    },
                  }),
                  h('span', null, h('b', null, s.t + '. '), s.why),
                ),
          ),
        ),
      );
    v.append(
      h(
        'div',
        { class: 'card' },
        h('a', { class: 'btn', href: '#/rightfit' }, 'See who fits which job'),
        h(
          'button',
          {
            class: 'btn quiet',
            type: 'button',
            onclick: () => {
              if (!confirm('Erase your answers and start over?')) return;
              clear();
              going = false;
              A.route();
            },
          },
          'Erase my answers',
        ),
        privacy(),
        h(
          'p',
          { class: 'small muted' },
          "A short test gives a rough picture, not a diagnosis. It is for you: don't hand it to people applying for a job, because some questions are about mood. ",
          D.SRC.map(([t, u], i) => [i ? ' · ' : '', h('a', { href: u, target: '_blank', rel: 'noopener' }, t)]),
        ),
        A.researchBox ? A.researchBox('owner:knowme') : null,
      ),
    );
  }

  function view(v) {
    v.append(head('Settings', 'Know yourself', 'What you bring to the shop, and who to hire beside you.'));
    if (!mine()) {
      v.append(A.needLevel('owner', 'Know yourself'));
      return;
    }
    const step = back && items.find(i => i.id === back);
    if (step) return question(v, step);
    const r = result();
    if (r) return results(v, r);
    return going ? question(v, next()) : intro(v);
  }

  A.register({
    id: 'knowme',
    name: 'Know yourself',
    what: "A free 20-question Big Five for the owner: strengths, what to watch for and who to hire beside you. Private to the owner's own device.",
    tiers: ['owner'],
    views: { knowme: { t: 'Know yourself', ic: '🪞', render: view, area: 'settings', group: 'You', min: 'owner' } },
  });
  // each kind of business lists its tools; this one is on for all of them
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('knowme')) t.modules.push('knowme');
  });
})();
