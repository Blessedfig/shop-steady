// My day (#/myday): what I sold, the extra I added, and a cut of it if the owner has set one.
// Christian, Dec 24 2026: "what the employee maybe wants to see per day, or like if we're paying them based on
// commission ... if they can sell more, upsell, and like prove that they can or did, maybe they're deserving of a cut".
//
//   Everyone  hours today, what they sold today, "Log an extra sale" with the receipt number, and their cut this month
//   Manager   checks each extra sale against its receipt: right, or not this one. Nobody checks their own.
//   Owner     sets the cut (off until then), sees its real cost, and OKs each amount onto a pay run
//
// RULES. Off until the owner sets a rate; nothing is ever paid by itself. The rate is fixed on a sale when it is logged,
// so changing it later never takes back what was promised. A cut is wages: it goes on a pay run, taxed, and in a week
// over 40 hours the law counts it in the overtime rate (29 CFR 778.117), so that part is worked out and added, after the
// week is over. People see their own records only; there is no ranking.
// The register's sales don't say who rang them up in the numbers this app gets from Shopify, so the receipt is the proof.
// Data: S.quests.extra [{id, site, pid, by, d, base, add, amt, rec, pct, st:'wait'|'ok'|'no', okBy, why, at}] and
//   S.quests.settings[site].cut {on, pct, cap, margin}. Money to pay: S.payroll.bonuses (owner only), src 'cut:<id>'.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, uid, isoDay, addDays, fmtDate } = A;
  const S = () => A.state();
  const today = () => isoDay(new Date());
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager;
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const SH = () => window.SSShifts || {};
  const me = () => (SH().meName ? SH().meName() : A.me()) || A.me();
  const team = () => ((S().shifts || {}).team || {})[S().site] || [];
  const person = n => team().find(p => p.n === n) || team().find(p => A.samePerson(p.n, n));
  const bare = n => String(n || '').replace(/ \(sample\)$/, '');
  const monthOf = d => String(d).slice(0, 7);
  const weekOf = d => addDays(d, -new Date(d + 'T12:00:00').getDay());
  function Q() {
    const s = S();
    s.quests = s.quests || {};
    const q = s.quests;
    q.extra = q.extra || [];
    q.settings = q.settings || {};
    return q;
  }
  const here = () => Q().extra.filter(x => x.site === S().site);
  const isMine = (x, n) => {
    const p = person(n);
    return x.pid && p ? x.pid === p.id : A.samePerson(x.by, n);
  };
  const rule = () => {
    const c = (Q().settings[S().site] || {}).cut || {};
    return { on: !!c.on, pct: +c.pct || 0, cap: +c.cap || 0, margin: c.margin == null ? 45 : +c.margin };
  };
  const cutOf = x => r2((x.amt * (+x.pct || 0)) / 100);
  // Month by month, oldest first, so a monthly limit takes the same sales off every time it is worked out.
  function capped(list) {
    const cap = rule().cap,
      used = {},
      out = new Map();
    list
      .slice()
      .sort((a, b) => (a.d + a.at < b.d + b.at ? -1 : 1))
      .forEach(x => {
        const k = (x.pid || x.by) + monthOf(x.d),
          c = cutOf(x),
          got = cap ? Math.max(0, Math.min(c, r2(cap - (used[k] || 0)))) : c;
        used[k] = r2((used[k] || 0) + got);
        out.set(x.id, got);
      });
    return out;
  }
  const bonuses = () => (S().payroll || {}).bonuses || [];
  const paid = x => bonuses().find(b => b.src === 'cut:' + x.id);

  // Minutes worked in the week of a sale, for the overtime part of a cut.
  function weekMinutes(x) {
    const T = SH(),
      p = team().find(y => y.id === x.pid) || person(x.by),
      wk = weekOf(x.d);
    if (!p || !T.minutesOf) return 0;
    return (((S().shifts || {}).punches || {})[S().site] || [])
      .filter(q => q.out && (q.pid ? q.pid === p.id : A.samePerson(q.who, p.n)))
      .filter(q => {
        const d = T.dayOf ? T.dayOf(q.in) : isoDay(new Date(q.in));
        return d >= wk && d < addDays(wk, 7);
      })
      .reduce((a, q) => a + T.minutesOf(q), 0);
  }
  // A cut raises the hourly rate of that week by cut / hours; each overtime hour is owed half of that on top.
  const overtimePart = (cut, minutes) => (minutes > 2400 ? r2((cut / (minutes / 60)) * 0.5 * (minutes / 60 - 40)) : 0);
  const storeCost = n => (A.quests && A.quests.bonusCost ? A.quests.bonusCost(n) : r2(n * 1.11));

  // ---------- everyone ----------
  function hoursCard(n) {
    const T = SH(),
      p = person(n),
      list = (((S().shifts || {}).punches || {})[S().site] || []).filter(
        q => (p && q.pid ? q.pid === p.id : A.samePerson(q.who, n)) && isoDay(new Date(q.in)) === today(),
      );
    if (!T.minutesOf || !list.length) return null;
    const m = list.reduce(
      (a, q) =>
        a +
        (q.out || (T.staleOpen && T.staleOpen(q)) // Dec 27: open over 12 h counts 0 until fixed
          ? T.minutesOf(q)
          : Math.max(0, Math.round((Date.now() - new Date(q.in)) / 60000))),
      0,
    );
    return h(
      'p',
      null,
      h('b', null, Math.floor(m / 60) + ' h ' + (m % 60) + ' min'),
      list.some(q => !q.out) ? ' on the clock so far today. ' : ' worked today. ',
      A.VIEWS.schedule ? h('a', { href: '#/schedule' }, 'My schedule and pay ›') : null,
    );
  }
  function soldToday(n) {
    const out = [];
    (((S().people || {}).customers || {})[S().site] || []).forEach(c =>
      (c.orders || []).forEach(o => {
        if (o.by && String(o.at).slice(0, 10) === today() && A.samePerson(o.by, n))
          out.push({ t: 'Order taken: ' + o.item, amt: +o.price || 0 });
      }),
    );
    const reg = (((S().register || {}).sites || {})[S().site] || {}).sales || [];
    reg
      .filter(s => s.day === today() && !s.voided && s.who && A.samePerson(s.who, n))
      .forEach(s => out.push({ t: 'Sale rung up', amt: +s.total || 0 }));
    return out;
  }
  const STATE = { wait: ['Waiting for a check', 'amber'], ok: ['Checked', 'calm'], no: ['Not counted', 'grey'] };
  const extraLine = (x, who) =>
    h(
      'div',
      null,
      h('b', null, (who ? bare(x.by) + ': ' : '') + x.add + ' · ' + money(x.amt)),
      h(
        'span',
        { class: 'small muted' },
        ' ' + [fmtDate(x.d), x.base ? 'came in for ' + x.base : '', 'receipt ' + x.rec].filter(Boolean).join(' · '),
      ),
    );
  function logForm(n) {
    const f = h(
      'form',
      { class: 'grid cfadd' },
      h(
        'label',
        { class: 'f' },
        'They came in for (optional)',
        h('input', { type: 'text', name: 'base', maxlength: '80', placeholder: 'a birthday card' }),
      ),
      h(
        'label',
        { class: 'f' },
        'You added',
        h('input', {
          type: 'text',
          name: 'add',
          maxlength: '80',
          required: true,
          placeholder: 'the matching gift book',
        }),
      ),
      h(
        'label',
        { class: 'f' },
        'Price of what you added, before tax ($)',
        h('input', { name: 'amt', type: 'number', min: '0.01', step: '0.01', inputmode: 'decimal', required: true }),
      ),
      h(
        'label',
        { class: 'f' },
        'Receipt number',
        h('input', {
          type: 'text',
          name: 'rec',
          maxlength: '30',
          required: true,
          autocomplete: 'off',
          placeholder: '#1042',
        }),
      ),
      h('button', { class: 'btn', type: 'submit' }, 'Log it'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        g = k => String(d.get(k) || '').trim(),
        rec = g('rec'),
        same = here().find(
          x => x.st !== 'no' && x.rec.replace(/\W/g, '').toLowerCase() === rec.replace(/\W/g, '').toLowerCase(),
        );
      if (!/\w/.test(rec)) return toast('Type the number on the receipt.');
      if (same && (!isMine(same, n) || same.add.toLowerCase() === g('add').toLowerCase()))
        return toast(
          'Receipt ' +
            rec +
            ' is already logged' +
            (isMine(same, n) ? '.' : ' by someone else. Ask the manager to sort it out.'),
        );
      const c = rule(),
        p = person(n),
        x = {
          id: uid(),
          site: S().site,
          pid: p ? p.id : '',
          by: n,
          d: today(),
          base: g('base'),
          add: g('add'),
          amt: r2(g('amt')),
          rec,
          pct: c.on ? c.pct : 0,
          st: 'wait',
          at: new Date().toISOString(),
        };
      Q().extra.push(x);
      A.save();
      A.route();
      A.undoToast('Logged. A manager checks it against the receipt.', () => {
        Q().extra = Q().extra.filter(y => y.id !== x.id);
        A.save();
        A.route();
      });
    });
    return f;
  }
  function mineCards(v, n) {
    const mine = here().filter(x => isMine(x, n)),
      month = mine.filter(x => monthOf(x.d) === monthOf(today())),
      day = mine.filter(x => x.d === today() && x.st !== 'no'),
      sold = soldToday(n),
      c = rule(),
      worth = capped(mine.filter(x => x.st !== 'no')),
      add = st => r2(month.filter(x => x.st === st).reduce((a, x) => a + (worth.get(x.id) || 0), 0));
    const extra = r2(day.reduce((a, x) => a + x.amt, 0));
    A.add(
      v,
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Today'),
        hoursCard(n),
        h('p', { class: 'mbig' }, money(extra) + ' extra'),
        h(
          'p',
          null,
          day.length
            ? 'from ' + day.length + ' thing' + (day.length > 1 ? 's' : '') + ' you added to a sale.'
            : 'Nothing added to a sale yet. Did someone leave with more than they came in for because of you? Log it.',
        ),
        sold.length
          ? h(
              'ul',
              { class: 'mlines' },
              sold.map(s => h('li', null, h('span', null, s.t), h('b', null, money(s.amt)))),
            )
          : null,
        h('details', { open: !day.length }, h('summary', null, h('b', null, 'Log an extra sale')), logForm(n)),
      ),
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'This month'),
        c.on || add('ok') || add('wait')
          ? [
              h('p', { class: 'mbig' }, money(add('ok')) + ' earned'),
              h(
                'p',
                null,
                (add('wait') ? money(add('wait')) + ' more is waiting for a check. ' : '') +
                  (c.on
                    ? 'You get ' +
                      c.pct +
                      '% of what you add' +
                      (c.cap ? ', up to ' + money(c.cap) + ' a month' : '') +
                      '. '
                    : 'The owner has switched the cut off for new sales. ') +
                  'The owner puts it on your paycheck, before taxes.',
              ),
            ]
          : h(
              'p',
              null,
              'The owner hasn’t set a cut for extra sales. Logging them still counts: it is your proof of what you bring in when you talk about pay.',
            ),
        month.length
          ? month
              .slice()
              .reverse()
              .map(x =>
                h(
                  'div',
                  { class: 'item' },
                  extraLine(x),
                  h('span', { class: 'chip ' + STATE[x.st][1] }, paid(x) ? 'On a pay run' : STATE[x.st][0]),
                  c.on || x.pct ? h('span', { class: 'small' }, ' Your cut: ' + money(worth.get(x.id) || 0)) : null,
                  x.why ? h('p', { class: 'small' }, 'Note: ' + x.why) : null,
                ),
              )
          : null,
      ),
    );
  }

  // ---------- manager ----------
  function checkCard(n) {
    const list = here().filter(x => x.st === 'wait');
    if (!list.length) return null;
    const settle = (x, st, why) => {
      Object.assign(x, { st, okBy: me(), okAt: new Date().toISOString(), why });
      A.save();
      A.route();
      A.undoToast(st === 'ok' ? 'Checked.' : 'Not counted.', () => {
        x.st = 'wait';
        delete x.okBy;
        delete x.why;
        A.save();
        A.route();
      });
    };
    return h(
      'div',
      { class: 'card', id: 'md-check' },
      h('h2', null, 'Extra sales to check (' + list.length + ')'),
      h('p', { class: 'small muted' }, 'Look up the receipt on the register: is the item on it, at that price?'),
      list.map(x => {
        const why = h('input', {
          type: 'text',
          maxlength: '120',
          placeholder: 'Note (needed if it doesn’t count)',
          'aria-label': 'Note',
        });
        return h(
          'div',
          { class: 'item' },
          extraLine(x, true),
          isMine(x, n) && !isOwner()
            ? h('p', { class: 'small muted' }, 'This one is yours, so someone else has to check it.')
            : h(
                'div',
                { class: 'row' },
                why,
                h(
                  'button',
                  { class: 'btn sm', type: 'button', onclick: () => settle(x, 'ok', why.value.trim()) },
                  'On the receipt',
                ),
                h(
                  'button',
                  {
                    class: 'btn ghost sm',
                    type: 'button',
                    onclick: () => {
                      if (why.value.trim()) return settle(x, 'no', why.value.trim());
                      why.focus();
                      toast('Say why in a few words, so they know.');
                    },
                  },
                  'Doesn’t count',
                ),
              ),
        );
      }),
    );
  }

  // ---------- owner ----------
  function ruleCard() {
    const c = rule(),
      set = o => {
        const all = Q().settings,
          st = (all[S().site] = all[S().site] || {});
        st.cut = Object.assign({}, c, o);
        A.save();
        A.route();
      };
    const pct = h('input', {
        type: 'range',
        min: '1',
        max: '30',
        step: '1',
        value: String(c.pct || 5),
        'aria-label': 'Their cut, percent',
      }),
      cap = h('input', { type: 'number', min: '0', step: '5', value: c.cap || '', placeholder: 'No limit' }),
      margin = h('input', { type: 'number', min: '1', max: '95', step: '1', value: String(c.margin) }),
      out = h('b', null),
      say = h('p', { 'aria-live': 'polite' });
    const draw = () => {
      const p = +pct.value,
        keep = (20 * (+margin.value || 0)) / 100,
        cut = r2((20 * p) / 100),
        cost = storeCost(cut),
        even = Math.floor((+margin.value || 0) / storeCost(1));
      out.textContent = p + '%';
      say.className = keep < cost ? 'msg warn' : '';
      say.textContent =
        'On a $20 add-on, ' +
        money(keep) +
        ' is left after its cost. They get ' +
        money(cut) +
        ', which costs you ' +
        money(cost) +
        ' with payroll taxes. ' +
        (keep < cost ? 'You lose ' + money(cost - keep) + ' on each one.' : 'You keep ' + money(keep - cost) + '.') +
        ' Break-even is about ' +
        even +
        '%.';
    };
    [pct, margin].forEach(i => i.addEventListener('input', draw));
    draw();
    return h(
      'details',
      { class: 'card', id: 'md-rule', open: !c.on },
      h(
        'summary',
        null,
        h('b', null, c.on ? 'Staff get ' + c.pct + '% of what they add' : 'Give staff a cut of what they add? Off now'),
      ),
      h('label', { class: 'f' }, h('span', null, 'Their cut: ', out), pct),
      h(
        'div',
        { class: 'grid g2' },
        h('label', { class: 'f' }, 'Most per person each month ($)', cap),
        h('label', { class: 'f' }, 'What you keep on a typical add-on, after its cost (%)', margin),
      ),
      say,
      h(
        'ul',
        { class: 'small' },
        h(
          'li',
          null,
          'A cut is wages. It goes on their paycheck with taxes taken out, on top of the full hourly wage.',
        ),
        h(
          'li',
          null,
          'In a week over 40 hours it also raises their overtime rate. The app adds that part when you OK it.',
        ),
        h(
          'li',
          null,
          'It pays for the add-on only, not the whole sale, and a returned item should be marked as not counted.',
        ),
        h(
          'li',
          null,
          'A new rate applies to sales logged after you save. Put the rule in writing before it starts, and check it with whoever does your payroll.',
        ),
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              set({ on: true, pct: +pct.value, cap: Math.max(0, +cap.value || 0), margin: +margin.value || c.margin });
              toast('Saved. Nothing is paid until you OK it.');
            },
          },
          c.on ? 'Save' : 'Switch it on',
        ),
        c.on
          ? h('button', { class: 'btn ghost', type: 'button', onclick: () => set({ on: false }) }, 'Switch it off')
          : null,
      ),
    );
  }
  function payCard() {
    const ok = here().filter(x => x.st !== 'no'),
      worth = capped(ok),
      list = ok.filter(x => x.st === 'ok' && !x.skip && !paid(x) && worth.get(x.id) > 0);
    if (!list.length) return null;
    const row = x => {
      const over = today() > addDays(weekOf(x.d), 6),
        p = team().find(y => y.id === x.pid) || person(x.by),
        cut = worth.get(x.id),
        ot = overtimePart(cut, weekMinutes(x)),
        sum = r2(cut + ot);
      return h(
        'div',
        { class: 'item' },
        extraLine(x, true),
        h(
          'p',
          { class: 'small' },
          x.pct +
            '% is ' +
            money(cut) +
            (ot ? ', plus ' + money(ot) + ' for overtime that week' : '') +
            '. Costs you about ' +
            money(storeCost(sum)) +
            '. Checked by ' +
            bare(x.okBy) +
            '.',
        ),
        !p || p.tier === 'owner'
          ? h('p', { class: 'small muted' }, 'Not on the staff list, so there is no pay to add it to.')
          : over
            ? h(
                'div',
                { class: 'row' },
                h(
                  'button',
                  {
                    class: 'btn sm',
                    type: 'button',
                    onclick: () => {
                      const s = S();
                      s.payroll = s.payroll || {};
                      s.payroll.bonuses = s.payroll.bonuses || [];
                      if (paid(x)) return;
                      const b = {
                        id: uid(),
                        site: s.site,
                        pid: p.id,
                        name: p.n,
                        amt: sum,
                        date: today(),
                        why: 'Cut of an extra sale, receipt ' + x.rec,
                        src: 'cut:' + x.id,
                      };
                      s.payroll.bonuses.push(b);
                      A.save();
                      A.route();
                      A.undoToast(money(sum) + ' goes on ' + bare(p.n) + '’s next pay run.', () => {
                        S().payroll.bonuses = S().payroll.bonuses.filter(y => y.id !== b.id);
                        A.save();
                        A.route();
                      });
                    },
                  },
                  'OK ' + money(sum) + ' for their next pay',
                ),
              )
            : h(
                'p',
                { class: 'small muted' },
                'Ready after ' + fmtDate(addDays(weekOf(x.d), 6)) + ', when that week’s hours are complete.',
              ),
      );
    };
    return h(
      'div',
      { class: 'card', id: 'md-pay' },
      h('h2', null, 'Cuts to OK (' + list.length + ')'),
      h('p', { class: 'small muted' }, 'Nothing is paid until you tap. Then it goes on that person’s next pay run.'),
      list.map(row),
    );
  }

  function view(v) {
    const shared = A.sharedTablet && A.sharedTablet() && !A.whoNow();
    v.append(
      head(
        'Today',
        isOwner() ? 'Extra sales and cuts' : 'My day',
        isOwner()
          ? 'What your team adds to a sale, with a receipt to prove it.'
          : 'What you sold, and the extra you brought in.',
      ),
    );
    if (shared) {
      v.append(
        h(
          'div',
          { class: 'card' },
          h('p', null, 'Tap your PIN first, so this shows your day and nobody else’s.'),
          A.VIEWS.clock ? h('a', { class: 'btn', href: '#/clock' }, 'Tap in') : null,
        ),
      );
      return;
    }
    const n = me();
    if (isOwner()) {
      A.add(v, payCard(), checkCard(n), ruleCard());
      const month = here().filter(x => monthOf(x.d) === monthOf(today()) && x.st === 'ok');
      v.append(
        h(
          'p',
          { class: 'small muted' },
          month.length
            ? money(month.reduce((a, x) => a + x.amt, 0)) + ' in checked extra sales this month.'
            : 'No checked extra sales this month yet. Staff log them on this same screen.',
        ),
      );
      return;
    }
    if (isMgr()) A.add(v, checkCard(n));
    mineCards(v, n);
  }

  A.register({
    id: 'myday',
    name: 'My day and extra sales',
    what: 'Each person sees what they sold and logs what they added to a sale, with the receipt. Managers check it. The owner can set a cut, and OKs every payment.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: { myday: { t: 'My day', ic: '🌟', render: view } },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('myday')) t.modules.push('myday');
  });
  A.myday = { overtimePart, capped, rule };
})();
