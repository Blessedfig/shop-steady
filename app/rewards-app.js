// Customer rewards app (rewards.html). Customers add it to their phone's home screen; there is no App Store step.
//   Home     : points, the bar to the next reward, tier, the member card button and the store's deals.
//   Rewards  : the reward ladder; tapping one makes a single-use Shopify discount code (rewards function).
//   Scan     : the member card (barcode + phone/email to give at the counter) and any codes ready to use.
//   Hold     : "hold a book for me" requests and their status.
//   Me       : name, phone, birthday, email OK, points history, how to add the app to the home screen, sign out.
// Data comes from the rewards_* database functions (supabase/rewards.sql); a customer can only ever see their own.
// With no internet the page still opens (page-sw.js) and shows the card, points and codes as this phone last saw them.
// Add ?demo to the address to see it with sample data and no sign-in.
(function () {
  if (window.STUBE && window.STUBE.hold) return; // another store's page is opening (stores.js)
  const cfg = window.DESK_CONFIG || {};
  const DEMO = /[?&]demo\b/.test(location.search) || !cfg.supabaseUrl || /YOUR-PROJECT/.test(cfg.supabaseUrl);
  const sb = DEMO
    ? null
    : window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
        auth: { persistSession: true, storageKey: 'fig-rewards-auth' },
      });
  const $ = id => document.getElementById(id),
    main = $('main');
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => {
      if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
    });
    return e;
  };
  const toast = m => {
    const t = $('toast');
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('on'), 3200);
  };
  const fmtDate = d => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const money = n => '$' + Number(n || 0).toFixed(2);
  const noNet = e =>
    navigator.onLine === false ||
    /failed to fetch|networkerror|load failed|failed to send a request|timed? ?out|aborterror|retryable/i.test(
      ((e && e.name) || '') + ' ' + ((e && e.message) || e),
    );
  const NO_NET = 'No internet, so that did not go through. What you typed is still here: try again with signal.';
  // the last answer, kept on this phone until sign-out, so the card still shows at a counter with no signal
  const KEPT = 'fig-rewards-last',
    HOLD = 'fig-rewards-hold';
  const store = (k, v) => {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k));
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
    return null;
  };
  const busy = async (btn, label, work) => {
    const t = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    try {
      await work();
    } catch (e) {
      toast(noNet(e) ? NO_NET : e.message || String(e));
    } finally {
      btn.disabled = false;
      btn.textContent = t;
    }
  };
  const rpc = async (fn, args) => {
    const { data, error } = await sb.rpc(fn, args || {});
    if (error) throw new Error(error.message);
    return data;
  };
  async function fn(name, body) {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) {
      let m = error.message;
      try {
        const j = await error.context.json();
        m = j.error || m;
      } catch (e) {}
      throw new Error(m);
    }
    return data;
  }

  // ---------- sample data for ?demo ----------
  const SAMPLE = {
    program: {
      name: 'Lantern Rewards',
      store_name: 'Lantern Row Books',
      on_air: true,
      points_per_dollar: 1,
      welcome_points: 50,
      birthday_points: 100,
      code_days: 60,
      tiers: [
        { name: 'Reader', min: 0, mult: 1 },
        { name: 'Regular', min: 300, mult: 1.25 },
        { name: 'Patron', min: 800, mult: 1.5 },
      ],
      rewards: [
        { id: 'r5', points: 100, title: '$5 off', kind: 'amount', value: 5 },
        { id: 'r12', points: 200, title: '$12 off', kind: 'amount', value: 12 },
        { id: 'r20p', points: 350, title: '20% off one order', kind: 'percent', value: 20 },
      ],
      deals: [
        { id: 'd1', title: 'Double points on used books', body: 'All month, used books earn twice the points.' },
        {
          id: 'd2',
          title: 'Manga Mondays',
          body: 'Show your card on Mondays for a free sticker with any manga.',
          until: '2026-12-31',
        },
      ],
      how_to: 'Give your email or phone at the counter so your points land here.',
    },
    member: {
      name: 'Sam',
      email: 'sam@example.com',
      phone: '7155551234',
      birthday: null,
      member_no: '40128833',
      email_ok: true,
      joined_at: '2026-10-02',
    },
    balance: 172,
    year_points: 342,
    tier: { name: 'Regular', min: 300, mult: 1.25 },
    codes: [{ id: 9, title: '$5 off', code: 'FIG-7KQ2M9XP', status: 'active', expires_at: '2027-01-20', points: 100 }],
    history: [
      { kind: 'order', points: 31, order_name: '#2214', amount: 24.99, at: '2026-11-28' },
      { kind: 'redeem', points: -100, note: '$5 off', at: '2026-11-21' },
      { kind: 'order', points: 56, order_name: '#2190', amount: 44.5, at: '2026-11-14' },
      { kind: 'order', points: 135, order_name: '#2101', amount: 135.2, at: '2026-10-19' },
      { kind: 'welcome', points: 50, note: 'Welcome to Lantern Rewards', at: '2026-10-02' },
    ],
    holds: [
      { id: 1, title: 'The Wild Robot Protects', status: 'ordered', staff_note: 'Arrives Thursday', at: '2026-11-26' },
    ],
  };

  let me = null,
    pub = null,
    view = 'home',
    asOf = 0, // when this phone last saw it, while there is no internet
    email = '';

  async function load() {
    if (DEMO) {
      me = JSON.parse(JSON.stringify(SAMPLE));
      return;
    }
    const { data, error } = await sb.auth.getSession();
    const session = data && data.session;
    // a sign-in that couldn't be renewed without internet is not a sign-out
    if (!session && (error || navigator.onLine === false) && noNet(error) && store(KEPT))
      throw error || new Error('Failed to fetch');
    const now = session ? await rpc('rewards_me') : null;
    me = now;
    asOf = 0;
    store(KEPT, me && me.member ? { at: Date.now(), me } : null);
    if (!me || !me.member) {
      pub = pub || (await rpc('rewards_public').catch(() => null));
    }
  }
  // after something went through: a list that can't be read again must not say the thing itself failed
  const again = () =>
    load().then(
      () => true,
      () => false,
    );
  const prog = () => (me && me.program) || pub || SAMPLE.program;

  function route() {
    view = (location.hash.replace(/^#\/?/, '') || 'home').split('/')[0];
    main.textContent = '';
    window.scrollTo(0, 0);
    const p = prog();
    $('progName').textContent = p.name;
    $('storeName').textContent = p.store_name || '';
    document.title = p.name;
    if (DEMO) main.append(h('p', { class: 'demo' }, 'Sample data. This is how the app looks to a customer.'));
    if (!me || !me.member) {
      $('tabs').hidden = true;
      return join();
    }
    $('tabs').hidden = false;
    if (asOf)
      main.append(
        h(
          'p',
          { class: 'demo', role: 'status' },
          'Can’t reach the store right now. This is what your phone last saw, ' +
            new Date(asOf).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            }) +
            '. Your card still works at the counter.',
        ),
      );
    document
      .querySelectorAll('#tabs a')
      .forEach(a => a.setAttribute('aria-current', a.dataset.t === view ? 'page' : 'false'));
    (({ home, rewards, card, hold, me: profile })[view] || home)();
  }
  window.addEventListener('hashchange', route);

  // ---------- join and sign in ----------
  function join() {
    const p = prog();
    const best = (p.rewards || []).slice().sort((a, b) => a.points - b.points)[0];
    main.append(
      h(
        'section',
        { class: 'card welcome' },
        h('h1', null, p.name),
        h(
          'p',
          null,
          'Points on every purchase at ' +
            (p.store_name || 'the store') +
            ', rewards you use at the counter, and deals just for members.',
        ),
        h(
          'div',
          { class: 'perks' },
          h('div', null, h('b', null, (p.points_per_dollar || 1) + ' pt'), 'per $1 spent'),
          h('div', null, h('b', null, '+' + (p.welcome_points || 0)), 'points to start'),
          h('div', null, h('b', null, best ? best.title : 'Rewards'), best ? 'at ' + best.points + ' pts' : ''),
        ),
      ),
    );
    const box = h('section', { class: 'card' });
    main.append(box);
    const step1 = () => {
      box.textContent = '';
      const em = h('input', {
        type: 'email',
        id: 'jEmail',
        autocomplete: 'email',
        inputmode: 'email',
        required: true,
        placeholder: 'you@example.com',
        value: email,
      });
      const go = h('button', { class: 'btn wide', type: 'submit' }, 'Join or sign in');
      box.append(
        h('h2', null, 'Join free, or sign back in'),
        h(
          'form',
          {
            class: 'grid',
            style: 'display:grid;gap:.8rem',
            onsubmit: e => {
              e.preventDefault();
              busy(go, 'Sending…', async () => {
                email = em.value.trim().toLowerCase();
                if (DEMO) {
                  step2();
                  return;
                }
                await fn('rewards', { action: 'join', email });
                const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
                if (error) throw new Error(error.message);
                if (window.SSLink) window.SSLink.asked(email); // a link in that email then needs no question
                step2();
              });
            },
          },
          h('label', { class: 'f', for: 'jEmail' }, 'Your email', em),
          go,
        ),
        h('p', { class: 'small muted' }, 'We email you a 6-digit code. No password to remember.'),
      );
    };
    const step2 = () => {
      box.textContent = '';
      const code = h('input', {
        id: 'jCode',
        inputmode: 'numeric',
        autocomplete: 'one-time-code',
        maxlength: '10',
        required: true,
        placeholder: '123456',
      });
      const name = h('input', {
        id: 'jName',
        autocomplete: 'given-name',
        maxlength: '80',
        placeholder: 'So we can say hi',
      });
      const go = h('button', { class: 'btn wide', type: 'submit' }, 'Open my rewards');
      box.append(
        h('h2', null, 'Check your email'),
        h('p', { class: 'small muted' }, 'We sent a code to ' + email + '.'),
        h(
          'form',
          {
            style: 'display:grid;gap:.8rem',
            onsubmit: e => {
              e.preventDefault();
              busy(go, 'Opening…', async () => {
                if (!DEMO) {
                  const { error } = await sb.auth.verifyOtp({ email, token: code.value.trim(), type: 'email' });
                  if (error && noNet(error)) throw error;
                  if (error) throw new Error('That code did not work. Check it, or send a new one.');
                  await rpc('rewards_enroll', { p_name: name.value });
                }
                await load();
                location.hash = '#/home';
                route();
                toast("You're in! Welcome points added.");
              });
            },
          },
          h('label', { class: 'f', for: 'jCode' }, 'Code from the email', code),
          h('label', { class: 'f', for: 'jName' }, 'First name (optional)', name),
          go,
        ),
        h('button', { class: 'link', type: 'button', onclick: step1 }, 'Use a different email'),
      );
      code.focus();
    };
    step1();
  }

  // ---------- home ----------
  function nextReward() {
    const list = (prog().rewards || []).slice().sort((a, b) => a.points - b.points);
    return list.find(r => r.points > me.balance) || null;
  }
  function home() {
    const p = prog(),
      nx = nextReward(),
      first = (me.member.name || '').split(' ')[0];
    const ready = (p.rewards || []).filter(r => r.points <= me.balance).sort((a, b) => b.points - a.points)[0];
    const pct = nx ? Math.min(100, Math.round((me.balance / nx.points) * 100)) : 100;
    main.append(
      h(
        'section',
        { class: 'card hero' },
        h('p', { class: 'hi' }, first ? 'Hi, ' + first + '!' : 'Welcome back!'),
        h('div', { class: 'pts' }, h('b', null, me.balance), h('span', null, 'points')),
        h(
          'div',
          {
            class: 'meter',
            role: 'progressbar',
            'aria-valuemin': '0',
            'aria-valuemax': '100',
            'aria-valuenow': String(pct),
            'aria-label': 'Progress to the next reward',
          },
          h('i', { style: 'width:' + pct + '%' }),
        ),
        h(
          'p',
          { class: 'next' },
          nx ? nx.points - me.balance + ' points to ' + nx.title + '.' : 'You can use any reward on the list!',
          ready ? ' ' + ready.title + ' is ready now.' : '',
        ),
        h(
          'div',
          { class: 'tiermini' },
          h('span', { class: 'chip gold' }, me.tier.name),
          Number(me.tier.mult) > 1
            ? h('span', null, me.tier.mult + 'x points on every purchase')
            : h('span', null, tierNote()),
        ),
        h('a', { class: 'btn gold', href: '#/card' }, '▦ Show my card'),
      ),
    );
    if (!p.on_air)
      main.append(
        h('section', { class: 'card soft' }, h('p', null, 'Rewards are paused right now. Your points are safe.')),
      );
    const active = (me.codes || []).filter(c => c.status === 'active');
    if (active.length)
      main.append(
        h(
          'a',
          { class: 'card soft', href: '#/card', style: 'text-decoration:none;color:inherit' },
          h(
            'div',
            { class: 'spread' },
            h(
              'b',
              null,
              active.length === 1 ? active[0].title + ' is ready to use' : active.length + ' rewards ready to use',
            ),
            h('span', { 'aria-hidden': 'true' }, '›'),
          ),
          h('p', { class: 'small muted' }, 'Show the code at the counter before you pay.'),
        ),
      );
    deals(main);
    main.append(
      h(
        'section',
        { class: 'card' },
        h('h2', null, 'How points work'),
        h('p', null, (p.points_per_dollar || 1) + ' point for every $1 you spend. ' + (p.how_to || '')),
        p.birthday_points
          ? h(
              'p',
              { class: 'small muted' },
              'Add your birthday under Me for ' + p.birthday_points + ' bonus points each year.',
            )
          : null,
      ),
    );
  }
  function tierNote() {
    const t = (prog().tiers || []).slice().sort((a, b) => a.min - b.min),
      nx = t.find(x => x.min > me.year_points);
    return nx ? nx.min - me.year_points + ' more points this year to reach ' + nx.name : 'Top level this year';
  }
  function deals(where) {
    const list = (prog().deals || []).filter(d => !d.until || new Date(d.until) >= new Date(new Date().toDateString()));
    if (!list.length) return;
    const c = h('section', { class: 'card' }, h('h2', null, 'Deals for members'));
    list.forEach(d =>
      c.append(
        h(
          'div',
          { class: 'deal' },
          h('span', { class: 'ic', 'aria-hidden': 'true' }, '🏷️'),
          h(
            'div',
            null,
            h('h3', null, d.title),
            d.body ? h('p', { class: 'small' }, d.body) : null,
            d.until ? h('p', { class: 'small muted' }, 'Until ' + fmtDate(d.until)) : null,
          ),
        ),
      ),
    );
    where.append(c);
  }

  // ---------- rewards ladder ----------
  function rewards() {
    const p = prog();
    main.append(
      h(
        'section',
        { class: 'card' },
        h('div', { class: 'spread' }, h('h1', null, 'Rewards'), h('span', { class: 'chip gold' }, me.balance + ' pts')),
        h(
          'p',
          { class: 'small muted' },
          'Tap Use to get a one-time code. Show it at the counter before you pay. Codes last ' +
            (p.code_days || 60) +
            ' days; if one runs out, the points come back.',
        ),
      ),
    );
    const lad = h('div', { class: 'ladder' });
    (p.rewards || [])
      .slice()
      .sort((a, b) => a.points - b.points)
      .forEach(r => {
        const ok = me.balance >= r.points && p.on_air;
        const b = h(
          'button',
          { class: 'btn sm' + (ok ? ' gold' : ' ghost'), type: 'button', disabled: !ok },
          ok ? 'Use' : r.points - me.balance + ' to go',
        );
        b.onclick = () => busy(b, 'Making…', () => redeem(r));
        lad.append(
          h(
            'div',
            { class: 'rw' + (ok ? ' ready' : '') },
            h('span', { class: 'p' }, h('span', null, r.points, h('small', null, 'PTS'))),
            h(
              'div',
              { class: 't' },
              h('b', null, r.title),
              h('span', { class: 'small muted' }, r.kind === 'percent' ? 'One order, most items' : 'Off your purchase'),
            ),
            b,
          ),
        );
      });
    main.append(lad);
    // tiers
    const tiers = (p.tiers || []).slice().sort((a, b) => a.min - b.min);
    if (tiers.length > 1) {
      const row = h('div', { class: 'tiers' });
      tiers.forEach(t =>
        row.append(
          h(
            'div',
            { class: 'tier' + (t.name === me.tier.name ? ' on' : '') },
            h('b', null, t.name),
            t.min ? t.min + '+ pts' : 'Start',
            h('br'),
            Number(t.mult) > 1 ? t.mult + 'x points' : '1x points',
          ),
        ),
      );
      main.append(
        h(
          'section',
          { class: 'card' },
          h('h2', null, 'Your level'),
          row,
          h(
            'p',
            { class: 'small muted' },
            me.year_points + ' points earned this year. ' + tierNote() + '. Levels reset each January.',
          ),
        ),
      );
    }
  }
  async function redeem(r) {
    if (!confirmSheet(r)) return;
    if (DEMO) {
      me.balance -= r.points;
      me.codes.unshift({
        id: Date.now(),
        title: r.title,
        code: 'FIG-DEMO' + Math.floor(Math.random() * 9000 + 1000),
        status: 'active',
        expires_at: new Date(Date.now() + 60 * 864e5).toISOString(),
        points: r.points,
      });
    } else {
      try {
        await fn('rewards', { action: 'redeem', reward_id: r.id });
      } catch (e) {
        // the answer can get lost after the code was made: never a second try without looking first
        if (noNet(e))
          throw new Error(
            navigator.onLine === false
              ? 'Getting a code needs the internet. Your points are safe. At the counter, show your card and ask.'
              : 'No answer came back. Before you try again, look under Scan once you have signal: the code may be there.',
          );
        throw e;
      }
      if (!(await again())) return toast('Your code was made. It shows under Scan once you have signal.');
    }
    location.hash = '#/card';
    toast(r.title + ' is ready. Show the code at the counter.');
  }
  // a plain confirm keeps it to one tap more and works everywhere
  const confirmSheet = r =>
    window.confirm('Use ' + r.points + ' points for ' + r.title + '?\nYou get a one-time code to show at the counter.');

  // ---------- member card and codes ----------
  function card() {
    const m = me.member,
      active = (me.codes || []).filter(c => c.status === 'active');
    if (active.length) {
      main.append(h('h1', null, active.length === 1 ? 'Your reward' : 'Your rewards'));
      active.forEach(c =>
        main.append(
          h(
            'section',
            { class: 'code' },
            h('span', { class: 'chip brandy' }, c.title),
            window.Code128.svg(c.code, { height: 80, module: 2 }),
            h('span', { class: 'txt' }, c.code),
            h(
              'p',
              { class: 'small muted' },
              'Show this at the counter before you pay. One use. Good until ' + fmtDate(c.expires_at) + '.',
            ),
          ),
        ),
      );
    }
    const phone = m.phone ? '(' + m.phone.slice(0, 3) + ') ' + m.phone.slice(3, 6) + '-' + m.phone.slice(6) : '';
    main.append(
      h(
        'section',
        { class: 'card member' },
        h('p', { class: 'small', style: 'opacity:.9' }, 'Member card'),
        h('h2', null, m.name || 'Member'),
        h('div', { class: 'bc' }, window.Code128.svg(m.member_no, { height: 70, module: 2 })),
        h('span', { class: 'no' }, m.member_no),
        h(
          'p',
          { class: 'small', style: 'opacity:.92' },
          'At the counter, say ',
          // phone_ok false: the store's register doesn't know the number yet. Older databases don't say, so nothing changes there.
          h('b', null, m.phone_ok === false ? m.email : phone || m.email),
          ' so your points land on this card.',
        ),
      ),
    );
    if (m.phone && m.phone_ok === false)
      main.append(
        h(
          'div',
          { class: 'card', role: 'note' },
          h(
            'p',
            null,
            h('b', null, 'One quick step: '),
            'show this card at the counter once, so ' + phone + ' works at checkout. Until then, give your email.',
          ),
        ),
      );
    if (!m.phone)
      main.append(
        h(
          'p',
          { class: 'small muted', style: 'text-align:center' },
          'Add your phone under Me so staff can find you faster.',
        ),
      );
    const used = (me.codes || []).filter(c => c.status === 'used').slice(0, 5);
    if (used.length)
      main.append(
        h(
          'section',
          { class: 'card' },
          h('h2', null, 'Used rewards'),
          h(
            'div',
            { class: 'list' },
            used.map(c =>
              h(
                'div',
                { class: 'li' },
                h('span', null, c.title),
                h('span', { class: 'small muted' }, 'used ' + (c.used_order || '')),
              ),
            ),
          ),
        ),
      );
  }

  // ---------- hold a book ----------
  function hold() {
    const t = h('input', { id: 'hTitle', required: true, maxlength: '200', placeholder: 'Title, author or ISBN' });
    const n = h('textarea', {
      id: 'hNote',
      maxlength: '500',
      placeholder: 'Paperback or hardcover, how many, when you need it',
    });
    // a request typed with no signal is still here the next time the page opens; it is sent only by the button
    const was = DEMO ? null : store(HOLD);
    if (was) {
      t.value = was.t || '';
      n.value = was.n || '';
    }
    const typed = () => {
      if (!DEMO) store(HOLD, t.value || n.value ? { t: t.value, n: n.value } : null);
    };
    t.addEventListener('input', typed);
    n.addEventListener('input', typed);
    const go = h('button', { class: 'btn wide', type: 'submit' }, 'Ask the store');
    main.append(
      h(
        'section',
        { class: 'card' },
        h('h1', null, 'Hold a book for me'),
        h(
          'p',
          { class: 'small muted' },
          "We'll check the shelf or order it in, then let you know when it's ready to pick up.",
        ),
        h(
          'ol',
          { class: 'small', style: 'margin:0;padding-left:1.2rem;display:grid;gap:.25rem' },
          h(
            'li',
            null,
            'Tell us the title, author or ISBN, and anything that matters (paperback or hardcover, how many, when you need it).',
          ),
          h(
            'li',
            null,
            "We check our shelves first. If we don't have it, we order it in from the publisher or a wholesaler, usually within a week or two.",
          ),
          h(
            'li',
            null,
            "We text or email you when it's on the hold shelf. Some special orders ask for a small deposit.",
          ),
        ),
        h(
          'form',
          {
            style: 'display:grid;gap:.8rem',
            onsubmit: e => {
              e.preventDefault();
              busy(go, 'Sending…', async () => {
                if (DEMO)
                  me.holds.unshift({
                    id: Date.now(),
                    title: t.value,
                    note: n.value,
                    status: 'new',
                    at: new Date().toISOString(),
                  });
                else {
                  await rpc('rewards_request_hold', { p_title: t.value, p_note: n.value });
                  store(HOLD, null);
                  if (!(await again()))
                    me.holds = [
                      { id: 0, title: t.value, note: n.value, status: 'new', at: new Date().toISOString() },
                    ].concat(me.holds || []);
                }
                route();
                toast("Sent! We'll let you know.");
              });
            },
          },
          h('label', { class: 'f', for: 'hTitle' }, 'What are you looking for?', t),
          h('label', { class: 'f', for: 'hNote' }, 'Anything else? (optional)', n),
          go,
        ),
      ),
    );
    const L = {
      new: ['Sent', 'grey'],
      ordered: ['Ordered', 'gold'],
      ready: ['Ready to pick up', 'brandy'],
      'picked up': ['Picked up', 'grey'],
      'cannot get': ["We can't get it", 'grey'],
    };
    if ((me.holds || []).length)
      main.append(
        h(
          'section',
          { class: 'card' },
          h('h2', null, 'Your requests'),
          h(
            'div',
            { class: 'list' },
            me.holds.map(x =>
              h(
                'div',
                { class: 'li' },
                h(
                  'div',
                  null,
                  h('b', null, x.title),
                  h('div', { class: 'small muted' }, fmtDate(x.at) + (x.staff_note ? ' · ' + x.staff_note : '')),
                ),
                h('span', { class: 'chip ' + (L[x.status] || ['', 'grey'])[1] }, (L[x.status] || [x.status])[0]),
              ),
            ),
          ),
        ),
      );
  }

  // ---------- me ----------
  function profile() {
    const m = me.member;
    const name = h('input', { id: 'mName', value: m.name || '', maxlength: '80', autocomplete: 'name' });
    const phone = h('input', {
      id: 'mPhone',
      value: m.phone || '',
      inputmode: 'tel',
      autocomplete: 'tel',
      placeholder: '715 555 1234',
    });
    const bday = h('input', {
      id: 'mBday',
      type: 'text',
      value: m.birthday || '',
      placeholder: 'MM-DD',
      maxlength: '5',
      pattern: '(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])',
      disabled: !!m.birthday,
    });
    const ok = h('input', { type: 'checkbox', id: 'mOk', checked: !!m.email_ok });
    const save = h('button', { class: 'btn', type: 'submit' }, 'Save');
    main.append(
      h(
        'section',
        { class: 'card' },
        h('h1', null, 'Me'),
        h('p', { class: 'small muted' }, m.email + ' · member since ' + fmtDate(m.joined_at)),
        h(
          'form',
          {
            style: 'display:grid;gap:.8rem',
            onsubmit: e => {
              e.preventDefault();
              busy(save, 'Saving…', async () => {
                if (DEMO)
                  Object.assign(me.member, {
                    name: name.value,
                    phone: phone.value.replace(/\D/g, '').slice(-10),
                    birthday: m.birthday || bday.value,
                    email_ok: ok.checked,
                  });
                else {
                  await rpc('rewards_update_me', {
                    p_name: name.value,
                    p_phone: phone.value,
                    p_birthday: bday.value,
                    p_email_ok: ok.checked,
                  });
                  if (!(await again())) Object.assign(me.member, { name: name.value, email_ok: ok.checked });
                }
                route();
                toast('Saved');
              });
            },
          },
          h('label', { class: 'f', for: 'mName' }, 'Name', name),
          h('label', { class: 'f', for: 'mPhone' }, 'Phone (staff can find you by it)', phone),
          h(
            'label',
            { class: 'f', for: 'mBday' },
            m.birthday ? 'Birthday (set)' : 'Birthday, month and day (for bonus points; can be set once)',
            bday,
          ),
          h(
            'label',
            { class: 'check', for: 'mOk' },
            ok,
            h('span', null, 'Email me deals and new arrivals. You can stop any time.'),
          ),
          h('div', null, save),
        ),
      ),
    );
    main.append(
      h(
        'section',
        { class: 'card' },
        h('h2', null, 'Points history'),
        h(
          'div',
          { class: 'list' },
          (me.history || []).map(x =>
            h(
              'div',
              { class: 'li' },
              h(
                'div',
                null,
                h(
                  'b',
                  null,
                  {
                    order: 'Purchase',
                    welcome: 'Welcome',
                    birthday: 'Birthday',
                    redeem: 'Reward',
                    return: 'Points back',
                    adjust: 'Store fix',
                  }[x.kind] || x.kind,
                ),
                h(
                  'div',
                  { class: 'small muted' },
                  fmtDate(x.at) +
                    (x.order_name ? ' · ' + x.order_name + ' · ' + money(x.amount) : '') +
                    (x.note ? ' · ' + x.note : ''),
                ),
              ),
              h('span', { class: x.points >= 0 ? 'plus' : 'minus' }, (x.points >= 0 ? '+' : '') + x.points),
            ),
          ),
        ),
      ),
    );
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    main.append(
      h(
        'section',
        { class: 'card soft' },
        h('h2', null, 'Keep it on your home screen'),
        h(
          'p',
          { class: 'small' },
          ios
            ? 'In Safari, tap the Share button, then "Add to Home Screen".'
            : 'In Chrome, tap the ⋮ menu, then "Add to Home screen" or "Install app".',
        ),
        installBtn(),
      ),
    );
    main.append(
      h(
        'div',
        null,
        h(
          'button',
          {
            class: 'link',
            type: 'button',
            onclick: async () => {
              store(KEPT, null);
              store(HOLD, null);
              if (!DEMO) await sb.auth.signOut();
              me = null;
              asOf = 0;
              location.hash = '#/home';
              route();
            },
          },
          'Sign out',
        ),
      ),
    );
  }
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installEvt = e;
  });
  const installBtn = () =>
    installEvt
      ? h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              installEvt.prompt();
              installEvt = null;
            },
          },
          'Add to home screen',
        )
      : null;

  const busyTyping = () =>
    [...main.querySelectorAll('input, textarea')].some(x => x.type !== 'checkbox' && x.value !== x.defaultValue);
  async function start() {
    // what this phone last saw first: a slow or missing signal never leaves a customer without their card
    const had = DEMO ? null : store(KEPT);
    if (had && !me) {
      me = had.me;
      asOf = had.at;
      if (navigator.onLine === false) route();
    }
    const slow = had ? setTimeout(route, 2500) : 0;
    try {
      await load();
    } catch (e) {
      if (!asOf)
        toast(
          noNet(e)
            ? 'No internet. Your points are safe: at the counter, give your email or phone.'
            : 'Could not load: ' + e.message,
        );
    }
    clearTimeout(slow);
    if (!busyTyping()) route();
  }
  start();
  window.addEventListener('online', () => {
    if (asOf || !me) start();
  });
  if (!DEMO && 'serviceWorker' in navigator)
    window.addEventListener('load', () =>
      navigator.serviceWorker.register('page-sw.js?p=rewards', { scope: './rewards.html' }).catch(() => {}),
    );
})();
