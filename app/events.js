// Events and community impact.
// Events: author visits, story times, book clubs, school and library visits, fundraisers, markets. Log each one in a
// minute (date, what, how many came, partners, money raised for a cause). Leads and up can log; everyone sees the list.
// Impact report (manager and owner): one page a shop can hand to a landlord, banker, grant maker or city council.
// It adds up what the app already knows (events, people employed, hours worked, giving) for a quarter or a year.
// Main Street research (Nov 2026): 70% of Main Street owners gave to local causes in 2025, and no shop software we
// found shows that value. Numbers come only from what the shop logged; nothing is estimated or made up.
// Feature 2 (Dec 31, b04): plan an event ahead (#/events/<id>). A plan is an event with plan:true: time, where, places,
// the book, ticket price, who runs it, sign-ups. Saving puts a short line on the Schedule's day note (shifts.dayNote,
// added to a note already there). Sign-ups: anyone can add them at the counter (#/signups, its own module so the front
// desk can open it). PRIVACY: a sign-up's phone or email never goes in 'events' (everyone reads it). It goes in the
// private 'custmem' area (custmem[site].evc[signup id]), which only manager and owner logins receive, so the front desk
// sees names and counts; the person running the event sees the numbers only on a device that has them.
// After the event, "How did it go?" fills the log from the plan (who came from the sign-ups), so nothing is typed twice.
(function () {
  const pad = n => String(n).padStart(2, '0');
  // '18:30' -> '6:30 PM'
  const tShort = t => {
    const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
    if (!m) return '';
    const hr = +m[1];
    return (hr % 12 || 12) + (m[2] === '00' ? '' : ':' + m[2]) + ' ' + (hr < 12 ? 'AM' : 'PM');
  };
  const qtyOf = s => Math.max(1, parseInt(s.qty, 10) || 1);
  const headcount = x => (x.signups || []).reduce((a, s) => a + qtyOf(s), 0);
  // Book club copies: everyone signed up gets a copy; ones already handed over left the shelf.
  const copiesNeed = (x, have) => {
    const signed = headcount(x),
      got = (x.signups || []).filter(s => s.got).reduce((a, s) => a + qtyOf(s), 0),
      still = Math.max(0, signed - got);
    return { signed, got, have: Math.max(0, have || 0), order: Math.max(0, still - Math.max(0, have || 0)) };
  };
  // The short line on the Schedule's day note: "Book club 6:30 PM" (the box there holds 60 letters).
  const noteBit = x => {
    const t = tShort(x.start),
      room = 58 - (t ? t.length + 1 : 0);
    const name = String(x.title || '')
      .replace(/\s+/g, ' ')
      .trim();
    return (name.length > room ? name.slice(0, room - 1).trim() + '…' : name) + (t ? ' ' + t : '');
  };
  const addBit = (note, bit) => (!note ? bit : note.includes(bit) ? note : note + ' · ' + bit);
  const dropBit = (note, bit) =>
    String(note || '')
      .split(' · ')
      .filter(p => p !== bit)
      .join(' · ')
      .trim();
  const remindText = (x, name, store, day) =>
    'Hi' +
    (name ? ' ' + String(name).trim().split(' ')[0] : '') +
    ', a reminder from ' +
    store +
    ': ' +
    x.title +
    ', ' +
    day +
    (x.start ? ' at ' + tShort(x.start) : '') +
    (x.where ? ' (' + x.where + ')' : '') +
    '.' +
    (x.book ? ' The book: ' + x.book + '.' : '') +
    ' See you there!';
  const api = { tShort, headcount, copiesNeed, noteBit, addBit, dropBit, remindText, pad };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, download, toCsv, isoDay, uid } = A;
  const S = () => A.state();
  const LEAD = ['lead', 'manager', 'owner'],
    MGR = ['manager', 'owner'];
  const can = list => list.includes(S().tier);
  const KINDS = {
    author: 'Author signing or visit',
    story: "Story time or kids' event",
    club: 'Book club or group meeting',
    release: 'Book release or launch party',
    school: 'School, library or classroom visit',
    fundraiser: 'Fundraiser or benefit',
    market: 'Market, festival or downtown event',
    workshop: 'Class or workshop',
    opening: 'Opening day or grand opening', // fixp4 (p11)
    other: 'Other',
  };
  const GIVING = 'Donations and sponsorships';
  if (!A.D.EXP_CATS.includes(GIVING)) A.D.EXP_CATS.splice(A.D.EXP_CATS.length - 1, 0, GIVING);
  // The counter's sign-up screen is its own module so the front desk can open it; it starts on wherever Events does.
  Object.values(A.D.BUSINESS_TYPES || {}).forEach(t => {
    if (t.modules && t.modules.includes('events') && !t.modules.includes('eventdesk')) t.modules.push('eventdesk');
  });

  function E() {
    const s = S();
    s.events = s.events || [];
    return s.events;
  }
  const here = () => E().filter(x => x.site === S().site);
  // Security read (Jan 1): a removed event stays as a mark (who, when, what it was) with no store on it, so no list shows it
  // and the database can tell a removal from a wipe (supabase/secure.sql events_keep). Only managers and the owner remove.
  const dropEvent = x => {
    const L = E(),
      i = L.indexOf(x);
    if (i >= 0) L[i] = { id: x.id, gone: { by: A.me(), at: new Date().toISOString() }, was: x };
  };
  const today = () => isoDay(new Date());
  const plans = () => here().filter(x => x.plan);
  const upcoming = () =>
    plans()
      .filter(x => x.date >= today())
      .sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager && (A.demo || !A.myRole || A.RANK[A.myRole] >= A.RANK.manager);
  const runsIt = x => !!(x.run && A.samePerson && A.samePerson(x.run, A.me()));
  // Phones and emails live in the private customer area. Only a manager or owner login can keep them (staff logins
  // never send or receive that area), and only managers, the owner and the person running the event see them.
  const canKeep = () => A.demo || !A.sb || (A.RANK[A.loginRole || A.myRole] || 0) >= A.RANK.manager;
  const seeContacts = x => canKeep() && (isMgr() || runsIt(x));
  const evc = () => {
    const s = S();
    s.custmem = s.custmem || {};
    const m = (s.custmem[s.site] = s.custmem[s.site] || {});
    m.evc = m.evc || {};
    return m.evc;
  };
  const contactOf = id => (((S().custmem || {})[S().site] || {}).evc || {})[id] || null;
  const dayName = d =>
    new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  // "Sat" within the week, "Jan 9" further out
  const shortDay = d =>
    d === today()
      ? 'Today'
      : d <= A.addDays(today(), 6)
        ? dayName(d).split(',')[0]
        : new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timeSay = x =>
    (x.start ? tShort(x.start) + (x.end ? ' to ' + tShort(x.end) : '') : '') +
    (x.where ? (x.start ? ' · ' : '') + x.where : '');
  const team = () =>
    (((S().shifts || {}).team || {})[S().site] || []).filter(p => !p.left && !/\(sample\)/.test(p.n || ''));

  // ---------- the Schedule's day note ----------
  function noteSet(d, fn) {
    const s = S();
    s.shifts = s.shifts || {};
    s.shifts.dayNote = s.shifts.dayNote || {};
    const N = (s.shifts.dayNote[s.site] = s.shifts.dayNote[s.site] || {});
    const t = fn((N[d] && N[d].t) || '');
    if (t) N[d] = Object.assign({}, N[d], { t, by: (N[d] && N[d].by) || A.me(), at: new Date().toISOString() });
    else delete N[d];
  }

  // ---------- plan an event ----------
  function planForm(x) {
    // fixp4 (p11): a store not open yet starts on its opening
    const v = x || { kind: A.openShop && A.openShop.notSelling() ? 'opening' : 'club', price: 0 };
    const f = h(
      'form',
      { class: 'grid g2 evplan' },
      h(
        'label',
        { class: 'f' },
        'Name',
        h('input', {
          type: 'text',
          name: 'title',
          required: true,
          maxlength: '120',
          value: v.title || '',
          placeholder: 'Book club night',
        }),
      ),
      h(
        'label',
        { class: 'f' },
        'Kind',
        h(
          'select',
          { name: 'kind' },
          Object.entries(KINDS).map(([k, t]) => h('option', { value: k, selected: k === v.kind }, t)),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Date',
        h('input', { type: 'date', name: 'date', required: true, value: v.date || '' }),
      ),
      h(
        'div',
        { class: 'row' },
        h('label', { class: 'f' }, 'Starts', h('input', { type: 'time', name: 'start', value: v.start || '' })),
        h('label', { class: 'f' }, 'Ends', h('input', { type: 'time', name: 'end', value: v.end || '' })),
      ),
      h(
        'label',
        { class: 'f' },
        'Where in the store (optional)',
        h('input', { type: 'text', name: 'where', maxlength: '60', value: v.where || '', placeholder: 'Back room' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Places (optional, empty = no limit)',
        h('input', { type: 'number', name: 'cap', min: '0', step: '1', value: v.cap || '' }),
      ),
      h(
        'label',
        { class: 'f' },
        'The book (optional)',
        h('input', { type: 'text', name: 'book', maxlength: '120', value: v.book || '', placeholder: 'Title' }),
      ),
      h(
        'label',
        { class: 'f' },
        'ISBN (optional)',
        h('input', { type: 'text', name: 'isbn', maxlength: '20', inputmode: 'numeric', value: v.isbn || '' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Ticket price ($, 0 = free)',
        h('input', { type: 'text', name: 'price', inputmode: 'decimal', value: String(v.price || 0) }),
      ),
      h(
        'label',
        { class: 'f' },
        'Who runs it',
        h(
          'select',
          { name: 'run' },
          h('option', { value: '' }, 'Not picked yet'),
          team().map(p => h('option', { value: p.n, selected: !!v.run && A.samePerson(p.n, v.run) }, p.n)),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Notes (optional; the team reads these)',
        h('input', { type: 'text', name: 'note', maxlength: '200', value: v.note || '' }),
      ),
      h('button', { class: 'btn', type: 'submit' }, x ? 'Save changes' : 'Save the plan'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        get = k => String(d.get(k) || '').trim();
      const price = A.amt ? A.amt(get('price')) : +get('price') || 0;
      if (!get('title') || !get('date')) return toast('Type a name and pick a date first.');
      if (price == null || isNaN(price) || price < 0)
        return toast('The ticket price should be a number, like 10 or 0.');
      if (get('end') && get('start') && get('end') <= get('start')) return toast('The end time is before the start.');
      const isNew = !x,
        y = x || {
          id: uid(),
          site: S().site,
          plan: true,
          people: 0,
          partners: [],
          raised: 0,
          hours: 0,
          signups: [],
          by: A.me(),
          at: new Date().toISOString(),
        };
      const was = { date: y.date, bit: y.noteBit };
      Object.assign(y, {
        title: get('title'),
        kind: get('kind') || 'other',
        date: get('date'),
        start: get('start'),
        end: get('end'),
        where: get('where'),
        cap: Math.max(0, parseInt(get('cap'), 10) || 0),
        book: get('book'),
        isbn: get('isbn').replace(/[^\dXx]/g, ''),
        price: Math.round((price || 0) * 100) / 100,
        run: get('run'),
        note: get('note'),
      });
      if (was.date && was.bit) noteSet(was.date, t => dropBit(t, was.bit));
      y.noteBit = noteBit(y);
      noteSet(y.date, t => addBit(t, y.noteBit));
      if (isNew) E().push(y);
      A.save();
      toast(
        (isNew ? 'Planned: ' : 'Saved: ') +
          y.title +
          ', ' +
          dayName(y.date) +
          '. "' +
          y.noteBit +
          '" is on the Schedule for that day.',
      );
      if (isNew) location.hash = '#/events/' + y.id;
      else A.route();
    });
    return f;
  }

  function removePlan(x) {
    if (!confirm('Remove "' + x.title + '" and its ' + (x.signups || []).length + ' sign-ups?')) return;
    if (x.date && x.noteBit) noteSet(x.date, t => dropBit(t, x.noteBit));
    if (canKeep()) (x.signups || []).forEach(s => delete evc()[s.id]);
    dropEvent(x);
    A.save();
    toast('Removed: ' + x.title);
    location.hash = '#/events';
  }

  // ---------- sign-ups ----------
  const PAID = { yes: 'Paid', no: 'Not paid yet', door: 'Pays at the door' };
  // A manager (or whoever runs it) adds a phone or email to someone the front desk signed up.
  function addContact(s) {
    const i = h('input', {
      type: 'text',
      maxlength: '80',
      autocomplete: 'off',
      'aria-label': 'Phone or email for ' + s.n,
    });
    const save = () => {
      const c = i.value.trim();
      if (!c) return toast('Type a phone number or an email first.');
      if (!/@/.test(c) && c.replace(/\D/g, '').length < 7) return toast('That phone number looks short. Check it.');
      evc()[s.id] = /@/.test(c) ? { em: c } : { ph: c };
      A.save();
      toast('Saved for ' + s.n + '. It stays private.');
      A.route();
    };
    return h(
      'details',
      { class: 'evaddc small' },
      h('summary', null, 'Add phone or email'),
      h('div', { class: 'row' }, i, h('button', { class: 'btn sm', type: 'button', onclick: save }, 'Save')),
    );
  }
  function signupCard(x) {
    const list = x.signups || (x.signups = []),
      n = headcount(x),
      see = seeContacts(x),
      club = x.kind === 'club',
      paidOn = +x.price > 0;
    const card = h(
      'div',
      { class: 'card evsignups' },
      h('h2', null, 'Sign-ups'),
      h(
        'p',
        { class: 'evcount' },
        h('b', null, n + (n === 1 ? ' person' : ' people')),
        x.cap ? ' of ' + x.cap + ' places' + (n > x.cap ? ' (over by ' + (n - x.cap) + ')' : '') : ' signed up',
        paidOn ? ' · ' + money(x.price) + ' a ticket' : ' · free',
        paidOn && list.length
          ? ' · ' + list.filter(s => s.paid === 'yes').reduce((a, s) => a + qtyOf(s), 0) + ' paid'
          : '',
      ),
    );
    if (list.length)
      card.append(
        h(
          'ul',
          { class: 'evlist' },
          list.map(s => {
            const c = see ? contactOf(s.id) : null;
            return h(
              'li',
              { class: 'evrow' },
              h('b', null, s.n),
              qtyOf(s) > 1 ? ' ×' + qtyOf(s) : '',
              c && (c.ph || c.em) ? h('span', { class: 'small muted' }, ' · ' + (c.ph || c.em)) : null,
              see && !(c && (c.ph || c.em)) ? addContact(s) : null,
              h(
                'div',
                { class: 'row' },
                paidOn
                  ? h(
                      'select',
                      {
                        class: 'evpaid',
                        'aria-label': 'Paid? ' + s.n,
                        onchange: e => {
                          s.paid = e.target.value;
                          A.save();
                          toast(s.n + ': ' + PAID[s.paid]);
                        },
                      },
                      Object.entries(PAID).map(([k, t]) =>
                        h('option', { value: k, selected: (s.paid || 'no') === k }, t),
                      ),
                    )
                  : null,
                club
                  ? h(
                      'label',
                      { class: 'checkrow small' },
                      h('input', {
                        type: 'checkbox',
                        checked: !!s.got,
                        'aria-label': s.n + ' picked up the book',
                        onchange: e => {
                          s.got = e.target.checked;
                          A.save();
                          A.route();
                        },
                      }),
                      'Has the book',
                    )
                  : null,
                // a removed sign-up moves to the event's "out" list (who took it off, when); managers and the owner only
                isMgr()
                  ? h(
                      'button',
                      {
                        class: 'linkbtn small',
                        type: 'button',
                        onclick: () => {
                          x.signups = list.filter(y => y.id !== s.id);
                          const out = Object.assign({}, s, { gone: { by: A.me(), at: new Date().toISOString() } });
                          (x.out = x.out || []).push(out);
                          const kept = canKeep() ? contactOf(s.id) : null;
                          if (kept) delete evc()[s.id];
                          A.save();
                          A.route();
                          A.undoToast('Took ' + s.n + ' off the list.', () => {
                            x.signups.push(s);
                            x.out = (x.out || []).filter(y => y !== out);
                            if (kept) evc()[s.id] = kept;
                            A.save();
                            A.route();
                          });
                        },
                      },
                      'Remove',
                    )
                  : null,
              ),
            );
          }),
        ),
      );
    else card.append(h('p', { class: 'muted small' }, 'Nobody yet. Add each person as they sign up.'));
    if (list.length && !isMgr())
      card.append(h('p', { class: 'small muted' }, 'Added someone by mistake? A manager can take them off.'));
    const keep = canKeep();
    const f = h(
      'form',
      { class: 'grid g2 evadd' },
      h('h3', null, 'Add a sign-up'),
      h('label', { class: 'f' }, 'Name', h('input', { type: 'text', name: 'n', required: true, maxlength: '80' })),
      h(
        'label',
        { class: 'f' },
        'How many',
        h('input', { type: 'number', name: 'qty', min: '1', step: '1', value: '1' }),
      ),
      keep
        ? h(
            'label',
            { class: 'f' },
            'Phone or email (optional, for a reminder)',
            h('input', { type: 'text', name: 'c', maxlength: '80', autocomplete: 'off' }),
          )
        : null,
      paidOn
        ? h(
            'label',
            { class: 'f' },
            'Paid?',
            h(
              'select',
              { name: 'paid' },
              Object.entries(PAID).map(([k, t]) => h('option', { value: k, selected: k === 'no' }, t)),
            ),
          )
        : null,
      h('button', { class: 'btn', type: 'submit' }, 'Add to the list'),
      keep
        ? h(
            'p',
            { class: 'small muted' },
            'Phone numbers stay private: only managers, the owner and whoever runs the event see them.',
          )
        : h(
            'p',
            { class: 'small muted' },
            'Want a reminder? A manager adds their phone or email later, so it stays private.',
          ),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        nm = String(d.get('n') || '')
          .replace(/\s+/g, ' ')
          .trim(),
        qty = Math.max(1, parseInt(d.get('qty'), 10) || 1),
        c = String(d.get('c') || '').trim();
      if (!nm) return toast('Type their name first.');
      if (c && !/@/.test(c) && c.replace(/\D/g, '').length < 7)
        return toast('That phone number looks short. Check it.');
      const s = {
        id: uid(),
        n: nm,
        qty,
        paid: paidOn ? String(d.get('paid') || 'no') : '',
        got: false,
        by: A.me(),
        at: new Date().toISOString(),
      };
      list.push(s);
      if (c && keep) evc()[s.id] = /@/.test(c) ? { em: c } : { ph: c };
      A.save();
      const after = headcount(x);
      toast(
        'Added ' +
          nm +
          (qty > 1 ? ' ×' + qty : '') +
          '. ' +
          after +
          (x.cap ? ' of ' + x.cap : '') +
          ' signed up.' +
          (x.cap && after > x.cap ? ' That is over the places.' : ''),
      );
      A.route();
    });
    card.append(f);
    return card;
  }

  // ---------- book club copies ----------
  const digits = t => String(t || '').replace(/[^\dXx]/g, '');
  const norm = t =>
    String(t || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  function onShelf(x) {
    const inv = ((S().inv || {})[S().site] || []).filter(i => !/\(sample\)/.test(i.t || '') || A.demo);
    const isbn = digits(x.isbn),
      t = norm(x.book);
    return inv
      .filter(i => (isbn ? digits(i.isbn) === isbn : !!t && norm(i.t) === t))
      .reduce((a, i) => a + Math.max(0, +i.have || 0), 0);
  }
  function copiesCard(x) {
    if (x.kind !== 'club' || !(x.book || x.isbn)) return null;
    const c = copiesNeed(x, onShelf(x)),
      line =
        c.order +
        ' × ' +
        (x.book || 'ISBN ' + x.isbn) +
        (x.isbn && x.book ? ' (ISBN ' + x.isbn + ')' : '') +
        ' for ' +
        x.title +
        ', ' +
        dayName(x.date);
    const where = A.viewOn('listorder') ? '#/listorder' : A.viewOn('tobuy') ? '#/tobuy' : '';
    return h(
      'div',
      { class: 'card evcopies' },
      h('h2', null, 'Copies of ' + (x.book || 'the book')),
      h(
        'p',
        null,
        h('b', null, 'Copies needed: ' + c.order),
        ' = ' +
          c.signed +
          ' signed up' +
          (c.got ? ' − ' + c.got + ' have the book' : '') +
          ' − ' +
          c.have +
          ' on the shelf.',
      ),
      c.order
        ? h(
            'div',
            { class: 'row' },
            where && can(LEAD) ? h('a', { class: 'btn sm', href: where }, 'Order them ›') : null,
            h(
              'button',
              { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(line, e.target) },
              'Copy the order line',
            ),
          )
        : h('p', { class: 'small muted' }, 'Enough on the shelf for everyone signed up.'),
      h('p', { class: 'small muted' }, 'Tick "Has the book" on the list when someone picks theirs up.'),
    );
  }

  // ---------- reminders ----------
  function remindCard(x) {
    if (!seeContacts(x) || !(x.signups || []).length) return null;
    const store = A.site().name,
      day = dayName(x.date);
    const rows = x.signups.map(s => {
      const c = contactOf(s.id) || {},
        t = remindText(x, s.n, store, day),
        ph = String(c.ph || '').replace(/[^\d+]/g, '');
      // fixp3 (p08): a "Reminded ✓" tick per person, ticked by Text or Email and by hand, kept with the sign-up
      const tick = h('input', {
        type: 'checkbox',
        checked: s.remAt ? '' : null,
        onchange: () => {
          if (tick.checked) s.remAt = new Date().toISOString();
          else delete s.remAt;
          A.save(true);
        },
      });
      const mark = () => {
        s.remAt = new Date().toISOString();
        tick.checked = true;
        A.save(true);
      };
      return h(
        'li',
        { class: 'evrow' },
        h('b', null, s.n),
        ' ',
        h('label', { class: 'small evreminded' }, tick, ' Reminded ✓'),
        ' ',
        ph.replace(/\D/g, '').length >= 7
          ? h(
              'a',
              { class: 'btn ghost sm', href: 'sms:' + ph + '?&body=' + encodeURIComponent(t), onclick: mark },
              'Text ' + s.n.split(' ')[0],
            )
          : null,
        c.em
          ? h(
              'a',
              {
                class: 'btn ghost sm',
                href:
                  'mailto:' +
                  encodeURIComponent(c.em).replace(/%40/g, '@') +
                  '?subject=' +
                  encodeURIComponent(x.title + ', ' + day) +
                  '&body=' +
                  encodeURIComponent(t),
                onclick: mark,
              },
              'Email ' + s.n.split(' ')[0],
            )
          : null,
        !ph && !c.em ? h('span', { class: 'small muted' }, 'No phone or email.') : null,
      );
    });
    const sample = remindText(x, '', store, day),
      cs = x.signups.map(s => contactOf(s.id) || {}),
      phones = [...new Set(cs.map(c => String(c.ph || '').trim()).filter(p => p.replace(/\D/g, '').length >= 7))],
      emails = [...new Set(cs.map(c => String(c.em || '').trim()).filter(Boolean))];
    return h(
      'details',
      { class: 'card evremind', open: x.date <= A.addDays(today(), 2) },
      h('summary', null, h('b', null, 'Text or email them a reminder')),
      h(
        'p',
        { class: 'small muted' },
        'Each button opens your own texting or email app with this message. Nothing is sent by itself.',
      ),
      h('pre', { class: 'out', tabindex: '0' }, sample),
      h('ul', { class: 'evlist' }, rows),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(sample, e.target) },
          'Copy the message',
        ),
        // fixp3 (p08): to send one group text or email from your own app. Phone numbers: managers and the owner only.
        isMgr() && phones.length
          ? h(
              'button',
              { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(phones.join(', '), e.target) },
              'Copy all numbers (' + phones.length + ')',
            )
          : null,
        emails.length
          ? h(
              'button',
              { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(emails.join(', '), e.target) },
              'Copy all emails (' + emails.length + ')',
            )
          : null,
      ),
    );
  }

  // ---------- after the event: the log, filled from the plan ----------
  function afterCard(x) {
    if (!can(LEAD) || x.date > today()) return null;
    const came = headcount(x);
    const f = h(
      'form',
      { class: 'card grid g2 evafter' },
      h('h2', null, 'How did it go?'),
      h(
        'p',
        { class: 'small muted' },
        'Filled in from the plan. Change what was different, then save. It goes in your community impact report.',
      ),
      h(
        'label',
        { class: 'f' },
        'How many came' + (came ? ' (' + came + ' signed up)' : ''),
        h('input', { type: 'number', name: 'people', min: '0', step: '1', value: String(came) }),
      ),
      h(
        'label',
        { class: 'f' },
        'Sales at the event ($, optional)',
        h('input', { type: 'text', name: 'sales', inputmode: 'decimal', value: '' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Partners (optional)',
        h('input', { type: 'text', name: 'partners', maxlength: '160', placeholder: 'Separate with commas' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Raised or given to a cause ($)',
        h('input', { type: 'number', name: 'raised', min: '0', step: '0.01', value: '0' }),
      ),
      h(
        'label',
        { class: 'f' },
        'Note (optional)',
        h('input', { type: 'text', name: 'note', maxlength: '200', value: x.note || '' }),
      ),
      h('button', { class: 'btn', type: 'submit' }, 'Save how it went'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        sales = A.amt ? A.amt(d.get('sales')) : +d.get('sales') || 0;
      if (sales != null && (isNaN(sales) || sales < 0)) return toast('Sales should be a number, like 240 or empty.');
      Object.assign(x, {
        plan: false,
        loggedAt: new Date().toISOString(),
        people: Math.max(0, parseInt(d.get('people'), 10) || 0),
        sales: sales ? Math.round(sales * 100) / 100 : 0,
        partners: String(d.get('partners') || '')
          .split(',')
          .map(y => y.trim())
          .filter(Boolean),
        raised: Math.round((+d.get('raised') || 0) * 100) / 100,
        note: String(d.get('note') || '').trim(),
      });
      A.save();
      toast('Logged: ' + x.title + ', ' + x.people + ' came. It counts in your impact report.');
      location.hash = '#/events';
    });
    return f;
  }

  function oneView(v, x, back) {
    v.append(
      h('p', { class: 'small' }, h('a', { href: back }, '← All events')),
      head(
        (KINDS[x.kind] || 'Event') + ' · ' + dayName(x.date),
        x.title,
        [timeSay(x), x.run ? 'Run by ' + x.run : '', x.book ? 'Book: ' + x.book : ''].filter(Boolean).join(' · ') ||
          null,
      ),
    );
    if (x.note) v.append(h('p', { class: 'card soft small' }, h('b', null, 'Notes: '), x.note));
    const after = afterCard(x);
    if (after) v.append(after);
    v.append(signupCard(x));
    const cp = copiesCard(x);
    if (cp) v.append(cp);
    const rm = remindCard(x);
    if (rm) v.append(rm);
    if (can(LEAD))
      v.append(
        h(
          'details',
          { class: 'card evedit' },
          h('summary', null, 'Change the plan'),
          planForm(x),
          can(MGR)
            ? h('button', { class: 'linkbtn small', type: 'button', onclick: () => removePlan(x) }, 'Remove this event')
            : null,
        ),
      );
  }

  function planRow(x, base) {
    const n = headcount(x);
    return h(
      'a',
      { class: 'item evitem', href: base + x.id },
      h('b', null, x.title),
      h(
        'span',
        { class: 'small muted' },
        dayName(x.date) +
          (x.start ? ' ' + tShort(x.start) : '') +
          ' · ' +
          n +
          (x.cap ? ' of ' + x.cap : '') +
          ' signed up' +
          (x.date < today() ? ' · How did it go? Log it ›' : ' ›'),
      ),
    );
  }

  function eventsView(v) {
    const id = A.param && A.param(),
      one = id && here().find(x => x.id === id && x.plan);
    if (one) return oneView(v, one, '#/events');
    v.append(
      head(
        'Community · ' + A.site().name,
        'Events',
        'Plan what is coming, take sign-ups, then log how it went. It adds up into your community impact report.',
      ),
    );
    const due = plans().filter(x => x.date < today()),
      up = upcoming();
    if (due.length || up.length)
      v.append(
        h(
          'div',
          { class: 'card evcoming' },
          h('h2', null, 'Coming up'),
          h(
            'div',
            { class: 'list' },
            due.map(x => planRow(x, '#/events/')),
            up.map(x => planRow(x, '#/events/')),
          ),
        ),
      );
    if (can(LEAD)) {
      v.append(
        h(
          'details',
          { class: 'card evnew', open: id === 'plan' },
          h('summary', null, h('b', null, '+ Plan an event ahead'), ' (sign-ups, reminders, copies to order)'),
          planForm(null),
        ),
      );
      const f = h(
        'form',
        { class: 'card grid g2' },
        h('h2', null, 'Log an event'),
        due.length
          ? h(
              'p',
              { class: 'small' },
              'Planned it here? Open it under Coming up instead: the log fills in from the plan.',
            )
          : null,
        h(
          'label',
          { class: 'f' },
          'Date',
          h('input', { type: 'date', name: 'date', value: isoDay(new Date()), required: true }),
        ),
        h(
          'label',
          { class: 'f' },
          'Kind',
          h(
            'select',
            { name: 'kind' },
            Object.entries(KINDS).map(([k, t]) => h('option', { value: k }, t)),
          ),
        ),
        h(
          'label',
          { class: 'f' },
          'What it was',
          h('input', {
            type: 'text',
            name: 'title',
            required: true,
            maxlength: '120',
            placeholder: 'Author talk with a local writer',
          }),
        ),
        h(
          'label',
          { class: 'f' },
          'How many came',
          h('input', { type: 'number', name: 'people', min: '0', step: '1', value: '0' }),
        ),
        h(
          'label',
          { class: 'f' },
          'Partners (school, library, nonprofit, other shops)',
          h('input', { type: 'text', name: 'partners', maxlength: '160', placeholder: 'Separate with commas' }),
        ),
        h(
          'label',
          { class: 'f' },
          'Raised or given to a cause ($)',
          h('input', { type: 'number', name: 'raised', min: '0', step: '0.01', value: '0' }),
        ),
        h(
          'label',
          { class: 'f' },
          'Volunteer or staff hours given (optional)',
          h('input', { type: 'number', name: 'hours', min: '0', step: '0.5', value: '0' }),
        ),
        h('label', { class: 'f' }, 'Note (optional)', h('input', { type: 'text', name: 'note', maxlength: '200' })),
        h('button', { class: 'btn', type: 'submit' }, 'Save event'),
      );
      f.addEventListener('submit', e => {
        e.preventDefault();
        const d = new FormData(f);
        E().push({
          id: uid(),
          site: S().site,
          date: d.get('date'),
          kind: d.get('kind'),
          title: String(d.get('title')).trim(),
          people: Math.max(0, parseInt(d.get('people'), 10) || 0),
          partners: String(d.get('partners') || '')
            .split(',')
            .map(x => x.trim())
            .filter(Boolean),
          raised: Math.round((+d.get('raised') || 0) * 100) / 100,
          hours: Math.max(0, +d.get('hours') || 0),
          note: String(d.get('note') || '').trim(),
          by: A.me(),
        });
        A.save();
        toast('Event saved');
        A.route();
      });
      v.append(f);
    }
    const list = here()
      .filter(x => !x.plan)
      .sort((a, b) => b.date.localeCompare(a.date));
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Logged events'),
        list.length
          ? h(
              'div',
              { class: 'list' },
              list.map(x =>
                h(
                  'div',
                  { class: 'item' },
                  h('b', null, x.title),
                  h(
                    'span',
                    { class: 'small muted' },
                    A.fmtDate(x.date) +
                      ' · ' +
                      (KINDS[x.kind] || x.kind) +
                      (x.people ? ' · ' + x.people + ' came' : '') +
                      (x.partners.length ? ' · with ' + x.partners.join(', ') : '') +
                      (x.raised ? ' · raised ' + money(x.raised) : '') +
                      (x.sales ? ' · sales ' + money(x.sales) : ''),
                  ),
                  x.note ? h('span', { class: 'small' }, x.note) : null,
                  can(MGR)
                    ? h(
                        'div',
                        { class: 'row' },
                        h(
                          'button',
                          {
                            class: 'linkbtn',
                            type: 'button',
                            onclick: () => {
                              if (canKeep()) (x.signups || []).forEach(s => delete evc()[s.id]); // a logged plan's private phones go too
                              dropEvent(x);
                              A.save();
                              A.route();
                            },
                          },
                          'Remove',
                        ),
                      )
                    : null,
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'No events logged yet. Even a small story time counts.'),
      ),
    );
  }

  // ---------- impact report ----------
  function range(which) {
    const t = isoDay(new Date()),
      y = +t.slice(0, 4),
      q = Math.floor((+t.slice(5, 7) - 1) / 3);
    const qs = (yy, qq) => yy + '-' + String(qq * 3 + 1).padStart(2, '0') + '-01';
    if (which === 'lastq') {
      const yy = q ? y : y - 1,
        qq = q ? q - 1 : 3;
      return { from: qs(yy, qq), to: qq === 3 ? yy + 1 + '-01-01' : qs(yy, qq + 1), name: 'Q' + (qq + 1) + ' ' + yy };
    }
    if (which === 'year') return { from: y + '-01-01', to: y + 1 + '-01-01', name: String(y) + ' so far' };
    if (which === 'lastyear') return { from: y - 1 + '-01-01', to: y + '-01-01', name: String(y - 1) };
    return { from: qs(y, q), to: q === 3 ? y + 1 + '-01-01' : qs(y, q + 1), name: 'Q' + (q + 1) + ' ' + y + ' so far' };
  }
  function numbers(r) {
    const site = S().site,
      inR = d => d && d >= r.from && d < r.to;
    const ev = here().filter(x => !x.plan && inR(x.date)); // a plan counts once it is logged
    const people = ev.reduce((a, x) => a + x.people, 0),
      raised = ev.reduce((a, x) => a + x.raised, 0),
      given = ev.reduce((a, x) => a + (x.hours || 0), 0);
    const partners = [...new Set(ev.flatMap(x => x.partners))].sort();
    const byKind = {};
    ev.forEach(x => (byKind[x.kind] = (byKind[x.kind] || 0) + 1));
    const gifts = (S().exp || [])
      .filter(x => x.site === site && x.cat === GIVING && inR(x.date))
      .reduce((a, x) => a + (+x.amt || 0), 0);
    const sh = S().shifts || {},
      team = ((sh.team || {})[site] || []).filter(p => !/\(sample\)/.test(p.n || ''));
    const worked = {};
    ((sh.punches || {})[site] || []).forEach(p => {
      const d = (p.in || '').slice(0, 10);
      if (!inR(d) || !p.out || (window.SSShifts && SSShifts.minutesOf && !SSShifts.minutesOf(p))) return; // fixw38: 0 h ("Not a real shift")
      worked[p.who] =
        (worked[p.who] || 0) +
        Math.max(0, (new Date(p.out) - new Date(p.in)) / 36e5 - ((p.brk || 0) >= 30 ? p.brk / 60 : 0));
    });
    const hours = Object.values(worked).reduce((a, b) => a + b, 0);
    const vendors = (((S().people || {}).vendors || {})[site] || []).filter(x => x.status === 'Active');
    const local = vendors.filter(x => x.local);
    const asked = ((S().voice || {}).cust || []).filter(x => x.site === site && inR(x.at)).length;
    return {
      ev,
      people,
      raised,
      given,
      partners,
      byKind,
      gifts,
      team: team.length,
      paid: Object.keys(worked).length,
      hours,
      vendors: vendors.length,
      local: local.map(x => x.name),
      asked,
    };
  }
  function summaryText(n, r) {
    const store = A.site().name,
      L = [];
    L.push(store + ': community impact, ' + r.name);
    L.push('');
    if (n.ev.length)
      L.push(
        'We hosted ' +
          n.ev.length +
          ' event' +
          (n.ev.length === 1 ? '' : 's') +
          ' with ' +
          n.people +
          ' people attending' +
          (n.partners.length
            ? ', working with ' +
              n.partners.length +
              ' local partner' +
              (n.partners.length === 1 ? '' : 's') +
              ' (' +
              n.partners.join(', ') +
              ')'
            : '') +
          '.',
      );
    if (n.raised || n.gifts)
      L.push(
        'We raised or gave ' +
          money(n.raised + n.gifts) +
          ' for local causes' +
          (n.raised && n.gifts
            ? ' (' + money(n.raised) + ' at events, ' + money(n.gifts) + ' in donations and sponsorships)'
            : '') +
          '.',
      );
    if (n.given) L.push('Our team gave ' + Math.round(n.given) + ' hours to community events.');
    if (n.paid || n.team)
      L.push(
        'We employed ' +
          (n.paid || n.team) +
          ' ' +
          ((n.paid || n.team) === 1 ? 'person' : 'people') +
          (n.hours ? ', who worked ' + Math.round(n.hours).toLocaleString() + ' paid hours here' : '') +
          '.',
      );
    if (n.local.length)
      L.push(
        'We buy from ' +
          n.local.length +
          ' local or regional supplier' +
          (n.local.length === 1 ? '' : 's') +
          ': ' +
          n.local.join(', ') +
          '.',
      );
    if (n.asked) L.push('Customers made ' + n.asked + ' requests we logged and used to decide what to carry.');
    L.push('');
    L.push('All figures come from our own store records.');
    return L.join('\n');
  }
  function impactView(v) {
    v.append(
      head(
        'Community · ' + A.site().name,
        'Community impact report',
        'What your shop gives back, in numbers you can hand to a landlord, banker, grant maker or the city.',
      ),
    );
    if (!can(MGR)) {
      v.append(h('div', { class: 'card' }, 'Store managers and the owner see this report.'));
      return;
    }
    const which = S().impactRange || 'quarter',
      r = range(which),
      n = numbers(r);
    v.append(
      h(
        'div',
        { class: 'card' },
        h(
          'label',
          { class: 'f' },
          'Period',
          h(
            'select',
            {
              onchange: e => {
                S().impactRange = e.target.value;
                A.save(true);
                A.route();
              },
            },
            [
              ['quarter', 'This quarter'],
              ['lastq', 'Last quarter'],
              ['year', 'This year'],
              ['lastyear', 'Last year'],
            ].map(([k, t]) => h('option', { value: k, selected: k === which }, t)),
          ),
        ),
      ),
    );
    const stat = (b, t) => h('div', { class: 'card stat' }, h('b', null, b), h('span', null, t));
    v.append(
      h(
        'div',
        { class: 'grid g3' },
        stat(String(n.ev.length), 'events hosted'),
        stat(String(n.people), 'people attended'),
        stat(String(n.partners.length), 'local partners'),
        stat(money(n.raised + n.gifts), 'raised or given locally'),
        stat(String(n.paid || n.team), 'people employed'),
        stat(Math.round(n.hours).toLocaleString(), 'paid hours worked here'),
      ),
    );
    const text = summaryText(n, r);
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Ready to share'),
        h('pre', { class: 'out', tabindex: '0' }, text),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn', type: 'button', onclick: e => A.copy(text, e.target) }, 'Copy the summary'),
          h(
            'button',
            {
              class: 'btn ghost',
              type: 'button',
              onclick: () =>
                download(
                  'community-impact-' + r.name.replace(/\W+/g, '-').toLowerCase() + '.csv',
                  'text/csv',
                  toCsv([
                    ['Date', 'Event', 'Kind', 'Attended', 'Partners', 'Raised', 'Hours given'],
                    ...n.ev.map(x => [
                      x.date,
                      x.title,
                      KINDS[x.kind] || x.kind,
                      x.people,
                      x.partners.join('; '),
                      x.raised.toFixed(2),
                      x.hours || 0,
                    ]),
                  ]),
                ),
            },
            'Download events (.csv)',
          ),
        ),
        h(
          'p',
          { class: 'small muted' },
          'Add donations under Expenses with the category "' +
            GIVING +
            '". Mark local suppliers under Vendors. Paste the summary into a letter, a grant form or your newsletter.',
        ),
      ),
    );
    const kinds = Object.entries(n.byKind).sort((a, b) => b[1] - a[1]);
    if (kinds.length)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Events by kind'),
          h(
            'ul',
            null,
            kinds.map(([k, c]) => h('li', null, (KINDS[k] || k) + ': ' + c)),
          ),
        ),
      );
  }

  A.register({
    id: 'events',
    name: 'Events and community impact',
    what: 'Plan events with sign-ups and reminders, log partners and giving, and get a community impact report to share with your landlord, bank, grant makers or the city.',
    tiers: ['lead', 'manager', 'owner'],
    views: {
      events: { t: 'Events', ic: '🎉', render: eventsView },
      impact: { t: 'Community impact', ic: '🌳', render: impactView, min: 'manager' },
    },
  });

  // ---------- the counter: sign-ups for anyone (#/signups, #/signups/<id>) ----------
  function signupsView(v) {
    const id = A.param && A.param(),
      one = id && plans().find(x => x.id === id);
    if (!A.modOn('events')) {
      v.append(
        head('Events', 'Event sign-ups', null),
        h('p', { class: 'card' }, 'Events are turned off for this store.'),
      );
      return;
    }
    if (one) return oneView(v, one, '#/signups');
    v.append(
      head(
        'Events · ' + A.site().name,
        'Event sign-ups',
        'Someone wants a place at an event? Open it and add their name.',
      ),
    );
    const up = upcoming();
    v.append(
      h(
        'div',
        { class: 'card' },
        up.length
          ? h(
              'div',
              { class: 'list' },
              up.map(x => planRow(x, '#/signups/')),
            )
          : h('p', { class: 'muted' }, 'No events planned yet. A manager plans them under Events.'),
      ),
    );
  }
  A.register({
    id: 'eventdesk',
    name: 'Event sign-ups at the counter',
    what: 'Anyone at the counter can add a customer to a planned event. Phone numbers stay with managers and the owner.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: { signups: { t: 'Event sign-ups', ic: '🎟️', render: signupsView, hidden: true, area: 'grow' } },
  });
  // Front desk: a tile only while an event is coming up, with the next one on it.
  // fixp3 (p08): the next 60 days (a book club a month away couldn't be signed up for at the counter). The front desk
  // Menu has it whenever any event is planned (shell.js menuGate).
  const soon = () => (A.modOn('events') ? upcoming().filter(x => x.date <= A.addDays(today(), 60)) : []);
  A.tileGate.signups = () => soon().length > 0;
  if (A.menuGate) A.menuGate.signups = () => A.modOn('events') && upcoming().length > 0;
  A.badges.signups = () => {
    const x = soon()[0];
    if (!x) return null;
    return {
      t: shortDay(x.date) + ': ' + x.title + ' · ' + headcount(x) + ' signed up',
      hot: x.date === today(),
    };
  };
  // Today (managers and the owner): "Remind me" 2 days before; leads and up: a past plan waits to be logged.
  if (window.SSAreas && SSAreas.needs)
    SSAreas.needs.push(() => {
      if (!can(LEAD) || !A.viewOn('events')) return [];
      const out = [],
        t = today();
      plans()
        .filter(x => x.date < t)
        .slice(0, 2)
        .forEach(x =>
          out.push({
            t: 'How did ' + x.title + ' go? Log it (filled in from the plan)',
            href: '#/events/' + x.id,
            area: 'grow',
          }),
        );
      if (isMgr())
        upcoming()
          .filter(x => x.date <= A.addDays(t, 2))
          .forEach(x => {
            const left = (x.signups || []).filter(s => !s.remAt).length,
              when = x.date === t ? 'today' : shortDay(x.date);
            if (left)
              out.push({
                t: 'Remind me: ' + x.title + ' is ' + when + '. Text the ' + left + ' signed up ›',
                href: '#/events/' + x.id,
                area: 'grow',
                first: true, // a reminder only helps before the day
              });
          });
      return out;
    });
  if (A.addScreenTips)
    A.addScreenTips({
      signups:
        'Open the event, type the name and how many, tap Add. Paid and "Has the book" can change later. Phone numbers stay with managers.',
    });
  A.ownerHooks.push(v => {
    const r = range('quarter'),
      n = numbers(r);
    if (!n.ev.length) return;
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Community this quarter'),
        h(
          'p',
          null,
          n.ev.length +
            ' events, ' +
            n.people +
            ' people' +
            (n.raised + n.gifts ? ', ' + money(n.raised + n.gifts) + ' given' : '') +
            '. ',
          h('a', { href: '#/impact' }, 'See the impact report'),
        ),
      ),
    );
  });
})();
