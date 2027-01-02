// Set it up for me (#/easysetup, owner). Christian, Dec 24 2026: "with just like one tap, it can help set up almost
// everything we did here that we had to approve and do through the frameworks of what I'm using for my business".
// He also wants a store not to have to connect many sites: what we supply is listed as done, not as homework.
//
//   1. Two questions the app can't guess: the days and hours, and the sales tax rate.
//   2. One tap puts in the working rules (store rules with the why, what staff may decide alone, hours, tax,
//      closed days, how the store talks). Everything is shown first, can be unticked, and one Undo takes it all back.
//      It only fills in what is empty: nothing an owner already wrote is changed.
//   3. What we connect for them, and what only they can do (their own shop, team and vendor accounts).
// No AI, and it works offline. It never buys, sends, posts or signs anything, and never asks for a password.
(function () {
  'use strict';
  const W = window;

  // ---------- pure rules (tests/easysetup-test.js) ----------
  const DAYS = [
    ['mon', 'Mon'],
    ['tue', 'Tue'],
    ['wed', 'Wed'],
    ['thu', 'Thu'],
    ['fri', 'Fri'],
    ['sat', 'Sat'],
    ['sun', 'Sun'],
  ];
  // These depend on the store, so they start unticked: a new owner says yes to each one on purpose.
  const YOUR_CALL = ['bathroom', 'giftwrap', 'check', 'job', 'coupon', 'cod', 'holds', 'returns', 'agecontent'];
  // Rules worded for one kind of store or one state are left out where they would be wrong.
  // steps for a register with a screen and an online store: unticked for a store that has neither (ruth, a plain cash register)
  const COMPUTER = ['registerdown', 'webreturn'];
  function ruleList(rules, have, skipped, o) {
    return rules
      .filter(r => !have.includes(r[0]) && !(skipped || {})[r[0]])
      .filter(r => o.books || !/\bbooks?\b|manga|ISBN/i.test(r.slice(2).join(' ')))
      .filter(r => o.state === 'WI' || !/Wisconsin/i.test(r.slice(2).join(' ')))
      .map(r => ({
        sid: r[0],
        area: r[1],
        rule: r[2],
        you: r[3],
        store: r[4],
        broken: r[5],
        on: !YOUR_CALL.includes(r[0]) && !(o.till && COMPUTER.includes(r[0])),
        on0: !(o.till && COMPUTER.includes(r[0])),
      }));
  }
  const weekOf = (days, from, to) => Object.fromEntries(DAYS.map(([d]) => [d, days.includes(d) ? [from, to] : null]));
  // Next New Year's Day, Thanksgiving (4th Thursday of November) and Christmas Day.
  function closedDays(today) {
    const out = [];
    for (const y of [+today.slice(0, 4), +today.slice(0, 4) + 1]) {
      const first = new Date(Date.UTC(y, 10, 1)).getUTCDay();
      const tg = 1 + ((4 - first + 7) % 7) + 21;
      out.push([y + '-01-01', "New Year's Day"], [y + '-11-' + tg, 'Thanksgiving'], [y + '-12-25', 'Christmas Day']);
    }
    return out.filter(([d]) => d >= today).slice(0, 3);
  }
  W.SSEasySetup = { ruleList, weekOf, closedDays, YOUR_CALL };

  // ---------- this store ----------
  const A = W.SSApp;
  if (!A) return;
  const { h, head, toast, isoDay, uid } = A;
  const S = () => A.state();
  const site = () => S().site;
  const own = (root, key) => (root[key] = root[key] || {});
  const HB = () => own(own(S(), 'handbook'), site());
  const ST = () => own(own(S(), 'setup'), site());
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const otherStore = () => !!(W.STUBE && W.STUBE.other);
  const fact = k => (A.facts ? A.facts.get(k) : null);
  const books = () => !!A.btype().usesIsbn;
  const money = n => '$' + n;

  const limitsLine = l =>
    'Refunds up to ' +
    money(l.refund) +
    ', discounts up to ' +
    l.discount +
    '%, making it right up to ' +
    money(l.comp) +
    ', special orders up to ' +
    money(l.special) +
    ', supplies up to ' +
    money(l.supplies) +
    '. Over that, they ask you.';

  // Each job: already (true = leave it alone), line (what it will set), run (does it, returns how to undo it).
  function jobs(ask, rules) {
    const R = W.SSReferee;
    const list = [];
    const picked = rules.filter(r => r.on);
    list.push({
      id: 'hours',
      t: 'Your hours',
      line: 'Opening and closing lists show at the right time, and the schedule knows your open days.',
      already: Object.values(fact('hours.week') || {}).some(Boolean), // w22: regular closed days alone are not hours
      ready: () =>
        ask.days.length && ask.from && ask.to && ask.from < ask.to
          ? ''
          : 'Pick your open days and hours, with closing time after opening.',
      run: async () => {
        const w = weekOf(ask.days, ask.from, ask.to);
        if (A.facts && (A.demo || A.facts.ready())) await A.facts.set('hours.week', w);
        else HB().hours = w;
        return { k: 'hours' };
      },
    });
    list.push({
      id: 'tax',
      t: 'Sales tax',
      line: 'Customer orders and sales rung up in this app add the right tax.',
      already: A.storeTax() != null, // wave 9: the one saved rate (also typed in Quick start or on Money)
      ready: () =>
        ask.tax !== '' && +ask.tax >= 0 && +ask.tax <= 20 ? '' : 'Type your sales tax rate, or 0 if you charge none.',
      run: async () => {
        const prev = A.storeTax(site());
        A.setStoreTax(+ask.tax, site());
        return { k: 'tax', prev };
      },
    });
    if (R) {
      list.push({
        id: 'rules',
        t: picked.length + ' store rules, each with the reason',
        line: 'Late, sick, drawer counts, an upset customer, an injury, a dead register. Your team gets your answer, not a guess.',
        // only the ones stores differ on are left (they start unticked): not a "0 store rules" line to set up
        already: rules.every(r => YOUR_CALL.includes(r.sid) || !r.on0),
        done: 'Your store rules are written.',
        ready: () => (picked.length ? '' : 'Tick at least one rule, or untick this line.'),
        run: async () => {
          const hb = HB();
          hb.rules = Array.isArray(hb.rules) ? hb.rules : [];
          const added = picked.map(({ sid, area, rule, you, store, broken }) => ({
            id: 'r' + uid(),
            sid,
            area,
            rule,
            you,
            store,
            broken,
            at: new Date().toISOString(),
            by: A.me(),
          }));
          hb.rules.push(...added);
          return { k: 'rules', ids: added.map(x => x.id) };
        },
      });
      const away = HB().away || {};
      list.push({
        id: 'limits',
        t: 'What your team can decide without you',
        line: limitsLine(Object.assign({}, R.LIMIT_DEFAULTS, away.lim || {})),
        already: !!away.limAt,
        run: async () => {
          const a = own(HB(), 'away');
          a.lim = Object.assign({}, R.LIMIT_DEFAULTS, a.lim || {});
          a.limAt = new Date().toISOString();
          return { k: 'limits' };
        },
      });
    }
    // read only: making an empty schedule here (an owner who skipped "You" has none yet) left Today blank
    const shut = ((S().shifts || {}).closed || {})[site()] || {};
    const days = closedDays(isoDay(new Date())).filter(([d]) => !shut[d]);
    list.push({
      id: 'closed',
      t: 'Closed on the big holidays',
      line: days.map(([d, n]) => n + ' (' + A.fmtDate(d) + ')').join(', ') + '.',
      already: !days.length,
      run: async () => {
        if (W.SSShifts && W.SSShifts.ensure) await W.SSShifts.ensure();
        const now = own(own(own(S(), 'shifts'), 'closed'), site());
        days.forEach(([d]) => (now[d] = true));
        return { k: 'closed', days: days.map(x => x[0]) };
      },
    });
    if (A.storeWay)
      list.push({
        id: 'way',
        t: 'How the app talks',
        line: 'First names in messages to customers, all the comics in the lessons, and pay-as-you-go money advice.',
        already: A.storeWay.answered(),
        run: async () => {
          ST().way = Object.assign({}, A.storeWay.DEFAULT);
          return { k: 'way' };
        },
      });
    return list;
  }

  async function takeBack(rec) {
    for (const u of rec.did) {
      if (u.k === 'hours') {
        if (A.facts && (A.demo || A.facts.ready())) await A.facts.set('hours.week', null);
        delete HB().hours;
      } else if (u.k === 'tax' && 'prev' in u) A.setStoreTax(u.prev, site());
      else if (u.k === 'tax') {
        delete A.peopleData().margin.taxPct;
        if (u.reg) delete own(own(own(own(S(), 'register'), 'sites'), site()), 'set').tax;
      } else if (u.k === 'rules') HB().rules = (HB().rules || []).filter(r => !u.ids.includes(r.id));
      else if (u.k === 'limits') delete own(HB(), 'away').limAt;
      else if (u.k === 'closed') u.days.forEach(d => delete own(own(own(S(), 'shifts'), 'closed'), site())[d]);
      else if (u.k === 'way') delete ST().way;
    }
    delete ST().easy;
    A.save();
  }

  // ---------- what we supply ----------
  // ok: true = working, false = ours to finish (never the owner's job in a store we set up), null = can't tell yet.
  function supplied(st) {
    const live = !A.demo && !!A.sb,
      keys = (st && st.fn && st.fn.keys) || null;
    const has = g => (!live ? true : keys ? Object.values(keys[g] || { x: false }).every(Boolean) : null);
    return [
      {
        t: 'Your own private database',
        line: 'Only your store is in it. Updates arrive by themselves.',
        ok: !live || !!(st && st.db) || null,
      },
      {
        t: 'Claude, up to your plan’s monthly amount',
        line: 'It reads receipts, answers questions and writes drafts for you. No key and no separate bill. If it runs out, every screen has a by-hand way.',
        ok: has('ai'),
      },
      books() && {
        t: 'Book lookups',
        line: 'Titles, covers and ISBNs come from Google Books and Open Library. No account needed.',
        ok: true,
      },
      {
        t: 'Phone alerts',
        line: pushOn()
          ? 'On for this device. Each person turns them on for their own phone.'
          : 'Off on this device. Turn them on, or your team’s questions wait in the app until you open it.',
        ok: pushOn(),
        href: '#/alerts',
        go: 'Turn on alerts',
      },
      {
        t: 'Order copies by email',
        line: has('email_orders')
          ? 'A copy of any order goes to your own inbox.'
          : 'Not switched on yet. Until then, the app opens your own email with the order already written.',
        ok: has('email_orders'),
      },
    ].filter(Boolean);
  }
  const pushOn = () => !!(A.phoneAlertsOn && A.phoneAlertsOn());
  const MARK = { true: ['✅', 'done'], false: ['🛠️', 'not on yet'], null: ['⏳', 'checking'] };

  // ---------- the screen ----------
  const typedHours = {}; // {site: {days, from, to}}: days and hours picked and not yet saved, kept when a sync redraws
  function view(v) {
    v.append(
      head(
        'Owner · ' + A.site().name,
        'Set it up for me',
        'A quick answer or two, then one tap puts in the rules a working store runs on. You can change or undo any of it.',
      ),
    );
    if (!isOwner()) return v.append(A.needLevel('owner', 'Setting up the store'));
    const R = W.SSReferee,
      hb = HB(),
      have = (Array.isArray(hb.rules) ? hb.rules : []).map(r => r.sid);
    const rules = R
      ? ruleList(R.RULES, have, hb.rulesSkip, {
          books: books(),
          till: !!(A.registerPicked && A.registerPicked() && A.usesShopify && !A.usesShopify()),
          // wave 10 (zv331 #3): Wisconsin rules only for a store saved as in Wisconsin (no default state)
          state: A.taxState && A.taxState().wi ? 'WI' : '',
        })
      : [];
    // hours are asked, never guessed: a cafe does not open at 10
    const ask = (typedHours[site()] = typedHours[site()] || { days: [], from: '', to: '' });
    ask.tax = String(A.storeTax() ?? '');
    const off = new Set();
    const main = h('div', { class: 'grid' });
    const ours = h('div', { class: 'card' });
    v.append(main, ours, yours());

    function draw() {
      const list = jobs(ask, rules),
        todo = list.filter(j => !j.already),
        rec = ST().easy;
      const need = id => todo.some(j => j.id === id);
      const out = [];
      if (rec && rec.did)
        out.push(
          h(
            'div',
            { class: 'card ok' },
            h('h2', null, 'Done. Your store is set up.'),
            h('p', null, rec.t.join(' · ')),
            h(
              'div',
              { class: 'row' },
              h('a', { class: 'btn', href: '#/home' }, 'Go to Today'),
              h('a', { class: 'btn ghost', href: '#/rules' }, 'Read my rules'),
              h(
                'button',
                {
                  class: 'btn ghost',
                  type: 'button',
                  onclick: async () => {
                    try {
                      await takeBack(rec);
                      toast('Undone. Nothing was kept.');
                    } catch (e) {
                      toast(e.message);
                    }
                    A.route();
                  },
                },
                'Undo it all',
              ),
            ),
          ),
        );
      if (todo.length) {
        if (need('hours') || need('tax')) out.push(questions(need));
        out.push(pickCard(todo));
      } else if (!rec)
        out.push(
          h(
            'div',
            { class: 'card ok' },
            h('h2', null, 'Already set up'),
            h('p', null, 'Everything on this list was filled in before. Nothing to do here.'),
          ),
        );
      const was = list.filter(j => j.already && !(rec && rec.did.some(d => d.k === j.id)));
      if (todo.length && was.length)
        out.push(
          h(
            'p',
            { class: 'small muted' },
            'You already have these, so they stay as they are: ' +
              was.map(j => (j.id === 'rules' ? 'Store rules' : j.t)).join(', ') +
              '.',
          ),
        );
      main.replaceChildren(...out);
    }

    function questions(need) {
      const box = h(
        'div',
        { class: 'card grid' },
        h('h2', null, need('hours') && need('tax') ? 'Two quick answers' : 'One quick answer'),
      );
      if (need('hours')) {
        const time = (k, label) => {
          const i = h('input', { type: 'time', value: ask[k], 'aria-label': label });
          i.addEventListener('input', () => (ask[k] = i.value));
          return h('label', { class: 'f' }, label, i);
        };
        box.append(
          h('b', null, 'Which days are you open?'),
          h(
            'div',
            { class: 'chips' },
            DAYS.map(([d, t]) =>
              h(
                'button',
                {
                  class: 'chip easyday',
                  type: 'button',
                  'aria-pressed': String(ask.days.includes(d)),
                  onclick: e => {
                    ask.days = ask.days.includes(d) ? ask.days.filter(x => x !== d) : ask.days.concat(d);
                    e.currentTarget.setAttribute('aria-pressed', String(ask.days.includes(d)));
                  },
                },
                t,
              ),
            ),
          ),
          h('div', { class: 'grid g2' }, time('from', 'Opens'), time('to', 'Closes')),
          h(
            'p',
            { class: 'small muted' },
            'If some days differ, set the usual hours now and fix those days later in Store facts.',
          ),
        );
      }
      if (need('tax')) {
        const t = h('input', {
          type: 'number',
          min: '0',
          max: '20',
          step: '0.001',
          inputmode: 'decimal',
          value: ask.tax,
          placeholder: 'For example 5.5',
        });
        t.addEventListener('input', () => (ask.tax = t.value));
        box.append(
          h('label', { class: 'f' }, 'Sales tax rate (%)', t),
          h(
            'p',
            { class: 'small muted' },
            'The whole rate: your state’s, plus a county or city part if you have one. It is on an old receipt or your seller’s permit papers.',
          ),
          // wave 9 (zv323): a starting point the owner confirms; it fills the box, nothing is saved yet
          // taxSuggest is null for a state with no sure rate; '' so append doesn't print "null"
          (ask.tax === '' &&
            A.taxSuggest(n => {
              ask.tax = String(n);
              t.value = String(n);
            })) ||
            '',
        );
      }
      return box;
    }

    function pickCard(todo) {
      const btn = h('button', { class: 'btn', type: 'button' }, 'Set it all up');
      const label = () => {
        const n = todo.filter(j => !off.has(j.id)).length;
        btn.disabled = !n;
        btn.textContent =
          n === todo.length ? 'Set it all up' : n ? 'Set up the ' + n + ' ticked' : 'Tick something first';
      };
      const row = j => {
        const c = h('input', { type: 'checkbox', checked: !off.has(j.id) });
        c.addEventListener('change', () => {
          if (c.checked) off.delete(j.id);
          else off.add(j.id);
          label();
        });
        const title = h('b', null, j.t);
        return h(
          'div',
          { class: 'item' },
          h('label', { class: 'checkrow' }, c, title),
          h('p', { class: 'small' }, j.line),
          j.id === 'rules' ? rulePicker(title) : null,
        );
      };
      btn.addEventListener('click', async () => {
        const go = jobs(ask, rules).filter(j => !j.already && !off.has(j.id));
        const stop = go.map(j => (j.ready ? j.ready() : '')).find(Boolean);
        if (stop) return toast(stop);
        btn.disabled = true;
        const prev = ST().easy,
          rec = { at: new Date().toISOString(), did: prev ? prev.did.slice() : [], t: prev ? prev.t.slice() : [] };
        let trouble = '';
        for (const j of go) {
          try {
            rec.did.push(await j.run());
            rec.t.push(j.t);
          } catch (e) {
            trouble = j.t + ': ' + e.message;
          }
        }
        if (rec.did.length) ST().easy = rec;
        A.save();
        toast(trouble ? 'Not saved: ' + trouble : 'All set. Undo is on this screen.');
        A.route();
        W.scrollTo(0, 0);
      });
      label();
      return h(
        'div',
        { class: 'card' },
        h('h2', null, 'What one tap sets up'),
        h(
          'p',
          { class: 'small muted' },
          'Taken from how a working small store runs. Untick anything you don’t want. It fills in blanks only, and buys, sends and posts nothing.',
        ),
        h('div', { class: 'list' }, todo.map(row)),
        h('div', { class: 'row' }, btn),
      );
    }

    function rulePicker(title) {
      const line = r => {
        const c = h('input', { type: 'checkbox', checked: r.on });
        c.addEventListener('change', () => {
          r.on = c.checked;
          title.textContent = rules.filter(x => x.on).length + ' store rules, each with the reason';
        });
        return h(
          'label',
          { class: 'checkrow easyrule' },
          c,
          h('span', null, h('span', { class: 'muted' }, r.area + ': '), r.rule),
        );
      };
      const mine = r => YOUR_CALL.includes(r.sid) || !r.on0,
        yes = rules.filter(r => !mine(r)),
        call = rules.filter(mine);
      return h(
        'details',
        { class: 'small' },
        h('summary', null, 'Read them, and pick'),
        yes.map(line),
        call.length
          ? h('p', null, h('b', null, 'Your call. '), 'Stores differ on these, so they start unticked.')
          : null,
        call.map(line),
        h('p', { class: 'muted' }, 'Starter rules, not legal advice. Change the words any time under Store rules.'),
      );
    }

    function drawOurs(st) {
      const rows = supplied(st);
      ours.replaceChildren(
        h(
          'h2',
          null,
          otherStore() || A.demo
            ? rows.every(r => r.ok)
              ? 'We already connected these'
              : 'What comes with the app'
            : 'What the app runs on',
        ),
        h(
          'p',
          { class: 'small muted' },
          otherStore() || A.demo
            ? rows.every(r => r.ok)
              ? 'They come with your plan. You need no account with any of them.'
              : 'The ones with ✅ work now. The rest are not on yet, and the store works without them.'
            : 'You run the home store, so its keys are yours: Finish setup has the steps. Other stores never see those steps.',
        ),
        h(
          'ul',
          { class: 'plainlist' },
          rows.map(r => {
            const [ic, word] = MARK[String(r.ok)];
            return h(
              'li',
              null,
              h('span', { 'aria-hidden': 'true' }, ic + ' '),
              h('b', null, r.t),
              h('span', { class: 'sr' }, ' (' + word + ')'),
              r.ok === false && !r.href ? h('b', { class: 'small noton' }, ' Not on yet.') : null,
              h(
                'div',
                { class: 'small' },
                r.line,
                r.href && !r.ok ? [' ', h('a', { href: r.href }, r.go + ' ›')] : null,
              ),
            );
          }),
        ),
      );
    }

    draw();
    drawOurs(null);
    if (!A.demo && A.golive)
      A.golive.load().then(
        st => ours.isConnected && drawOurs(st),
        () => {},
      );
  }

  function yours() {
    // a team or a register the owner already gave is not asked for again
    const hasTeam = A.teamNow && A.teamNow().some(p => p.tier !== 'owner' && !/\(sample\)/.test(p.n)),
      hasRegister = A.registerPicked && A.registerPicked();
    const row = (t, line, href, act) =>
      h('li', null, h('b', null, t), h('div', { class: 'small' }, line), h('a', { class: 'btn ghost sm', href }, act));
    return h(
      'div',
      { class: 'card' },
      h('h2', null, 'Only you can do these'),
      h(
        'p',
        { class: 'small muted' },
        'They are your accounts and your people, so nobody can do them for you. The app works before they are done.',
      ),
      h(
        'ul',
        { class: 'plainlist' },
        hasRegister
          ? null
          : row(
              'Say what rings up your sales',
              'Shopify asks you to approve once. With no register, ring up sales right here.',
              '#/register',
              'Pick it',
            ),
        hasTeam
          ? null
          : row(
              'Add your team',
              'A name and a PIN each, so they can clock in on the store tablet.',
              '#/team',
              'Add people',
            ),
        row(
          'Coming from another system?',
          'Drop in the file it gives you: team, shifts, hours, customers, items or sales.',
          '#/bringin',
          'Bring it in',
        ),
        row(
          'Your vendor accounts',
          'You sign up and pay them yourself. The app writes the order; it never holds a vendor password or a card.',
          '#/vendors',
          'See vendors',
        ),
        row(
          'Order emails (optional)',
          'Paste one in and the app reads it. No mailbox connection needed.',
          '#/mailwatch',
          'Paste an email',
        ),
      ),
    );
  }

  A.easySetupLeft = () => isOwner() && !ST().easy && !(HB().rules || []).length;
  A.register({
    id: 'setup',
    name: 'Setup',
    what: 'Location name, business type and role names.',
    tiers: ['owner'],
    views: { easysetup: { t: 'Set it up for me', ic: '🪄', render: view, area: 'settings', group: 'This store' } },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      easysetup: 'Answer what it asks, untick what you don’t want, then tap Set it all up. Undo is on the same screen.',
    });
})();
