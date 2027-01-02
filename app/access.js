// Keys and access (#/access): who can get into what, and how it all passes to the next person.
// Christian, Dec 5 2026: "We need a passkey between managers or owners, where all the passcodes can be saved and moved
// to the next person if they are fired, quit, die, etc." He chose a list and checklists only (no paid password manager
// built in), so this screen keeps the MAP, never the secrets:
//   1. What the store has: every online account, key, code and device; who can get in; where the password or key
//      really lives (a password manager, a sealed envelope in the safe, the owner's key ring); the recovery email or
//      phone; which phone gets the sign-in codes; when it was last changed.
//   2. Someone's leaving: pick the person, and the app builds their checklist from the list above (change each shared
//      password they knew, take them off accounts they had their own login to, get keys back or rekey, change codes).
//      Ticking a step updates the list (they're no longer a holder, "changed" is today).
//   3. If I can't run the store: who takes over, where the will, operating agreement and the password manager's
//      emergency kit are kept, and the legal steps (a successor in the operating agreement, digital access in a will).
//   4. Optional: why a real password manager is the right home for the passwords themselves (other stores; a referral
//      link can be set below, always shown with a plain "we earn a commission" note).
// RULE: never a password, PIN, door code or safe combination on this screen. Fields that look like one are refused.
// Dec 26 2026: Christian changed that for building codes only. Door, alarm and safe codes have their own locked screen,
// Door codes (doors.js); each door added there gets a line here (item.door), so the leaving checklist knows about it.
// Data: handmoney[site].access (private: store manager and owner only, supabase/handover.sql). The "If I can't" plan
// (access.plan) is the owner's alone (fixp13, p30): only the owner sees and edits it; a manager's login never gets it
// (secure.sql plan_mask) and a manager's save keeps it as it was (plan_keep).
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, isoDay } = A;
  const S = () => A.state();
  const isMgr = () => ['manager', 'owner'].includes(S().tier);
  const isOwner = () => S().tier === 'owner';
  const today = () => isoDay(new Date());
  const uid = () => (A.uid ? A.uid() : 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const X = () => {
    const s = S();
    s.handmoney = s.handmoney || {};
    const m = (s.handmoney[s.site] = s.handmoney[s.site] || {});
    const x = (m.access = m.access || {});
    x.items = x.items || [];
    x.leaving = x.leaving || [];
    if (isOwner()) x.plan = x.plan || {}; // a manager's copy has no plan: the server keeps it out
    return x;
  };
  const team = () =>
    (((S().shifts || {}).team || {})[S().site] || [])
      .map(p => String(p.n || '').replace(/ \(sample\)$/, ''))
      .filter(Boolean);
  // Christian's referral link for a password manager, once a program approves him. Empty = plain links, no commission.
  const REFERRAL = { url: '', name: '' };

  const KIND = {
    online: ['💻', 'Online account'],
    key: ['🔑', 'Key'],
    code: ['🔢', 'Code (door, alarm, safe)', 'Codes (door, alarm, safe)'],
    device: ['📱', 'Device'],
  };
  // The usual list for a small shop. "Shared" = one login several people use (change it when anyone leaves);
  // "own" = each person has their own login (take the leaver off it).
  const USUAL = [
    [
      'online',
      'Shopify admin',
      'own',
      'https://admin.shopify.com/',
      'Staff accounts: Settings, then Users. Remove the person there.',
    ],
    [
      'online',
      'Shopify POS staff PINs',
      'own',
      'https://admin.shopify.com/',
      "Each person's POS PIN: Settings, Users, then their POS access.",
    ],
    ['online', 'This app (Downtown Stube)', 'own', '#/logins', 'Team logins: turn their login off.'],
    ['online', 'Store email', 'shared', '', ''],
    [
      'online',
      'Business bank',
      'own',
      '',
      'Only signers on the account. A signer leaving needs a visit or call to the bank.',
    ],
    ['online', 'Vendors (Faire, Amazon Business, publishers)', 'shared', '', ''],
    ['online', 'Website and domain', 'shared', '', ''],
    [
      'online',
      'Social media (Facebook, Instagram, Pinterest)',
      'own',
      '',
      'Add each person as a page role instead of sharing the password.',
    ],
    ['online', 'Wi-Fi', 'shared', '', "A staff Wi-Fi apart from the register's is best."],
    ['key', 'Front door and back door keys', '', '', ''],
    // One line per door, who knows it; never the code itself.
    [
      'code',
      'Store door code',
      '',
      '',
      'Staff who open get this one, from the owner in person. Change it when someone leaves.',
    ],
    [
      'code',
      'Other door codes (upstairs, rooms, back room)',
      '',
      '',
      'Owner only unless the owner says otherwise. List each door here, never the code.',
    ],
    [
      'code',
      'Alarm code (if the store has an alarm)',
      '',
      '',
      'Most alarm companies give each person their own code: delete theirs.',
    ],
    ['code', 'Safe combination', '', '', ''],
    ['device', 'Store tablet and phone passcodes', 'shared', '', ''],
  ];

  // ---------- no secrets ----------
  // A password, PIN or code typed into a "where is it" box is refused. Emails, web addresses, phone numbers and
  // plain words ("owner's password manager", "envelope in the safe") pass.
  function looksSecret(v) {
    let s = String(v || '').trim();
    if (!s) return false;
    if (/\b(pass(word|code|wd)?|pw|pin|combo|combination|code)\s*(is|=|:)\s*\S/i.test(s)) return true;
    if (/\b\d{1,2}\s*-\s*\d{1,2}\s*-\s*\d{1,2}\b/.test(s)) return true; // 12-34-56, a safe combination
    s = s
      .replace(/https?:\/\/\S+|#\/\S*/gi, ' ')
      .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, ' ') // web pages, emails
      .replace(/\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, ' ')
      .trim(); // phone numbers
    if (/^[\d\s#*-]+$/.test(s) && (s.match(/\d/g) || []).length >= 3) return true; // only a number: a PIN or code
    return s
      .split(/\s+/)
      .some(w => w.length >= 8 && !/^1password$/i.test(w) && /\d/.test(w) && (/[a-z]/i.test(w) || /[^\w]/.test(w)));
  }
  const NOPE =
    'That looks like a password or a code. Keep it in a password manager or a sealed envelope, and write here only WHERE it is.';

  // ---------- doors from Door codes (doors.js) ----------
  const doorsOn = () => !!(A.VIEWS.doors && A.viewOn('doors'));
  const DOOR_SEES = {
    staff: 'everyone',
    lead: 'leads and up',
    manager: 'managers and the owner',
    owner: 'only the owner',
  };
  // Who could get this code: ticked by name, or anyone the door is open to.
  function knows(it, person) {
    if ((it.holders || []).includes(person)) return true;
    if (!it.door) return false;
    const p = teamPerson(person);
    return !!p && (A.RANK[p.tier || 'staff'] >= A.RANK[it.min] || (it.people || []).includes(p.id));
  }
  // Called when a door is saved. fresh: the code itself is new, so whoever left no longer knows it.
  function door(d, fresh) {
    if (!isMgr()) return;
    const x = X();
    let it = x.items.find(i => i.door === d.id);
    if (d.min === 'owner') {
      x.items = x.items.filter(i => i !== it); // the owner's own door: managers read this list
      return A.save();
    }
    if (!it) {
      it = { id: uid(), kind: 'code', door: d.id, mode: '', holders: [] };
      x.items = x.items.filter(
        i => !(i.name === 'Store door code' && !i.door && !(i.holders || []).length && !i.where),
      );
      x.items.push(it);
    }
    Object.assign(it, { name: d.name, min: d.min, people: d.people });
    if (fresh) {
      it.changed = today();
      it.leftBy = [];
      x.leaving.forEach(L => {
        if ((L.steps || []).some(s => s.id === 'c-' + it.id)) (L.done = L.done || {})['c-' + it.id] = true;
      });
    }
    A.save();
  }
  function doorGone(id) {
    if (!isMgr()) return;
    X().items = X().items.filter(i => i.door !== id);
    A.save();
  }
  const doorStep = it => ({
    id: 'c-' + it.id,
    item: it.id,
    t: 'Change the code for ' + it.name + ' on the lock, then type the new one in Door codes',
    href: '#/doors',
  });
  function doorItem(it) {
    const names = (it.people || [])
      .map(id => ((((S().shifts || {}).team || {})[S().site] || []).find(p => p.id === id) || {}).n)
      .filter(Boolean);
    return h(
      'div',
      { class: 'card', id: 'acc-' + it.id },
      h('b', null, '🔢 ' + it.name),
      ' ',
      h('span', { class: 'small muted' }, [DOOR_SEES[it.min], ...names].join(', ')),
      it.leftBy && it.leftBy.length
        ? h('span', { class: 'small', style: 'color:var(--brandy, #b5522b)' }, ' · change it: ' + it.leftBy.join(', '))
        : null,
      ' ',
      h('a', { class: 'small', href: '#/doors' }, 'Open Door codes'),
    );
  }

  // ---------- the list ----------
  function itemCard(it, redraw) {
    if (it.door) return doorItem(it);
    const [ic, kt] = KIND[it.kind] || KIND.online;
    const d = h('details', { class: 'card', id: 'acc-' + it.id });
    const holders = it.holders || [];
    const stale = it.leftBy && it.leftBy.length;
    d.append(
      h(
        'summary',
        null,
        h('b', null, ic + ' ' + it.name),
        ' ',
        h('span', { class: 'small muted' }, holders.length ? holders.join(', ') : 'nobody listed yet'),
        stale
          ? h(
              'span',
              { class: 'small', style: 'color:var(--brandy, #b5522b)' },
              ' · change it: ' + it.leftBy.map(n => n + (leavingOn(n) ? ' leaving' : ' left')).join(', '),
            )
          : null,
      ),
    );
    const f = (label, key, ph, o) => {
      o = o || {};
      const inp = h('input', {
        type: o.type || 'text',
        value: it[key] || '',
        placeholder: ph || '',
        maxlength: '160',
        'aria-label': label,
      });
      inp.addEventListener('change', () => {
        const v = inp.value.trim();
        if (looksSecret(v, key)) {
          inp.value = it[key] || '';
          toast(NOPE);
          return;
        }
        it[key] = v;
        A.save(true);
      });
      return h('label', { class: 'f' }, label, inp, o.hint ? h('span', { class: 'small muted' }, o.hint) : null);
    };
    const body = h('div', { class: 'grid' });
    body.append(
      h(
        'p',
        { class: 'small muted' },
        kt +
          (it.mode === 'shared' ? ' · one shared login' : it.mode === 'own' ? ' · everyone has their own login' : ''),
      ),
    );
    if (it.how) body.append(h('p', { class: 'small' }, it.how));
    // who has it
    const ppl = [...new Set(team().concat(holders))];
    body.append(
      h(
        'div',
        null,
        h('b', { class: 'small' }, it.kind === 'key' ? 'Who has a key' : 'Who can get in'),
        h(
          'div',
          { class: 'row', style: 'flex-wrap:wrap' },
          ppl.map(n =>
            h(
              'label',
              { class: 'checkrow small' },
              h('input', {
                type: 'checkbox',
                style: 'width:1.3rem;min-width:1.3rem;flex:none',
                checked: holders.includes(n),
                onchange: e => {
                  it.holders = e.target.checked ? holders.concat(n) : holders.filter(x => x !== n);
                  A.save(true);
                  redraw(it.id);
                },
              }),
              n,
            ),
          ),
          (() => {
            const add = h('input', {
              type: 'text',
              placeholder: 'Someone else',
              maxlength: '60',
              'aria-label': 'Add a person',
            });
            add.addEventListener('change', () => {
              const n = add.value.trim();
              if (!n) return;
              if (looksSecret(n, 'name')) return toast(NOPE);
              it.holders = holders.concat(n);
              A.save(true);
              redraw(it.id);
            });
            return add;
          })(),
        ),
      ),
    );
    if (it.kind === 'online' || it.kind === 'device') {
      body.append(
        h(
          'div',
          { class: 'row' },
          ['shared', 'own'].map(m =>
            h(
              'label',
              { class: 'checkrow small' },
              h('input', {
                type: 'radio',
                style: 'width:1.3rem;min-width:1.3rem;flex:none',
                name: 'mode-' + it.id,
                checked: it.mode === m,
                onchange: () => {
                  it.mode = m;
                  A.save(true);
                  redraw(it.id);
                },
              }),
              m === 'shared' ? 'One login we share' : 'Everyone has their own login',
            ),
          ),
        ),
      );
    }
    body.append(
      f(
        it.kind === 'key'
          ? 'Where the spare key is kept'
          : it.kind === 'code'
            ? 'Where the code is written down'
            : 'Where the password lives',
        'where',
        it.kind === 'online'
          ? 'e.g. the owner\'s password manager, "Store" folder'
          : 'e.g. sealed envelope in the safe',
        { hint: 'Only where it is. Never the password or code itself.' },
      ),
    );
    if (it.kind === 'online') {
      body.append(
        f('Recovery email or phone', 'recovery', 'e.g. owner@yourstore.com', {
          hint: "Where a password reset goes. Make it an address the store will always have, not one person's.",
        }),
        f('Phone that gets the sign-in codes', 'twofa', "e.g. owner's phone, store phone"),
        f('Sign-in page', 'url', 'https://…', { type: 'url' }),
      );
    }
    if (it.kind === 'key') body.append(f('Who can rekey or copy it', 'locksmith', 'e.g. locksmith name and phone'));
    if (it.kind === 'code') body.append(f('Who can change it', 'changer', 'e.g. alarm company and phone'));
    body.append(f('Note', 'note', ''));
    body.append(
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'small muted' }, it.changed ? 'Last changed ' + it.changed : 'Never marked as changed'),
        h(
          'button',
          {
            type: 'button',
            class: 'btn quiet sm',
            onclick: () => {
              it.changed = today();
              it.leftBy = [];
              A.save(true);
              toast('Marked changed today');
              redraw(it.id);
            },
          },
          it.kind === 'key' ? 'Rekeyed today' : 'Changed it today',
        ),
        it.url && /^(https:\/\/|#\/)/.test(it.url)
          ? h(
              'a',
              { class: 'btn quiet sm', href: it.url, target: it.url[0] === '#' ? null : '_blank', rel: 'noopener' },
              'Open',
            )
          : null,
        h(
          'button',
          {
            type: 'button',
            class: 'btn quiet sm',
            onclick: () => {
              X().items = X().items.filter(x => x !== it);
              A.save(true);
              redraw();
            },
          },
          'Remove',
        ),
      ),
    );
    d.append(body);
    return d;
  }

  // ---------- someone's leaving ----------
  const WHY = { quit: 'Quit', fired: 'Let go', gone: "Passed away or can't work", other: 'Other' };
  const LEFT = 'left'; // made by "This person left" on People > Team (shifts.js)
  // Round 56 (zv258, council r119 item 9): the person on Team, to see if their app login is gone.
  const teamPerson = n =>
    (((S().shifts || {}).team || {})[S().site] || []).find(p => String(p.n || '').replace(/ \(sample\)$/, '') === n);
  const loginGone = n => !!(teamPerson(n) || {}).loginOff;
  // Wave 3 (zv276): someone whose last day is still ahead is "Leaving <date>", and their login ends on its own after it.
  const leavingOn = n => {
    const p = teamPerson(n);
    return p && p.leaving && !p.left && p.leaving >= today() ? p.leaving : '';
  };
  const fmtDay = d => (A.fmtDate ? A.fmtDate(d).replace(/, \d{4}$/, '') : d);
  const slug = n =>
    String(n)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
  const autoApp = n => loginGone(n) || !!leavingOn(n);
  // "This person left" on Team starts their checklist here, once.
  function leftSweep() {
    if (!isMgr()) return;
    let changed = false;
    (((S().shifts || {}).team || {})[S().site] || [])
      .filter(p => (p.left || p.leaving) && !p.accessList)
      .forEach(p => {
        const n = String(p.n || '').replace(/ \(sample\)$/, '');
        if (!X().leaving.some(L => L.who === n))
          X().leaving.unshift({
            id: uid(),
            who: n,
            why: LEFT,
            started: p.left || today(),
            done: {},
            steps: stepsFor(n),
          });
        p.accessList = today();
        changed = true;
      });
    if (changed) A.save();
  }
  // Wave 2 (zv264): Undo on Team ("did not leave") takes back the checklist it made.
  function leftUndo(n) {
    if (!isMgr()) return;
    X().leaving = X().leaving.filter(L => !(L.who === n && L.why === LEFT));
    A.save();
  }
  // Wave 4 (zv286): "Final pay and their file" opens a final pay card for that person on Pay period, where it is on.
  const stepHref = (s, L) =>
    s.id === 'pay' && A.viewOn && A.viewOn('payperiod') ? '#/payperiod/final:' + encodeURIComponent(L.who) : s.href;
  function stepsFor(person) {
    // First: a login that was never linked on Team keeps working, door codes included, until it is removed.
    const out = [{ id: 'app', t: 'Turn off their login in this app first (Team logins)', href: '#/logins' }];
    X()
      .items.filter(it => knows(it, person))
      .forEach(it => {
        if (it.kind === 'key')
          out.push({
            id: 'k-' + it.id,
            item: it.id,
            t: 'Get their ' + it.name.toLowerCase() + ' back, or rekey if a key is missing or was ever copied',
          });
        else if (it.door) out.push(doorStep(it));
        else if (it.kind === 'code')
          out.push({
            id: 'c-' + it.id,
            item: it.id,
            t: 'Change the ' + it.name.toLowerCase() + ' (or delete their own code)',
          });
        else if (it.mode === 'own')
          out.push({ id: 'o-' + it.id, item: it.id, t: 'Take them off ' + it.name + ' (turn off their own login)' });
        else
          out.push({
            id: 's-' + it.id,
            item: it.id,
            t: 'Change the ' + it.name + ' password (they knew it), then update it in the password manager',
          });
        if (it.kind === 'online' && it.recovery && new RegExp(person.split(' ')[0], 'i').test(it.recovery))
          out.push({
            id: 'r-' + it.id,
            item: null,
            t: it.name + ': the recovery email or phone is theirs. Move it to a store address first',
          });
        if (it.kind === 'online' && it.twofa && new RegExp(person.split(' ')[0], 'i').test(it.twofa))
          out.push({
            id: 't-' + it.id,
            item: null,
            t: it.name + ': sign-in codes go to their phone. Move them to a store phone',
          });
      });
    out.push(
      { id: 'dev', t: "Collect the store's devices, badges and anything with the store's logins on it" },
      ...codeAsk(),
      { id: 'pay', t: 'Final pay and their file', href: '#/payroll' },
      { id: 'list', t: "Look down the list once more for anything they could get into that isn't on it, and add it" },
    );
    return out;
  }
  // No keys or codes on the list: still ask about the codes they knew (zv258: the lockbox code was never mentioned).
  // The code itself is never asked for or kept.
  function codeAsk() {
    if (X().items.some(it => it.kind === 'key' || it.kind === 'code')) return [];
    const o = ((S().shifts || {}).openNote || {})[S().site] || {},
      how = [o.key, o.code].filter(Boolean).join(' · ');
    return [
      {
        id: 'code',
        t:
          'Did they know a door, alarm or lockbox code? Change it today' +
          (doorsOn() ? ', and keep the new one in Door codes' : '') +
          (how ? '. Opening alone says: ' + how.slice(0, 120) : ''),
      },
    ];
  }
  // Wave 3 (zv276, zv272; council r121 item 23): "What does X have?" Yes/No for a key, the door code, a register
  // login and anything else. A Yes puts them on the keys list and adds the step for it; a No takes it back (if not done).
  // Only yes or no is kept, never a code. A manager or lead, or someone already on the keys list, is asked first.
  const HAS = [
    ['key', 'A store key', 'key', 'Front door and back door keys'],
    ['code', 'The door code', 'code', 'Store door code'],
    ['pos', 'A register login', 'online', 'Shopify POS staff PINs'],
    ['other', 'Something else (a fob, a mailbox key, a card)', '', ''],
  ];
  function hasItem(kind, name) {
    let it = X().items.find(x => x.name === name) || X().items.find(x => x.kind === kind && kind !== 'online');
    if (!it) {
      const u = USUAL.find(r => r[1] === name) || [kind, name, kind === 'online' ? 'own' : '', '', ''];
      it = { id: uid(), kind: u[0], name: u[1], mode: u[2], url: u[3], how: u[4], holders: [] };
      X().items.push(it);
    }
    return it;
  }
  function stepFor(it) {
    if (it.kind === 'key')
      return {
        id: 'k-' + it.id,
        item: it.id,
        t: 'Get their ' + it.name.toLowerCase() + ' back, or rekey if a key is missing or was ever copied',
      };
    if (it.door) return doorStep(it);
    if (it.kind === 'code')
      return {
        id: 'c-' + it.id,
        item: it.id,
        t: 'Change the ' + it.name.toLowerCase() + (doorsOn() ? ', and keep the new one in Door codes' : ''),
      };
    return { id: 'o-' + it.id, item: it.id, t: 'Take them off ' + it.name + ' (turn off their own login)' };
  }
  function setHas(L, k, yes) {
    const row = HAS.find(r => r[0] === k),
      has = (L.has = L.has || {}),
      done = L.done || {};
    has[k] = yes ? 'yes' : 'no';
    let step;
    if (k === 'other')
      step = { id: 'x-other', t: 'Get back or turn off anything else they have (a fob, a card, a mailbox key)' };
    else {
      const it = hasItem(row[2], row[3]);
      step = stepFor(it);
      if (yes) {
        it.holders = [...new Set((it.holders || []).concat(L.who))];
        if (it.kind === 'code') it.leftBy = [...new Set((it.leftBy || []).concat(L.who))];
      } else {
        it.holders = (it.holders || []).filter(n => n !== L.who);
        it.leftBy = (it.leftBy || []).filter(n => n !== L.who);
      }
    }
    const at = L.steps.findIndex(s => s.id === step.id);
    if (yes && at < 0) {
      const dev = L.steps.findIndex(s => s.id === 'dev');
      L.steps.splice(dev < 0 ? 0 : dev, 0, step);
    } else if (!yes && at >= 0 && !done[step.id]) L.steps.splice(at, 1);
    // the plain question about codes is answered now
    if (!done.code) L.steps = L.steps.filter(s => s.id !== 'code');
    A.save(true);
  }
  const openHas = new Set(); // a box you opened stays open while you answer
  function hasBox(L, redraw) {
    const p = teamPerson(L.who),
      has = L.has || {},
      lead = p && ['lead', 'manager', 'owner'].includes(p.tier),
      holds = X().items.some(it => (it.kind === 'key' || it.kind === 'code') && knows(it, L.who)),
      asked = HAS.some(r => has[r[0]]);
    const box = h(
      'details',
      { class: 'hasbox' },
      h('summary', null, 'What does ' + L.who + ' have?'),
      lead && !asked
        ? h(
            'p',
            { class: 'small' },
            L.who +
              ' is a ' +
              A.tierName(p.tier).toLowerCase() +
              ', so they may have a key or the door code. Tap Yes or No for each.',
          )
        : h('p', { class: 'small muted' }, 'Tap Yes or No. Each Yes adds a step below. Never write a code here.'),
      ...HAS.map(([k, t]) =>
        h(
          'div',
          { class: 'row hasrow' },
          h('span', { class: 'small', style: 'flex:1' }, t),
          ['yes', 'no'].map(v =>
            h(
              'button',
              {
                type: 'button',
                class: 'btn sm ' + (has[k] === v ? '' : 'quiet'),
                'aria-pressed': String(has[k] === v),
                'aria-label': t + ': ' + v,
                onclick: () => {
                  setHas(L, k, v === 'yes');
                  redraw('leave-' + slug(L.who));
                },
              },
              v === 'yes' ? 'Yes' : 'No',
            ),
          ),
        ),
      ),
    );
    box.open = openHas.has(L.id) || ((lead || holds) && !asked);
    box.addEventListener('toggle', () => (box.open ? openHas.add(L.id) : openHas.delete(L.id)));
    return box;
  }
  function leavingCard(L, redraw) {
    const steps = (L.steps = L.steps || stepsFor(L.who)),
      done = (L.done = L.done || {}); // fixed when made, so ticking can't hide a step
    const until = leavingOn(L.who);
    if (!done.app && steps.some(s => s.id === 'app') && loginGone(L.who)) {
      done.app = 'auto'; // their login is already gone (This person left, or Team logins > Remove)
      A.save();
    }
    const left = steps.filter(s => !done[s.id] && !(s.id === 'app' && until)).length;
    const d = h(
      'div',
      { class: 'card grid', id: 'acc-leave-' + slug(L.who) },
      h(
        'h3',
        null,
        '🚪 ' +
          L.who +
          ' · ' +
          (until ? 'Leaving ' + fmtDay(until) : L.why === LEFT ? 'Left' : WHY[L.why] || '') +
          ' · started ' +
          L.started,
      ),
      L.why === 'fired'
        ? h(
            'p',
            { class: 'msg err small' },
            'Turn off their logins at the same time as the talk, not after. Change shared passwords the same day.',
          )
        : null,
      L.why === 'gone'
        ? h(
            'p',
            { class: 'msg small' },
            "There's no rush on the feelings, but there is on the accounts: nobody should be locked out of the store, and nobody should still get in who shouldn't. Take it one step at a time.",
          )
        : null,
      h(
        'p',
        { class: 'small' },
        left
          ? left + ' of ' + steps.length + ' steps left'
          : '🎉 All done. Their access is closed and every shared password they knew has changed.',
      ),
    );
    // fixp1 (p04): the store manager left: the owner can write down how the store runs, from here
    if (S().tier === 'owner' && (teamPerson(L.who) || {}).tier === 'manager')
      d.append(
        h(
          'p',
          { class: 'msg small takeoverask' },
          h('a', { href: '#/handover' }, 'Take over from ' + L.who + ': write down how the store runs ›'),
          ' About 20 minutes: hours, weekly jobs, who you buy from, and what only they knew.',
        ),
      );
    if (L.why === LEFT || teamPerson(L.who)) d.append(hasBox(L, redraw));
    // Wave 11 (zv346 #3): tapping a step's words ticked it. Now the words open the step; only the box marks it done.
    const words = s =>
      s.id === 'app' && until
        ? 'Their login in this app turns off on its own after their last day (' + fmtDay(until) + ')'
        : s.t;
    steps.forEach(s =>
      d.append(
        h(
          'div',
          { class: 'checkrow leavestep' },
          h('input', {
            type: 'checkbox',
            'aria-label': 'Done: ' + words(s),
            checked: !!done[s.id],
            onchange: e => {
              done[s.id] = e.target.checked;
              const it = s.item && X().items.find(x => x.id === s.item);
              if (it && e.target.checked) {
                it.holders = (it.holders || []).filter(n => n !== L.who);
                if (!/^o-/.test(s.id)) {
                  it.changed = today();
                  it.leftBy = (it.leftBy || []).filter(n => n !== L.who);
                }
              }
              A.save(true);
              redraw();
            },
          }),
          h(
            'span',
            null,
            s.href ? h('a', { href: stepHref(s, L) }, words(s)) : words(s),
            s.id === 'app' && until && !done.app ? [' ', h('span', { class: 'chip calm' }, 'Nothing to do')] : null,
            s.id === 'app' && done.app === 'auto'
              ? [' ', h('span', { class: 'chip calm' }, 'Done: login is off')]
              : null,
          ),
        ),
      ),
    );
    d.append(
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            type: 'button',
            class: 'btn quiet sm',
            onclick: () => {
              if (left && !confirmClose()) return;
              X().leaving = X().leaving.filter(x => x !== L);
              A.save(true);
              redraw();
            },
          },
          left ? 'Close without finishing' : 'Close this list',
        ),
      ),
    );
    return d;
  }
  let closeArmed = 0; // two taps instead of a browser dialog
  const confirmClose = () => {
    if (Date.now() - closeArmed < 4000) return true;
    closeArmed = Date.now();
    toast('Steps are still open. Tap again to close anyway.');
    return false;
  };
  function startLeaving(redraw) {
    const who = h('input', {
      type: 'text',
      list: 'acc-team',
      placeholder: 'Name',
      maxlength: '60',
      'aria-label': 'Who is leaving',
    });
    const why = h(
      'select',
      { 'aria-label': 'Why' },
      Object.entries(WHY).map(([k, t]) => h('option', { value: k }, t)),
    );
    return h(
      'div',
      { class: 'card grid' },
      h(
        'p',
        { class: 'small' },
        'Pick the person. The checklist comes from what they can get into on the list above, so keep the list current.',
      ),
      h(
        'div',
        { class: 'row' },
        who,
        why,
        h(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            onclick: () => {
              const n = who.value.trim();
              if (!n) return toast('Type who is leaving.');
              if (X().leaving.some(L => L.who === n)) return toast(n + ' already has a list below.');
              X().leaving.unshift({
                id: uid(),
                who: n,
                why: why.value,
                started: today(),
                done: {},
                steps: stepsFor(n),
              });
              X().items.forEach(it => {
                if (knows(it, n) && it.mode !== 'own') it.leftBy = [...new Set((it.leftBy || []).concat(n))];
              });
              A.save(true);
              redraw();
            },
          },
          'Make their checklist',
        ),
      ),
      h(
        'datalist',
        { id: 'acc-team' },
        team().map(n => h('option', { value: n })),
      ),
    );
  }

  // ---------- if I can't run the store ----------
  const PLAN_CHECKS = [
    [
      'successorDoc',
      "The operating agreement says who takes over if I die or can't work",
      'A single-member LLC with no successor named can leave the store with nobody allowed to sign. A business lawyer in your state can add a clause; ask for it by name.',
    ],
    [
      'willDigital',
      'My will or power of attorney lets someone into my online accounts',
      () =>
        A.taxState && A.taxState().wi
          ? 'Wisconsin law lets you give your executor or agent access to your digital accounts in a will or power of attorney (Wis. Stat. 711.04). Without it, companies may refuse.'
          : 'Ask your lawyer how your state lets you give your executor or agent access to your online accounts, in a will or power of attorney. Without it, companies may refuse.',
    ],
    [
      'legacy',
      'Big accounts have an emergency or legacy contact set where they offer one',
      'Google (Inactive Account Manager), Apple (Legacy Contact), Facebook (legacy contact) and password managers (emergency access) all have one. That setting outranks your will for that account.',
    ],
    [
      'kit',
      "The password manager's emergency kit is somewhere the successor can reach",
      'A sealed envelope in the safe or with your lawyer: the master password and recovery code, written down once.',
    ],
    ['told', 'The person who takes over knows this screen and the plan exist', ''],
  ];
  function planCard() {
    const P = X().plan || {},
      own = isOwner();
    const f = (label, key, ph) => {
      const inp = h('input', {
        type: 'text',
        value: P[key] || '',
        placeholder: ph,
        maxlength: '160',
        disabled: !own,
        'aria-label': label,
      });
      inp.addEventListener('change', () => {
        const v = inp.value.trim();
        if (looksSecret(v, key)) {
          inp.value = P[key] || '';
          return toast(NOPE);
        }
        P[key] = v;
        P.reviewed = today();
        A.save(true);
      });
      return h('label', { class: 'f' }, label, inp);
    };
    const d = h(
      'div',
      { class: 'card grid' },
      f('Who takes over the store', 'successor', 'Name and phone'),
      f("If they can't, who next", 'backup', 'Name and phone'),
      f('Where the will is kept', 'willAt', 'e.g. with our lawyer, home safe'),
      f('Where the operating agreement and LLC papers are', 'oaAt', 'e.g. Business papers, office file drawer'),
      f("Where the password manager's emergency kit is", 'kitAt', 'e.g. sealed envelope in the store safe'),
      f('Lawyer', 'lawyer', 'Name and phone'),
      f('Accountant or tax preparer', 'accountant', 'Name and phone'),
      f('Insurance agent', 'insurance', 'Name and phone'),
    );
    d.append(h('h3', null, 'Done yet?'));
    PLAN_CHECKS.forEach(([k, t, why]) =>
      d.append(
        h(
          'div',
          null,
          h(
            'label',
            { class: 'checkrow' },
            h('input', {
              type: 'checkbox',
              checked: !!P[k],
              disabled: !own,
              onchange: e => {
                P[k] = e.target.checked;
                P.reviewed = today();
                A.save(true);
              },
            }),
            t,
          ),
          why
            ? h('p', { class: 'small muted', style: 'margin:0 0 .4rem 2rem' }, typeof why === 'function' ? why() : why)
            : null,
        ),
      ),
    );
    d.append(
      h(
        'p',
        { class: 'small muted' },
        (P.reviewed ? 'Last looked at ' + P.reviewed + '. ' : '') +
          'Look it over once a year, and whenever a manager changes.',
      ),
      h(
        'p',
        { class: 'small muted' },
        'This is a plan, not legal advice. The operating agreement and will need a lawyer licensed in your state.',
      ),
    );
    return d;
  }

  function managerCard() {
    const links = [
      ['Bitwarden', 'https://bitwarden.com/pricing/business/'],
      ['1Password', 'https://1password.com/teams/pricing/'],
    ];
    return h(
      'details',
      { class: 'card' },
      h('summary', null, h('b', null, '🔐 Where the passwords themselves should live')),
      h(
        'p',
        { class: 'small' },
        'This screen is the map: what exists, who has it, where it lives. The passwords go in a password manager with a shared folder for managers and an emergency contact, or, for a very small store, a written list in a sealed envelope in the safe. Never in a text, an email or this app.',
      ),
      h(
        'p',
        { class: 'small' },
        'Business password managers start around $4 per person a month. Look for: shared folders, emergency access, and removing a person in one step.',
      ),
      REFERRAL.url
        ? h(
            'p',
            null,
            h(
              'a',
              { class: 'btn sm', href: REFERRAL.url, target: '_blank', rel: 'noopener sponsored' },
              'Try ' + REFERRAL.name,
            ),
            h(
              'span',
              { class: 'small muted' },
              " We earn a commission if you sign up through this link. It doesn't change your price.",
            ),
          )
        : null,
      h(
        'p',
        { class: 'small' },
        ...links
          .map(([t, u], i) => [i ? ' · ' : '', h('a', { href: u, target: '_blank', rel: 'noopener' }, t + ' plans')])
          .flat(),
      ),
    );
  }

  function view(v) {
    v.append(
      head(
        'Settings · managers and owner',
        'Keys and access',
        'Every account, key and code the store has, who can get in, and what to change when someone leaves.',
      ),
    );
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'Keys and access'));
      return;
    }
    const openId = A.param ? A.param() : '';
    const body = h('div', { class: 'grid' });
    v.append(body);
    const redraw = id => {
      body.replaceChildren(...draw());
      const el = id && document.getElementById('acc-' + id);
      if (el) {
        el.open = true;
        el.scrollIntoView({ block: 'nearest' });
      }
    };
    const draw = () => {
      leftSweep();
      const x = X(),
        out = [],
        expert = A.helpLevel && A.helpLevel() === 'expert';
      out.push(
        h(
          'p',
          { class: 'msg small' },
          '🔒 No passwords or PINs here, ever. Write only where each one is kept. Only managers and the owner see this screen.',
          doorsOn() ? [' Door, alarm and safe codes go in ', h('a', { href: '#/doors' }, 'Door codes'), '.'] : null,
        ),
      );
      // 1. the list
      out.push(h('h2', null, 'What the store has'));
      if (!expert && !x.items.length)
        out.push(
          h(
            'p',
            { class: 'small' },
            'Start with the usual list for a shop, then tick who can get into each one. Ten minutes now saves a locked-out week later.',
          ),
        );
      const missing = USUAL.filter(
        ([, n]) => !x.items.some(it => it.name === n || (it.door && n === 'Store door code')),
      );
      const addRow = h('div', { class: 'row' });
      if (missing.length)
        addRow.append(
          h(
            'button',
            {
              type: 'button',
              class: 'btn sm',
              onclick: () => {
                missing.forEach(([kind, name, mode, url, how]) =>
                  x.items.push({ id: uid(), kind, name, mode, url, how, holders: [] }),
                );
                A.save(true);
                redraw();
              },
            },
            x.items.length ? 'Add the rest of the usual list (' + missing.length + ')' : 'Add the usual list',
          ),
        );
      const nm = h('input', {
        type: 'text',
        placeholder: 'Add one: e.g. QuickBooks',
        maxlength: '80',
        'aria-label': 'New account, key or code',
      });
      const kd = h(
        'select',
        { 'aria-label': 'Kind' },
        Object.entries(KIND).map(([k, [ic, t]]) => h('option', { value: k }, ic + ' ' + t)),
      );
      addRow.append(
        nm,
        kd,
        h(
          'button',
          {
            type: 'button',
            class: 'btn quiet sm',
            onclick: () => {
              const n = nm.value.trim();
              if (!n) return toast('Type its name.');
              if (looksSecret(n, 'name')) return toast(NOPE);
              const it = {
                id: uid(),
                kind: kd.value,
                name: n,
                mode: kd.value === 'online' ? 'shared' : '',
                holders: [],
              };
              x.items.push(it);
              A.save(true);
              redraw(it.id);
            },
          },
          'Add',
        ),
      );
      out.push(addRow);
      Object.keys(KIND).forEach(k => {
        const list = x.items.filter(it => it.kind === k);
        if (!list.length) return;
        out.push(
          h('h3', { class: 'small muted' }, KIND[k][2] || KIND[k][1] + 's'),
          ...list.map(it => itemCard(it, redraw)),
        );
      });
      // 2. leaving
      out.push(h('h2', null, "Someone's leaving"));
      x.leaving.forEach(L => out.push(leavingCard(L, redraw)));
      out.push(startLeaving(redraw));
      if (isOwner())
        out.push(
          h(
            'p',
            { class: 'small' },
            'An owner, partner or spouse leaving? The paper side (deed, bank, state and IRS filings) is in ',
            h('a', { href: '#/ownerexit' }, 'When an owner leaves'),
            '.',
          ),
        );
      // 3. plan: the owner's alone (fixp13: will, who takes over, lawyer)
      if (isOwner()) out.push(h('h2', null, "If I can't run the store"));
      if (isOwner() && !expert)
        out.push(
          h(
            'p',
            { class: 'small' },
            "If something happens to you, the store's money, bills and customers still need someone with the right to act. This is who, and where everything is. Only you see this part.",
          ),
        );
      if (isOwner()) out.push(planCard());
      // 4. password manager
      out.push(managerCard());
      return out;
    };
    redraw(openId);
  }

  A.register({
    id: 'access',
    name: 'Keys and access',
    what: "Every account, key and code the store has, who can get in, where each password or key is kept (never the password itself), a checklist when someone leaves, and the plan if the owner can't run the store.",
    tiers: ['manager', 'owner'],
    views: {
      access: { t: 'Keys and access', ic: '🗝️', render: view, min: 'manager', area: 'settings', group: 'This store' },
    },
  });
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => {
    if (t.modules && !t.modules.includes('access')) t.modules.push('access');
  });

  // Things that need you: a leaving checklist with steps left, shared logins someone who left still knows, and the
  // owner's plan when it's empty or a year old.
  if (window.SSAreas)
    SSAreas.needs.push(() => {
      if (!isMgr()) return [];
      leftSweep();
      const m = (S().handmoney || {})[S().site],
        x = m && m.access;
      const out = [];
      if (x)
        (x.leaving || []).forEach(L => {
          const n = (L.steps || stepsFor(L.who)).filter(
            s => !(L.done || {})[s.id] && !(s.id === 'app' && autoApp(L.who)),
          ).length;
          const until = leavingOn(L.who);
          if (n)
            out.push({
              t:
                L.who +
                (until ? ' leaves ' + fmtDay(until) : ' left') +
                ': ' +
                n +
                ' access step' +
                (n > 1 ? 's' : '') +
                ' to do',
              href: '#/access/leave-' + slug(L.who),
              area: 'settings',
              first: true, // wave 4 (zv286): a leaver's access steps lead Needs you until done
            });
        });
      if (isOwner()) {
        const P = (x && x.plan) || {};
        if (!P.successor)
          out.push({ t: "Name who takes over the store if you can't", href: '#/access', area: 'settings' });
        else if (P.reviewed && P.reviewed < isoDay(new Date(Date.now() - 365 * 864e5)))
          out.push({
            t: 'Look over your "If I can\'t run the store" plan (a year old)',
            href: '#/access',
            area: 'settings',
          });
      }
      return out;
    });

  window.SSAccess = { looksSecret, stepsFor, USUAL, leftSweep, leftUndo, door, doorGone };
})();
