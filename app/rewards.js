// Store rewards, staff side (customer side: rewards.html; database: supabase/rewards.sql).
//   Shift lead and up: find a member (name, email, phone or member number), see their points and history, fix points
//   with a reason (leads up to 200), and work through "hold a book" requests.
//   Store manager and owner: the program itself: points per $1, welcome and birthday points, levels, the reward
//   ladder, deals, and the customer link to share.
// Points are added by the Shopify sync when staff add the customer to the sale in Shopify POS; nobody types them in.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const mgr = () => (RANK[S().tier] || 1) >= 3;
  const link = () => A.storeLink('rewards.html');
  const rpc = async (fn, args) => {
    const { data, error } = await A.sb.rpc(fn, args || {});
    if (error) throw new Error(error.message);
    return data;
  };
  const busy = async (btn, label, work) => {
    const t = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    try {
      await work();
    } catch (e) {
      toast('Did not work: ' + e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = t;
    }
  };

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
      deals: [{ id: 'd1', title: 'Double points on used books', body: 'All month, used books earn twice the points.' }],
      how_to: 'Give your email or phone at the counter so your points land here.',
    },
    members: [
      {
        user_id: 'a',
        email: 'sam@example.com',
        name: 'Sam Rivera',
        phone: '7155551234',
        phone_ok: false,
        member_no: '40128833',
        balance: 172,
        year_points: 342,
        tier: 'Regular',
        last_order: '2026-11-28',
        linked: true,
      },
      {
        user_id: 'b',
        email: 'jo@example.com',
        name: 'Jo',
        phone: null,
        member_no: '77120045',
        balance: 50,
        year_points: 50,
        tier: 'Reader',
        last_order: null,
        linked: false,
      },
    ],
    holds: [
      {
        id: 1,
        user_id: 'a',
        title: 'The Wild Robot Protects',
        note: 'Hardcover',
        status: 'ordered',
        staff_note: 'Arrives Thursday',
        at: '2026-11-26',
      },
      { id: 2, user_id: 'b', title: 'Frieren vol. 12', note: null, status: 'new', staff_note: null, at: '2026-11-30' },
    ],
  };

  async function render(v) {
    v.append(
      head(
        'Shift lead and up',
        'Store rewards',
        'Customers earn points when you add them to the sale in Shopify POS. Rewards are one-time codes you type or scan into POS > Discount.',
      ),
    );
    let prog, members, holds;
    try {
      if (A.demo || !A.sb) {
        ({ program: prog, members, holds } = JSON.parse(JSON.stringify(SAMPLE)));
      } else {
        const [p, m, hs] = await Promise.all([
          A.sb.from('rewards_program').select('*').eq('id', 1).single(),
          rpc('rewards_members_list'),
          A.sb
            .from('rewards_holds')
            .select('*')
            .in('status', ['new', 'ordered', 'ready'])
            .order('at', { ascending: true })
            .limit(200),
        ]);
        if (p.error)
          throw new Error(
            p.error.message.includes('rewards_program') ? 'Run supabase/rewards.sql first.' : p.error.message,
          );
        prog = p.data;
        members = m || [];
        holds = hs.data || [];
      }
    } catch (e) {
      v.append(h('div', { class: 'card' }, h('p', null, 'Could not load rewards: ' + e.message)));
      return;
    }
    const byId = Object.fromEntries(members.map(m => [m.user_id, m]));
    const active30 = members.filter(m => m.last_order && Date.now() - new Date(m.last_order) < 30 * 864e5).length;
    v.append(
      h(
        'div',
        { class: 'grid g3' },
        stat('Members', members.length),
        stat('Bought in the last 30 days', active30),
        stat('Book requests waiting', holds.filter(x => x.status === 'new').length),
      ),
    );
    v.append(holdsCard(holds, byId), membersCard(members));
    if (mgr()) v.append(shareCard(prog), settingsCard(prog));
  }
  const stat = (t, n) =>
    h(
      'div',
      { class: 'card' },
      h('span', { class: 'small muted' }, t),
      h('b', { style: 'font-size:1.6rem' }, String(n)),
    );

  function membersCard(members) {
    const c = h('div', { class: 'card' }, h('h2', null, 'Find a member'));
    const q = h('input', {
      type: 'search',
      placeholder: 'Name, email, phone or member number',
      'aria-label': 'Search members',
    });
    const out = h('div', { class: 'list' });
    const show = () => {
      const s = q.value.trim().toLowerCase(),
        d = s.replace(/\D/g, '');
      const hits = members
        .filter(
          m =>
            !s ||
            (m.name || '').toLowerCase().includes(s) ||
            m.email.includes(s) ||
            (d.length >= 4 && ((m.phone || '').includes(d) || m.member_no.includes(d))),
        )
        .slice(0, 30);
      out.textContent = '';
      if (!hits.length)
        out.append(
          h('p', { class: 'small muted' }, members.length ? 'No match.' : 'No members yet. Share the link below.'),
        );
      hits.forEach(m => out.append(memberRow(m)));
    };
    q.oninput = show;
    show();
    c.append(
      q,
      out,
      h('p', { class: 'small' }, h('a', { href: '#/cardcheck' }, 'Check a phone number at the counter ›')),
    );
    return c;
  }
  // ---------- is this really their phone number? ----------
  // A number a customer typed in the rewards app counts at checkout only after someone on the team checked it once at the
  // counter (rewards_confirm_phone in supabase/rewards.sql; any team member may). The member's own number is never shown
  // here first: the customer has to say it.
  const digitsOf = x => String(x || '').replace(/\D/g, '');
  async function confirmPhone(no, phone) {
    if (!digitsOf(no)) throw new Error('Scan the card, or type the number under its bars.');
    if (digitsOf(phone).length < 10) throw new Error('Type the whole phone number, all 10 digits.');
    if (A.demo || !A.sb) {
      const m = SAMPLE.members.find(x => x.member_no === digitsOf(no));
      if (!m) throw new Error('No card has that number.');
      if (m.phone && m.phone !== digitsOf(phone).slice(-10))
        throw new Error('That is not the number on this card. The customer can change it in their app.');
      m.phone = digitsOf(phone).slice(-10);
      m.phone_ok = true;
      return m.name;
    }
    try {
      return await rpc('rewards_confirm_phone', { p_member_no: digitsOf(no), p_phone: phone });
    } catch (e) {
      throw new Error(
        /could not find the function|schema cache/i.test(e.message)
          ? "The store's database needs its update first. Tell the owner. Until then the customer gives their email."
          : /failed to fetch|network|load failed/i.test(e.message)
            ? 'No internet right now. Try again in a minute.'
            : e.message,
      );
    }
  }
  const phoneBox = () =>
    h('input', {
      type: 'text',
      inputmode: 'tel',
      autocomplete: 'off',
      placeholder: '715 555 1234',
      'aria-label': 'Phone number the customer says',
    });
  // The counter screen (#/cardcheck), open to Front desk too.
  function cardCheck(v) {
    v.append(
      head(
        'Front desk',
        'Check a rewards phone number',
        'Once per customer. After this, their phone number brings up their card at checkout.',
      ),
    );
    if (!A.modOn('rewards')) {
      v.append(h('div', { class: 'card' }, h('p', null, 'Store rewards are not switched on for this store.')));
      return;
    }
    const said = h('div', { role: 'status', 'aria-live': 'polite' });
    const no = h('input', {
      type: 'text',
      inputmode: 'numeric',
      autocomplete: 'off',
      placeholder: '8 numbers under the bars',
      'aria-label': 'Card number',
    });
    const phone = phoneBox();
    const took = code => {
      no.value = digitsOf(code);
      phone.focus();
    };
    const cam = h('div', { class: 'camwrap' });
    const b = h('button', { class: 'btn', type: 'submit' }, 'This is their number');
    const f = h(
      'form',
      { class: 'card grid' },
      h('label', { class: 'f' }, '1. Scan their member card, or type the number under the bars', no),
      A.scanner ? h('div', { class: 'row' }, A.scanner.camButton(took, cam, { once: true })) : null,
      cam,
      h('label', { class: 'f' }, '2. Ask "What is your phone number?" and type what they say', phone),
      h('div', { class: 'row' }, b),
      said,
    );
    f.addEventListener('submit', async e => {
      e.preventDefault();
      // a scanner ends with Enter: go on to the phone, don't send a half form
      if (digitsOf(no.value) && !phone.value.trim()) return phone.focus();
      said.textContent = '';
      b.disabled = true;
      try {
        const name = await confirmPhone(no.value, phone.value);
        said.append(
          h('p', { class: 'msg' }, h('b', null, '✓ Done: ' + name + '. '), 'Their phone number works at checkout now.'),
        );
        no.value = phone.value = '';
        no.focus();
      } catch (err) {
        said.append(h('p', { class: 'msg err', role: 'alert' }, err.message));
      }
      b.disabled = false;
    });
    if (A.scanner) A.scanner.listen(v, took);
    v.append(
      f,
      h(
        'p',
        { class: 'small muted' },
        'Never read their number out to them. If it does not match, they can change it in their rewards app under Me. Until it is checked, their email works at checkout.',
      ),
    );
  }
  // The same check inside a member's row, for a shift lead and up. Only a database that knows (phone_ok) shows it.
  function phoneCheck(m) {
    if (m.phone_ok !== false) return null;
    const phone = phoneBox();
    const b = h('button', { class: 'btn ghost sm', type: 'button' }, 'This is their number');
    b.onclick = () =>
      busy(b, 'Checking…', async () => {
        await confirmPhone(m.member_no, phone.value);
        toast('Checked. Their phone number works at checkout now.');
        A.route();
      });
    return h(
      'div',
      { class: 'phonecheck' },
      h(
        'p',
        { class: 'small' },
        h('b', null, m.phone ? 'Phone not checked yet. ' : 'No phone checked yet. '),
        'With the customer at the counter, ask for their number and type what they say.',
      ),
      h('div', { class: 'row' }, phone, b),
    );
  }
  function memberRow(m) {
    const row = h(
      'details',
      { class: 'item' },
      h(
        'summary',
        null,
        h('b', null, m.name || m.email),
        ' ',
        h('span', { class: 'chip' }, m.tier),
        ' ',
        h(
          'span',
          { class: 'small muted' },
          m.balance +
            ' pts' +
            (m.phone ? ' · ' + m.phone : '') +
            ' · #' +
            m.member_no +
            (m.linked ? '' : ' · no Shopify sale yet'),
        ),
        ' ',
        m.phone && m.phone_ok === false ? h('span', { class: 'chip amber' }, 'phone not checked yet') : null,
      ),
    );
    row.addEventListener('toggle', async () => {
      if (!row.open || row.dataset.loaded) return;
      row.dataset.loaded = '1';
      const box = h('div', { class: 'grid', style: 'gap:.5rem;margin-top:.5rem' });
      row.append(box);
      box.append(
        h(
          'p',
          { class: 'small muted' },
          m.email +
            ' · ' +
            m.year_points +
            ' points this year' +
            (m.last_order ? ' · last purchase ' + A.fmtDate(m.last_order) : ''),
        ),
        phoneCheck(m) || '',
      );
      if (!A.demo && A.sb) {
        const { data } = await A.sb
          .from('rewards_ledger')
          .select('kind,points,order_name,amount,note,by_email,at')
          .eq('user_id', m.user_id)
          .order('at', { ascending: false })
          .limit(15);
        (data || []).forEach(x =>
          box.append(
            h(
              'div',
              { class: 'small' },
              A.fmtDate(x.at) +
                ' · ' +
                x.kind +
                ' · ' +
                (x.points > 0 ? '+' : '') +
                x.points +
                (x.order_name ? ' · ' + x.order_name : '') +
                (x.note ? ' · ' + x.note : '') +
                (x.by_email ? ' (' + x.by_email + ')' : ''),
            ),
          ),
        );
      }
      const pts = h('input', {
        type: 'number',
        step: '1',
        placeholder: '+25 or -25',
        style: 'max-width:9rem',
        'aria-label': 'Points to add or take away',
      });
      const why = h('input', { placeholder: 'Reason (required), e.g. sale #2214 not linked', 'aria-label': 'Reason' });
      const b = h('button', { class: 'btn sm', type: 'button' }, 'Fix points');
      b.onclick = () =>
        busy(b, 'Saving…', async () => {
          const n = parseInt(pts.value, 10);
          if (!n) throw new Error('Enter points');
          if (!why.value.trim()) throw new Error('Add a reason');
          if (A.demo || !A.sb) {
            m.balance += n;
          } else await rpc('rewards_adjust', { p_user: m.user_id, p_points: n, p_note: why.value });
          toast('Points saved');
          A.route();
        });
      box.append(
        h('div', { class: 'row' }, pts, why, b),
        h(
          'p',
          { class: 'small muted' },
          'Missed a sale? Add the customer to that order in Shopify (Orders > the order > Customer) and the next sync adds the points by itself.',
        ),
      );
    });
    return row;
  }

  function holdsCard(holds, byId) {
    const c = h('div', { class: 'card' }, h('h2', null, '"Hold a book" requests'));
    if (!holds.length) {
      c.append(h('p', { class: 'small muted' }, 'Nothing waiting.'));
      return c;
    }
    const NEXT = { new: ['ordered', 'ready', 'cannot get'], ordered: ['ready', 'cannot get'], ready: ['picked up'] };
    const L = { ordered: 'Ordered', ready: 'Ready for pickup', 'cannot get': "Can't get it", 'picked up': 'Picked up' };
    holds.forEach(x => {
      const m = byId[x.user_id] || {};
      const note = h('input', {
        placeholder: 'Note for the customer (optional), e.g. arrives Thursday',
        value: x.staff_note || '',
        'aria-label': 'Note for the customer',
      });
      c.append(
        h(
          'div',
          { class: 'item' },
          h('b', null, x.title),
          ' ',
          h('span', { class: 'chip' }, x.status),
          h(
            'div',
            { class: 'small muted' },
            (m.name || m.email || 'Member') +
              (m.phone ? ' · ' + m.phone : '') +
              ' · ' +
              A.fmtDate(x.at) +
              (x.note ? ' · "' + x.note + '"' : ''),
          ),
          note,
          h(
            'div',
            { class: 'row' },
            (NEXT[x.status] || []).map(s => {
              const b = h('button', { class: 'btn quiet sm', type: 'button' }, L[s]);
              b.onclick = () =>
                busy(b, '…', async () => {
                  if (A.demo || !A.sb) x.status = s;
                  else await rpc('rewards_set_hold', { p_id: x.id, p_status: s, p_staff_note: note.value });
                  toast('Updated. The customer sees it in their app.');
                  A.route();
                });
              return b;
            }),
          ),
        ),
      );
    });
    c.append(
      h('p', { class: 'small muted' }, 'For a special order with a deposit, add it under Vendors and customers too.'),
    );
    return c;
  }

  function shareCard(p) {
    const url = link();
    return h(
      'div',
      { class: 'card soft' },
      h('h2', null, 'Get customers signed up'),
      h(
        'p',
        null,
        'Customers open this link, join with their email, and add it to their home screen. It works on any phone.',
      ),
      h(
        'div',
        { class: 'row' },
        h('code', { style: 'word-break:break-all' }, url),
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => (A.copy ? A.copy(url) : navigator.clipboard.writeText(url).then(() => toast('Copied'))),
          },
          'Copy link',
        ),
        h(
          'a',
          { class: 'btn quiet sm', href: 'rewards.html?demo', target: '_blank', rel: 'noopener' },
          'See it as a customer',
        ),
      ),
      h(
        'p',
        { class: 'small muted' },
        'Ideas: put the link in your Shopify receipt footer and on Instagram, and print it on a counter card. At checkout, ask "Are you in ' +
          p.name +
          '?" and add them to the sale by phone or email.',
      ),
    );
  }

  function settingsCard(p) {
    const c = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Program settings'),
      h('p', { class: 'small muted' }, 'Store manager and owner. Changes show in the customer app right away.'),
    );
    const f = (label, el) => h('label', { class: 'f' }, label, el);
    const name = h('input', { value: p.name }),
      store = h('input', { value: p.store_name || '' }),
      on = h('input', { type: 'checkbox', checked: p.on_air });
    const ppd = h('input', { type: 'number', step: '0.25', min: '0', value: p.points_per_dollar }),
      wel = h('input', { type: 'number', min: '0', value: p.welcome_points });
    const bd = h('input', { type: 'number', min: '0', value: p.birthday_points }),
      days = h('input', { type: 'number', min: '1', max: '365', value: p.code_days });
    const how = h('input', { value: p.how_to || '' });
    c.append(
      h(
        'div',
        { class: 'grid g3' },
        f('Program name', name),
        f('Store name', store),
        f('Points per $1', ppd),
        f('Welcome points', wel),
        f('Birthday points', bd),
        f('Reward codes last (days)', days),
      ),
      f('Shown under "How points work"', how),
      h('label', { class: 'checkrow' }, on, 'Rewards are on (turn off to pause earning and using)'),
    );
    // the cost of a reward, so the owner sees what it gives away
    const cost = r =>
      r.kind === 'percent'
        ? r.value + '% of one order'
        : '$' +
          Number(r.value).toFixed(2) +
          ' per ' +
          r.points +
          ' pts = ' +
          ((Number(r.value) / (r.points / (Number(ppd.value) || 1))) * 100).toFixed(1) +
          '% back';
    const table = (title, rows, cols, blank, note) => {
      const box = h('div', { class: 'grid', style: 'gap:.4rem' }, h('h3', null, title));
      if (note) box.append(h('p', { class: 'small muted' }, note));
      const draw = () => {
        box.querySelectorAll('.erow,.addb').forEach(x => x.remove());
        rows.forEach((r, i) =>
          box.append(
            h(
              'div',
              { class: 'row erow' },
              cols.map(([k, lab, type, w]) => {
                if (type === 'kind')
                  return h(
                    'select',
                    {
                      'aria-label': lab,
                      style: 'max-width:8rem',
                      onchange: e => {
                        r[k] = e.target.value;
                      },
                    },
                    h('option', { value: 'amount', selected: r[k] === 'amount' }, '$ off'),
                    h('option', { value: 'percent', selected: r[k] === 'percent' }, '% off'),
                  );
                return h('input', {
                  type: type || 'text',
                  value: r[k] == null ? '' : r[k],
                  placeholder: lab,
                  'aria-label': lab,
                  style: 'max-width:' + (w || '12rem'),
                  oninput: e => {
                    r[k] = type === 'number' ? Number(e.target.value) : e.target.value;
                  },
                });
              }),
              title === 'Reward ladder' ? h('span', { class: 'small muted' }, cost(r)) : null,
              h(
                'button',
                {
                  class: 'btn quiet sm',
                  type: 'button',
                  onclick: () => {
                    rows.splice(i, 1);
                    draw();
                  },
                },
                'Remove',
              ),
            ),
          ),
        );
        box.append(
          h(
            'button',
            {
              class: 'btn ghost sm addb',
              type: 'button',
              onclick: () => {
                rows.push(blank());
                draw();
              },
            },
            '+ Add',
          ),
        );
      };
      draw();
      return box;
    };
    const tiers = p.tiers.map(x => ({ ...x })),
      rewards = p.rewards.map(x => ({ ...x })),
      deals = p.deals.map(x => ({ ...x }));
    c.append(
      table(
        'Levels',
        tiers,
        [
          ['name', 'Name'],
          ['min', 'Points this year', 'number', '8rem'],
          ['mult', 'Points multiplier', 'number', '8rem'],
        ],
        () => ({ name: '', min: 0, mult: 1 }),
        'Levels go by points earned in the calendar year. A 1.25 multiplier means 25% more points.',
      ),
      table(
        'Reward ladder',
        rewards,
        [
          ['title', 'Shown as, e.g. $5 off'],
          ['points', 'Points', 'number', '7rem'],
          ['kind', 'Kind', 'kind'],
          ['value', 'Value', 'number', '7rem'],
        ],
        () => ({ id: 'r' + Date.now().toString(36), title: '', points: 100, kind: 'amount', value: 5 }),
        'At 1 point per $1, "$5 for 100 points" gives back 5% of what a customer spends.',
      ),
      table(
        'Deals',
        deals,
        [
          ['title', 'Title'],
          ['body', 'Details', 'text', '20rem'],
          ['until', 'Until (YYYY-MM-DD, optional)', 'text', '11rem'],
        ],
        () => ({ id: 'd' + Date.now().toString(36), title: '', body: '', until: '' }),
      ),
    );
    const save = h('button', { class: 'btn', type: 'button' }, 'Save settings');
    save.onclick = () =>
      busy(save, 'Saving…', async () => {
        const body = {
          name: name.value,
          store_name: store.value,
          on_air: on.checked,
          points_per_dollar: Number(ppd.value),
          welcome_points: Number(wel.value),
          birthday_points: Number(bd.value),
          code_days: Number(days.value),
          how_to: how.value,
          tiers: tiers.filter(t => t.name),
          rewards: rewards.filter(r => r.title && r.points > 0 && r.value > 0),
          deals: deals.filter(d => d.title).map(d => ({ ...d, until: d.until || null })),
        };
        if (A.demo || !A.sb) Object.assign(SAMPLE.program, body);
        else await rpc('rewards_save_program', { p: body });
        toast('Saved. Customers see it now.');
      });
    c.append(h('div', null, save));
    return c;
  }

  A.register({
    id: 'rewards',
    name: 'Store rewards',
    what: 'A customer rewards app like the big chains have: points on every Shopify sale, levels, one-time reward codes for POS, deals, and "hold a book" requests.',
    tiers: ['lead', 'manager', 'owner'],
    views: { rewards: { t: 'Store rewards', ic: '🎁', render: v => render(v), area: 'grow', group: 'Customers' } },
  });
  // The counter check is its own small screen, open to every level whenever rewards are on (the rest stays lead and up).
  A.VIEWS.cardcheck = { t: 'Check a rewards phone number', ic: '📇', hidden: true, area: 'grow', group: 'Customers' };
  A.R.cardcheck = v => cardCheck(v);
  A.tileGate.cardcheck = () => A.modOn('rewards');
})();
