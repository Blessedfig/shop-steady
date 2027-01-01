// Phone orders: the store's "order anything" phone line, answered by a cheerful robot that says it's a robot.
// Callers ask for a book (or anything), the robot looks it up, reads back the price, fee and deposit, and saves the
// request here. Deposit paid by the texted link (or at the counter) + under your limit = it goes on the vendor's open
// order by itself. When receiving checks it in, the caller gets a text, or a short robo-call if they have no texts.
//   #/phone  owner and store managers: Requests, While you were away, Try the robot (by typing), Callers it remembers,
//            Settings (incl. Day off).
// Day-off mode (so sales calls don't reach the owner on a day off): on the owner's days
// off the robot says when they're back and who's at the counter, handles hours, order status and new orders itself,
// takes a message for the rest, turns sales calls away, and rings the owner's cell only for a real emergency or an
// "always ring" caller. Everything from the day off waits in "While you were away", to read in one sitting.
// Data and rules: supabase/phone.sql. The robot: supabase/functions/phone-line. Setup and costs: docs/PHONE-LINE.md.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money } = A;
  const S = () => A.state();
  const MGR = ['manager', 'owner'];
  const live = () => !A.demo && A.sb;
  const ST = {
    new: ['Needs you', 'amber'],
    quoted: ['Priced', 'sky'],
    awaiting_deposit: ['Deposit link sent', 'sky'],
    paid: ['Deposit paid', 'calm'],
    ordered: ['Ordered', 'calm'],
    arrived: ['Arrived, told them', 'calm'],
    set_aside: ['Set aside on the shelf', 'calm'],
    picked_up: ['Picked up', 'grey'],
    declined: ["Can't get it", 'grey'],
    done: ['Done', 'grey'],
  };
  const OPEN = ['new', 'quoted', 'awaiting_deposit', 'paid', 'ordered', 'arrived', 'set_aside'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const todayIso = () => (A.isoDay ? A.isoDay(new Date()) : new Date().toISOString().slice(0, 10));
  // Same rule as dayOff() in supabase/functions/phone-line/persona.js (the robot's side), for the banner here.
  const offNow = s =>
    !!s &&
    ((!!s.dayoff_on && (!s.dayoff_until || todayIso() <= s.dayoff_until)) ||
      (s.dayoff_days || []).includes(new Date().getDay()));
  const awayList = d => d.reqs.filter(r => r.while_away && !r.seen_at);
  const m$ = n => (n == null ? '' : money(Number(n)));
  const tel = p => (p ? h('a', { href: 'tel:' + p }, p.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3')) : null);

  // ---------- demo data (sample store) ----------
  const DEMO = {
    settings: {
      site: 'main',
      line_on: true,
      line_number: '+17155550100',
      store_name: 'Sample Books',
      owner_name: 'Sam',
      service_name: 'the order-anything line',
      spice: 'medium',
      fee_rule: 'greater',
      fee_flat: 5,
      fee_pct: 0.15,
      deposit_pct: 0.5,
      deposit_min: 10,
      auto_order: true,
      auto_limit: 75,
      texts_on: true,
      callback_when: 'within one business day',
      pickup_note: 'Pick it up at the counter.',
      dayoff_on: false,
      dayoff_until: null,
      dayoff_days: [1],
      back_note: '',
      on_shift_note: 'Sam is at the counter until 5',
      hours_note: 'Tuesday to Saturday 10 to 6, Sunday noon to 4, closed Monday',
      ring_number: '+17155550199',
      ring_for: 'emergency_vip',
      filter_pitches: true,
    },
    reqs: [
      {
        id: 'd1',
        kind: 'order',
        name: 'Abby Yoder',
        phone: '+17155550111',
        item: 'Little House in the Big Woods, the hardcover one',
        qty: 2,
        title: 'Little House in the Big Woods (Hardcover)',
        vendor: 'Sample Distributor',
        unit_cost: 11.4,
        price: 20.49,
        fee: 6.15,
        total: 47.13,
        deposit: 23.57,
        status: 'ordered',
        paid_how: 'link',
        po_number: 'PO-1042',
        text_ok: true,
        created_at: new Date(Date.now() - 2 * 864e5).toISOString(),
        auto_note:
          "Ordered by itself: deposit paid, $22.80 is under your $75 limit, on Sample Distributor's open order.",
        call: [
          {
            role: 'robot',
            text: "Howdy! You've reached Sample Books's order line. Fair warning: I'm a robot. Sam built me so somebody could answer the phone while the humans ring up books. I can't lift a box, but I take a mean order. What can I track down for you?",
          },
          { role: 'caller', text: 'I need two of Little House in the Big Woods for my granddaughters. The hardcover.' },
          {
            role: 'robot',
            text: "Lovely choice. I found the hardcover. It's $20.49 each, so $40.98 for two, plus a $6.15 ordering fee. The deposit is $23.57 and the rest at pickup. Shall I order two?",
          },
          { role: 'caller', text: 'Yes please. This is Abby Yoder.' },
          {
            role: 'robot',
            text: 'Thank you, Abby. Does your phone get text messages? I can text a link to pay the deposit, or you can pay at the counter.',
          },
          { role: 'caller', text: 'Texting is fine.' },
          {
            role: 'robot',
            text: 'Done. Two hardcover copies, deposit link on its way. Anything else I can find for you?',
          },
          { role: 'caller', text: "No that's all." },
          {
            role: 'robot',
            text: "Thanks for calling, Abby. I'll go back to sitting by the phone. Literally. I'm plugged into it. Goodbye!",
          },
        ],
      },
      {
        id: 'd2',
        kind: 'order',
        name: 'Eli',
        phone: '+17155550122',
        item: 'A large print book of Psalms, under 30 dollars',
        qty: 1,
        budget: 30,
        status: 'new',
        text_ok: false,
        created_at: new Date(Date.now() - 3600e3).toISOString(),
        auto_note: 'No catalog match: find it and call back with a price.',
      },
      {
        id: 'd3',
        kind: 'voicemail',
        name: '',
        phone: '+17155550133',
        item: 'Hi, this is Ruth, I wanted to ask if you can get canning lids, the wide mouth ones, a whole case. Call me back please.',
        qty: 1,
        status: 'new',
        created_at: new Date(Date.now() - 5400e3).toISOString(),
      },
      // From the last day off: a message, a sales call it turned away, and an order it took.
      {
        id: 'd4',
        kind: 'message',
        while_away: true,
        name: 'Dale Kowalski',
        phone: '+17155550144',
        item: "Wants to know if the store would host his grandson's Scout troop for a reading badge night in January.",
        notes: 'Call back: weekday mornings.',
        qty: 1,
        status: 'new',
        created_at: new Date(Date.now() - 26 * 3600e3).toISOString(),
        call: [
          { role: 'note', text: 'Call from +17155550144 (day off)' },
          {
            role: 'robot',
            text: "Hello, you've reached Sample Books. I'm the order robot, so you're talking to a computer. Sam is off today and back tomorrow. Sam is at the counter until 5. I can take a message, check on an order, give you our hours, or order something in. What can I do for you?",
          },
          {
            role: 'caller',
            text: "Oh. Well, I wanted to ask about having my grandson's Scout troop in for a reading night.",
          },
          {
            role: 'robot',
            text: 'That sounds like a good one. Can I get your name, the best number, and when is good to call you back?',
          },
          { role: 'caller', text: 'Dale Kowalski, this number, weekday mornings.' },
          {
            role: 'robot',
            text: 'Got it, Dale. A Scout troop reading night in January, call back weekday mornings. Sam will see it first thing tomorrow. Anything else?',
          },
        ],
      },
      {
        id: 'd5',
        kind: 'pitch',
        while_away: true,
        name: '',
        phone: '+18005550155',
        item: 'Hometown Ad Boards: selling ad space on a community bulletin board at the grocery store.',
        qty: 1,
        status: 'done',
        created_at: new Date(Date.now() - 27 * 3600e3).toISOString(),
      },
      {
        id: 'd6',
        kind: 'order',
        while_away: true,
        name: 'Abby Yoder',
        phone: '+17155550111',
        item: 'Farmer Boy, paperback',
        qty: 1,
        title: 'Farmer Boy (Paperback)',
        vendor: 'Sample Distributor',
        unit_cost: 5.4,
        price: 9.99,
        fee: 5,
        total: 14.99,
        deposit: 10,
        status: 'quoted',
        text_ok: true,
        created_at: new Date(Date.now() - 25 * 3600e3).toISOString(),
      },
    ],
    callers: [
      {
        id: 'c1',
        name: 'Abby Yoder',
        nickname: '',
        phone: '+17155550111',
        calls: 4,
        last_call: new Date(Date.now() - 2 * 864e5).toISOString(),
        text_ok: true,
        notes: '',
      },
      {
        id: 'c2',
        name: 'Eli',
        nickname: '',
        phone: '+17155550122',
        calls: 1,
        last_call: new Date(Date.now() - 3600e3).toISOString(),
        text_ok: false,
        notes: 'Landline at the shop. Calls back after 4.',
      },
      {
        id: 'c3',
        name: 'Mom',
        nickname: '',
        phone: '+17155550166',
        calls: 2,
        last_call: new Date(Date.now() - 5 * 864e5).toISOString(),
        text_ok: true,
        notes: '',
        vip: true,
      },
    ],
  };
  let tab = 'requests',
    cache = null,
    chat = [];

  async function load() {
    if (!live()) return { settings: DEMO.settings, reqs: DEMO.reqs, callers: DEMO.callers, demo: true };
    const site = S().site;
    const [st, rq, cl] = await Promise.all([
      A.sb.rpc('phone_settings_get', { p_site: site }),
      A.sb.rpc('phone_requests_list', { p_site: site }),
      A.sb.rpc('phone_callers_list', { p_site: site }),
    ]);
    const bad = [st, rq, cl].find(r => r.error && A.netFail(r.error));
    if (bad) return { off: true }; // can't look: never an empty list that reads as "nobody called"
    if (st.error) return { error: st.error.message };
    return { settings: st.data, reqs: rq.data || [], callers: cl.data || [] };
  }
  async function act(r, action, p) {
    if (!live()) {
      toast('Demo: in the live app this would ' + action.replace('_', ' '));
      return;
    }
    const res = await A.sb.rpc('phone_request_act', { p_id: r.id, p_action: action, p: p || {} });
    if (res.error) return toast(res.error.message);
    toast(
      {
        order: "On the vendor's open order",
        paid: 'Deposit marked paid',
        arrived: "Marked arrived. They'll hear from the robot.",
        picked_up: 'Picked up. Nice.',
        declined: "Marked can't get it",
        set_aside: 'Set aside',
        match: 'Matched and priced',
        note: 'Saved',
        seen: 'Looked over',
      }[action] || 'Saved',
    );
    cache = null;
    A.route();
  }

  function transcript(lines) {
    if (!Array.isArray(lines) || !lines.length) return null;
    return h(
      'details',
      { class: 'small' },
      h('summary', null, 'Read the call'),
      h(
        'div',
        { class: 'list' },
        lines
          .filter(l => l.role !== 'lookup')
          .map(l =>
            h(
              'p',
              null,
              h('b', null, l.role === 'robot' ? '🤖 Robot: ' : l.role === 'caller' ? '🗣️ Caller: ' : ''),
              l.role === 'note' ? h('i', null, l.text) : l.text,
            ),
          ),
      ),
    );
  }

  function matchBox(r) {
    const q = h('input', { type: 'search', value: r.title || r.item, 'aria-label': 'Search titles' });
    const out = h('div', { class: 'list' });
    const go = async () => {
      if (!live()) {
        out.replaceChildren(h('p', { class: 'small muted' }, 'Title search works in the live app.'));
        return;
      }
      const { data, error } = await A.sb.rpc('search_titles', { p_q: q.value, p_limit: 6, p_qty: r.qty || 1 });
      if (error) return out.replaceChildren(h('p', { class: 'small' }, error.message));
      out.replaceChildren(
        ...(data.length
          ? data.map(t =>
              h(
                'div',
                { class: 'item' },
                h('b', null, t.title),
                t.contributors ? ' · ' + t.contributors : '',
                t.format ? ' · ' + t.format : '',
                h(
                  'div',
                  { class: 'row' },
                  (t.offers || []).slice(0, 3).map(o =>
                    h(
                      'button',
                      {
                        class: 'btn quiet sm',
                        type: 'button',
                        onclick: () => act(r, 'match', { item_key: t.item_key, vendor_id: o.vendor_id }),
                      },
                      o.vendor +
                        (o.cost != null ? ' · cost ' + m$(o.cost) : '') +
                        (o.status !== 'Active' ? ' (' + o.status + ')' : ''),
                    ),
                  ),
                  !(t.offers || []).length
                    ? h(
                        'button',
                        {
                          class: 'btn quiet sm',
                          type: 'button',
                          onclick: () => act(r, 'match', { item_key: t.item_key }),
                        },
                        'Use this title (no vendor yet)',
                      )
                    : null,
                ),
              ),
            )
          : [
              h(
                'p',
                { class: 'small muted' },
                'Nothing in the title catalog. Add it under Stock › Title search, then match it here.',
              ),
            ]),
      );
    };
    return h(
      'details',
      null,
      h('summary', null, r.item_key ? 'Change the title or vendor' : 'Find the title and price it'),
      h('div', { class: 'row' }, q, h('button', { class: 'btn sm', type: 'button', onclick: go }, 'Search')),
      out,
    );
  }

  function reqCard(r, s) {
    const [label, color] = ST[r.status] || [r.status, 'grey'];
    const b = (t, fn, cls) => h('button', { class: 'btn sm ' + (cls || ''), type: 'button', onclick: fn }, t);
    const btns = [];
    if (r.kind === 'order' && ['new', 'quoted'].includes(r.status) && r.deposit > 0)
      btns.push(
        b(r.text_ok ? '📱 Text deposit link' : '🔗 Make deposit link', async () => {
          if (!live()) return toast('Demo: the live app texts a payment link');
          const { data, error } = await A.sb.functions.invoke('phone-line?step=send-link', {
            body: { site: S().site, id: r.id },
          });
          // the answer got lost on the way back: the text may have gone out, so never just "try again"
          if (error && A.netFail(error) && navigator.onLine !== false)
            return toast('No answer came back. The text may have gone out: ask them before you send it again.');
          if (error) {
            let code = '';
            try {
              code = (await error.context.json()).error;
            } catch (_) {}
            return A.fnToast('phone-line', error, { error: code });
          }
          if (data.texted) toast('Texted');
          else A.copy(data.url);
          cache = null;
          A.route();
        }),
      );
    if (['new', 'quoted', 'awaiting_deposit'].includes(r.status) && r.kind === 'order' && r.deposit > 0)
      btns.push(b('💵 Paid at the counter', () => act(r, 'paid'), 'quiet'));
    if (['quoted', 'awaiting_deposit', 'paid'].includes(r.status) && !r.po_number)
      btns.push(b('🛒 Order it', () => act(r, 'order')));
    if (r.status === 'ordered') btns.push(b('📦 It arrived (tell them)', () => act(r, 'arrived')));
    if (r.in_store > 0 && ['new', 'quoted'].includes(r.status))
      btns.push(b('🙌 Set aside from the shelf', () => act(r, 'set_aside')));
    if (['arrived', 'set_aside'].includes(r.status)) btns.push(b('✅ Picked up', () => act(r, 'picked_up')));
    const note = r.kind === 'voicemail' || r.kind === 'message';
    if (OPEN.includes(r.status))
      btns.push(b(note ? 'Done' : "Can't get it", () => act(r, note ? 'done' : 'declined'), 'ghost'));
    else btns.push(b('Put back', () => act(r, 'reopen'), 'ghost'));
    return h(
      'div',
      { class: 'card' },
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'chip ' + color }, r.kind === 'message' && r.status === 'new' ? 'Call back' : label),
        r.kind === 'voicemail' ? h('span', { class: 'chip grey' }, '📼 Voicemail') : null,
        r.kind === 'message' ? h('span', { class: 'chip grey' }, '📝 Message') : null,
        r.kind === 'pitch' ? h('span', { class: 'chip grey' }, '🚫 Sales call') : null,
        r.urgent ? h('span', { class: 'chip amber' }, '⚠️ Urgent') : null,
        r.while_away ? h('span', { class: 'chip grey' }, '🌙 Day off') : null,
        h('span', { class: 'small muted' }, A.fmtTime(r.created_at)),
      ),
      h(
        'p',
        { style: 'font-size:1.1rem;margin:.4rem 0' },
        h('b', null, r.title || r.item),
        r.qty > 1 ? ' × ' + r.qty : '',
      ),
      r.title && r.title !== r.item ? h('p', { class: 'small muted' }, 'They said: "' + r.item + '"') : null,
      r.kind === 'pitch'
        ? h(
            'p',
            { class: 'small muted' },
            "The robot thanked them, said the store doesn't buy by phone, and hung up. No call back needed.",
          )
        : h('p', { class: 'small' }, [
            r.name || 'No name',
            ' · ',
            tel(r.phone) || 'no number',
            r.kind === 'order' ? (r.text_ok ? ' · texts OK' : ' · call, no texts') : '',
            r.budget ? ' · budget ' + m$(r.budget) : '',
            r.need_by ? ' · needs it by ' + r.need_by : '',
          ]),
      r.notes ? h('p', { class: 'small' }, r.notes) : null,
      r.price != null
        ? h(
            'p',
            { class: 'small' },
            h('b', null, m$(r.price) + ' each'),
            ' + fee ' +
              m$(r.fee) +
              ' = ' +
              m$(r.total) +
              ' · deposit ' +
              m$(r.deposit) +
              (r.paid_at || r.paid_how ? ' (paid' + (r.paid_how === 'counter' ? ' at the counter' : '') + ')' : '') +
              (r.unit_cost != null ? ' · your cost ' + m$(r.unit_cost * (r.qty || 1)) : '') +
              (r.vendor ? ' · ' + r.vendor : '') +
              (r.po_number ? ' · on ' + r.po_number : ''),
          )
        : null,
      r.in_store > 0 ? h('p', { class: 'small' }, '📚 ' + r.in_store + ' on the shelf when they called.') : null,
      r.auto_note ? h('p', { class: 'small muted' }, '🤖 ' + r.auto_note) : null,
      r.kind === 'order' && OPEN.includes(r.status) && !r.po_number ? matchBox(r) : null,
      transcript(r.call),
      h('div', { class: 'row' }, btns),
    );
  }

  // The day-off switch, one tap from the top of the screen (any store manager or the owner).
  function dayOffBar(v, d) {
    const s = d.settings,
      on = offNow(s),
      save = async p => {
        if (!live()) {
          Object.assign(DEMO.settings, p);
          toast(p.dayoff_on ? 'Demo: day-off mode on' : 'Demo: welcome back');
          A.route();
          return;
        }
        const r = await A.sb.rpc('phone_settings_save', { p_site: S().site, p });
        toast(r.error ? r.error.message : p.dayoff_on ? 'Day-off mode is on. Go rest.' : 'Welcome back.');
        cache = null;
        A.route();
      };
    if (on) {
      const sched = !(s.dayoff_on && (!s.dayoff_until || todayIso() <= s.dayoff_until));
      v.append(
        h(
          'div',
          { class: 'card soft', role: 'status' },
          h(
            'p',
            null,
            h('b', null, '🌙 Day-off mode is on'),
            sched ? ' (a regular day off).' : s.dayoff_until ? ' until ' + A.fmtDate(s.dayoff_until) + '.' : '.',
          ),
          h(
            'p',
            { class: 'small muted' },
            "The robot tells callers when you're back, takes messages, turns sales calls away" +
              (s.ring_number && s.ring_for !== 'nothing'
                ? ', and rings your cell only for emergencies' +
                  (s.ring_for === 'emergency_vip' ? ' and your always-ring callers' : '')
                : '') +
              '.',
          ),
          sched
            ? null
            : h(
                'button',
                { class: 'btn sm', type: 'button', onclick: () => save({ dayoff_on: false, dayoff_until: '' }) },
                "I'm back",
              ),
        ),
      );
      return;
    }
    const tom = new Date(Date.now() + 864e5);
    v.append(
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          { class: 'btn quiet sm', type: 'button', onclick: () => save({ dayoff_on: true, dayoff_until: todayIso() }) },
          "🌙 I'm off today",
        ),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () =>
              save({ dayoff_on: true, dayoff_until: A.isoDay ? A.isoDay(tom) : tom.toISOString().slice(0, 10) }),
          },
          'Off through tomorrow',
        ),
        h(
          'button',
          {
            class: 'linkbtn small',
            type: 'button',
            onclick: () => {
              tab = 'settings';
              A.route();
            },
          },
          'Regular days off',
        ),
      ),
    );
    // Marked away on "Need a decision?" but the phone doesn't know yet.
    if (A.awayNow && A.awayNow())
      v.append(
        h(
          'p',
          { class: 'small' },
          "You're marked away for the team. ",
          h(
            'button',
            { class: 'linkbtn', type: 'button', onclick: () => save({ dayoff_on: true, dayoff_until: '' }) },
            'Put the phone on day-off too',
          ),
        ),
      );
  }

  function requests(v, d) {
    dayOffBar(v, d);
    const reqs = d.reqs.filter(r => r.kind !== 'pitch');
    const open = reqs.filter(r => OPEN.includes(r.status)),
      past = reqs.filter(r => !OPEN.includes(r.status));
    const need = open.filter(r => r.status === 'new' || (r.status === 'paid' && !r.po_number));
    v.append(
      h(
        'div',
        { class: 'card soft' },
        h(
          'p',
          null,
          need.length ? h('b', null, need.length + ' need you. ') : 'Nothing needs you. ',
          open.length + ' open, ' + past.length + ' finished in the last 30 days.',
        ),
        d.settings.auto_order
          ? h(
              'p',
              { class: 'small muted' },
              'Auto-order is on: a paid deposit under ' +
                m$(d.settings.auto_limit) +
                " goes on the vendor's open order by itself.",
            )
          : h('p', { class: 'small muted' }, 'Auto-order is off: you tap Order it on each one.'),
      ),
    );
    if (!open.length)
      v.append(
        h(
          'div',
          { class: 'card' },
          h(
            'p',
            { class: 'muted' },
            "No phone orders waiting. The robot is sitting by the phone. (It has no choice. It's plugged in.)",
          ),
        ),
      );
    [...need, ...open.filter(r => !need.includes(r))].forEach(r => v.append(reqCard(r, d.settings)));
    if (past.length)
      v.append(
        h(
          'details',
          { class: 'card' },
          h('summary', null, 'Finished (' + past.length + ')'),
          past.map(r => reqCard(r, d.settings)),
        ),
      );
  }

  // ---------- while you were away ----------
  // Everything the robot handled on a day off, to look over in one sitting: urgent first, then messages to call back,
  // then orders and voicemails, and the sales calls it turned away folded at the bottom.
  function away(v, d) {
    const L = awayList(d),
      pitches = L.filter(r => r.kind === 'pitch'),
      rest = L.filter(r => r.kind !== 'pitch');
    const rank = r => (r.urgent ? 0 : r.kind === 'message' ? 1 : r.kind === 'voicemail' ? 2 : 3);
    rest.sort((a, b) => rank(a) - rank(b) || String(a.created_at).localeCompare(String(b.created_at)));
    const calls = rest.filter(r => r.kind !== 'order').length,
      orders = rest.filter(r => r.kind === 'order').length;
    v.append(
      h(
        'div',
        { class: 'card soft' },
        h('h2', null, 'While you were away'),
        h(
          'p',
          null,
          L.length
            ? [
                calls ? calls + ' to call back' : 'Nobody to call back',
                orders ? ', ' + orders + ' order' + (orders > 1 ? 's' : '') + ' it took' : '',
                pitches.length
                  ? ', ' + pitches.length + ' sales call' + (pitches.length > 1 ? 's' : '') + ' turned away'
                  : '',
                '.',
              ].join('')
            : 'Nothing waiting. The robot kept it all off your plate.',
        ),
        L.length
          ? h(
              'p',
              { class: 'small muted' },
              "Look over each one, or all at once when you're done. Call-backs go in the order listed: urgent, then the oldest first.",
            )
          : null,
      ),
    );
    const seen = r =>
      h('button', { class: 'btn ghost sm', type: 'button', onclick: () => act(r, 'seen') }, 'Looked over');
    rest.forEach(r => {
      const c = reqCard(r, d.settings);
      c.lastChild.append(seen(r));
      v.append(c);
    });
    if (pitches.length)
      v.append(
        h(
          'details',
          { class: 'card' },
          h('summary', null, '🚫 Sales calls turned away (' + pitches.length + ')'),
          h(
            'p',
            { class: 'small muted' },
            'Nobody needs a call back. If one is worth a look, they were told to send it by mail.',
          ),
          h(
            'div',
            { class: 'list' },
            pitches.map(r =>
              h(
                'div',
                { class: 'item' },
                h('span', { class: 'small muted' }, A.fmtTime(r.created_at) + (r.phone ? ' · ' + r.phone : '')),
                h('p', null, r.item),
              ),
            ),
          ),
        ),
      );
    if (L.length)
      v.append(
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: async () => {
              if (!live()) {
                L.forEach(r => (r.seen_at = new Date().toISOString()));
                toast('Demo: all looked over');
                A.route();
                return;
              }
              const r = await A.sb.rpc('phone_away_seen', { p_site: S().site });
              toast(r.error ? r.error.message : 'All looked over. Welcome back.');
              cache = null;
              A.route();
            },
          },
          '✓ All looked over',
        ),
      );
  }

  // ---------- try the robot by typing ----------
  function tryIt(v, d) {
    const box = h('div', { class: 'list', 'aria-live': 'polite' });
    const draw = () =>
      box.replaceChildren(
        ...chat
          .filter(l => l.role !== 'lookup')
          .map(l =>
            h(
              'p',
              null,
              h('b', null, l.role === 'robot' ? '🤖 ' : l.role === 'caller' ? '🗣️ You: ' : ''),
              l.role === 'note' ? h('i', null, l.text) : l.text,
            ),
          ),
      );
    const as = h('input', {
      type: 'text',
      maxlength: '40',
      placeholder: 'Pretend to be a repeat caller named… (optional)',
      'aria-label': 'Repeat caller name',
    });
    const off = h('input', { type: 'checkbox' });
    const say = h('input', {
      type: 'text',
      maxlength: '300',
      placeholder: 'Say something, e.g. "Do you have Where the Red Fern Grows?"',
      'aria-label': 'What you say',
    });
    const send = async start => {
      if (!live()) {
        chat = [
          {
            role: 'robot',
            text:
              '(Demo) ' + (off.checked ? DEMO.reqs.find(r => r.id === 'd4').call[1].text : DEMO.reqs[0].call[0].text),
          },
          {
            role: 'note',
            text: 'The live robot runs once the AI key and supabase/phone.sql are in. Read a whole sample call under Requests.',
          },
        ];
        draw();
        return;
      }
      if (!start) {
        const t = say.value.trim();
        if (!t) return;
        chat.push({ role: 'caller', text: t });
        say.value = '';
        draw();
      }
      const { data, error } = await A.sb.functions.invoke('phone-line?step=test', {
        body: {
          site: S().site,
          lines: start ? [] : chat,
          as_name: as.value.trim() || undefined,
          dayoff: off.checked || undefined,
        },
      });
      if (error) {
        let code = '';
        try {
          code = (await error.context.json()).error;
        } catch (_) {}
        const r = await A.fnErr('phone-line', error, { error: code });
        chat.push({ role: 'note', text: code || r.fix ? r.msg : "The robot didn't answer (" + r.msg + ').' });
        if (r.fix) A.fixToast(r);
        return draw();
      }
      chat = data.lines || chat;
      if (data.action === 'goodbye') chat.push({ role: 'note', text: '(The robot hung up.)' });
      draw();
      say.focus();
    };
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Try the robot'),
        h(
          'p',
          { class: 'small muted' },
          'Same robot, same rules, typed instead of spoken. Look-ups are real. Nothing is saved or ordered.',
        ),
        as,
        h(
          'label',
          { class: 'checkrow' },
          off,
          'Pretend it\'s my day off (try a sales call, or "the window\'s broken")',
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                chat = [];
                send(true);
              },
            },
            '📞 Start a call',
          ),
        ),
        box,
        h(
          'form',
          {
            class: 'row',
            onsubmit: e => {
              e.preventDefault();
              send(false);
            },
          },
          say,
          h('button', { class: 'btn sm', type: 'submit' }, 'Say it'),
        ),
      ),
    );
    draw();
  }

  // ---------- callers it remembers ----------
  function callers(v, d) {
    v.append(
      h(
        'p',
        { class: 'small muted' },
        'Once they say their name or the title they ordered, the robot knows their last few orders. Notes here are read to the robot (for example "landline, no texts"). "Always ring me" puts them straight through to your cell on a day off: keep it to family and the few who truly can\'t wait. Forget removes the person and their number.',
      ),
    );
    if (!d.callers.length) v.append(h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Nobody has called yet.')));
    d.callers.forEach(c => {
      const nm = h('input', { type: 'text', value: c.name || '', maxlength: '80', 'aria-label': 'Name' }),
        nick = h('input', {
          type: 'text',
          value: c.nickname || '',
          maxlength: '40',
          placeholder: 'Goes by (optional)',
          'aria-label': 'Goes by',
        });
      const notes = h('input', {
        type: 'text',
        value: c.notes || '',
        maxlength: '400',
        placeholder: 'Note for the robot',
        'aria-label': 'Note for the robot',
      });
      const vip = h('input', { type: 'checkbox', checked: !!c.vip, disabled: S().tier !== 'owner' });
      const txt = h(
        'select',
        { 'aria-label': 'Texts' },
        [
          ['', 'Texts: not asked'],
          ['true', 'Texts OK'],
          ['false', 'No texts (call)'],
        ].map(([val, t]) => h('option', { value: val, selected: String(c.text_ok ?? '') === val }, t)),
      );
      v.append(
        h(
          'div',
          { class: 'card grid' },
          h(
            'div',
            { class: 'row' },
            tel(c.phone),
            h(
              'span',
              { class: 'small muted' },
              c.calls + ' calls · last ' + (c.last_call ? A.fmtTime(c.last_call) : 'never'),
            ),
          ),
          h('div', { class: 'grid g2' }, nm, nick),
          notes,
          txt,
          h(
            'label',
            { class: 'checkrow' },
            vip,
            '📲 Always ring me, even on my day off',
            S().tier !== 'owner' ? h('span', { class: 'small muted' }, ' (owner only)') : null,
          ),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: async () => {
                  if (!live()) return toast('Demo: saved');
                  const r = await A.sb.rpc('phone_caller_save', {
                    p_id: c.id,
                    p_name: nm.value,
                    p_nickname: nick.value,
                    p_notes: notes.value,
                    p_text_ok: txt.value === '' ? null : txt.value === 'true',
                  });
                  const r2 =
                    !r.error && S().tier === 'owner' && vip.checked !== !!c.vip
                      ? await A.sb.rpc('phone_caller_vip', { p_id: c.id, p_vip: vip.checked })
                      : {};
                  toast(r.error ? r.error.message : r2.error ? r2.error.message : 'Saved');
                  cache = null;
                },
              },
              'Save',
            ),
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: async () => {
                  if (
                    !confirm(
                      'Forget this caller? Their name, number and notes are removed. Their past orders stay, without the link to them.',
                    )
                  )
                    return;
                  if (!live()) return toast('Demo: forgotten');
                  const r = await A.sb.rpc('phone_caller_forget', { p_id: c.id });
                  toast(r.error ? r.error.message : 'Forgotten');
                  cache = null;
                  A.route();
                },
              },
              'Forget',
            ),
          ),
        ),
      );
    });
  }

  // ---------- settings ----------
  function settings(v, d) {
    const s = d.settings,
      owner = S().tier === 'owner';
    const f = h('form', { class: 'card grid' });
    const inp = (name, label, attrs, help) =>
      h(
        'label',
        { class: 'f' },
        label,
        h('input', Object.assign({ name, type: 'text', value: s[name] ?? '' }, attrs || {})),
        help ? h('span', { class: 'small muted' }, help) : null,
      );
    const pctIn = (name, label, help) =>
      h(
        'label',
        { class: 'f' },
        label,
        h('input', { name, type: 'number', min: '0', max: '100', step: '1', value: Math.round((s[name] ?? 0) * 100) }),
        help ? h('span', { class: 'small muted' }, help) : null,
      );
    const preview = h('p', { class: 'small', 'aria-live': 'polite' });
    const dayBoxes = DOW.map((t, i) =>
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'dow' + i, checked: (s.dayoff_days || []).includes(i) }),
        t,
      ),
    );
    f.append(
      h('h2', null, '🌙 Day off'),
      h(
        'p',
        { class: 'small muted' },
        'On your days off the robot says when you\'re back and who\'s at the counter, answers hours and "is my order in?" itself, takes a message for the rest, and turns sales calls away. Your cell rings only for what you pick below.',
      ),
      h('fieldset', { class: 'f' }, h('legend', null, 'My regular days off'), h('div', { class: 'row' }, dayBoxes)),
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'dayoff_on', checked: !!s.dayoff_on }),
        "I'm off now (a sick day, a trip, a new baby)",
      ),
      inp('dayoff_until', 'Through (last day off; blank = until I switch it back)', { type: 'date' }),
      inp(
        'back_note',
        "When you're back, in your words (optional)",
        { maxlength: '80', placeholder: 'Tuesday at 10' },
        'Blank: the robot works it out from the dates above ("back tomorrow", "back on Tuesday").',
      ),
      inp('on_shift_note', "Who's at the counter (optional)", {
        maxlength: '160',
        placeholder: 'Sam is at the counter until 5',
      }),
      inp('hours_note', 'Store hours, the way the robot should say them', {
        maxlength: '200',
        placeholder: 'Tuesday to Saturday 10 to 6, Sunday noon to 4',
      }),
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'filter_pitches', checked: s.filter_pitches !== false }),
        'Turn sales calls away (ads, bulletin boards, listings, card processing): "we don\'t buy anything by phone; send it by mail"',
      ),
      owner ? null : A.needLevel('owner', 'Who rings your cell', { inline: true }),
      h(
        'label',
        { class: 'f' },
        'Ring my cell for',
        h(
          'select',
          { name: 'ring_for', disabled: !owner },
          [
            ['emergency_vip', 'Real emergencies, and callers I mark "always ring me"'],
            ['emergency', 'Real emergencies only'],
            ['nothing', 'Nothing: take an urgent message'],
          ].map(([k, t]) => h('option', { value: k, selected: (s.ring_for || 'emergency_vip') === k }, t)),
        ),
      ),
      owner
        ? inp(
            'ring_number',
            'My cell',
            { type: 'tel', placeholder: '(715) 555-0199', autocomplete: 'off' },
            "Only the owner sees this. Callers never hear it. If you don't pick up, the robot takes an urgent message and texts you.",
          )
        : '',
      h(
        'p',
        { class: 'small muted' },
        'A real emergency: fire, smoke, flooding, a break-in, the alarm, police at the store, someone hurt. The robot tells callers to call 911 first if anyone could be in danger. "It\'s important" is not an emergency: that\'s a message marked "they said it\'s important".',
      ),
      h(
        'details',
        { class: 'small' },
        h('summary', null, "Send the store's main phone here on your day off"),
        h(
          'p',
          null,
          "If customers call your store or cell number rather than the order line, forward that number to the order line for the day. On many U.S. phone lines that's *72 then the order line number, and *73 to stop; some carriers use other codes or a setting in their app, so check yours once.",
        ),
        h('p', null, 'Leave the forward on only for the day off. On work days the robot answers just the order line.'),
      ),
      h('h2', null, 'The line'),
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'line_on', checked: !!s.line_on }),
        'The robot answers the order line',
      ),
      inp(
        'line_number',
        'Order line number (from Twilio)',
        { type: 'tel', placeholder: '+17155550100' },
        'The number callers dial. Twilio sends its calls to the robot.',
      ),
      A.guide ? A.guide('twilio') : '',
      inp('store_name', 'Store name, as the robot says it', { maxlength: '80' }),
      inp('owner_name', 'Who follows up', { maxlength: '40' }, 'Used like this: "Sam will call you back."'),
      inp('service_name', 'What the service is called', { maxlength: '60' }),
      h(
        'label',
        { class: 'f' },
        'How cheeky is the robot?',
        h(
          'select',
          { name: 'spice' },
          [
            ['mild', 'Mild: polite, a light joke now and then'],
            ['medium', 'Medium: playful, jokes about being a robot'],
            ['spicy', 'Spicy: sarcastic robot with a big ego (only about itself)'],
          ].map(([k, t]) => h('option', { value: k, selected: s.spice === k }, t)),
        ),
      ),
      h(
        'p',
        { class: 'small muted' },
        "Whatever the setting, the robot says it's a robot in its first sentence and never pretends to be a person. The jokes are only about itself, never the caller.",
      ),
      h('h2', null, 'Fee and deposit'),
      h(
        'label',
        { class: 'f' },
        'Ordering fee',
        h(
          'select',
          { name: 'fee_rule' },
          [
            ['greater', 'A percent or a flat fee, whichever is more'],
            ['pct', 'A percent of the price'],
            ['flat', 'A flat fee per order'],
          ].map(([k, t]) => h('option', { value: k, selected: s.fee_rule === k }, t)),
        ),
      ),
      h(
        'div',
        { class: 'grid g2' },
        inp('fee_flat', 'Flat fee ($)', { type: 'number', min: '0', step: '0.5' }),
        pctIn('fee_pct', 'Percent fee (%)'),
      ),
      h(
        'div',
        { class: 'grid g2' },
        pctIn('deposit_pct', 'Deposit up front (%)'),
        inp('deposit_min', 'Smallest deposit ($)', { type: 'number', min: '0', step: '1' }),
      ),
      preview,
      A.guide ? A.guide('stripe', 'Where to find this info: deposit links') : '',
      h(
        'p',
        { class: 'small muted' },
        (A.taxState && !A.taxState().wi
          ? 'Sales tax: in many states a fee charged as part of selling taxable goods is taxable too.'
          : 'Sales tax: in Wisconsin a fee charged as part of selling taxable goods is usually taxable too.') +
          ' Ring the fee up in Shopify with the book. Check with your accountant.',
      ),
      h('h2', null, 'Ordering by itself'),
      owner ? null : A.needLevel('owner', 'Ordering by itself', { inline: true }),
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'auto_order', checked: !!s.auto_order, disabled: !owner }),
        "Once the deposit is paid, put it on the vendor's open order without asking me",
      ),
      inp(
        'auto_limit',
        'Only when my cost is at or under ($)',
        { type: 'number', min: '0', max: '5000', step: '5', disabled: !owner },
        'And only for a title matched in the catalog from an Active vendor. Everything else waits for your tap. Owner only.',
      ),
      h('h2', null, 'Talking to callers'),
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'texts_on', checked: s.texts_on !== false }),
        'Text deposit links and "it\'s here" (only to callers who say texts are OK; everyone else gets a short robo-call)',
      ),
      inp(
        'callback_when',
        'When you call back about prices',
        { maxlength: '80' },
        'Used like this: "…will call you back with a price within one business day."',
      ),
      inp('pickup_note', 'Pickup line in the "it\'s here" message', { maxlength: '200' }),
      h('button', { class: 'btn', type: 'submit' }, 'Save'),
    );
    const calc = () => {
      const d2 = new FormData(f),
        cfg = {
          fee_rule: d2.get('fee_rule'),
          fee_flat: +d2.get('fee_flat'),
          fee_pct: +d2.get('fee_pct') / 100,
          deposit_pct: +d2.get('deposit_pct') / 100,
          deposit_min: +d2.get('deposit_min'),
        };
      const ex = p => {
        const sub = p,
          fee =
            cfg.fee_rule === 'flat'
              ? cfg.fee_flat
              : cfg.fee_rule === 'pct'
                ? Math.round(sub * cfg.fee_pct * 100) / 100
                : Math.max(cfg.fee_flat, Math.round(sub * cfg.fee_pct * 100) / 100);
        const tot = sub + fee,
          dep = Math.min(tot, Math.max(cfg.deposit_min, Math.round(tot * cfg.deposit_pct * 100) / 100));
        return m$(p) + ' book: fee ' + m$(fee) + ', total ' + m$(tot) + ', deposit ' + m$(dep);
      };
      preview.textContent = 'Examples: ' + ex(18.99) + '. ' + ex(64.99) + '.';
    };
    f.addEventListener('input', calc);
    calc();
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const d2 = new FormData(f);
      const p = {
        line_on: !!d2.get('line_on'),
        line_number: String(d2.get('line_number') || ''),
        store_name: d2.get('store_name'),
        owner_name: d2.get('owner_name'),
        service_name: d2.get('service_name'),
        spice: d2.get('spice'),
        fee_rule: d2.get('fee_rule'),
        fee_flat: +d2.get('fee_flat'),
        fee_pct: +d2.get('fee_pct') / 100,
        deposit_pct: +d2.get('deposit_pct') / 100,
        deposit_min: +d2.get('deposit_min'),
        texts_on: !!d2.get('texts_on'),
        callback_when: d2.get('callback_when'),
        pickup_note: d2.get('pickup_note'),
        dayoff_days: DOW.map((_, i) => i).filter(i => d2.get('dow' + i)),
        dayoff_on: !!d2.get('dayoff_on'),
        dayoff_until: String(d2.get('dayoff_until') || ''),
        back_note: String(d2.get('back_note') || ''),
        on_shift_note: String(d2.get('on_shift_note') || ''),
        hours_note: String(d2.get('hours_note') || ''),
        filter_pitches: !!d2.get('filter_pitches'),
      };
      if (owner) {
        p.auto_order = !!d2.get('auto_order');
        p.auto_limit = +d2.get('auto_limit');
        p.ring_for = String(d2.get('ring_for'));
        p.ring_number = String(d2.get('ring_number') || '');
      }
      const rg = (p.ring_number || '').replace(/\D/g, '');
      if (rg && !(rg.length === 10 || (rg.length === 11 && rg[0] === '1')))
        return toast('My cell: a US number with area code');
      if (owner && p.ring_for !== 'nothing' && !rg) toast('No cell number yet: urgent calls become urgent messages.');
      const dg = p.line_number.replace(/\D/g, '');
      if (dg && !(dg.length === 10 || (dg.length === 11 && dg[0] === '1')))
        return toast('Order line number: a US number with area code');
      if (!live()) {
        Object.assign(DEMO.settings, p);
        return toast('Demo: saved');
      }
      const r = await A.sb.rpc('phone_settings_save', { p_site: S().site, p });
      toast(r.error ? r.error.message : 'Saved');
      cache = null;
    });
    v.append(f);
  }

  async function view(v) {
    v.append(
      head(
        'Customers · ' + A.site().name,
        'Phone orders',
        "Your order line's robot takes the call, prices it and saves it here. Deposit paid and under your limit: it orders by itself.",
      ),
    );
    // No AI (fact ai.help, Dec 18 2026): the robot is AI, so the line plays its "line off" message; requests stay here.
    if (A.ai && !A.ai.builtIn())
      v.append(
        h(
          'div',
          { class: 'msg' },
          'The phone robot is off: it needs AI, and this store runs without the app\'s AI. Callers hear your "line off" message. ',
          h('a', { href: A.ai.settingHref }, 'AI help setting'),
        ),
      );
    const n = cache && !cache.error ? awayList(cache).length : 0;
    const tabs = [
      ['requests', '📋 Requests'],
      ['away', '🌙 While you were away' + (n ? ' (' + n + ')' : '')],
      ['try', '🤖 Try the robot'],
      ['callers', '👋 Callers'],
      ['settings', '⚙️ Settings'],
    ];
    v.append(
      h(
        'div',
        { class: 'tabs', role: 'tablist' },
        tabs.map(([k, t]) =>
          h(
            'button',
            {
              type: 'button',
              role: 'tab',
              'aria-selected': String(tab === k),
              onclick: () => {
                tab = k;
                A.route();
              },
            },
            t,
          ),
        ),
      ),
    );
    const body = h('div', { class: 'grid' }, h('p', { class: 'muted' }, 'Loading…'));
    v.append(body);
    const d = cache || (cache = await load());
    body.replaceChildren();
    if (d.off) {
      cache = null;
      body.append(
        A.offCard({
          what: 'The phone robot and its list',
          by: 'answer the phone yourself and write the call down as a quick note or a customer order. It sends when you are back online.',
          hand: [
            ['Write a quick note', '#/jot'],
            ['Take a customer order', '#/neworder'],
          ],
        }),
      );
      return;
    }
    if (d.error) {
      body.append(
        h(
          'div',
          { class: 'card' },
          h(
            'p',
            null,
            "The phone line isn't set up in the database yet. Run supabase/phone.sql (or the go-live file), then reload.",
            A.sqlLinks('phone.sql'),
          ),
          h('p', { class: 'small muted' }, d.error),
        ),
      );
      cache = null;
      return;
    }
    if (d.demo) body.append(h('p', { class: 'small muted' }, 'Sample data. In the live app this shows real calls.'));
    ({ requests, away, try: tryIt, callers, settings })[tab](body, d);
    setTimeout(() => {
      cache = null;
    }, 60e3); // fresh on the next visit after a minute
  }

  // Home: a card for managers while phone orders need them (live only; one quick call per visit).
  A.homeHooks.push(v => {
    if (!MGR.includes(S().tier) || !A.viewOn || !A.viewOn('phone') || !live()) return;
    const slot = h('div');
    v.append(slot);
    Promise.all([
      A.sb.rpc('phone_requests_list', { p_site: S().site }),
      A.sb.rpc('phone_settings_get', { p_site: S().site }),
    ]).then(([r, st]) => {
      const all = r.data || [],
        wy = all.filter(x => x.while_away && !x.seen_at && x.kind !== 'pitch');
      // Back from a day off: one card with what the robot handled (not while still off: the day off stays quiet).
      if (wy.length && !offNow(st.data)) {
        const urgent = wy.filter(x => x.urgent).length;
        slot.append(
          h(
            'div',
            { class: 'card' },
            h('h2', null, '🌙 While you were away (' + wy.length + ')'),
            h(
              'p',
              null,
              (urgent ? urgent + ' urgent, ' : '') +
                wy.filter(x => x.kind !== 'order').length +
                ' to call back, ' +
                wy.filter(x => x.kind === 'order').length +
                ' orders taken.',
            ),
            h(
              'a',
              {
                class: 'btn sm',
                href: '#/phone',
                onclick: () => {
                  tab = 'away';
                },
              },
              'Look over',
            ),
          ),
        );
      }
      const need = all.filter(
        x =>
          x.kind !== 'pitch' &&
          !(x.while_away && !x.seen_at) &&
          (x.status === 'new' || (x.status === 'paid' && !x.po_number)),
      );
      if (!need.length) return;
      slot.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, '📞 Phone orders (' + need.length + ')'),
          h(
            'ul',
            null,
            need.slice(0, 4).map(x => h('li', null, (x.title || x.item) + (x.name ? ' · ' + x.name : ''))),
          ),
          h('a', { class: 'btn sm', href: '#/phone' }, 'Look at them'),
        ),
      );
    });
  });

  A.register({
    id: 'phone',
    name: 'Phone orders',
    what: "An order line answered by a cheerful robot that says it's a robot: callers ask for anything, it prices it, texts a deposit link, and orders it once paid (under your limit). On your day off it takes messages, turns sales calls away and rings you only for emergencies.",
    tiers: MGR,
    views: { phone: { t: 'Phone orders', ic: '📞', render: view, min: 'manager' } },
  });
})();
