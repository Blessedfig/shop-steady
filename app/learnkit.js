// Learn kit: optional extras inside a tutorial (lessons in basics.js, how-to guides in guides.js). Data: learn-data.js.
// Every part is optional and does nothing until the person taps it:
//   Simple steps   plain, literal wording, one step on the screen at a time (a switch at the top; remembered per tutorial)
//   Do it here     under a step: Fill it in here (saves to the real screen), Connect, Show me (dims the real screen
//                  and points at each box in turn), or opens the vendor's page for the browser helper
//   Summary        the executive summary, at the end
//   Ask about this the store's chat assistant (Edge Function "ask") with this tutorial as its reference: summarize, clarify
//   Notes          "Note on this step" for playtesting and feedback. Saved with the tutorial and step, shared with the
//                  owner (area 'training'), and exported as design notes from #/learnnotes.
// Playtest mode (Settings on #/learnnotes) puts a note button on every step; otherwise there is one at the end.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, toast } = A;
  const S = () => A.state();
  const D = window.SSLearnData || {};
  const isOwner = () => S().tier === 'owner' && (A.demo || A.myRole === 'owner');
  const local = () => A.demo || !A.sb;
  const today = () => A.isoDay(new Date());
  const O = () => {
    const s = S();
    const o = (s.learnOpts = s.learnOpts || {});
    o.simple = o.simple || {};
    o.pos = o.pos || {};
    return o;
  };
  const notes = () => {
    const s = S();
    const t = (s.training = s.training || {});
    return (t.learnNotes = t.learnNotes || []);
  };
  const btn = (t, f, cls) => h('button', { class: 'btn sm ' + (cls || 'quiet'), type: 'button', onclick: f }, t);
  const field = (label, input, help) =>
    h('label', { class: 'f' }, label, input, help ? h('span', { class: 'small muted' }, help) : null);
  const ownerOnly = what =>
    h('p', { class: 'small muted' }, 'Only the owner can save ' + what + '. You can still read every step.');

  // ---------- Show me: dim the real screen and point at one box at a time ----------
  let layer = null,
    onMove = null;
  function stopShow() {
    if (layer) layer.remove();
    layer = null;
    if (onMove) {
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      onMove = null;
    }
  }
  const visible = el => el && el.offsetParent !== null;
  async function showMe(pts, i) {
    i = i || 0;
    const p = pts[i];
    stopShow();
    if (!p) return;
    if (p.href && location.hash !== p.href) location.hash = p.href;
    let el = null;
    for (let t = 0; t < 50 && !visible(el); t++) {
      await new Promise(r => setTimeout(r, 100));
      el = document.querySelector(p.sel);
      if (el && !visible(el) && p.open) {
        const o = document.querySelector(p.open);
        if (o) o.click();
      }
    }
    if (!visible(el)) return toast("That box isn't on this screen for your role. The steps still say what to do.");
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const ring = h('div', { class: 'lk-ring' });
    const last = i === pts.length - 1;
    const tip = h(
      'div',
      { class: 'lk-tip', role: 'dialog', 'aria-label': 'Show me' },
      h('p', null, p.say),
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'small muted' }, i + 1 + ' of ' + pts.length),
        i ? btn('Back', () => showMe(pts, i - 1)) : null,
        last ? btn('Got it', stopShow, '') : btn('Next', () => showMe(pts, i + 1), ''),
        last ? null : h('button', { class: 'linkbtn small', type: 'button', onclick: stopShow }, 'Stop'),
      ),
    );
    layer = h('div', { class: 'lk-layer' }, ring, tip);
    document.body.append(layer);
    const place = () => {
      if (!layer) return;
      const r = el.getBoundingClientRect(),
        pad = 6;
      Object.assign(ring.style, {
        top: r.top - pad + 'px',
        left: r.left - pad + 'px',
        width: r.width + pad * 2 + 'px',
        height: r.height + pad * 2 + 'px',
      });
      const w = Math.min(340, innerWidth - 32),
        th = tip.offsetHeight || 120,
        below = r.bottom + 14 + th < innerHeight;
      Object.assign(tip.style, {
        width: w + 'px',
        left: Math.max(16, Math.min(innerWidth - w - 16, r.left)) + 'px',
        top: (below ? r.bottom + 14 : Math.max(16, r.top - th - 14)) + 'px',
      });
    };
    place();
    requestAnimationFrame(place);
    onMove = place;
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    const k = e => {
      if (e.key === 'Escape') {
        stopShow();
        removeEventListener('keydown', k);
      }
    };
    addEventListener('keydown', k);
  }
  window.addEventListener('hashchange', () => {
    if (layer && !layer.dataset.keep)
      setTimeout(() => {
        if (layer && !document.body.contains(layer)) stopShow();
      }, 0);
  });
  A.showMe = showMe;

  // ---------- Fill it in here: small forms that save to the real screen ----------
  const FILLS = {
    // Insurance policy -> Business records (kind insurance, with the renewal reminder) + optional Insurance expense + calendar
    insurance(done) {
      if (!isOwner()) return ownerOnly('insurance details');
      const box = h('div', { class: 'grid' }),
        have = h('div', { class: 'small' });
      box.append(have);
      const load = async () => {
        try {
          const list = local()
            ? S().ownrec || []
            : A.outbox.over(
                'owner_records',
                (
                  await A.outbox.seen('insurance', async () => {
                    const r = await A.sb
                      .from('owner_records')
                      .select('title,party,amount,renews_on,kind')
                      .eq('kind', 'insurance');
                    if (r.error) throw r.error;
                    return r.data || [];
                  })
                ).data,
              );
          const ins = list.filter(x => x.kind === undefined || x.kind === 'insurance');
          have.replaceChildren(
            ...(ins.length
              ? [
                  h('b', null, 'Already saved: '),
                  ins
                    .map(x =>
                      [x.title, x.party, x.renews_on ? 'renews ' + A.fmtDate(x.renews_on) : '']
                        .filter(Boolean)
                        .join(', '),
                    )
                    .join('; '),
                ]
              : []),
          );
        } catch (e) {}
      };
      load();
      const f = h(
        'form',
        { class: 'grid g2' },
        field(
          'Company or agent',
          h('input', {
            name: 'party',
            required: true,
            maxlength: '100',
            placeholder: 'For example: West Bend, through Smith Agency',
          }),
        ),
        field(
          'Kind of policy',
          h(
            'select',
            { name: 'title' },
            [
              "Business owner's policy (BOP)",
              'Property',
              'General liability',
              "Workers' comp",
              'Umbrella',
              'Flood',
              'Other',
            ].map(t => h('option', null, t)),
          ),
        ),
        field(
          'Yearly price ($)',
          h('input', { name: 'amount', type: 'number', step: '0.01', min: '0', inputmode: 'decimal' }),
        ),
        field(
          'Renews on',
          h('input', { name: 'renews_on', type: 'date' }),
          'You get a reminder on Today 60 days before.',
        ),
        field(
          'Where the paper is',
          h('input', { name: 'file_path', maxlength: '300', placeholder: 'Office drawer, or the PDF in email' }),
        ),
        h(
          'div',
          { class: 'grid' },
          h(
            'label',
            { class: 'checkrow small' },
            h('input', { type: 'checkbox', name: 'exp', checked: true }),
            'Also save the yearly price as an Insurance expense today',
          ),
          h(
            'label',
            { class: 'checkrow small' },
            h('input', { type: 'checkbox', name: 'cal', checked: true }),
            'Put the renewal date on the store calendar',
          ),
        ),
        h('button', { class: 'btn', type: 'submit' }, 'Save'),
      );
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const d = new FormData(f);
        const row = {
          site: S().site,
          kind: 'insurance',
          title: String(d.get('title')),
          party: String(d.get('party')).trim(),
          amount: d.get('amount') ? +d.get('amount') : null,
          renews_on: d.get('renews_on') || null,
          ends_on: null,
          file_path: String(d.get('file_path') || '').trim() || null,
          facts: {},
          sorted_by: 'owner',
        };
        if (local()) {
          S().ownrec = S().ownrec || [];
          S().ownrec.push(Object.assign({ id: A.uid(), created_at: new Date().toISOString() }, row));
        } else {
          try {
            await A.outbox.write({ table: 'owner_records', row, label: 'Insurance policy' });
          } catch (err) {
            return toast(
              /owner_records|schema cache|relation/.test(err.message)
                ? "Business records aren't set up yet: run supabase/records.sql once."
                : err.message,
            );
          }
        }
        if (d.get('exp') && row.amount)
          (S().exp = S().exp || []).push({
            id: A.uid(),
            site: S().site,
            date: today(),
            cat: 'Insurance',
            amt: row.amount,
            note: row.title + ' · ' + row.party,
          });
        if (d.get('cal') && row.renews_on)
          (S().cal = S().cal || []).push({
            id: A.uid(),
            site: S().site,
            date: row.renews_on,
            time: '',
            dur: 30,
            t: 'Insurance renews: ' + row.title,
            kind: 'event',
            note: 'Call ' + row.party + ' a month before. Ask what changed.',
            by: A.me ? A.me() : '',
          });
        A.save();
        toast('Saved to Business records');
        f.reset();
        load();
        done();
      });
      box.append(
        f,
        h(
          'p',
          { class: 'small muted' },
          'Saved in ',
          h('a', { href: '#/records' }, 'Business records'),
          '. Never type card or bank numbers here.',
        ),
      );
      return box;
    },
    // A loan, advance or card -> Loans (books.js)
    loan(done) {
      if (!isOwner()) return ownerOnly('loans');
      const B = A.books;
      if (!B) return h('p', { class: 'small muted' }, "Loans aren't in this version of the app.");
      const KINDS = {
        loan: 'Bank or SBA loan',
        capital: 'Advance with one fixed fee (Shopify Capital)',
        line: 'Line of credit',
        card: 'Business credit card',
        owner: 'My own money put in',
      };
      const box = h('div', { class: 'grid' }),
        have = h('div', { class: 'small' });
      box.append(have);
      const load = async () => {
        try {
          const { loans } = await B.DB.loans();
          have.replaceChildren(
            ...(loans.length
              ? [h('b', null, 'Already saved: '), loans.map(l => l.lender + ' ' + A.money(+l.amount)).join(', ')]
              : []),
          );
        } catch (e) {
          have.textContent = '';
        }
      };
      load();
      const kind = h(
        'select',
        { name: 'kind' },
        Object.entries(KINDS).map(([k, t]) => h('option', { value: k }, t)),
      );
      const rate = field(
        'Yearly rate (%)',
        h('input', { name: 'rate', type: 'number', step: '0.001', min: '0', max: '100', inputmode: 'decimal' }),
        'On the loan paper or statement, as APR or interest rate.',
      );
      const fee = field(
        'The fixed fee ($)',
        h('input', { name: 'fee', type: 'number', step: '0.01', min: '0', inputmode: 'decimal' }),
        'Shopify admin > Finance > Capital shows it.',
      );
      const sw = () => {
        const cap = kind.value === 'capital',
          own = kind.value === 'owner';
        rate.style.display = cap || own ? 'none' : '';
        fee.style.display = cap ? '' : 'none';
      };
      kind.addEventListener('change', sw);
      const f = h(
        'form',
        { class: 'grid g2' },
        field('Kind', kind),
        field(
          'Who lent it',
          h('input', {
            name: 'lender',
            required: true,
            maxlength: '120',
            placeholder: 'Bank name, Shopify Capital, yourself',
          }),
        ),
        field('Date you got the money', h('input', { name: 'started', type: 'date', required: true })),
        field(
          'Amount you got ($)',
          h('input', { name: 'amount', type: 'number', step: '0.01', min: '0', required: true, inputmode: 'decimal' }),
        ),
        rate,
        fee,
        h('button', { class: 'btn', type: 'submit' }, 'Save'),
      );
      sw();
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const d = new FormData(f);
        try {
          await B.DB.saveLoan({
            kind: String(d.get('kind')),
            lender: String(d.get('lender')).trim(),
            started: String(d.get('started')),
            amount: +d.get('amount'),
            fee: +d.get('fee') || 0,
            rate: +d.get('rate') || 0,
            holdback: null,
            use_for: null,
          });
          toast('Saved. Add the next one, or open Loans to see the real cost.');
          f.reset();
          sw();
          load();
          done();
        } catch (err) {
          toast(err.message);
        }
      });
      box.append(
        f,
        h(
          'p',
          { class: 'small muted' },
          'Saved in ',
          h('a', { href: '#/loans' }, 'Loans'),
          ", where each one's real yearly cost and write-off are worked out.",
        ),
      );
      return box;
    },
    // Seller's permit number -> Business details (the browser helper fills it into vendor forms)
    permit(done) {
      if (!isOwner()) return ownerOnly('business details');
      const inp = h('input', { name: 'seller_permit', maxlength: '40', autocomplete: 'off' }),
        st = h('input', { name: 'resale_state', maxlength: '40', value: 'WI' });
      let prof = null; // null: not read yet. Saving over details nobody could read would blank the rest of them.
      const get = () =>
        A.sb.rpc('business_profile_get', { p_site: 'app', p_purpose: 'view' }).then(r => {
          if (r.error) return;
          prof = r.data || {};
          if (prof.seller_permit && !inp.value) inp.value = prof.seller_permit;
          if (prof.resale_state) st.value = prof.resale_state;
        });
      if (!local()) get();
      const f = h(
        'form',
        { class: 'grid g2' },
        field(
          "Seller's permit number",
          inp,
          'On your ' + (A.taxState && !A.taxState().wi ? '' : 'Wisconsin ') + "seller's permit. Not your EIN.",
        ),
        field('State', st),
        h('button', { class: 'btn', type: 'submit' }, 'Save'),
      );
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const v = inp.value.trim();
        if (!v) return toast('Type the permit number first.');
        if (local()) {
          toast('Demo: saved');
          return done();
        }
        const typed = [inp.value, st.value];
        if (!prof) await get();
        [inp.value, st.value] = typed;
        if (!prof)
          return toast(
            "Not saved: no connection right now. The number is still typed here: save again once you're back online.",
          );
        const out = Object.assign({}, prof, { seller_permit: v, resale_state: st.value.trim() });
        ['id', 'updated_at', 'site'].forEach(k => delete out[k]);
        const r = await A.sb.rpc('business_profile_save', { p: out });
        if (r.error) return toast(r.error.message);
        prof = out;
        toast('Saved to Business details');
        done();
      });
      return h(
        'div',
        { class: 'grid' },
        f,
        h(
          'p',
          { class: 'small muted' },
          'Saved in ',
          h('a', { href: '#/bizinfo' }, 'Business details'),
          '. On a vendor\'s form, the browser helper\'s "Fill this form" types it in for you.',
        ),
      );
    },
    // A vendor's status and terms -> Vendors (people.js)
    vendor(done, a) {
      const P = A.peopleData && A.peopleData();
      if (!P) return h('p', { class: 'small muted' }, "Vendors aren't in this version of the app.");
      const list = (P.vendors[S().site] = P.vendors[S().site] || []);
      let v = list.find(x => x.name.toLowerCase() === a.name.toLowerCase());
      const want = a.status || (v && v.status !== 'Applying' ? v.status : 'Active'); // this step is "mark it as a vendor you use"
      const status = h(
        'select',
        { name: 'status' },
        ['Applying', 'Active', 'Not using'].map(t => h('option', { selected: want === t }, t)),
      );
      const f = h(
        'form',
        { class: 'grid g2' },
        field('Status', status),
        field('Terms', h('input', { name: 'terms', maxlength: '200', value: v && v.terms ? v.terms : a.terms || '' })),
        field(
          'Their email for orders or questions',
          h('input', { name: 'email', type: 'email', maxlength: '120', value: v ? v.email || '' : '' }),
        ),
        field(
          'Minimum order',
          h('input', { name: 'min', maxlength: '60', value: v ? v.min || '' : '', placeholder: 'Set by each brand' }),
        ),
        h('button', { class: 'btn', type: 'submit' }, 'Save'),
      );
      f.addEventListener('submit', e => {
        e.preventDefault();
        const d = new FormData(f);
        if (!v) {
          v = { id: A.uid(), name: a.name, covers: '', how: '', contact: '', phone: '', notes: '' };
          list.push(v);
        }
        Object.assign(v, {
          status: String(d.get('status')),
          terms: String(d.get('terms')).trim(),
          email: String(d.get('email')).trim(),
          min: String(d.get('min')).trim(),
        });
        A.save();
        toast(a.name + ' saved in Vendors');
        done();
      });
      return h(
        'div',
        { class: 'grid' },
        f,
        h(
          'p',
          { class: 'small muted' },
          'Saved in ',
          h('a', { href: '#/vendors' }, 'Vendors'),
          '. Keep passwords in your password manager, not here.',
        ),
      );
    },
  };
  const FILL_LABEL = {
    insurance: 'Fill in your policy here',
    loan: 'Fill in a loan here',
    permit: 'Fill in your permit number here',
    vendor: 'Fill it in here',
  };

  // ---------- the "Do it here" row under one step ----------
  // onDone ticks the step (the caller passes it) when something is saved or connected.
  A.stepActions = (key, stepKey, onDone) => {
    const acts = ((D[key] || {}).acts || {})[stepKey];
    if (!acts || !acts.length || O().hideDo) return null;
    const panel = h('div', { class: 'lk-panel' }),
      row = h('div', { class: 'row lk-acts' });
    const open = (node, b) => {
      const same = panel.dataset.on === b.textContent;
      panel.replaceChildren();
      panel.dataset.on = '';
      row.querySelectorAll('button').forEach(x => x.classList.remove('on'));
      if (same) return;
      panel.dataset.on = b.textContent;
      b.classList.add('on');
      panel.append(node);
    };
    acts.forEach(a => {
      if (a.fill && FILLS[a.fill]) {
        const b = btn('✍️ ' + (FILL_LABEL[a.fill] || 'Fill it in here'), () =>
          open(
            FILLS[a.fill](() => onDone && onDone(), a),
            b,
          ),
        );
        row.append(b);
      } else if (a.connect === 'shopify')
        row.append(h('a', { class: 'btn sm quiet', href: '#/shopify' }, '🔌 Connect Shopify'));
      else if (a.show) row.append(btn('👀 Show me in the app', () => showMe(a.show)));
      else if (a.site)
        row.append(
          h(
            'a',
            { class: 'btn sm quiet', href: a.site, target: '_blank', rel: 'noopener' },
            '↗ ' + (a.t || 'Open their site'),
          ),
          a.helper
            ? h(
                'span',
                { class: 'small muted lk-helper' },
                'With the browser helper on, tap "Fill this form" there and it types your business details in. ',
                h('a', { href: '#/guide/helper' }, 'Get the helper'),
              )
            : '',
        );
    });
    return h('div', { class: 'lk-do' }, row, panel);
  };

  // ---------- Simple steps: one plain step at a time ----------
  A.learnHas = key => !!D[key];
  A.learnSimpleOn = key => !!(D[key] && D[key].simple && O().simple[key]);
  A.learnSwitch = (key, redraw) => {
    const x = D[key];
    if (!x || !x.simple) return null;
    const on = !!O().simple[key];
    const set = v => {
      O().simple[key] = v;
      A.save(true);
      redraw();
    };
    return h(
      'div',
      { class: 'seg lk-seg', role: 'group', 'aria-label': 'How to show this' },
      h(
        'button',
        { type: 'button', class: on ? '' : 'on', 'aria-pressed': String(!on), onclick: () => set(false) },
        '📖 Full guide',
      ),
      h(
        'button',
        { type: 'button', class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => set(true) },
        '📋 Simple steps',
      ),
    );
  };
  A.learnSimple = (key, title, tick) => {
    const x = D[key],
      steps = x.simple,
      pos = O().pos;
    const out = h('div', { class: 'card lk-simple' });
    const draw = () => {
      let i = Math.max(0, Math.min(steps.length, pos[key] || 0));
      out.replaceChildren();
      const go = n => {
        pos[key] = n;
        A.save(true);
        draw();
        out.scrollIntoView({ block: 'nearest' });
      };
      if (i >= steps.length) {
        out.append(
          h('h2', null, 'All steps done.'),
          h('p', null, 'You finished "' + title + '".'),
          h(
            'div',
            { class: 'row' },
            btn('Start again', () => go(0)),
            btn('Back to the last step', () => go(steps.length - 1)),
          ),
        );
        return;
      }
      const st = steps[i];
      out.append(
        ...[
          h('p', { class: 'small muted', 'aria-live': 'polite' }, 'Step ' + (i + 1) + ' of ' + steps.length),
          h('div', { class: 'lk-bar' }, h('span', { style: 'width:' + Math.round((i / steps.length) * 100) + '%' })),
          h('p', { class: 'lk-big' }, st.t),
          st.act ? A.stepActions(key, st.act, () => tick && tick(st.act)) : null,
          h(
            'div',
            { class: 'row lk-nav' },
            i ? btn('Back', () => go(i - 1)) : null,
            btn(i === steps.length - 1 ? 'Done' : 'Done. Next step', () => go(i + 1), ''),
            notesOn() ? noteBtn(key, title, 'simple ' + (i + 1), st.t) : null,
          ),
        ].filter(Boolean),
      );
    };
    draw();
    return h('div', { class: 'grid' }, x.exec ? summary(x.exec, true) : null, out);
  };

  // ---------- the end of a tutorial: summary, ask, note ----------
  function summary(lines, top) {
    return h(
      top ? 'details' : 'div',
      { class: 'card lk-exec' },
      h(top ? 'summary' : 'h2', null, top ? h('b', null, '📌 Executive summary') : '📌 Executive summary'),
      h(
        'ul',
        null,
        lines.map(t => h('li', null, t)),
      ),
    );
  }
  A.learnEnd = (key, title, text) => {
    const x = D[key] || {};
    return h(
      'div',
      { class: 'grid lk-end' },
      x.exec ? summary(x.exec) : null,
      A.researchBox ? A.researchBox(key, ['owner', 'manager'].includes(A.state().tier)) : null,
      askCard(key, title, text),
      h('div', { class: 'row' }, noteBtn(key, title, null, null, true)),
    );
  };

  // the store's chat assistant, with this tutorial as its reference
  const chats = {};
  function askCard(key, title, text) {
    const chat = (chats[key] = chats[key] || []),
      log = h('div', { class: 'list lk-chat' }),
      input = h('input', {
        type: 'text',
        maxlength: '500',
        placeholder: 'Ask anything about "' + title + '"',
        'aria-label': 'Your question',
      });
    const send = h('button', { class: 'btn sm', type: 'submit' }, 'Ask');
    const draw = () =>
      log.replaceChildren(
        ...chat.map(m =>
          h(
            'div',
            { class: 'item askmsg ' + (m.role === 'user' ? 'me' : 'bot') },
            h('p', { style: 'white-space:pre-wrap' }, m.content),
          ),
        ),
      );
    const ask = async q => {
      q = q.trim();
      if (!q) return;
      chat.push({ role: 'user', content: q });
      input.value = '';
      draw();
      const wait = h('div', { class: 'item askmsg bot' }, h('p', { class: 'muted' }, 'Thinking…'));
      log.append(wait);
      send.disabled = true;
      try {
        if (local()) {
          chat.push({
            role: 'assistant',
            content: "Ask answers once you sign in to your store. In the demo it can't reach the assistant.",
          });
          return;
        }
        // No AI (fact ai.help, Dec 18 2026), no connection or no answer: the lines of this tutorial that share the most
        // words with the question.
        const fromHere = why => {
          const ws = x =>
              String(x)
                .toLowerCase()
                .match(/[a-z0-9]{4,}/g) || [],
            qw = new Set(ws(q)),
            best = String(text())
              .split(/\n+/)
              .map(l => [l.trim(), ws(l).filter(w => qw.has(w)).length])
              .filter(x => x[0] && x[1])
              .sort((a, b) => b[1] - a[1])
              .slice(0, 2)
              .map(x => x[0]);
          chat.push({
            role: 'assistant',
            content: best.length
              ? why + '. The closest lines in this tutorial:\n' + best.join('\n')
              : why +
                ", and no line in this tutorial matches. Try the Ask screen, which searches every guide and the store's own know-how.",
          });
        };
        if (A.ai && !A.ai.ready()) return fromHere(A.ai.why());
        const CANT = "The assistant can't be reached right now";
        const now = new Date();
        const asked = A.sb.functions.invoke('ask', {
          body: {
            messages: chat,
            site: S().site,
            today: now.toDateString(),
            tutorial: ('Tutorial: ' + title + '\n' + text()).slice(0, 12000),
          },
        });
        const late = new Promise(res => setTimeout(() => res({ late: true }), 12000));
        const r = await Promise.race([asked, late]).catch(error => ({ error }));
        if (r.late || (r.error && A.netFail(r.error))) return fromHere(CANT);
        const { data, error } = r;
        if (error) {
          let j = {};
          try {
            j = await error.context.json();
          } catch (e) {}
          chat.pop();
          input.value = q;
          toast(
            j.error === 'limit'
              ? "That's today's question limit. The owner can raise it on the Ask screen."
              : j.error === 'not-configured'
                ? "The assistant isn't set up yet (owner: Ask screen)."
                : "The assistant didn't answer. Your question is still in the box: try again in a minute.",
          );
          return;
        }
        chat.push({ role: 'assistant', content: data.answer });
      } finally {
        send.disabled = false;
        draw();
      }
    };
    const f = h('form', { class: 'row' }, input, send);
    f.addEventListener('submit', e => {
      e.preventDefault();
      ask(input.value);
    });
    draw();
    return h(
      'details',
      { class: 'card lk-ask' },
      h(
        'summary',
        null,
        h('b', null, '🙋 Ask about this'),
        h('span', { class: 'small muted' }, ' · summarize it, or explain a step'),
      ),
      h(
        'div',
        { class: 'row' },
        ['Summarize this in 3 lines', 'What should I do first?', "Explain it like I'm new"].map(q =>
          btn(q, () => ask(q)),
        ),
      ),
      log,
      f,
      h(
        'p',
        { class: 'small muted' },
        "Answers come from this tutorial and your store's data. It never changes anything. General education, not legal or tax advice.",
      ),
    );
  }

  // ---------- notes on a tutorial (playtesting and feedback) ----------
  const notesOn = () => !!O().playtest;
  A.learnNotesOn = notesOn;
  const KINDS = [
    ['confusing', '😕 Confusing'],
    ['wrong', '❌ Wrong or out of date'],
    ['idea', '💡 Idea'],
    ['liked', '👍 Liked it'],
  ];
  function noteBtn(key, title, step, stepText, big) {
    const b = h(
      'button',
      { class: big ? 'btn sm quiet' : 'linkbtn small lk-notebtn', type: 'button' },
      big ? '💬 Leave a note on this tutorial' : '💬 Note',
    );
    b.addEventListener('click', () => {
      const host = b.parentNode;
      if (host.querySelector('.lk-noteform')) return;
      let kind = 'confusing';
      const ta = h('textarea', {
        rows: '3',
        maxlength: '1000',
        placeholder: 'What happened, or what would make it better?',
        'aria-label': 'Your note',
      });
      const kinds = h(
        'div',
        { class: 'row' },
        KINDS.map(([k, t]) => {
          const c = h(
            'button',
            {
              type: 'button',
              class: 'chip' + (k === kind ? ' on' : ''),
              onclick: () => {
                kind = k;
                kinds.querySelectorAll('.chip').forEach(x => x.classList.remove('on'));
                c.classList.add('on');
              },
            },
            t,
          );
          return c;
        }),
      );
      const f = h(
        'form',
        { class: 'grid lk-noteform' },
        h('b', { class: 'small' }, step ? 'Note on: ' + (stepText || step) : 'Note on "' + title + '"'),
        kinds,
        ta,
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn sm', type: 'submit' }, 'Save note'),
          h('button', { class: 'linkbtn small', type: 'button', onclick: () => f.remove() }, 'Cancel'),
        ),
      );
      f.addEventListener('submit', e => {
        e.preventDefault();
        const t = ta.value.trim();
        if (!t) return toast('Type the note first.');
        notes().push({
          id: A.uid(),
          at: new Date().toISOString(),
          by: A.me ? A.me() : '',
          role: S().tier,
          where: key,
          title,
          step: step || '',
          stepText: stepText || '',
          kind,
          note: t,
          done: false,
          mode: O().simple[key] ? 'simple' : 'full',
        });
        A.save();
        f.remove();
        toast('Thanks. Saved to Tutorial notes.');
      });
      (big ? host : host).append(f);
      ta.focus();
    });
    return b;
  }
  A.learnNoteBtn = (key, title, step, stepText) => (notesOn() ? noteBtn(key, title, step, stepText) : null);

  // #/learnnotes: every note, the playtest switch, and an export for design notes
  // the store trial's "Something here confusing?" notes (trial.js) go along in the export, so design notes are in one place
  function trialText() {
    const t = (S().trial || {}).notes || [],
      open = t.filter(n => !n.done);
    if (!open.length) return '';
    return (
      '\n## Screen notes from the store trial\n\n' +
      open
        .map(
          n =>
            '- [' +
            n.kind +
            '] ' +
            ((A.VIEWS[n.v] && A.VIEWS[n.v].t) || n.v) +
            ' · ' +
            (n.who || n.tier) +
            ' · ' +
            String(n.at).slice(0, 10) +
            (n.note ? '\n  ' + n.note : ''),
        )
        .join('\n') +
      '\n'
    );
  }
  function asText(list) {
    return (
      '# Tutorial notes (' +
      today() +
      ')\n\n' +
      list
        .map(
          n =>
            '- [' +
            (KINDS.find(k => k[0] === n.kind) || ['', n.kind])[1].replace(/^\S+ /, '') +
            '] ' +
            n.title +
            (n.step ? ' · step ' + n.step + (n.stepText ? ' ("' + n.stepText.slice(0, 80) + '")' : '') : '') +
            ' · ' +
            n.mode +
            ' view · ' +
            (n.by || n.role) +
            ' · ' +
            n.at.slice(0, 10) +
            (n.done ? ' · done' : '') +
            '\n  ' +
            n.note.replace(/\n/g, '\n  '),
        )
        .join('\n') +
      '\n' +
      trialText()
    );
  }
  function view(v) {
    v.append(
      A.head(
        'How-to',
        'Tutorial notes',
        'Notes people left inside the lessons and how-to guides: what was confusing, wrong, or a good idea. Export them as design notes.',
      ),
    );
    const o = O();
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h(
          'label',
          { class: 'checkrow' },
          h('input', {
            type: 'checkbox',
            checked: !!o.playtest,
            onchange: e => {
              o.playtest = e.target.checked;
              A.save(true);
            },
          }),
          'Playtest mode on this device: a 💬 Note button on every step',
        ),
        h(
          'label',
          { class: 'checkrow' },
          h('input', {
            type: 'checkbox',
            checked: !o.hideDo,
            onchange: e => {
              o.hideDo = !e.target.checked;
              A.save(true);
            },
          }),
          'Show "Do it here" buttons under steps (fill in, connect, show me)',
        ),
      ),
    );
    const list = notes().slice().reverse(),
      open = list.filter(n => !n.done);
    v.append(
      h(
        'p',
        { class: 'small muted' },
        'Notes about whole screens ("Something here confusing?") are on ',
        h('a', { href: '#/trial' }, 'Store trial'),
        '. The export below includes both.',
      ),
    );
    if (!list.length) {
      v.append(
        h(
          'div',
          { class: 'card' },
          h('p', null, 'No notes yet. Turn on Playtest mode above, or tap "Leave a note" at the end of any tutorial.'),
        ),
      );
      return;
    }
    const copy = () => {
      const t = asText(open.length ? open : list);
      A.copy ? A.copy(t) : navigator.clipboard && navigator.clipboard.writeText(t);
      toast('Copied. Paste it into the project chat.');
    };
    const dl = () => {
      const a = h('a', {
        href: URL.createObjectURL(new Blob([asText(list)], { type: 'text/markdown' })),
        download: 'tutorial-notes-' + today() + '.md',
      });
      document.body.append(a);
      a.click();
      a.remove();
    };
    v.append(
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn', type: 'button', onclick: copy }, '📋 Copy open notes as design notes'),
        h('button', { class: 'btn quiet', type: 'button', onclick: dl }, '⬇ Download all (.md)'),
      ),
    );
    v.append(
      h(
        'div',
        { class: 'list' },
        list.map(n =>
          h(
            'div',
            { class: 'item' + (n.done ? ' muted' : '') },
            h(
              'div',
              { class: 'row', style: 'justify-content:space-between' },
              h(
                'b',
                null,
                (KINDS.find(k => k[0] === n.kind) || ['', n.kind])[1] + ' · ',
                h('a', { href: '#/' + n.where.replace(':', '/') }, n.title),
              ),
              h('span', { class: 'small muted' }, A.fmtDate(n.at.slice(0, 10)) + (n.by ? ' · ' + n.by : '')),
            ),
            n.step
              ? h(
                  'div',
                  { class: 'small muted' },
                  'Step ' + n.step + (n.stepText ? ': ' + n.stepText : '') + ' · ' + n.mode + ' view',
                )
              : null,
            h('p', null, n.note),
            h(
              'label',
              { class: 'checkrow small' },
              h('input', {
                type: 'checkbox',
                checked: !!n.done,
                onchange: e => {
                  n.done = e.target.checked;
                  A.save();
                },
              }),
              'Done',
            ),
          ),
        ),
      ),
    );
  }
  // part of the How-to guides module, so it is on wherever the guides are
  A.register({
    id: 'guides',
    views: {
      learnnotes: { t: 'Tutorial notes', ic: '💬', render: view, min: 'manager', area: 'settings', group: 'Learning' },
    },
  });
})();
