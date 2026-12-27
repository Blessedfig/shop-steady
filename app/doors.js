// Door codes (#/doors): look up a door, alarm or safe code you are allowed to have, and what to do when you're stuck.
// Christian, Dec 26 2026: staff kept forgetting the codes. He asked for every building code in the app, who can see
// which, and a plan for when one is forgotten, so nobody is stuck outside.
//   1. Codes: tap Show code. On your own phone that is enough; on the store tablet it asks for your PIN. It shows for 30
//      seconds, and managers can see who looked.
//   2. If you're stuck: forgot it, it doesn't work, nobody answers, the alarm, a lost key, a code that got out, a PIN.
//      These steps are kept on the device, so they open with no internet. The owner fills in who to call.
//   3. Managers and the owner: add a door, pick who sees it, change its code, see who looked. Doors also join Keys and
//      access, so the leaving checklist says which codes to change (SSAccess.door).
// RULE: a code is never saved on a device, in S() or in a shared area. It lives in one locked table (supabase/doors.sql),
// comes back one at a time, and is wiped off the page. Website passwords still don't go in the app (access.js).
// Data: handbook[site].stuck = who to call and where the spare key is (everyone reads it, so no codes: looksSecret).
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast } = A;
  const S = () => A.state();
  const RANK = A.RANK;
  const shared = () => !!(A.sharedTablet && A.sharedTablet());
  const isMgr = () => (RANK[S().tier] || 1) >= RANK.manager;
  const isOwner = () => S().tier === 'owner';
  const plain = n => String(n || '').replace(/ \(sample\)$/, '');
  const team = () => (((S().shifts || {}).team || {})[S().site] || []).filter(p => p && p.id && !p.left);
  const SECONDS = 30;

  const KIND = {
    door: ['🚪', 'Door'],
    alarm: ['🚨', 'Alarm'],
    safe: ['🔒', 'Safe'],
    lockbox: ['🗝️', 'Key lockbox'],
    other: ['🔢', 'Something else'],
  };
  const WHO = {
    staff: 'Everyone on the team',
    lead: 'Shift leads and up',
    manager: 'Managers and the owner',
    owner: 'Only the owner',
  };
  // name, kind, who sees it to begin with
  const START = [
    ['Front door', 'door', 'staff'],
    ['Back door', 'door', 'staff'],
    ['Alarm', 'alarm', 'staff'],
    ['Safe', 'safe', 'manager'],
    ['Upstairs or room door', 'door', 'owner'],
  ];

  // ---------- the store's database, or a pretend one in the demo ----------
  const pretend = {
    front: {
      id: 'front',
      name: 'Front door (sample)',
      kind: 'door',
      code: 'SAMPLE-1',
      hint: 'Type it, then press the check mark.',
      min: 'staff',
      people: [],
      changed: new Date().toISOString(),
    },
    safe: {
      id: 'safe',
      name: 'Safe (sample)',
      kind: 'safe',
      code: 'SAMPLE-2',
      hint: '',
      min: 'manager',
      people: [],
      changed: new Date().toISOString(),
    },
  };
  const pretendLooks = [];
  async function pretendRpc(fn, a) {
    const me = A.whoNow && A.whoNow(),
      can = (d, tier, id) => RANK[tier] >= RANK[d.min] || (id && d.people.includes(id));
    const said = what =>
      pretendLooks.unshift({
        door: pretend[a.p_id].name,
        who: plain((me && me.n) || A.me()),
        what,
        at: new Date().toISOString(),
      });
    if (fn === 'door_list')
      return Object.values(pretend)
        .filter(d => can(d, S().tier, me && me.id))
        .map(({ code, ...d }) => ({ ...d, set: !!code, edit: true, seen: [], gone: [] }));
    if (fn === 'door_looks') return pretendLooks;
    if (fn === 'door_show') {
      const d = pretend[a.p_id];
      let tier = S().tier,
        id = '';
      if (a.p_pin != null) {
        const hash = await window.SSShifts.hashPin(S().site, a.p_pin),
          p = team().find(x => x.id === a.p_person && x.pinHash === hash);
        if (!p) return { id: null };
        tier = p.tier;
        id = p.id;
      }
      if (!d || !can(d, tier, id)) return { no: true };
      said('look');
      return { code: d.code, hint: d.hint, name: d.name };
    }
    if (fn === 'door_remove') {
      said('remove');
      delete pretend[a.p_id];
      return null;
    }
    const old = pretend[a.p_id],
      fresh = a.p_code != null && a.p_code !== ((old && old.code) || '');
    pretend[a.p_id] = {
      id: a.p_id,
      name: a.p_name,
      kind: a.p_kind,
      code: fresh ? a.p_code : (old && old.code) || '',
      hint: a.p_hint,
      min: a.p_min,
      people: a.p_people,
      changed: fresh || !old ? new Date().toISOString() : old.changed,
    };
    if (fresh) said('change');
    return fresh;
  }
  // The answer, or throws words a person can act on. An error from the server never holds a code.
  async function ask(fn, args) {
    const a = { p_site: S().site, ...args };
    if (A.demo || !A.sb) return pretendRpc(fn, a);
    let r;
    try {
      r = await A.sb.rpc(fn, a);
    } catch (e) {
      r = { error: e };
    }
    if (!r.error) return r.data;
    const m = String(r.error.message || '');
    if (r.error.code === 'PGRST202' || /could not find the function|schema cache/i.test(m))
      throw new Error("Door codes aren't switched on in the store's database yet. The owner can check Finish setup.");
    if (navigator.onLine === false || /failed to fetch|network|load failed|timed? ?out/i.test(m))
      throw new Error('No internet, so codes can\'t open. Use "If you\'re stuck" below.');
    if (/not-member/.test(m)) throw new Error("This sign-in is not on the store's team list. Ask the owner.");
    throw new Error(m.slice(0, 140) || 'That did not work. Try again.');
  }

  // ---------- show one code ----------
  let wipe = null; // clears the code on the page now, if there is one
  const wipeNow = () => {
    if (wipe) wipe();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) wipeNow();
  });
  window.addEventListener('hashchange', wipeNow);

  function reveal(box, r, back) {
    wipeNow();
    const left = h('span', { class: 'small muted' }, ''),
      code = h('p', { class: 'doorcode', 'aria-live': 'polite' }, r.code);
    let n = SECONDS,
      timer = 0;
    wipe = () => {
      clearInterval(timer);
      wipe = null;
      code.textContent = '';
      back();
    };
    const say = () => (left.textContent = 'Hides in ' + n + ' seconds');
    say();
    timer = setInterval(() => (--n <= 0 || !box.isConnected ? wipeNow() : say()), 1000);
    box.replaceChildren(
      code,
      r.hint ? h('p', null, r.hint) : '',
      h(
        'div',
        { class: 'row' },
        h('button', { type: 'button', class: 'btn quiet sm', onclick: wipeNow }, 'Hide it now'),
        left,
      ),
      h('p', { class: 'small muted' }, "Please don't text it or write it on paper. It's here whenever you need it."),
    );
  }

  function showBox(d) {
    const box = h('div', { class: 'grid' });
    const say = t => box.append(h('p', { class: 'msg err small', role: 'alert' }, t));
    const button = () =>
      box.replaceChildren(
        h(
          'button',
          {
            type: 'button',
            class: 'btn',
            'aria-label': 'Show the code for ' + d.name,
            onclick: e => (shared() ? pad() : go(e.currentTarget)),
          },
          'Show code',
        ),
      );
    const answer = r => {
      if (r && r.code) return reveal(box, r, button);
      if (r && r.need === 'pin') return pad();
      button();
      if (r && r.no) return say('This door is not on your list. If you need it, ask a manager.');
      if (r && r.empty) return say('Nobody has typed this code in yet. Use "If you\'re stuck" below.');
      if (r && r.locked)
        return say('Too many wrong PINs. Wait ' + Math.ceil(r.locked / 60) + ' minutes, or ask a manager.');
      say('That PIN did not match. Tap Show code to try again.');
    };
    async function go(btn, person, pin) {
      if (btn) btn.disabled = true;
      try {
        answer(await ask('door_show', { p_id: d.id, p_person: person || null, p_pin: pin == null ? null : pin }));
      } catch (e) {
        button();
        say(e.message);
      }
    }
    function pad() {
      const who = A.whoNow && A.whoNow();
      const pick = h(
        'select',
        { 'aria-label': 'Your name' },
        h('option', { value: '' }, 'Pick your name'),
        team().map(p => h('option', { value: p.id }, plain(p.n))),
      );
      box.replaceChildren(
        who
          ? h('p', null, h('b', null, plain(who.n)), ', type your PIN to see the code.')
          : h('label', { class: 'f' }, 'Who are you?', pick),
        window.SSShifts.pinPad(pin => {
          const id = who ? who.id : pick.value;
          if (!id) return toast('Pick your name first');
          if (!pin) return toast('Type your PIN first');
          return go(null, id, pin);
        }, 'Your PIN'),
        h('button', { type: 'button', class: 'btn quiet sm', onclick: button }, 'Cancel'),
      );
    }
    button();
    return box;
  }

  // ---------- if you're stuck ----------
  const FIELDS = [
    ['call1', 'Call first', 'Name and phone'],
    ['call2', "If they don't answer, call", 'Name and phone'],
    ['spare', 'Who has a spare key', 'e.g. the owner, or the shop next door. Not where one is hidden.'],
    ['power', 'If the keypad is dead', 'e.g. uses a 9-volt; hold a new one to the two dots under it'],
    ['locksmith', 'Locksmith', 'Name and phone'],
    ['alarm', 'Alarm company', 'Name and phone, or "No alarm"'],
  ];
  const HB = () => {
    const s = S(),
      all = (s.handbook = s.handbook || {}),
      b = (all[s.site] = all[s.site] || {});
    return (b.stuck = b.stuck || {});
  };
  const hidePhones = () => shared() && !(A.whoNow && A.whoNow());
  const stuckInfo = () => {
    const x = { ...(((S().handbook || {})[S().site] || {}).stuck || {}) };
    if (!x.call1) x.call1 = (((S().shifts || {}).openNote || {})[S().site] || {}).text || ''; // Opening alone already says who to text
    return x;
  };
  function phoneText(t) {
    const m = String(t).match(/\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/);
    if (!m) return [t];
    return [
      t.slice(0, m.index),
      ' ',
      h('a', { href: 'tel:' + m[0].replace(/[^\d+]/g, '') }, m[0].trim()),
      t.slice(m.index + m[0].length),
    ];
  }
  function situations() {
    const x = stuckInfo(),
      hid = hidePhones(),
      num = v => (hid ? ['(tap in with your PIN to see the number)'] : phoneText(v));
    const call = x.call1
      ? ['Call ', ...num(x.call1), ...(x.call2 ? ['. No answer? Call ', ...num(x.call2)] : []), '.']
      : ["Call the owner or a manager. (Their numbers aren't written here yet: ask for them on your next shift.)"];
    const spare = x.spare ? ['Spare key: ', ...num(x.spare), '.'] : null;
    return [
      [
        'forgot',
        '🤔',
        'I forgot the code',
        [
          ['Tap Show code on the door above. It works on your own phone, from outside.'],
          [
            "Can't get into the app? ",
            ...call,
            ' They can look it up and tell you. Forgetting is normal; nobody minds the call.',
          ],
        ],
      ],
      [
        'nowork',
        '🔢',
        "The code doesn't work",
        [
          ['Look it up again: it may have changed. Check you are at the right door.'],
          [
            'Type it once more, slowly. Then stop: many keypads quit answering for a few minutes after several wrong tries.',
          ],
          x.power ? ['No lights or beeps? ' + x.power] : ['No lights or beeps? The battery is probably dead.'],
          spare,
          call,
        ],
      ],
      [
        'nobody',
        '🥶',
        "I can't get in and nobody answers",
        [
          ['Wait somewhere warm and safe. Never force a door or climb in.'],
          ['Write down when you got there. You were on time, and a manager can fix your clock-in.'],
          ['Keep trying both numbers every 10 minutes. Put an "Opening soon" note on the door if you can.'],
          x.locksmith
            ? ['The owner said yes to a locksmith? ', ...num(x.locksmith), '.']
            : ['Only the owner calls a locksmith.'],
        ],
      ],
      [
        'alarm',
        '🚨',
        'The alarm is going off',
        [
          ['Broken glass, a forced door, or someone inside? Stay out and call 911.'],
          ['You set it off by opening? Look up the alarm code above and type it in.'],
          x.alarm
            ? ['Still going? Step outside and call the alarm company: ', ...num(x.alarm), '.']
            : ['Still going? Step outside.'],
          call,
        ],
      ],
      [
        'key',
        '🗝️',
        'I lost a key',
        [
          ['Tell the owner or a manager right now, even if you think it is at home. Telling early is what matters.'],
          ['They decide if the lock gets changed.'],
        ],
      ],
      [
        'leak',
        '👀',
        'Someone else knows a code',
        [
          ['Tell a manager today, even if it was an accident.'],
          ['Manager: change the code on the lock, then tap Change under that door here, so everyone gets the new one.'],
        ],
      ],
      [
        'pin',
        '🔐',
        'I forgot my tablet PIN',
        [
          ['Nobody can look a PIN up, not even the owner. A manager sets you a new one on Team in a minute.'],
          ['Signed in on your own phone? Show code works there without a PIN.'],
        ],
      ],
    ].map(([id, ic, t, steps]) => [id, ic, t, steps.filter(Boolean)]);
  }
  function stuckPart(open) {
    const wrap = h('section', { class: 'grid', id: 'door-stuck' }, h('h2', null, "If you're stuck")),
      cardEl = h('div', { class: 'card stucklist' });
    wrap.append(cardEl);
    situations().forEach(([id, ic, t, steps]) =>
      cardEl.append(
        h(
          'details',
          { 'data-stuck': id, open: open === id || null },
          h('summary', null, h('b', null, ic + ' ' + t)),
          h(
            'ol',
            null,
            steps.map(s => h('li', null, ...s)),
          ),
        ),
      ),
    );
    if (isMgr() && !shared()) wrap.append(stuckForm());
    return wrap;
  }
  function stuckForm() {
    const x = HB(),
      missing = !x.call1;
    return h(
      'details',
      { class: 'card soft', id: 'door-calls', open: missing || null },
      h('summary', null, h('b', null, missing ? '✏️ Fill in who to call' : '✏️ Change who to call')),
      h('p', { class: 'small' }, 'Everyone on the team can read these, even with no internet. No codes here.'),
      FIELDS.map(([k, label, ph]) => {
        const inp = h('input', { type: 'text', value: x[k] || '', placeholder: ph, maxlength: '160' });
        inp.addEventListener('change', () => {
          const v = inp.value.trim();
          if (window.SSAccess && window.SSAccess.looksSecret(v)) {
            inp.value = x[k] || '';
            return toast('That looks like a code. Codes go in the locked list above, not here.');
          }
          HB()[k] = v;
          A.save();
          toast('Saved');
        });
        return h('label', { class: 'f' }, label, inp);
      }),
    );
  }

  // ---------- managers and the owner ----------
  const easy = c =>
    /^(\d)\1+$/.test(c) || (/^\d{3,}$/.test(c) && ('01234567890'.includes(c) || '09876543210'.includes(c)));
  function editor(d, done) {
    const isNew = !d.changed;
    const name = h('input', { type: 'text', value: d.name || '', maxlength: '60', placeholder: 'e.g. Back door' });
    const kind = h(
      'select',
      null,
      Object.entries(KIND).map(([k, [ic, t]]) =>
        h('option', { value: k, selected: d.kind === k || null }, ic + ' ' + t),
      ),
    );
    const code = h('input', {
      type: 'text',
      class: 'doorcodein',
      maxlength: '40',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      'data-1p-ignore': '',
      'data-lpignore': 'true',
      placeholder: isNew || !d.set ? 'Type the code' : 'Leave empty to keep the code',
    });
    const hint = h('input', {
      type: 'text',
      value: d.hint || '',
      maxlength: '200',
      placeholder: 'e.g. Type it, then press the check mark',
    });
    const min = h(
      'select',
      null,
      Object.entries(WHO)
        .filter(([k]) => k !== 'owner' || isOwner())
        .map(([k, t]) => h('option', { value: k, selected: d.min === k || null }, t)),
    );
    const picked = new Set(d.people || []);
    const extra = h('div', null);
    const drawExtra = () => {
      const own = min.value === 'owner',
        mail = p => (((S().pay || {}).people || {})[p.id] || {}).email || '';
      const below = team().filter(p => (RANK[p.tier] || 1) < RANK[min.value]);
      extra.replaceChildren(
        ...(below.length
          ? [
              h('b', { class: 'small' }, 'And also'),
              own
                ? h(
                    'p',
                    { class: 'small muted' },
                    'They see it only on their own login, never with a PIN on the tablet. Check that the email is really theirs. If it changes later, save this door again.',
                  )
                : '',
              h(
                'div',
                { class: 'row', style: 'flex-wrap:wrap' },
                below.map(p =>
                  h(
                    'label',
                    { class: 'checkrow small' },
                    h('input', {
                      type: 'checkbox',
                      checked: picked.has(p.id),
                      disabled: own && !mail(p),
                      onchange: e => (e.target.checked ? picked.add(p.id) : picked.delete(p.id)),
                    }),
                    plain(p.n) + (own ? ' (' + (mail(p) || 'no login linked on Team') + ')' : ''),
                  ),
                ),
              ),
            ]
          : []),
      );
    };
    min.addEventListener('change', drawExtra);
    drawExtra();
    const err = h('p', { class: 'msg err small', role: 'alert', hidden: true });
    const fail = t => {
      err.textContent = t;
      err.hidden = false;
    };
    const save = h('button', { type: 'button', class: 'btn' }, isNew ? 'Add it' : 'Save');
    save.addEventListener('click', async () => {
      const c = code.value.trim(),
        nm = name.value.trim(),
        hi = hint.value.trim(),
        look = window.SSAccess && window.SSAccess.looksSecret;
      if (!nm) return fail('Give it a name, like Back door.');
      if (isNew && !c) return fail('Type the code.');
      if ((look && (look(nm) || look(hi))) || (c && (nm + ' ' + hi).includes(c)))
        return fail('The code goes only in the Code box, not in the name or the tip.');
      const people = team()
        .filter(p => picked.has(p.id) && (RANK[p.tier] || 1) < RANK[min.value])
        .map(p => p.id);
      save.disabled = true;
      try {
        const fresh = await ask('door_save', {
          p_id: d.id,
          p_name: nm,
          p_kind: kind.value,
          p_code: c || null,
          p_hint: hi,
          p_min: min.value,
          p_people: people,
        });
        code.value = '';
        if (window.SSAccess && window.SSAccess.door)
          window.SSAccess.door({ id: d.id, name: nm, min: min.value, people }, fresh);
        toast(
          c && easy(c)
            ? 'Saved. That code is easy to guess: pick a harder one when you can.'
            : fresh && !isNew
              ? 'New code saved. Everyone allowed sees it now.'
              : 'Saved',
        );
        done();
      } catch (e) {
        save.disabled = false;
        fail(e.message);
      }
    });
    let armed = 0;
    const remove = h('button', { type: 'button', class: 'btn quiet sm' }, 'Remove');
    remove.addEventListener('click', async () => {
      if (Date.now() - armed > 4000) {
        armed = Date.now();
        return toast('Tap Remove again to take this door and its code out of the app.');
      }
      try {
        await ask('door_remove', { p_id: d.id });
        if (window.SSAccess && window.SSAccess.doorGone) window.SSAccess.doorGone(d.id);
        toast('Removed');
        done();
      } catch (e) {
        fail(e.message);
      }
    });
    return h(
      'div',
      { class: 'grid dooredit' },
      h('label', { class: 'f' }, 'Name', name),
      h('label', { class: 'f' }, 'What is it?', kind),
      h('label', { class: 'f' }, 'Code', code),
      h('label', { class: 'f' }, 'Tip for using it (optional)', hint),
      h('label', { class: 'f' }, 'Who can see it?', min),
      extra,
      err,
      h(
        'div',
        { class: 'row' },
        save,
        h('button', { type: 'button', class: 'btn quiet sm', onclick: done }, 'Cancel'),
        isNew ? null : remove,
      ),
    );
  }
  const newId = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function looksPart() {
    const list = h('div', null);
    const d = h(
      'details',
      { class: 'card soft', id: 'door-looks' },
      h('summary', null, h('b', null, '👁️ Who looked')),
      list,
    );
    d.addEventListener('toggle', async () => {
      if (!d.open) return;
      try {
        const rows = await ask('door_looks', {});
        const DID = { look: 'looked at', change: 'changed the code for', remove: 'removed' };
        list.replaceChildren(
          rows.length
            ? h(
                'ul',
                { class: 'list small' },
                rows.map(r =>
                  h(
                    'li',
                    null,
                    plain(r.who) +
                      ' ' +
                      (DID[r.what] || r.what) +
                      ' ' +
                      r.door +
                      ', ' +
                      new Date(r.at).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      }),
                  ),
                ),
              )
            : h('p', { class: 'small muted' }, 'Nobody has looked yet.'),
        );
      } catch (e) {
        list.replaceChildren(h('p', { class: 'small' }, e.message));
      }
    });
    return d;
  }

  function doorCard(d, redraw, canEdit) {
    const names = (d.people || [])
      .map(id => team().find(p => p.id === id))
      .filter(Boolean)
      .map(p => plain(p.n));
    const card = h('div', { class: 'card grid', id: 'door-' + d.id, 'data-door': d.id });
    const draw = () =>
      card.replaceChildren(
        h('h3', null, (KIND[d.kind] || KIND.other)[0] + ' ' + d.name),
        d.fresh ? h('p', null, h('span', { class: 'chip amber' }, 'New code since you last looked')) : '',
        d.gone && d.gone.length
          ? h(
              'p',
              { class: 'msg err small' },
              'Change this code: ' + d.gone.map(plain).join(', ') + ' left and had looked it up.',
            )
          : '',
        d.relink && d.relink.length
          ? h(
              'p',
              { class: 'msg small' },
              "Can't open this now, because their login changed or isn't linked: " +
                d.relink.map(id => plain((team().find(p => p.id === id) || {}).n) || 'someone who left').join(', ') +
                '. Check it on Team, then tap Change and Save.',
            )
          : '',
        showBox(d),
        canEdit && d.min
          ? h(
              'p',
              { class: 'small muted' },
              WHO[d.min] +
                (names.length ? ', and ' + names.join(', ') : '') +
                ' · code set ' +
                A.fmtDate(A.isoDay(new Date(d.changed))),
            )
          : '',
        canEdit && d.edit
          ? h(
              'button',
              {
                type: 'button',
                class: 'btn quiet sm',
                style: 'justify-self:start',
                'aria-label': 'Change ' + d.name,
                onclick: () => {
                  wipeNow();
                  card.replaceChildren(h('h3', null, d.name), editor(d, redraw));
                },
              },
              'Change',
            )
          : '',
      );
    draw();
    return card;
  }

  // ---------- the screen ----------
  function view(v) {
    const canEdit = isMgr() && !shared(),
      param = A.param ? A.param() : '';
    v.append(head('Run the shift', 'Door codes', 'Forgot a code? Look it up here.'));
    const doors = h('div', { class: 'grid', id: 'door-list' }, h('p', { class: 'small muted' }, 'Getting your doors…'));
    v.append(doors, stuckPart(param.replace(/^stuck-/, '')));
    if (canEdit) v.append(looksPart());
    if (canEdit)
      v.append(
        h(
          'p',
          { class: 'small muted' },
          'Keys, website logins and the checklist for when someone leaves are in ',
          h('a', { href: '#/access' }, 'Keys and access'),
          '.',
        ),
      );
    if (/^stuck-/.test(param))
      setTimeout(() => {
        const el = v.querySelector('[data-stuck="' + CSS.escape(param.slice(6)) + '"]');
        if (el) el.scrollIntoView({ block: 'nearest' });
      }, 50);

    async function redraw() {
      let list;
      const who = A.whoNow && shared() ? A.whoNow() : null;
      try {
        list = (await ask('door_list', { p_person: shared() ? (who && who.id) || '' : null })) || [];
      } catch (e) {
        return doors.replaceChildren(h('p', { class: 'msg small', role: 'status' }, e.message));
      }
      const add = h('div', { class: 'card soft grid' });
      const adding = (name, kind, min) =>
        add.replaceChildren(
          h('h3', null, name ? 'Add: ' + name : 'Add a door or code'),
          editor({ id: newId(), name, kind, min, people: [] }, redraw),
        );
      const have = new Set(list.map(d => plain(d.name).toLowerCase()));
      add.append(
        h('b', null, list.length ? 'Add another' : 'Add your first door'),
        h(
          'div',
          { class: 'row', style: 'flex-wrap:wrap' },
          START.filter(([n, , m]) => !have.has(n.toLowerCase()) && (m !== 'owner' || isOwner())).map(([n, k, m]) =>
            h(
              'button',
              { type: 'button', class: 'btn quiet sm', onclick: () => adding(n, k, m) },
              KIND[k][0] + ' ' + n,
            ),
          ),
          h(
            'button',
            { type: 'button', class: 'btn quiet sm', onclick: () => adding('', 'door', 'staff') },
            '+ Something else',
          ),
        ),
      );
      doors.replaceChildren(
        ...list.map(d => doorCard(d, redraw, canEdit)),
        list.length || canEdit
          ? ''
          : h(
              'p',
              { class: 'card' },
              isMgr()
                ? 'No codes yet. Add them from your own phone or computer, not the store tablet.'
                : 'No codes for you yet. Ask a manager to add the doors you use.',
            ),
        canEdit ? add : '',
      );
    }
    redraw();
  }

  A.register({
    id: 'doors',
    name: 'Door codes',
    what: 'Look up the door, alarm or safe codes you are allowed to have, and what to do if you are locked out. Managers pick who sees each one, and see who looked.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: { doors: { t: 'Door codes', ic: '🔑', render: view, area: 'home', group: 'Run the shift' } },
  });
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => {
    if (t.modules && !t.modules.includes('doors')) t.modules.push('doors');
  });
  window.SSDoors = { situations };
})();
