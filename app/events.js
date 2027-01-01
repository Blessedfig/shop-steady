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
  // fixp6 (p15): copies a party wants at a signing or launch (1 a party unless changed; a party of 2 may want 1)
  const wantOf = s => (s.want == null || s.want === '' ? 1 : Math.max(0, parseInt(s.want, 10) || 0));
  // Book club copies: everyone signed up gets a copy; ones already handed over left the shelf.
  // fixp6 (p15): any other event with a book: the copies each party wants, minus the shelf.
  const copiesNeed = (x, have) => {
    const club = !x.kind || x.kind === 'club',
      signed = club ? headcount(x) : (x.signups || []).reduce((a, s) => a + wantOf(s), 0),
      got = club ? (x.signups || []).filter(s => s.got).reduce((a, s) => a + qtyOf(s), 0) : 0,
      still = Math.max(0, signed - got);
    return {
      signed,
      got,
      have: Math.max(0, have || 0),
      order: Math.max(0, still - Math.max(0, have || 0)),
      want: !club,
    };
  };
  // fixp6 (p15): who came = ticked "Here" + walk-ins, once anyone is ticked or a walk-in added; else the sign-ups
  const hereCount = x => (x.signups || []).filter(s => s.here).reduce((a, s) => a + qtyOf(s), 0);
  const walkCount = x => (x.walk || []).reduce((a, s) => a + qtyOf(s), 0);
  const cameGuess = x => (hereCount(x) || walkCount(x) ? hereCount(x) + walkCount(x) : headcount(x));
  const phone10 = c =>
    String(c || '')
      .replace(/\D/g, '')
      .slice(-10);
  // the event has started (local time); no start time = the start of its day
  const started = (x, now) => (now || new Date()) >= new Date(x.date + 'T' + (x.start || '00:00') + ':00');
  // The short line on the Schedule's day note: "Book club 6:30 PM" (the box there holds 60 letters).
  const noteBit = x => {
    const t = tShort(x.start),
      room = 58 - (t ? t.length + 1 : 0);
    const name = String(x.title || '')
      .replace(/\s+/g, ' ')
      .trim();
    return (name.length > room ? name.slice(0, room - 1).trim() + '…' : name) + (t ? ' ' + t : '');
  };
  // fixp7 (p17): the days of a repeating event, the first day included. fixp8 (p17): at most 52 weekly or every 2
  // weeks (a year of story times), 12 monthly.
  // rep: 'week' | '2week' | 'month' (the same weekday: the 3rd Tuesday; a 5th one becomes the last one that month)
  const repCap = rep => (rep === 'month' ? 12 : 52);
  const repDates = (start, rep, count, until) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start || '');
    if (!m) return [];
    const y = +m[1],
      mo = +m[2] - 1,
      d = +m[3],
      iso = t => t.toISOString().slice(0, 10),
      first = new Date(Date.UTC(y, mo, d)),
      nth = Math.ceil(d / 7),
      cap = repCap(rep),
      max = Math.min(cap, Math.max(1, parseInt(count, 10) || (until ? cap : 1))),
      out = [];
    for (let i = 0; out.length < max && i < cap; i++) {
      let t;
      if (rep === 'month') {
        const one = new Date(Date.UTC(y, mo + i, 1)),
          shift = (first.getUTCDay() - one.getUTCDay() + 7) % 7;
        t = new Date(Date.UTC(y, mo + i, 1 + shift + (nth - 1) * 7));
        if (t.getUTCMonth() !== one.getUTCMonth()) t = new Date(t.getTime() - 7 * 864e5);
      } else t = new Date(first.getTime() + i * (rep === '2week' ? 14 : rep === 'week' ? 7 : 0) * 864e5);
      if (!rep || rep === 'no') return [start];
      if (until && iso(t) > until) break;
      out.push(iso(t));
    }
    return out;
  };
  // the day and time a reminder was sent for: '2027-01-02 18:30'
  const whenKey = x => (x.date || '') + ' ' + (x.start || '');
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
  const api = {
    tShort,
    headcount,
    copiesNeed,
    wantOf,
    cameGuess,
    phone10,
    started,
    noteBit,
    addBit,
    dropBit,
    whenKey,
    repDates,
    repCap,
    remindText,
    pad,
  };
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
    sale: 'Sale or promotion', // fixp9 (p22): a trade-in week, a sale
    offsite: 'Off-site sale or book fair', // fixp16 (p35): selling away from the store (a school book fair, a market)
    other: 'Other',
  };
  // fixp16 (p35): a sale or an off-site sale has no sign-ups, tickets or places
  const noSign = k => k === 'sale' || k === 'offsite';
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
  // fixp10 (security read v453): "was" keeps only what it was and its counts: no sign-up names or contacts, no one's name
  // but the remover's (gone.by). The server cuts it the same way (secure.sql event_was).
  const wasOf = x => {
    const w = { id: x.id, title: x.title, date: x.date, kind: x.kind };
    if (typeof x.people === 'number') w.people = x.people;
    if (typeof x.cap === 'number') w.cap = x.cap;
    if (Array.isArray(x.signups)) w.nSign = x.signups.length;
    if (Array.isArray(x.walk)) w.nWalk = x.walk.length;
    return w;
  };
  const dropEvent = x => {
    const L = E(),
      i = L.indexOf(x);
    if (i >= 0) L[i] = { id: x.id, gone: { by: A.me(), at: new Date().toISOString() }, was: wasOf(x) };
  };
  const today = () => isoDay(new Date());
  const plans = () => here().filter(x => x.plan);
  const byTime = (a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || ''));
  const upcoming = () =>
    plans()
      .filter(x => lastDay(x) >= today())
      .sort(byTime);
  // fixp9 (p20): the door's list: today's events stay on it after they are logged (late arrivals, walk-ins)
  const door = () =>
    here()
      .filter(x => (x.plan ? lastDay(x) >= today() : x.date <= today() && lastDay(x) >= today()))
      .sort(byTime);
  const isMgr = () => A.RANK[S().tier] >= A.RANK.manager && (A.demo || !A.myRole || A.RANK[A.myRole] >= A.RANK.manager);
  const runsIt = x => !!(x.run && A.samePerson && A.samePerson(x.run, A.me()));
  // Phones and emails live in the private customer area. Only a manager or owner login can keep them (staff logins
  // never send or receive that area), and only managers and the owner see them.
  const canKeep = () => A.demo || !A.sb || (A.RANK[A.loginRole || A.myRole] || 0) >= A.RANK.manager;
  // fixp10 (p21): below manager (View as, a shared device) never shows a number, only "phone on file"
  const seeContacts = () => canKeep() && isMgr();
  // fixp8 (p20): a Front desk login: the server keeps its walk-ins and takes its log only for the event it runs
  const deskLogin = () => !A.demo && !!A.sb && (A.RANK[A.loginRole || A.myRole] || 1) < A.RANK.lead;
  const logOk = x => can(LEAD) || (runsIt(x) && (!deskLogin() || A.samePerson(x.run, A.myName || '')));
  const evc = () => {
    const s = S();
    s.custmem = s.custmem || {};
    const m = (s.custmem[s.site] = s.custmem[s.site] || {});
    m.evc = m.evc || {};
    return m.evc;
  };
  // fixp9 (p20): the offline waiting list counts these ("Event sign-ups: 2 Here ticks, 1 walk-in"), never names
  const tally = u => A.offline && A.offline.tally && A.offline.tally('Event sign-ups', u);
  const contactOf = id => (((S().custmem || {})[S().site] || {}).evc || {})[id] || null;
  const dayName = d =>
    new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  // "Sat" within the week, "Jan 9" further out
  const shortDay = d =>
    d === today()
      ? 'Today'
      : d === A.addDays(today(), 1)
        ? 'Tomorrow' // fixp7 (p15)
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
  // fixp9 (p22): "Runs until" (x.endDate): one event over several days, on each day's Schedule note. Up to 31 days.
  const lastDay = x => (x.endDate && x.endDate > x.date ? x.endDate : x.date);
  const spanDays = x => {
    const out = [x.date];
    while (out.length < 31 && out[out.length - 1] < lastDay(x)) out.push(A.addDays(out[out.length - 1], 1));
    return out;
  };
  const spanSet = (x, fn) => spanDays(x).forEach(d => noteSet(d, fn));
  // "Jan 11-17", "Jan 30-Feb 2", or one day
  const spanSay = x => {
    const a = new Date(x.date + 'T12:00:00'),
      b = new Date(lastDay(x) + 'T12:00:00'),
      m = t => t.toLocaleDateString('en-US', { month: 'short' });
    if (lastDay(x) === x.date) return m(a) + ' ' + a.getDate();
    return m(a) + ' ' + a.getDate() + '-' + (m(a) === m(b) ? '' : m(b) + ' ') + b.getDate();
  };

  // ---------- plan an event ----------
  let shutEdit = '',
    justPlanned = null;
  const shortDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  // fixp7 (p17): "Repeats" on a new plan: weekly, every 2 weeks or monthly (the same weekday). fixp8 (p17): up to 52
  // weekly, 12 monthly; the book goes on the first date only unless "Same book every time?" is ticked
  function repBox() {
    return h(
      'details',
      { class: 'evrep' },
      // fixp12 (p21): inside the closed "+ Plan an event ahead" fold its words weren't read ("summary"): named here too
      h('summary', { title: 'Repeats? (every week, every month)' }, 'Repeats? (every week, every month)'),
      h(
        'div',
        { class: 'row' },
        h(
          'label',
          { class: 'f' },
          'Repeats',
          h(
            'select',
            { name: 'rep' },
            h('option', { value: 'no', selected: true }, 'No'),
            h('option', { value: 'week' }, 'Every week'),
            h('option', { value: '2week' }, 'Every 2 weeks'),
            h('option', { value: 'month' }, 'Every month (same weekday, like the 3rd Tuesday)'),
          ),
        ),
        h(
          'label',
          { class: 'f' },
          h('span', { class: 'evrepmax' }, 'How many times (up to 52)'),
          h('input', { type: 'number', name: 'reps', min: '1', max: '52', step: '1', value: '4' }),
        ),
        h('label', { class: 'f' }, 'Or until (optional)', h('input', { type: 'date', name: 'until' })),
      ),
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'samebook' }),
        h('span', null, 'Same book every time? (If not, the later ones start with no book.)'),
      ),
      h('p', { class: 'small muted evrepdays', role: 'status' }),
    );
  }
  function planForm(x) {
    // fixp4 (p11): a store not open yet starts on its opening. fixp6 (p15): else no kind until one is picked (a signing
    // saved as a book club by mistake)
    // fixp10 (p22): "Plan it as an event" from the buying rules (usedin.js) fills in the name, kind, days and note
    const pre = !x && A.evPre && Date.now() - A.evPre.at < 30 * 6e4 ? A.evPre : null;
    const v = x || pre || { kind: A.openShop && A.openShop.notSelling() ? 'opening' : '', price: 0 };
    const f = h(
      'form',
      { class: 'grid g2 evplan' },
      pre
        ? h(
            'p',
            { class: 'small msg evpre' },
            'Filled in from the buying rules. Check it, tap Save the plan, then Tell the team.',
          )
        : null,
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
          v.kind ? null : h('option', { value: '', selected: true }, 'Pick a kind'),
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
        'label',
        { class: 'f' },
        'Runs until (optional, for more than one day)',
        h('input', { type: 'date', name: 'endDate', value: v.endDate || '' }),
      ),
      h(
        'div',
        { class: 'row' },
        h('label', { class: 'f' }, 'Starts', h('input', { type: 'time', name: 'start', value: v.start || '' })),
        h('label', { class: 'f' }, 'Ends', h('input', { type: 'time', name: 'end', value: v.end || '' })),
      ),
      x ? null : repBox(),
      h(
        'label',
        { class: 'f' },
        h('span', { class: 'evwhere' }, 'Where in the store (optional)'),
        h('input', { type: 'text', name: 'where', maxlength: '60', value: v.where || '', placeholder: 'Back room' }),
      ),
      // fixp16 (p35): an off-site sale: the partner and their share of the sales, and who goes (more than one person)
      h(
        'label',
        { class: 'f evfair' },
        'Partner (optional)',
        h('input', {
          type: 'text',
          name: 'partner',
          maxlength: '60',
          value: v.partner || '',
          placeholder: 'The school PTO',
        }),
      ),
      h(
        'label',
        { class: 'f evfair' },
        "Partner's share of sales (%, optional)",
        h('input', { type: 'text', name: 'share', inputmode: 'decimal', value: v.share ? String(v.share) : '' }),
      ),
      team().length
        ? h(
            'fieldset',
            { class: 'f evfair evcrew' },
            h('legend', null, 'Who goes (optional)'),
            team().map(p =>
              h(
                'label',
                { class: 'checkrow' },
                h('input', {
                  type: 'checkbox',
                  name: 'crew',
                  value: p.n,
                  checked: (v.crew || []).some(n => A.samePerson(n, p.n)) || null,
                }),
                h('span', null, p.n),
              ),
            ),
          )
        : null,
      h(
        'label',
        { class: 'f evnosale' },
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
        { class: 'f evnosale' },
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
      // fixp7 (p17): typing in a binder of events: save and stay on an empty form
      x ? null : h('button', { class: 'btn ghost', type: 'submit', name: 'again' }, 'Save and plan another'),
    );
    // fixp7 (p17): the days it repeats on, shown as the boxes change
    const repSay = () => {
      const box = f.querySelector('.evrep');
      if (!box) return [];
      const rep = f.elements.rep.value,
        u = f.elements.until.value,
        cap = repCap(rep);
      f.elements.reps.max = String(cap);
      box.querySelector('.evrepmax').textContent = 'How many times (up to ' + cap + ')';
      const L = rep !== 'no' ? repDates(f.elements.date.value, rep, u ? '' : f.elements.reps.value, u) : [];
      box.querySelector('.evrepdays').textContent = L.length
        ? L.length +
          (L.length === 1 ? ' event: ' : ' events: ') +
          (L.length > 8
            ? L.slice(0, 4).map(shortDate).join(', ') + ' … ' + L.slice(-2).map(shortDate).join(', ')
            : L.map(shortDate).join(', '))
        : rep !== 'no'
          ? 'Pick the first date.'
          : '';
      return L;
    };
    // fixp10 (p22): a sale has no sign-ups, tickets or places
    const saleSay = () => {
      const k = f.elements.kind.value;
      f.querySelectorAll('.evnosale').forEach(l => {
        l.hidden = noSign(k);
      });
      f.querySelectorAll('.evfair').forEach(l => {
        l.hidden = k !== 'offsite';
      });
      f.querySelector('.evwhere').textContent =
        k === 'offsite' ? 'Where (the place and address)' : 'Where in the store (optional)';
      f.elements.where.placeholder = k === 'offsite' ? 'School gym, 12 Oak St' : 'Back room';
    };
    saleSay();
    f.addEventListener('change', saleSay);
    f.addEventListener('input', repSay);
    f.addEventListener('change', repSay);
    f.addEventListener('toggle', repSay, true);
    f.addEventListener('submit', e => {
      e.preventDefault();
      const again = !!(e.submitter && e.submitter.name === 'again');
      const d = new FormData(f),
        get = k => String(d.get(k) || '').trim();
      const sale = noSign(get('kind')),
        price = sale ? 0 : A.amt ? A.amt(get('price')) : +get('price') || 0;
      if (!get('title') || !get('date')) return toast('Type a name and pick a date first.');
      if (!get('kind')) return toast('Pick a kind first.');
      const share = get('kind') === 'offsite' && get('share') ? A.amt(get('share')) : 0;
      if (share == null || isNaN(share) || share < 0 || share > 100)
        return toast("The partner's share is a percent, like 20.");
      if (price == null || isNaN(price) || price < 0)
        return toast('The ticket price should be a number, like 10 or 0.');
      if (get('end') && get('start') && get('end') <= get('start')) return toast('The end time is before the start.');
      if (get('endDate') && get('endDate') < get('date')) return toast('"Runs until" is before the first day.');
      if (get('endDate') && A.addDays(get('date'), 30) < get('endDate'))
        return toast('"Runs until" can be up to 31 days.');
      if (!x && get('endDate') > get('date') && get('rep') !== 'no')
        return toast('An event that runs several days can\'t repeat too. Clear "Runs until" or "Repeats".');
      if (!x && get('rep') !== 'no' && get('until') && get('until') < get('date'))
        return toast('The "until" day is before the first date.');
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
      const was = {
        date: y.date,
        endDate: y.endDate,
        start: y.start,
        bit: y.noteBit,
        at: y.kind === 'offsite' ? placeOf(y) : '',
      };
      Object.assign(y, {
        title: get('title'),
        kind: get('kind') || 'other',
        date: get('date'),
        endDate: get('endDate') > get('date') ? get('endDate') : '',
        start: get('start'),
        end: get('end'),
        where: get('where'),
        cap: sale ? 0 : Math.max(0, parseInt(get('cap'), 10) || 0),
        book: get('book'),
        isbn: get('isbn').replace(/[^\dXx]/g, ''),
        price: Math.round((price || 0) * 100) / 100,
        run: get('run'),
        note: get('note'),
      });
      // fixp16 (p35): only an off-site sale keeps a partner, a share and who goes
      if (y.kind === 'offsite')
        Object.assign(y, {
          partner: get('partner'),
          share: Math.round(share * 100) / 100,
          crew: d.getAll('crew').map(String),
        });
      else ['partner', 'share', 'crew'].forEach(k => delete y[k]);
      if (was.date && was.bit) spanSet(was, t => dropBit(t, was.bit));
      // a log typed in after the fact (no plan) never goes on the Schedule
      if (y.plan || was.bit) {
        y.noteBit = noteBit(y);
        spanSet(y, t => addBit(t, y.noteBit));
      }
      // fixp6 (p15): a reminder sent with the old day or time is out of date: "Date changed: remind again"
      // fixp7 (p15): each person is compared with the day and time they were reminded for, so changing it back puts
      // their Reminded mark back
      const now = whenKey(y),
        moved = [],
        back = [];
      if (!isNew && y.plan)
        (y.signups || []).forEach(s => {
          const was4 = s.remFor || whenKey(was);
          if (s.remAt && was4 !== now) {
            s.remFor = was4;
            s.remWas = s.remAt;
            delete s.remAt;
            moved.push(s);
          } else if (!s.remAt && s.remWas && s.remFor === now) {
            s.remAt = s.remWas;
            delete s.remWas;
            back.push(s);
          }
        });
      // fixp17 (p35 #2): the date moved: the shifts tagged "at <the fair>" on the old day are offered to move too
      if (!isNew && was.at && was.date && was.date !== y.date && shiftsAt(was.date, was.at).length)
        moveAsk[y.id] = { from: was.date, at: was.at };
      else delete moveAsk[y.id];
      if (isNew) E().push(y);
      if (isNew && pre) A.evPre = null;
      // fixp7 (p17): a repeating event is one planned event per day, each with its own sign-ups, all on the Schedule
      const days = isNew ? repSay() : [];
      if (days.length > 1) {
        y.rep = uid();
        days.slice(1).forEach(dd => {
          const z = Object.assign({}, y, {
            id: uid(),
            date: dd,
            partners: [],
            signups: [],
            at: new Date().toISOString(),
          });
          if (!d.get('samebook')) z.book = z.isbn = ''; // fixp8 (p17): a new book each time is typed on its own date
          z.noteBit = noteBit(z);
          noteSet(dd, t => addBit(t, z.noteBit));
          E().push(z);
        });
      }
      A.save();
      toast(
        (isNew ? 'Planned' + (days.length > 1 ? ' ' + days.length : '') + ': ' : 'Saved: ') +
          y.title +
          ', ' +
          dayName(y.date) +
          (days.length > 1 ? ' to ' + dayName(days[days.length - 1]) + '. Each has its own sign-ups' : '') +
          '.' +
          (y.noteBit
            ? ' "' +
              y.noteBit +
              '" is on the Schedule for ' +
              (days.length > 1 || y.endDate ? 'each day.' : 'that day.')
            : '') +
          (moved.length ? ' Remind the ' + moved.length + ' you reminded again: they have the old time.' : '') +
          (back.length ? ' Back to the time ' + back.length + ' were reminded for: marked Reminded again.' : ''),
      );
      if (isNew && again) {
        // fixp8 (p17): the empty form comes into view, under a line for what was just saved
        justPlanned = { id: y.id, n: days.length || 1, at: Date.now() };
        if (!/^#\/events(\/plan)?$/.test(location.hash)) location.hash = '#/events/plan';
        else A.route();
        setTimeout(() => {
          const el = document.querySelector('main .evnew');
          if (!el) return;
          el.scrollIntoView({ block: 'start' });
          const t = el.querySelector('input[name="title"]');
          if (t) t.focus({ preventScroll: true });
        }, 60);
      } else if (isNew) location.hash = '#/events/' + y.id;
      else {
        shutEdit = y.id; // fixp7 (p15): "Change the plan" closes after Save changes
        A.route();
      }
    });
    return f;
  }

  function removePlan(x) {
    if (!confirm('Remove "' + x.title + '" and its ' + (x.signups || []).length + ' sign-ups?')) return;
    if (x.date && x.noteBit) spanSet(x, t => dropBit(t, x.noteBit));
    if (canKeep()) (x.signups || []).forEach(s => delete evc()[s.id]);
    dropEvent(x);
    A.save();
    toast('Removed: ' + x.title);
    location.hash = '#/events';
  }

  // ---------- sign-ups ----------
  // fixp10 (p21): hidden words inside a control, so its text names the person too (not only aria-label)
  const sr = t => h('span', { class: 'sr' }, t);
  // fixp12 (p21): a tick redraws the list: the page stays where it was and the focus goes back to the same box
  const stay = (el, fn) => {
    const y = window.scrollY,
      lab = el.getAttribute('aria-label');
    fn();
    const back = () => {
      window.scrollTo(0, y);
      const b = [...document.querySelectorAll('main input[aria-label]')].find(
        x => x.getAttribute('aria-label') === lab,
      );
      if (b && document.activeElement !== b) b.focus({ preventScroll: true });
    };
    back();
    setTimeout(back, 80);
  };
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
      h('summary', { 'aria-label': 'Add phone or email for ' + s.n }, 'Add phone or email', sr(' for ' + s.n)), // fixp9 (p21): named per person
      h('div', { class: 'row' }, i, h('button', { class: 'btn sm', type: 'button', onclick: save }, 'Save')),
    );
  }
  function signupCard(x) {
    const list = x.signups || (x.signups = []),
      n = headcount(x),
      see = seeContacts(x),
      club = x.kind === 'club',
      wants = !club && !!(x.book || x.isbn) && x.plan,
      night = x.date <= today(), // event day or later: "Here" ticks and walk-ins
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
        night && (hereCount(x) || walkCount(x))
          ? ' · ' +
              hereCount(x) +
              ' here' +
              (walkCount(x) ? ' + ' + walkCount(x) + (walkCount(x) === 1 ? ' walk-in' : ' walk-ins') : '')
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
              h('b', null, s.n + (qtyOf(s) > 1 ? ' ×' + qtyOf(s) : '')),
              c && (c.ph || c.em) ? h('span', { class: 'small muted' }, ' · ' + (c.ph || c.em)) : null,
              !see && canKeep() && contactOf(s.id)
                ? h('span', { class: 'small muted' }, contactOf(s.id).em ? ' · email on file' : ' · phone on file')
                : null,
              see && !(c && (c.ph || c.em)) ? addContact(s) : null,
              h(
                'div',
                { class: 'row' },
                // fixp6 (p15): event night: tick who came
                night
                  ? h(
                      'label',
                      { class: 'checkrow small evhere' },
                      h('input', {
                        type: 'checkbox',
                        checked: !!s.here,
                        'aria-label': s.n + ' is here',
                        onchange: e => {
                          s.here = e.target.checked;
                          tally('Here tick');
                          A.save();
                          stay(e.target, () => A.route());
                        },
                      }),
                      'Here',
                      sr(': ' + s.n),
                    )
                  : null,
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
                        'aria-label': s.n + ' has the book',
                        onchange: e => {
                          s.got = e.target.checked;
                          A.save();
                          stay(e.target, () => A.route()); // fixp12 (p21): the page jumped to the top
                          if (A.srSay) A.srSay(s.n + (s.got ? ' has the book.' : ': book not picked up yet.')); // fixp10 (p21)
                        },
                      }),
                      sr(s.n + ': '),
                      'Has the book',
                    )
                  : null,
                // fixp11 (p26 #6): the head count changes in place (managers, whoever runs it, whoever took the sign-up)
                isMgr() || runsIt(x) || (s.by && A.samePerson(s.by, A.me()))
                  ? h(
                      'label',
                      { class: 'checkrow small evqty' },
                      'How many',
                      sr(' for ' + s.n), // fixp12 (p21): the label names the person too
                      ' ',
                      h('input', {
                        type: 'number',
                        min: '1',
                        step: '1',
                        style: 'width:4em',
                        value: String(qtyOf(s)),
                        'aria-label': 'How many for ' + s.n,
                        // fixp12 (p26): the total follows as the number is typed; it saves on leaving the box
                        oninput: e => {
                          const b = card.querySelector('.evcount b'),
                            t = headcount(x) - qtyOf(s) + Math.max(1, parseInt(e.target.value, 10) || 1);
                          if (b && e.target.value !== '') b.textContent = t + (t === 1 ? ' person' : ' people');
                        },
                        onchange: e => {
                          const n = Math.max(1, parseInt(e.target.value, 10) || 1),
                            was = qtyOf(s);
                          if (n === was) return;
                          s.qty = n;
                          A.save();
                          A.route();
                          toast(s.n + ': ×' + was + ' → ×' + n + '. ' + headcount(x) + ' signed up.');
                        },
                      }),
                    )
                  : null,
                // fixp6 (p15): a signing: copies this party wants (a couple may want one)
                wants
                  ? h(
                      'label',
                      { class: 'checkrow small evwant' },
                      'Copies ',
                      h('input', {
                        type: 'number',
                        style: 'width:4.5em',
                        min: '0',
                        step: '1',
                        value: String(wantOf(s)),
                        'aria-label': 'Copies ' + s.n + ' wants',
                        // fixp7 (p15): the total changes as the number is typed, not only on leaving the box
                        oninput: e => {
                          if (e.target.value === '') return;
                          s.want = Math.max(0, parseInt(e.target.value, 10) || 0);
                          const old = document.querySelector('main .evcopies'),
                            fresh = old && copiesCard(x);
                          if (fresh) old.replaceWith(fresh);
                        },
                        onchange: e => {
                          s.want = Math.max(0, parseInt(e.target.value, 10) || 0);
                          A.save();
                        },
                      }),
                    )
                  : null,
                // a removed sign-up moves to the event's "out" list (who took it off, when); managers and the owner only
                isMgr()
                  ? h(
                      'button',
                      {
                        class: 'linkbtn small',
                        type: 'button',
                        'aria-label': 'Remove ' + s.n, // fixp9 (p21): "Remove, Remove, Remove" on a screen reader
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
                      sr(' ' + s.n),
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
    const keep = seeContacts();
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
        ? h('p', { class: 'small muted' }, 'Phone numbers stay private: only managers and the owner see them.')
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
      // fixp6 (p15): the same person twice counts chairs and books twice
      const cm = c && keep ? (/@/.test(c) ? c.toLowerCase() : phone10(c)) : '',
        twice = list.find(o => {
          if (A.samePerson(o.n, nm)) return true;
          const k = cm && contactOf(o.id);
          return !!k && ((k.ph && phone10(k.ph) === cm) || (k.em && k.em.toLowerCase() === cm));
        });
      if (
        twice &&
        !confirm('Already signed up: ' + twice.n + (qtyOf(twice) > 1 ? ' ×' + qtyOf(twice) : '') + '. Add anyway?')
      )
        return;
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
      tally('sign-up');
      A.save();
      const after = headcount(x),
        kept = keep ? contactOf(s.id) : null; // fixp9 (p21): say whether a phone or email was kept (read back, not assumed)
      toast(
        'Added ' +
          nm +
          (qty > 1 ? ' ×' + qty : '') +
          (keep
            ? kept && kept.ph
              ? ', phone saved'
              : kept && kept.em
                ? ', email saved'
                : ', no phone or email'
            : '') +
          '. ' +
          after +
          (x.cap ? ' of ' + x.cap : '') +
          ' signed up.' +
          (x.cap && after > x.cap ? ' That is over the places.' : ''),
      );
      A.route();
    });
    card.append(f);
    if (night) card.append(walkBox(x));
    return card;
  }
  // fixp6 (p15): someone who came without signing up (name optional). Kept on the event, counted in "How many came".
  function walkBox(x) {
    const W = x.walk || [];
    const f = h(
      'form',
      { class: 'row evwalk' },
      h('label', { class: 'f' }, 'Name (optional)', h('input', { type: 'text', name: 'n', maxlength: '80' })),
      h(
        'label',
        { class: 'f' },
        'How many',
        h('input', { type: 'number', name: 'qty', min: '1', step: '1', value: '1' }),
      ),
      h('button', { class: 'btn ghost', type: 'submit' }, 'Add walk-in'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        w = {
          id: uid(),
          n: String(d.get('n') || '')
            .replace(/\s+/g, ' ')
            .trim(),
          qty: Math.max(1, parseInt(d.get('qty'), 10) || 1),
          by: A.me(),
          at: new Date().toISOString(),
        };
      (x.walk = x.walk || []).push(w);
      tally('walk-in');
      A.save();
      A.route();
      const said = 'Walk-in added' + (w.n ? ': ' + w.n : '') + (w.qty > 1 ? ' ×' + w.qty : '') + '.';
      if (deskLogin()) return toast(said + ' Added by mistake? A manager can take it off.'); // the server keeps it
      A.undoToast(said, () => {
        x.walk = (x.walk || []).filter(y => y.id !== w.id);
        A.save();
        A.route();
      });
    });
    return h(
      'details',
      { class: 'evwalkins', open: W.length ? true : null },
      h('summary', null, h('b', null, '+ Walk-in'), W.length ? ' (' + walkCount(x) + ' so far)' : ''),
      W.length
        ? h(
            'ul',
            { class: 'evlist' },
            W.map(w => h('li', { class: 'evrow' }, (w.n || 'Walk-in') + (qtyOf(w) > 1 ? ' ×' + qtyOf(w) : ''))),
          )
        : null,
      f,
    );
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
    if (!x.plan || !(x.book || x.isbn)) return null;
    const c = copiesNeed(x, onShelf(x));
    // fixp7 (p15): "Order them" opened an empty customer list. The copies go on the running order list instead,
    // named for the event; the ones already there count.
    const LO = window.SSListOrder,
      canAdd = can(LEAD) && A.viewOn('tobuy') && !!(LO && LO.ui),
      onList = canAdd
        ? LO.ui
            .Q()
            .filter(q => q.ev === x.id && !q.gone)
            .reduce((a, q) => a + (+q.qty || 0), 0)
        : 0,
      still = Math.max(0, c.order - onList);
    // fixp11 (p26 #5): once the order is placed the line says so: "4 ordered from PRH #PRH-88213"
    const listSay = () => {
      const L = LO.ui.Q().filter(q => q.ev === x.id && !q.gone),
        by = {};
      L.filter(q => q.placed).forEach(q => {
        const c = (LO.ui.chan && LO.ui.chan(q.ch)) || {},
          k = String(c.t || q.ch || 'the vendor').replace(/ \(.*\)$/, '') + (q.ref ? ' #' + q.ref : '');
        by[k] = (by[k] || 0) + (+q.qty || 0);
      });
      const wait = L.filter(q => !q.placed).reduce((a, q) => a + (+q.qty || 0), 0);
      return Object.keys(by)
        .map(k => by[k] + ' ordered from ' + k)
        .concat(wait ? [wait + ' on the order list'] : [])
        .join(' · ');
    };
    const line =
      still +
      ' × ' +
      (x.book || 'ISBN ' + x.isbn) +
      (x.isbn && x.book ? ' (ISBN ' + x.isbn + ')' : '') +
      ' for ' +
      x.title +
      ', ' +
      dayName(x.date);
    const addIt = btn => {
      const st = LO.ui.set(),
        q = {
          id: uid(),
          at: today(),
          by: A.me(),
          isbn: digits(x.isbn),
          title: x.book || 'ISBN ' + x.isbn,
          qty: still,
          ch: LO.routeOf ? LO.routeOf(LO.groupOf(digits(x.isbn), '').g, st).pick : LO.preferred(digits(x.isbn), '', st), // fixp12 (p26): an open account
          src: 'Event',
          status: '',
          note: 'for ' + x.title + ' on ' + dayName(x.date),
          ev: x.id,
        };
      LO.ui.Q().push(q);
      A.save();
      btn.disabled = true;
      A.route();
      A.undoToast(still + ' × ' + q.title + ' on the order list, ' + q.note + '. Nothing is bought yet.', () => {
        if (!q.placed) q.gone = true;
        A.save();
        A.route();
      });
    };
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
          (c.want ? ' wanted' : ' signed up') +
          (c.got ? ' − ' + c.got + ' have the book' : '') +
          ' − ' +
          c.have +
          ' on the shelf.',
      ),
      onList ? h('p', { class: 'small' }, listSay() + ' ✓ ', h('a', { href: '#/tobuy' }, 'See it ›')) : null,
      still
        ? h(
            'div',
            { class: 'row' },
            canAdd
              ? h(
                  'button',
                  { class: 'btn sm', type: 'button', onclick: e => addIt(e.target) },
                  'Add ' + still + ' to the order list ›',
                )
              : null,
            h(
              'button',
              { class: 'btn ghost sm', type: 'button', onclick: e => A.copy(line, e.target) },
              'Copy the order line',
            ),
          )
        : c.order
          ? null
          : h('p', { class: 'small muted' }, 'Enough on the shelf for everyone signed up.'),
      h(
        'p',
        { class: 'small muted' },
        c.want
          ? 'One copy a party. A party that wants more or fewer: change "Copies" on the list.'
          : 'Tick "Has the book" on the list when someone picks theirs up.',
      ),
    );
  }

  // ---------- reminders ----------
  function remindCard(x) {
    if (!x.plan || !seeContacts(x) || !(x.signups || []).length) return null;
    const store = A.site().name,
      day = dayName(x.date);
    const rows = x.signups.map(s => {
      const c = contactOf(s.id) || {},
        t = remindText(x, s.n, store, day),
        ph = String(c.ph || '').replace(/[^\d+]/g, '');
      // fixp3 (p08): a "Reminded ✓" tick per person, ticked by Text or Email and by hand, kept with the sign-up
      // fixp7 (p15): "Reminded", with ✓ only once ticked; the day and time they were reminded for is kept (remFor)
      const lab = h('span', null, s.remAt ? ' Reminded ✓' : ' Reminded');
      const tick = h('input', {
        type: 'checkbox',
        checked: s.remAt ? '' : null,
        onchange: () => {
          if (tick.checked) {
            s.remAt = new Date().toISOString();
            s.remFor = whenKey(x);
          } else delete s.remAt;
          lab.textContent = tick.checked ? ' Reminded ✓' : ' Reminded';
          A.save(true);
        },
      });
      const mark = () => {
        s.remAt = new Date().toISOString();
        s.remFor = whenKey(x);
        tick.checked = true;
        lab.textContent = ' Reminded ✓';
        A.save(true);
      };
      return h(
        'li',
        { class: 'evrow' },
        h('b', null, s.n),
        ' ',
        h('label', { class: 'small evreminded' }, tick, lab),
        ' ',
        // fixp6 (p15): reminded before the day or time changed (the old tick's time kept)
        s.remWas && !s.remAt
          ? h(
              'span',
              { class: 'small evmoved' },
              'Date changed: remind again (reminded ' +
                new Date(s.remWas).toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                }) +
                ') ',
            )
          : null,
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
      { class: 'card evremind', open: x.date <= A.addDays(today(), 2) || x.signups.some(s => s.remWas && !s.remAt) },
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
  const logMem = {},
    memKey = x => {
      const w = A.whoNow && A.whoNow();
      return (w ? 'id:' + w.id : A.me()) + ':' + x.id;
    };
  document.addEventListener('ss-lock', () => {
    Object.keys(logMem).forEach(k => delete logMem[k]);
    justPlanned = null;
  });
  // fixp8 (p20): "5 here" and "Walk-in added" showed, then the server kept the old list and they went quietly. Now the
  // server's answer is checked (sync.js 'ss-kept'): what it didn't keep is said loudly, and stays on the event's page
  // for this person until OK. Held in memory per person, cleared on a lock (store tablet).
  const lostMem = {};
  document.addEventListener('ss-lock', () => Object.keys(lostMem).forEach(k => delete lostMem[k]));
  document.addEventListener('ss-kept', ev => {
    const d = ev.detail;
    if (!d || d.k !== 'events' || !Array.isArray(d.sent)) return;
    const byId = l => new Map((Array.isArray(l) ? l : []).filter(y => y && y.id).map(y => [y.id, y])),
      there = byId(d.there),
      n = (c, one) => (c ? c + ' ' + one + (c === 1 ? '' : 's') : '');
    d.sent.forEach(x => {
      const t = x && x.id && there.get(x.id);
      if (!t || t.gone) return;
      const ts = byId(t.signups),
        tw = byId(t.walk),
        out = byId(t.out),
        L = x.signups || [],
        bits = [
          n(L.filter(y => ts.get(y.id) && !!y.here !== !!ts.get(y.id).here).length, '"Here" tick'),
          n((x.walk || []).filter(w => w && w.id && !tw.get(w.id)).length, 'walk-in'),
          n(L.filter(y => y && y.id && !ts.get(y.id) && !out.get(y.id)).length, 'sign-up'),
          x.plan === false && t.plan ? 'how it went' : '',
        ].filter(Boolean);
      if (!bits.length) return;
      d.said = true;
      const msg = 'Not saved: the server kept the old list (' + bits.join(', ') + '). Ask a manager.';
      lostMem[memKey(t)] = msg;
      toast(msg);
    });
    // a redraw waits while a box has focus, and a ticked "Here" keeps it: show the real list now (not while typing)
    const f = document.activeElement,
      typing = f && (f.tagName === 'TEXTAREA' || (f.tagName === 'INPUT' && !/^(checkbox|radio)$/.test(f.type)));
    if (d.said && !typing)
      setTimeout(() => {
        A.keepTyped = true;
        A.route();
      }, 0);
  });
  function lostCard(x) {
    const msg = lostMem[memKey(x)];
    if (!msg) return null;
    return h(
      'div',
      { class: 'card warn evlost', role: 'alert' },
      h('p', null, h('b', null, msg)),
      h(
        'button',
        {
          class: 'btn ghost sm',
          type: 'button',
          onclick: () => {
            delete lostMem[memKey(x)];
            A.route();
          },
        },
        'OK',
      ),
    );
  }
  // fixp6 (p15): a logged event opens again here, with its numbers to change (it used to vanish with its sign-ups)
  function afterCard(x) {
    if (!logOk(x) || x.date > today()) return null;
    const logged = !x.plan,
      signed = headcount(x),
      came = logged ? x.people || 0 : cameGuess(x),
      hw = hereCount(x) + walkCount(x),
      planNote = logged ? x.planNote || '' : x.note || '';
    const f = h(
      'form',
      { class: 'card grid g2 evafter' },
      h('h2', null, logged ? 'How it went' : 'How did it go?'),
      h(
        'p',
        { class: 'small muted' },
        logged
          ? 'Logged. Change anything and save. It counts in your community impact report.'
          : 'Filled in from the plan. Change what was different, then save. It goes in your community impact report.',
      ),
      h(
        'label',
        { class: 'f' },
        'How many came' +
          (hw ? ' (' + hw + ' here, ' + signed + ' signed up)' : signed ? ' (' + signed + ' signed up)' : ''),
        h('input', { type: 'number', name: 'people', min: '0', step: '1', value: String(came) }),
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'label',
          { class: 'f' },
          'Sales at the event ($, optional)',
          h('input', { type: 'text', name: 'sales', inputmode: 'decimal', value: x.sales ? String(x.sales) : '' }),
        ),
        h(
          'label',
          { class: 'f' },
          'Copies sold (optional)',
          h('input', { type: 'number', name: 'copies', min: '0', step: '1', value: x.copiesSold || '' }),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Partners (optional)',
        h('input', {
          type: 'text',
          name: 'partners',
          maxlength: '160',
          placeholder: 'Separate with commas',
          value: (x.partners || []).join(', '),
        }),
      ),
      h(
        'label',
        { class: 'f' },
        'Raised or given to a cause ($)',
        h('input', { type: 'number', name: 'raised', min: '0', step: '0.01', value: String(x.raised || 0) }),
      ),
      // fixp7 (p15): the log's note starts empty; the plan's notes show above it
      planNote ? h('p', { class: 'small muted evplannote' }, 'Plan notes: ' + planNote) : null,
      h(
        'label',
        { class: 'f' },
        'Note (optional)',
        h('input', { type: 'text', name: 'note', maxlength: '200', value: logged ? x.note || '' : '' }),
      ),
      h('button', { class: 'btn', type: 'submit' }, logged ? 'Save changes' : 'Save how it went'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        sales = A.amt ? A.amt(d.get('sales')) : +d.get('sales') || 0;
      if (sales != null && (isNaN(sales) || sales < 0)) return toast('Sales should be a number, like 240 or empty.');
      if (!logged && !started(x) && !confirm("The event hasn't started yet. Save anyway?")) return;
      if (!logged && x.note) x.planNote = x.note;
      delete logMem[memKey(x)];
      Object.assign(x, {
        plan: false,
        loggedAt: x.loggedAt || new Date().toISOString(),
        people: Math.max(0, parseInt(d.get('people'), 10) || 0),
        sales: sales ? Math.round(sales * 100) / 100 : 0,
        copiesSold: Math.max(0, parseInt(d.get('copies'), 10) || 0),
        partners: String(d.get('partners') || '')
          .split(',')
          .map(y => y.trim())
          .filter(Boolean),
        raised: Math.round((+d.get('raised') || 0) * 100) / 100,
        note: String(d.get('note') || '').trim(),
      });
      if (logged) x.editAt = new Date().toISOString();
      if (A.offline) A.offline.label('How it went', x.title, true);
      A.save();
      if (logged) {
        toast('Saved: ' + x.title + ', ' + x.people + ' came.');
        return A.route();
      }
      // fixp9 (p20): logged on the day at the door, the page stays open for late arrivals and walk-ins (leads and up go
      // to Events, where it opens under Logged events)
      const stay = x.date === today() && !can(LEAD);
      toast(
        'Logged: ' +
          x.title +
          ', ' +
          x.people +
          ' came.' +
          (stay
            ? ' Late arrivals can still be ticked Here.'
            : can(LEAD)
              ? ' It counts in your impact report. Open it under Logged events.'
              : ''),
      );
      if (stay) return A.route();
      location.hash = can(LEAD) ? '#/events' : '#/signups';
    });
    // fixp7 (p15): what is typed here is held for this person until saved, so a redraw (a "Here" tick, a walk-in, a
    // sync) can't lose "Copies sold" before the first save. Cleared on a lock (store tablet).
    const mem = logMem[memKey(x)] || {};
    Object.keys(mem).forEach(k => {
      const el = f.elements[k];
      if (el) el.value = mem[k];
    });
    f.addEventListener('input', e => {
      if (e.target.name) (logMem[memKey(x)] = logMem[memKey(x)] || {})[e.target.name] = e.target.value;
    });
    // before the start time it waits folded under the sign-ups
    if (!logged && !started(x))
      return h(
        'details',
        { class: 'card evlater' },
        h('summary', null, h('b', { role: 'heading', 'aria-level': '2' }, 'How did it go?'), ' (after the event)'), // fixp9 (p21)
        f,
      );
    return f;
  }

  // fixp6 (p15): whoever runs it is not on the Schedule then: offer the shift (15 minutes early to set up)
  function runLine(x) {
    const P = window.SSShifts && SSShifts.plan;
    if (!x.plan || !x.run || !x.start || x.date < today() || !can(LEAD) || !P) return null;
    // fixp17 (p35 #2): one "Give X a shift" per person: on an off-site sale the crew list offers it for who goes
    if (x.kind === 'offsite' && (x.crew || []).some(n => A.samePerson(n, x.run))) return null;
    let list, p;
    try {
      p = P.person(x.run) || team().find(t => A.samePerson(t.n, x.run));
      list = p ? P.sched() : [];
    } catch (e) {
      return null;
    }
    if (!p) return null;
    const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5),
      hm = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60),
      from = hm(Math.max(0, mins(x.start) - 15)),
      to = x.end || hm(Math.min(23 * 60 + 59, mins(x.start) + 120));
    const mine = list.filter(s => s.date === x.date && s.who === p.n && s.start < to && s.end > from);
    if (mine.some(s => s.start <= x.start && s.end >= (x.end || to))) return null;
    const first = String(p.n).replace(' (sample)', '').split(' ')[0],
      link = t => h('a', { href: '#/schedule' }, t);
    if (mine.length || !SSShifts.addOne || !isMgr())
      return h(
        'p',
        { class: 'card soft small evrun' },
        first + ' is not on the Schedule for all of it. ',
        link((mine.length ? 'Change the shift' : 'Add a shift') + ' ›'),
      );
    return h(
      'p',
      { class: 'card soft small evrun' },
      first + ' is not on the Schedule then. ',
      h(
        'button',
        {
          class: 'btn ghost sm',
          type: 'button',
          onclick: () => {
            const r = SSShifts.addOne({ date: x.date, start: from, end: to, who: p.n });
            if (r.err) return toast(r.err);
            A.route();
            A.undoToast('Added a shift for ' + first + ', ' + tShort(from) + '–' + tShort(to) + '.', () => {
              const l = P.sched(),
                i = l.indexOf(r.s);
              if (i >= 0) l.splice(i, 1);
              A.save();
              A.route();
            });
          },
        },
        'Give ' + first + ' a shift ' + tShort(from) + '–' + tShort(to) + '?',
      ),
    );
  }

  // ---------- fixp16 (p35): an off-site sale or book fair ----------
  const r2 = n => Math.round(n * 100) / 100;
  const bare = n => String(n || '').replace(' (sample)', '');
  // "at Lincoln Elementary book fair" on the shifts of the people who go (Today and Today's team show it)
  const placeOf = x => String(x.title || x.where || 'the event').slice(0, 60);
  function crewLines(x) {
    const P = window.SSShifts && SSShifts.plan,
      crew = x.crew || [];
    if (!crew.length || !P || !isMgr() || x.date < today()) return null;
    const at = placeOf(x),
      mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5),
      hm = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60),
      from = hm(Math.max(0, mins(x.start || '09:00') - 30)),
      to = x.end || hm(Math.min(23 * 60 + 59, mins(x.start || '09:00') + 8 * 60));
    let list;
    try {
      list = P.sched();
    } catch (e) {
      return null;
    }
    const rows = crew.map(n => {
      const p = P.person(n),
        first = bare(n).split(' ')[0];
      if (!p) return h('li', null, bare(n) + ': not on the team now.');
      const sh = list.filter(s => s.date === x.date && s.who && A.samePerson(s.who, p.n));
      if (sh.length)
        return h(
          'li',
          null,
          first + ' ' + sh.map(s => tShort(s.start) + '–' + tShort(s.end)).join(', '),
          sh.every(s => s.at === at)
            ? ' · at ' + at + ' ✓'
            : [
                ' ',
                h(
                  'button',
                  {
                    class: 'linkbtn evcrewat',
                    type: 'button',
                    onclick: () => {
                      const was = sh.map(s => s.at);
                      sh.forEach(s => (s.at = at));
                      A.save();
                      A.route();
                      A.undoToast(first + "'s shift now says: at " + at + '.', () => {
                        sh.forEach((s, i) => (was[i] ? (s.at = was[i]) : delete s.at));
                        A.save();
                        A.route();
                      });
                    },
                  },
                  'Put "at ' + at + '" on the shift',
                ),
              ],
        );
      return h(
        'li',
        null,
        first + ' has no shift that day. ',
        SSShifts.addOne
          ? h(
              'button',
              {
                class: 'linkbtn evcrewadd',
                type: 'button',
                onclick: () => {
                  const r = SSShifts.addOne({ date: x.date, start: from, end: to, who: p.n, at });
                  if (r.err) return toast(r.err);
                  A.route();
                  A.undoToast(
                    'Added a shift for ' + first + ', ' + tShort(from) + '–' + tShort(to) + ', at ' + at + '.',
                    () => {
                      const l = P.sched(),
                        i = l.indexOf(r.s);
                      if (i >= 0) l.splice(i, 1);
                      A.save();
                      A.route();
                    },
                  );
                },
              },
              'Give ' + first + ' a shift ' + tShort(from) + '–' + tShort(to),
            )
          : null,
      );
    });
    return h('ul', { class: 'small evcrewlist' }, rows);
  }
  // fixp17 (p35 #2): shifts tagged for an off-site event on a day, and the "Move their shifts too?" offer after a date change
  const moveAsk = {};
  const shiftsAt = (d, at) => {
    const P = window.SSShifts && SSShifts.plan;
    try {
      return P ? P.sched().filter(s => s.date === d && s.who && s.at === at) : [];
    } catch (e) {
      return [];
    }
  };
  function moveLine(x) {
    const m = moveAsk[x.id];
    if (!m || !isMgr() || m.from === x.date) return null;
    const sh = shiftsAt(m.from, m.at);
    if (!sh.length) return null;
    const names = [...new Set(sh.map(s => bare(s.who).split(' ')[0]))].join(' and ');
    return h(
      'div',
      { class: 'card soft evmove', role: 'status' },
      h(
        'p',
        null,
        h('b', null, 'Move their shifts too? '),
        names +
          ' still ' +
          (sh.length === 1 ? 'has a shift' : 'have shifts') +
          ' on ' +
          dayName(m.from) +
          ' at ' +
          m.at +
          '.',
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm evmoveyes',
            type: 'button',
            onclick: () => {
              const to = x.date,
                at = placeOf(x);
              sh.forEach(s => {
                s.date = to;
                s.at = at;
              });
              delete moveAsk[x.id];
              A.save();
              A.route();
              A.undoToast('Moved ' + names + ' to ' + dayName(to) + '.', () => {
                sh.forEach(s => {
                  s.date = m.from;
                  s.at = m.at;
                });
                A.save();
                A.route();
              });
            },
          },
          'Move them to ' + dayName(x.date),
        ),
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              delete moveAsk[x.id];
              A.route();
            },
          },
          'Leave them',
        ),
      ),
    );
  }
  function fairCard(x) {
    if (x.kind !== 'offsite' || !can(LEAD)) return null;
    const crew = (x.crew || []).map(bare),
      c = h(
        'div',
        { class: 'card evfaircard' },
        h('h2', null, 'Selling off-site'),
        h(
          'p',
          { class: 'small' },
          (x.where ? 'Where: ' + x.where + '. ' : '') +
            (crew.length ? 'Who goes: ' + crew.join(', ') + '.' : 'Who goes: not picked yet (Change the plan).'),
        ),
        moveLine(x),
        crewLines(x),
      );
    if (!isMgr()) return c;
    const D = A.daySales,
      L = D && D.evLines ? D.evLines(x.id, x.date, lastDay(x)) : [],
      tot = r2(L.reduce((a, l) => a + (+l.total || 0), 0)),
      nt = r2(L.reduce((a, l) => a + l.net, 0)),
      base = L.length ? nt : +x.sales || 0,
      pct = +x.share || 0,
      cut = r2((base * pct) / 100),
      who = x.partner || 'The partner',
      day = x.date <= today() ? (lastDay(x) <= today() ? x.date : today()) : '';
    c.append(
      h(
        'p',
        { class: 'small evfairsales' },
        L.length
          ? 'Sales typed for it: ' +
              money(tot) +
              ' (' +
              money(nt) +
              ' after sales tax and refunds). ' +
              // fixp17 (p35 #6): the fair's cash and card, to match the cash box
              (L.some(l => +l.cash > 0 || +l.card > 0)
                ? 'Cash ' +
                  money(r2(L.reduce((a, l) => a + (+l.cash || 0), 0))) +
                  ' · Card ' +
                  money(r2(L.reduce((a, l) => a + (+l.card || 0), 0))) +
                  '. '
                : '')
          : x.sales
            ? 'Sales at the event (from How it went): ' + money(x.sales) + '. '
            : 'No sales typed for it yet. ',
        day && D && D.placeFor
          ? h(
              'a',
              { href: '#/sales/' + day, onclick: () => D.placeFor(day, x.title, x.id) },
              (L.length ? 'Change or add its sales' : "Type the fair's sales") + ' ›',
            )
          : null,
      ),
      day && !L.length
        ? h(
            'p',
            { class: 'small muted' },
            "On Today's sales it is its own line, next to the store's day. Both count on Money.",
          )
        : '',
    );
    if (pct > 0)
      c.append(
        base > 0
          ? h(
              'p',
              { class: 'evkeep' },
              h(
                'b',
                null,
                'Sales ' +
                  money(base) +
                  ' − ' +
                  who +
                  ' ' +
                  pct +
                  '% (' +
                  money(cut) +
                  ') = you keep ' +
                  money(r2(base - cut)),
              ),
            )
          : h('p', { class: 'small' }, 'After the fair: sales − ' + who + ' ' + pct + '% = what you keep.'),
      );
    if (pct > 0 && base > 0 && A.billAdd) {
      const same = x.billAmt != null && Math.abs(x.billAmt - cut) < 0.005;
      c.append(
        x.billAt
          ? h(
              'p',
              { class: 'small evbill' },
              '✓ ' + who + "'s share is on Bills: " + money(x.billAmt) + '.',
              same ? '' : ' Sales changed since, so it is now ' + money(cut) + ': change it on Bills. ',
              h('a', { href: '#/bills' }, 'Bills ›'),
            )
          : h(
              'button',
              {
                class: 'btn sm evbilladd',
                type: 'button',
                onclick: () => {
                  const due = A.addDays(lastDay(x), 14),
                    b = A.billAdd({
                      name: (x.partner || 'Event partner').slice(0, 60),
                      amt: cut,
                      due,
                      got: today(),
                      cat: 'Marketing and events',
                      note: pct + '% of ' + x.title + ' sales (' + money(base) + ')',
                    });
                  x.billAt = new Date().toISOString();
                  x.billAmt = cut;
                  A.save();
                  A.route();
                  toast(
                    'Added to Bills: ' +
                      money(cut) +
                      ' to ' +
                      who +
                      ', due ' +
                      A.fmtDate(due) +
                      '. Change the day on Bills.',
                  );
                  return b;
                },
              },
              'Add ' + (x.partner ? x.partner + "'s" : "the partner's") + ' share as a bill',
            ),
      );
    }
    return c;
  }
  // Books out and back: scan or type what goes to the fair, then what comes home; sold = out - back. Kept on the event
  // (x.stock = [{k, t, out, back}]). Shopify's own counts move with its locations and transfers (steps below).
  const stockDir = {};
  const isbnLike = t => /^(\d{9}[\dXx]|\d{12,13})$/.test(t);
  // fixp17 (p35 #1): an ISBN and its title are the same book. Titles match loosely ("(Book 1)" and case left out).
  const tnorm = t =>
    String(t || '')
      .toLowerCase()
      .replace(/\(.*?\)|\[.*?\]/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const sameTitle = (a, b) => {
    const p = tnorm(a),
      q = tnorm(b);
    return !!p && !!q && (p === q || (Math.min(p.length, q.length) >= 8 && (p.startsWith(q) || q.startsWith(p))));
  };
  const stockAsk = {}; // {raw, n, w}: a title came back that may be an ISBN row with no title yet
  function stockCard(x) {
    if (x.kind !== 'offsite' || !can(LEAD)) return null;
    const L = x.stock || [],
      dir = stockDir[x.id] || 'out',
      inp = h('input', {
        type: 'text',
        name: 'evbook',
        autocomplete: 'off',
        'data-scan': '',
        placeholder: 'Scan or type the ISBN or title',
        'aria-label': 'ISBN or title',
      }),
      qty = h('input', { type: 'number', name: 'evqty', min: '1', step: '1', value: '1', style: 'width:5em' });
    const add = (raw, o) => {
      o = o || {};
      raw = String(raw || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!raw) return toast('Scan or type a book first.');
      const n = o.n || Math.max(1, Math.min(999, parseInt(qty.value, 10) || 1)),
        code = raw.replace(/[-\s]/g, ''),
        isb = isbnLike(code) ? code.toUpperCase() : '',
        k = isb || 'T:' + raw.toLowerCase(),
        w = stockDir[x.id] || 'out';
      x.stock = x.stock || [];
      // a title that is an ISBN row's looked-up title goes on that row
      let row = x.stock.find(r => r.k === k) || (!isb ? x.stock.find(r => isbnLike(r.k) && sameTitle(r.t, raw)) : null);
      // a title coming back with no match, while some ISBN rows have no title yet: ask which book it is
      const untitled =
        !row && !isb && w === 'back' && !o.sure
          ? x.stock.filter(r => isbnLike(r.k) && !r.t && (r.out || 0) > (r.back || 0))
          : [];
      if (untitled.length) {
        stockAsk[x.id] = { raw, n, w };
        A.route();
        return;
      }
      if (!row) x.stock.push((row = { k, t: isb ? '' : raw.slice(0, 120), out: 0, back: 0 }));
      row[w] = (row[w] || 0) + n;
      delete stockAsk[x.id];
      A.save();
      if (isb && !row.t && A.scanner && A.scanner.lookup)
        A.scanner
          .lookup(isb)
          .then(r => {
            if (r && r.title && !row.t) {
              row.t = String(r.title).slice(0, 120);
              // the same book typed by title before the lookup came back: one row
              const tw = x.stock.find(q => q !== row && q.k.startsWith('T:') && sameTitle(q.t, row.t));
              if (tw) {
                row.out = (row.out || 0) + (tw.out || 0);
                row.back = (row.back || 0) + (tw.back || 0);
                x.stock.splice(x.stock.indexOf(tw), 1);
              }
              A.save();
              A.route();
            }
          })
          .catch(() => {});
      toast((w === 'out' ? 'Going out: ' : 'Came back: ') + n + ' × ' + (row.t || isb) + '.');
      A.route();
    };
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        add(inp.value);
      }
    });
    if (A.scanner && A.scanner.listen) A.scanner.listen(inp, code => add(code));
    const pick = w =>
      h(
        'label',
        { class: 'checkrow' },
        h('input', {
          type: 'radio',
          name: 'evdir',
          value: w,
          checked: dir === w || null,
          onchange: () => (stockDir[x.id] = w),
        }),
        h('span', null, w === 'out' ? 'Going out to the fair' : 'Came back to the store'),
      );
    // fixp17 (p35 #3): nothing is sold before the first book comes back (or the event's last day has passed)
    const backYet = L.some(r => (r.back || 0) > 0) || lastDay(x) < today();
    const sold = r => Math.max(0, (r.out || 0) - (r.back || 0)),
      sum = k => L.reduce((a, r) => a + (k === 'sold' ? sold(r) : r[k] || 0), 0),
      name = r => r.t || r.k,
      soldSay = n => (backYet ? String(n) : '—');
    const ask = stockAsk[x.id],
      askBox = !ask
        ? null
        : h(
            'div',
            { class: 'card soft evstockask', role: 'status' },
            h(
              'p',
              null,
              h('b', null, 'Which book is "' + ask.raw + '"? '),
              'These went out by ISBN and have no title yet.',
            ),
            h(
              'div',
              { class: 'row' },
              ...L.filter(r => isbnLike(r.k) && !r.t && (r.out || 0) > (r.back || 0)).map(r =>
                h(
                  'button',
                  {
                    class: 'btn ghost sm',
                    type: 'button',
                    onclick: () => {
                      r.back = (r.back || 0) + ask.n;
                      r.t = ask.raw.slice(0, 120);
                      delete stockAsk[x.id];
                      A.save();
                      toast('Came back: ' + ask.n + ' × ' + r.t + ' (' + r.k + ').');
                      A.route();
                    },
                  },
                  r.k + ' (' + (r.out || 0) + ' out)',
                ),
              ),
              h(
                'button',
                { class: 'btn ghost sm', type: 'button', onclick: () => add(ask.raw, { sure: true, n: ask.n }) },
                'A different book',
              ),
            ),
          );
    return h(
      'div',
      { class: 'card evstock' },
      h('h2', null, 'Books out and back'),
      h(
        'p',
        { class: 'small muted' },
        'Scan or type each book as it goes in the boxes, then again as it comes back. Sold = out − back.' +
          (L.length && !backYet ? ' Sold shows once the first book is back.' : ''),
      ),
      askBox,
      h('div', { class: 'row', role: 'radiogroup', 'aria-label': 'Scanning' }, pick('out'), pick('back')),
      h(
        'div',
        { class: 'row' },
        h('label', { class: 'f' }, 'ISBN or title', inp),
        h('label', { class: 'f' }, 'How many', qty),
        h('button', { class: 'btn sm evstockadd', type: 'button', onclick: () => add(inp.value) }, 'Add'),
      ),
      L.length
        ? h(
            'div',
            { class: 'tablewrap' },
            h(
              'table',
              { class: 't daystack evstocktbl' },
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  ['Book', 'Out', 'Back', 'Sold', ''].map(t => h('th', null, t)),
                ),
              ),
              h(
                'tbody',
                null,
                L.map(r =>
                  h(
                    'tr',
                    null,
                    h(
                      'td',
                      { 'data-l': 'Book' },
                      name(r),
                      r.t && isbnLike(r.k) ? h('div', { class: 'small muted' }, r.k) : null,
                    ),
                    h('td', { 'data-l': 'Out' }, String(r.out || 0)),
                    h(
                      'td',
                      { 'data-l': 'Back' },
                      String(r.back || 0),
                      (r.back || 0) > (r.out || 0)
                        ? h('div', { class: 'small warnc' }, 'More back than out: check it')
                        : null,
                    ),
                    h('td', { 'data-l': 'Sold' }, h('b', null, soldSay(sold(r)))),
                    h(
                      'td',
                      null,
                      h(
                        'button',
                        {
                          class: 'linkbtn',
                          type: 'button',
                          'aria-label': 'Take ' + name(r) + ' off the list',
                          onclick: () => {
                            const i = x.stock.indexOf(r);
                            if (i < 0) return;
                            x.stock.splice(i, 1);
                            A.save();
                            A.route();
                            A.undoToast(name(r) + ' taken off the list.', () => {
                              x.stock.splice(i, 0, r);
                              A.save();
                              A.route();
                            });
                          },
                        },
                        '✕',
                      ),
                    ),
                  ),
                ),
                h(
                  'tr',
                  { class: 'evstocktot' },
                  h('td', { 'data-l': 'Book' }, h('b', null, 'All')),
                  h('td', { 'data-l': 'Out' }, String(sum('out'))),
                  h('td', { 'data-l': 'Back' }, String(sum('back'))),
                  h('td', { 'data-l': 'Sold' }, h('b', null, soldSay(sum('sold')))),
                  h('td', null, ''),
                ),
              ),
            ),
          )
        : h('p', { class: 'small muted' }, 'Nothing listed yet.'),
      L.length
        ? h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () =>
                download(
                  'event-books-' + x.date + '.csv',
                  'text/csv',
                  toCsv([
                    ['Title', 'ISBN', 'Out', 'Back', 'Sold'],
                    ...L.map(r => [
                      r.t || '',
                      isbnLike(r.k) ? r.k : '',
                      r.out || 0,
                      r.back || 0,
                      backYet ? sold(r) : '',
                    ]),
                  ]),
                ),
            },
            'Download the list',
          )
        : null,
      h(
        'details',
        { class: 'evshopify' },
        h('summary', null, "Keep Shopify's stock counts right"),
        h(
          'p',
          { class: 'small' },
          "This list doesn't change Shopify. For Shopify's counts, give the fair its own location:",
        ),
        h(
          'ol',
          { class: 'small' },
          h('li', null, 'In Shopify admin: Settings › Locations › Add location. Name it for the fair.'),
          h(
            'li',
            null,
            'Products › Transfers › Create transfer: from the store to the fair location. Add the books going out, save, then receive it at the fair location.',
          ),
          h('li', null, "At the fair, set Shopify POS to the fair's location, so sales come off its stock."),
          h(
            'li',
            null,
            'After: a transfer back from the fair to the store, with the books that came back. Receive it at the store.',
          ),
        ),
        h('p', { class: 'small muted' }, "From Shopify's Help Center, checked Jan 2027. Shopify may move buttons."),
      ),
    );
  }

  function oneView(v, x, back) {
    v.append(
      h('p', { class: 'small' }, h('a', { href: back }, '← All events')),
      head(
        (KINDS[x.kind] || 'Event') + ' · ' + dayName(x.date) + (x.endDate ? ' to ' + dayName(x.endDate) : ''),
        x.title,
        [timeSay(x), x.run ? 'Run by ' + x.run : '', x.book ? 'Book: ' + x.book : ''].filter(Boolean).join(' · ') ||
          null,
      ),
    );
    const lost = lostCard(x);
    if (lost) v.append(lost);
    if (x.note) v.append(h('p', { class: 'card soft small' }, h('b', null, 'Notes: '), x.note));
    const rl = runLine(x);
    if (rl) v.append(rl);
    const fc = fairCard(x); // fixp16 (p35): an off-site sale: who goes, its own sales, the partner's share, books out and back
    if (fc) v.append(fc, stockCard(x) || '');
    const after = afterCard(x),
      night = x.date === today(),
      // fixp6 (p15): before the start, sign-ups come first; fixp9 (p20): and on the day once it is logged (late arrivals)
      first = after && after.tagName !== 'DETAILS' && !(night && !x.plan);
    if (night && !x.plan)
      v.append(
        h(
          'p',
          { class: 'card soft small evlogged' },
          h('b', null, 'Logged: ' + (x.people || 0) + ' came. '),
          after
            ? h(
                'button',
                { class: 'linkbtn', type: 'button', onclick: () => after.scrollIntoView({ block: 'start' }) },
                'Change it',
              )
            : 'Late arrivals can still be ticked Here.',
        ),
      );
    if (first) v.append(after);
    if ((x.plan || night) && !noSign(x.kind)) v.append(signupCard(x));
    else if ((x.signups || []).length || (x.walk || []).length) v.append(signupCard(x)); // fixp10 (p22): a sale has none
    if (after && !first) v.append(after);
    const cp = copiesCard(x);
    if (cp) v.append(cp);
    const rm = remindCard(x);
    if (rm) v.append(rm);
    const tell = tellRow(x);
    if (tell) v.append(tell);
    // fixp10 (p22): a trade-in week planned here: its days go to the buying rules without typing them again
    if (x.kind === 'sale' && x.plan && lastDay(x) >= today() && can(MGR) && A.viewOn('usedin'))
      v.append(
        h(
          'p',
          { class: 'small evrules' },
          h(
            'a',
            {
              href: '#/usedin/rules',
              onclick: () => {
                A.ubTmpPre = { name: x.title, from: x.date, to: lastDay(x), at: Date.now() };
              },
            },
            'Change buying rules for these days ›',
          ),
        ),
      );
    const shut = shutEdit === x.id;
    if (can(LEAD))
      v.append(
        h(
          'details',
          // a new name for the part, so the redraw after Save changes doesn't open it again
          { class: 'card evedit', 'data-part': shut ? 'evedit-saved' : null },
          h('summary', null, x.plan ? 'Change the plan' : 'Change the details'),
          planForm(x),
          can(MGR)
            ? h('button', { class: 'linkbtn small', type: 'button', onclick: () => removePlan(x) }, 'Remove this event')
            : null,
        ),
      );
    if (shut) shutEdit = '';
  }

  // fixp9 (p22): "Tell the team ›" on a planned event: a Note for next shift that stacks at the top of everyone's Today
  // until Got it (kept 14 days), like a new store rule (handoff.js). Undo takes it back.
  // fixp10 (p22): a long note is cut at a word, with "…", and its own brackets closed ("Expect bags of books S)" was cut mid-word)
  const cutAt = (t, n) => {
    t = String(t).replace(/\s+/g, ' ').trim();
    if (t.length <= n) return t;
    const c = t.slice(0, n + 1),
      i = c.lastIndexOf(' ');
    let out = (i > n / 2 ? c.slice(0, i) : t.slice(0, n)).replace(/[\s,.;:(-]+$/, '') + '…';
    for (let k = (out.match(/\(/g) || []).length - (out.match(/\)/g) || []).length; k > 0; k--) out += ')';
    return out;
  };
  const tellText = x =>
    x.title +
    ' ' +
    spanSay(x) +
    (x.start ? ' ' + tShort(x.start) : '') +
    (x.note ? ' (' + cutAt(x.note, 80) + ')' : '');
  function tellRow(x) {
    if (!x.plan || !A.handoffAdd || !can(LEAD) || lastDay(x) < today()) return null;
    const t = tellText(x),
      told = (A.handoffNotes ? A.handoffNotes() : []).find(n => n.soon === t);
    return h(
      'p',
      { class: 'small evtell' },
      told
        ? 'Told the team ' + A.fmtTime(told.at) + ". It shows at the top of everyone's Today until they tap Got it. "
        : null,
      h(
        'button',
        {
          class: 'btn ghost sm evtellbtn',
          type: 'button',
          onclick: () => {
            const n = A.handoffAdd({ soon: t });
            A.route();
            A.undoToast(
              'Sent as a Note for next shift. Staff see "Coming up: ' +
                t.slice(0, 80) +
                '" at the top of Today until they tap Got it.',
              () => {
                const s = S();
                s.handoff = (s.handoff || []).filter(y => y.id !== n.id);
                A.save();
                A.route();
              },
              15000,
            );
          },
        },
        told ? 'Tell them again ›' : 'Tell the team ›',
      ),
    );
  }
  // fixp8 (p17): a repeating event is one row with its count ("Story time · 12 dates"), the dates folded under it
  function planRows(L, base) {
    const out = [],
      seen = {};
    L.forEach(x => {
      if (!x.rep) return out.push(planRow(x, base));
      if (seen[x.rep]) return;
      const g = L.filter(y => y.rep === x.rep);
      seen[x.rep] = 1;
      if (g.length < 2) return out.push(planRow(x, base));
      out.push(
        h(
          'details',
          { class: 'item evgrp' },
          h(
            'summary',
            null,
            h('b', null, x.title),
            h(
              'span',
              { class: 'small muted' },
              ' · ' + g.length + ' dates · next ' + dayName(x.date) + (x.start ? ' ' + tShort(x.start) : ''),
            ),
          ),
          h(
            'div',
            { class: 'list' },
            g.map(y => planRow(y, base)),
          ),
        ),
      );
    });
    return out;
  }
  // fixp8 (p17): after "Save and plan another", what was saved and, when the person running it isn't on the Schedule
  // for the first date, that warning (it showed only on the event's own page)
  function plannedLine() {
    const j = justPlanned,
      x = j && Date.now() - j.at < 30 * 6e4 ? here().find(y => y.id === j.id) : null;
    if (!x) return null;
    const rl = runLine(x);
    return h(
      'div',
      { class: 'msg evplanned', role: 'status' },
      h('b', null, 'Planned: ' + x.title + (j.n > 1 ? ', ' + j.n + ' dates from ' : ', ') + dayName(x.date) + '. '),
      h('a', { href: '#/events/' + x.id }, 'Open it ›'),
      rl ? h('div', { class: 'evplannedrun' }, ...rl.childNodes) : null,
    );
  }
  function planRow(x, base) {
    const n = headcount(x),
      // fixp9 (p20): today's logged event stays on Event sign-ups with its number
      done = !x.plan ? ' · Logged: ' + (x.people || 0) + ' came' + (logOk(x) ? ' (change it) ›' : ' ›') : '';
    return h(
      'a',
      { class: 'item evitem', href: base + x.id },
      h('b', null, x.title),
      h(
        'span',
        { class: 'small muted' },
        (x.endDate ? spanSay(x) : dayName(x.date)) +
          (x.start ? ' ' + tShort(x.start) : '') +
          (noSign(x.kind) && !n ? '' : ' · ' + n + (x.cap ? ' of ' + x.cap : '') + ' signed up') + // fixp10 (p22)
          (done || (lastDay(x) < today() ? ' · How did it go? Log it ›' : ' ›')),
      ),
    );
  }

  function eventsView(v) {
    const id = A.param && A.param(),
      one = id && here().find(x => x.id === id);
    if (one) return oneView(v, one, '#/events');
    v.append(
      head(
        'Community · ' + A.site().name,
        'Events',
        'Plan what is coming, take sign-ups, then log how it went. It adds up into your community impact report.',
      ),
    );
    const due = plans().filter(x => lastDay(x) < today()),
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
            planRows(up, '#/events/'),
          ),
        ),
      );
    const wc = can(LEAD) ? waitCard() : null; // fixp10 (p23)
    if (id === 'plan' && A.evPre)
      setTimeout(() => {
        const el = document.querySelector('main .evnew');
        if (el) el.scrollIntoView({ block: 'start' });
      }, 60);
    if (wc) v.append(wc);
    if (can(LEAD)) {
      v.append(
        h(
          'details',
          { class: 'card evnew', open: id === 'plan' },
          h(
            'summary',
            null,
            h('b', { role: 'heading', 'aria-level': '2' }, '+ Plan an event ahead'), // fixp9 (p21): a heading to jump to
            ' (sign-ups, reminders, copies to order)',
          ),
          plannedLine(),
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
            h('option', { value: '', selected: true }, 'Pick a kind'), // fixp7 (p15): like the plan form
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
        if (!d.get('kind')) return toast('Pick a kind first.');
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
                  h('a', { href: '#/events/' + x.id }, h('b', null, x.title), ' ›'),
                  h(
                    'span',
                    { class: 'small muted' },
                    A.fmtDate(x.date) +
                      ' · ' +
                      (KINDS[x.kind] || x.kind) +
                      (x.people ? ' · ' + x.people + ' came' : '') +
                      (x.partners.length ? ' · with ' + x.partners.join(', ') : '') +
                      (x.raised ? ' · raised ' + money(x.raised) : '') +
                      (x.sales ? ' · sales ' + money(x.sales) : '') +
                      (x.copiesSold
                        ? ' · ' + x.copiesSold + (x.copiesSold === 1 ? ' copy' : ' copies') + ' sold'
                        : '') +
                      ((x.signups || []).length ? ' · ' + headcount(x) + ' signed up' : ''),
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

  // ---------- names for an event nobody has planned yet (fixp10, p23) ----------
  // A customer at the counter wants a place at an event that isn't on the list. Their name (and how many, and which event)
  // goes to the owner as an ask (Asked of you, Need a decision?) and waits on Events. A phone or email only from a login
  // that may keep one, into the private customer area, like a sign-up's.
  const waits = () => (A.knowAsksAbout ? A.knowAsksAbout(a => !!a.evw && !a.done) : []);
  function waitBox(open) {
    const keep = canKeep(),
      f = h(
        'form',
        { class: 'grid g2 evwait' },
        h(
          'label',
          { class: 'f' },
          'Their name',
          h('input', { type: 'text', name: 'n', required: true, maxlength: '80' }),
        ),
        h(
          'label',
          { class: 'f' },
          'How many',
          h('input', { type: 'number', name: 'qty', min: '1', step: '1', value: '1' }),
        ),
        h(
          'label',
          { class: 'f' },
          'Which event? (optional)',
          h('input', { type: 'text', name: 'what', maxlength: '80', placeholder: 'Author night in March' }),
        ),
        keep
          ? h(
              'label',
              { class: 'f' },
              'Phone or email (optional)',
              h('input', { type: 'text', name: 'c', maxlength: '80', autocomplete: 'off' }),
            )
          : null,
        h('button', { class: 'btn', type: 'submit' }, 'Save for the owner'),
        h(
          'p',
          { class: 'small muted' },
          keep
            ? 'Phone numbers stay private: only managers and the owner see them.'
            : 'Want a call when it is planned? A manager adds their phone later, so it stays private.',
        ),
      );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f),
        nm = String(d.get('n') || '')
          .replace(/\s+/g, ' ')
          .trim(),
        qty = Math.max(1, parseInt(d.get('qty'), 10) || 1),
        what = String(d.get('what') || '')
          .replace(/\s+/g, ' ')
          .trim(),
        c = String(d.get('c') || '').trim();
      if (!nm) return toast('Type their name first.');
      if (c && !/@/.test(c) && c.replace(/\D/g, '').length < 7)
        return toast('That phone number looks short. Check it.');
      if (!A.ownerAsk) return toast('Write it on I need the owner instead.');
      const id = uid();
      A.ownerAsk(
        'Event sign-up, no event planned yet: ' +
          nm +
          (qty > 1 ? ' ×' + qty : '') +
          ' wants a place' +
          (what ? ' at "' + what + '"' : '') +
          '. Plan it on Events, then add them to its sign-ups. (Event sign-ups)',
        false,
        false,
        { quiet: true, evw: { id, n: nm, qty, what } },
      );
      if (c && keep) evc()[id] = /@/.test(c) ? { em: c } : { ph: c };
      tally('waiting-list name');
      A.save();
      toast(
        'Saved for the owner: ' +
          nm +
          (qty > 1 ? ' ×' + qty : '') +
          '. It waits on Events and under Asked of you until an event is planned.',
      );
      A.route();
    });
    return open
      ? h('div', { class: 'card evwaitcard' }, h('h2', null, 'Take their name for the owner'), f)
      : h(
          'details',
          { class: 'card evwaitcard' },
          h('summary', null, 'Event not on this list? Take their name for the owner'),
          f,
        );
  }
  // On Events (leads and up): the names waiting, each added to a planned event's sign-ups in one tap
  function waitCard() {
    const W = waits();
    if (!W.length) return null;
    const see = isMgr() && canKeep(),
      up = upcoming().filter(x => !noSign(x.kind));
    return h(
      'div',
      { class: 'card evwaits' },
      h('h2', null, 'Waiting for an event (' + W.length + ')'),
      h('p', { class: 'small muted' }, 'Taken at the counter when no event was planned for them.'),
      W.map(a => {
        const w = a.evw,
          ct = see ? contactOf(w.id) || {} : {},
          pick = up.length
            ? h(
                'select',
                { 'aria-label': 'Add ' + w.n + ' to' },
                up.map(x => h('option', { value: x.id }, x.title + ', ' + shortDay(x.date))),
              )
            : null;
        return h(
          'div',
          { class: 'item' },
          h('b', null, w.n + (+w.qty > 1 ? ' ×' + w.qty : '')),
          h(
            'span',
            { class: 'small' },
            [w.what ? 'for "' + w.what + '"' : '', ct.ph || ct.em || '', 'taken by ' + a.by, A.fmtTime(a.at)]
              .filter(Boolean)
              .join(' · '),
          ),
          pick
            ? h(
                'div',
                { class: 'row' },
                pick,
                h(
                  'button',
                  {
                    class: 'btn sm',
                    type: 'button',
                    onclick: () => {
                      const x = here().find(y => y.id === pick.value);
                      if (!x) return;
                      const s = {
                        id: uid(),
                        n: w.n,
                        qty: Math.max(1, +w.qty || 1),
                        paid: +x.price > 0 ? 'no' : '',
                        got: false,
                        by: A.me(),
                        at: new Date().toISOString(),
                      };
                      (x.signups = x.signups || []).push(s);
                      if (contactOf(w.id) && canKeep()) {
                        evc()[s.id] = contactOf(w.id);
                        delete evc()[w.id];
                      }
                      Object.assign(a, {
                        done: 'reply',
                        reply: 'Added to ' + x.title + ', ' + dayName(x.date) + '.',
                        repliedBy: A.me(),
                        repliedAt: new Date().toISOString(),
                      });
                      A.save();
                      toast('Added ' + w.n + ' to ' + x.title + '. ' + headcount(x) + ' signed up.');
                      A.route();
                    },
                  },
                  'Add to its sign-ups',
                ),
              )
            : h('p', { class: 'small muted' }, 'Plan the event below, then add them here.'),
        );
      }),
    );
  }

  // ---------- the counter: sign-ups for anyone (#/signups, #/signups/<id>) ----------
  function signupsView(v) {
    const id = A.param && A.param(),
      // fixp8 (p20): whoever runs an event opens it here after it is logged too (Front desk can't open Events)
      one = id && here().find(x => x.id === id && (x.plan || x.date === today() || logOk(x)));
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
    const up = plans()
      .filter(x => x.date < today() && !can(LEAD) && logOk(x))
      .concat(door().filter(x => !noSign(x.kind)));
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
          : h('p', { class: 'muted' }, 'No event planned yet. Take their name for the owner below.'),
      ),
      waitBox(!up.length),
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
  const soon = () => (A.modOn('events') ? door().filter(x => x.date <= A.addDays(today(), 60) && !noSign(x.kind)) : []); // fixp10 (p22)
  A.tileGate.signups = () => soon().length > 0;
  // fixp7 (p15): tomorrow's events for the Today line next to today's note (shifts.js workingLine): "Story time 10:30 AM"
  A.evTomorrow = () =>
    A.modOn('events')
      ? upcoming()
          .filter(x => x.date === A.addDays(today(), 1))
          .map(x => x.title + (x.start ? ' ' + tShort(x.start) : ''))
          .join(' · ')
      : '';
  // fixp10 (p21): "Add today's changes" (frontdesk.js) names the events planned since that day
  A.evPlannedSince = d =>
    A.modOn('events')
      ? plans()
          .filter(x => x.at && isoDay(new Date(x.at)) >= d)
          .map(
            x =>
              'Event planned: ' +
              x.title +
              ', ' +
              dayName(x.date) +
              (x.start ? ' ' + tShort(x.start) : '') +
              (x.by && !A.samePerson(x.by, A.me()) ? ' (' + String(x.by).split(/[ @]/)[0] + ')' : ''),
          )
      : [];
  // fixp12 (p21): and the sign-ups taken since that day, a count per event (names for managers and the owner only)
  A.evSignupsSince = d =>
    A.modOn('events')
      ? here()
          .map(x => ({ x, L: (x.signups || []).filter(s => s.at && isoDay(new Date(s.at)) >= d) }))
          .filter(o => o.L.length)
          .map(({ x, L }) => {
            const n = L.reduce((a, s) => a + qtyOf(s), 0);
            return (
              'Sign-ups for ' +
              x.title +
              ' (' +
              dayName(x.date) +
              '): ' +
              n +
              (n === 1 ? ' person' : ' people') +
              (isMgr() ? ' (' + L.map(s => s.n + (qtyOf(s) > 1 ? ' ×' + qtyOf(s) : '')).join(', ') + ')' : '')
            );
          })
      : [];
  // fixp9 (p20): on event day, today's events for the Today header link and the front desk's counter row (frontdesk.js)
  A.evToday = () =>
    A.modOn('events')
      ? door()
          .filter(x => x.date === today())
          .map(x => ({
            t: x.title,
            href: (A.viewOn('events') ? '#/events/' : '#/signups/') + encodeURIComponent(x.id),
          }))
      : [];
  // fixp13 (p29): today's events and who signed up, for the weather card (shifts.js). Phones for managers and the owner only.
  A.evTodayPeople = () =>
    A.modOn('events')
      ? door()
          .filter(x => x.plan && !noSign(x.kind) && x.date <= today() && lastDay(x) >= today())
          .map(x => ({
            t: x.title,
            start: x.start || '',
            L: (x.signups || []).map(s => ({
              n: s.n || '',
              q: qtyOf(s),
              ph: seeContacts() ? String((contactOf(s.id) || {}).ph || '').replace(/[^\d+]/g, '') : '',
            })),
          }))
      : [];
  // the header line is words (calendar.js "Today at the store: 7 pm Author night"): each title in it becomes a link
  A.evTodayLink = p => {
    const W = 'Today at the store: ';
    let cur = [...p.childNodes].find(c => c.nodeType === 3 && c.textContent.includes(W)),
      from = cur ? cur.textContent.indexOf(W) + W.length : 0;
    A.evToday().forEach(e => {
      const i = cur ? cur.textContent.indexOf(e.t, from) : -1;
      if (i < 0) return;
      const mid = cur.splitText(i);
      cur = mid.splitText(e.t.length);
      from = 0;
      mid.replaceWith(h('a', { href: e.href }, e.t));
    });
  };
  // fixp8 (p20): always in the front desk Menu while events are on, so nobody is stuck before the first one is planned
  if (A.menuGate) A.menuGate.signups = () => A.modOn('events');
  // fixp8 (p20): Front desk sent to Events (or an event's link) lands on Event sign-ups, not a locked page. The page
  // there shows the event; planning stays with leads and up.
  const toDesk = () => {
    const m = /^#\/events(?:\/([^/?]+))?$/.exec(location.hash || '');
    if (!m || !A.modOn('events') || A.viewOn('events') || !A.VIEWS.signups || !A.viewOn('signups')) return;
    const id = m[1] && decodeURIComponent(m[1]);
    location.replace('#/signups' + (id && here().some(x => x.id === id) ? '/' + encodeURIComponent(id) : ''));
  };
  window.addEventListener('hashchange', toDesk);
  toDesk();
  // fixp8 (p20): Ask the app: "author event check in" got personal checks, "event sign up list" got packages
  const EVQ =
    /^(?!.*\b(rewards?|loyalty|points|newsletter|e-?mail list|mailing list|log ?in|account|password|delivery|shipment|package|parcel|box)\b).*\b(events?|sign[- ]?ups?|rsvps?|author (night|visit|event|signing|talk|reading)|book ?club|story ?time|book signing|launch party)\b/i;
  // fixp16 (p35): "how do I take 300 books to a book fair and track what comes back" got the sign-up steps. Selling away
  // from the store (a book fair, a market, a pop-up) gets its own steps (june.js asks this first).
  const FAIRQ =
    /\b(book ?fairs?|off[- ]?site|pop[- ]?ups?|market (stall|table|booth)|vendor (table|booth)|(take|taking|bring|bringing|took|sell|selling)\b[^.?!]{0,40}\b(to|at) (an?|the) (event|fair|school|market|festival|conference))\b/i;
  A.fairAsk = q => {
    if (!A.modOn('events') || !FAIRQ.test(String(q || ''))) return null;
    const lead = A.viewOn('events') && can(LEAD);
    if (!lead)
      return {
        t: 'Selling away from the store (a book fair, a market) is planned by a manager under Events, as an "Off-site sale or book fair". It shows who goes and lists the books going out and coming back.',
        acts: A.viewOn('signups') ? [['Event sign-ups', '#/signups']] : [],
      };
    return {
      t:
        'Selling away from the store (a book fair, a market):\n' +
        '1. Events › + Plan an event ahead. Kind: Off-site sale or book fair. Add the place, who goes and the partner’s share (like 20%).\n' +
        '2. On the event, scan or type each book going out, then again as it comes back. The app shows what sold.\n' +
        '3. Sell with Shopify POS as usual. For Shopify’s own counts, give the fair a location and transfer the books (steps on the event).\n' +
        '4. After, type the fair’s sales on Today’s sales as its own line, so the store’s day stays.\n' +
        '5. The event shows what you keep after the partner’s share, and adds their share as a bill.',
      acts: [['Plan it on Events', '#/events/plan']],
    };
  };
  A.eventAsk = {
    re: { test: q => A.modOn('events') && EVQ.test(String(q || '')) },
    t: () => (A.viewOn('events') ? 'Events' : 'Event sign-ups'),
    href: () => {
      const x = door()[0];
      return (A.viewOn('events') ? '#/events' : '#/signups') + (x && x.date === today() ? '/' + x.id : '');
    },
    say: () => {
      const x = door()[0],
        lead = A.viewOn('events');
      if (!x)
        return lead
          ? 'Nothing is planned yet. On Events, tap "+ Plan an event ahead" for sign-ups, reminders and copies to order.'
          : 'No event is planned yet. A manager plans it under Events. Then it shows under Event sign-ups in the Menu.';
      return (
        'Next: ' +
        x.title +
        ' (' +
        shortDay(x.date) +
        (x.start ? ' ' + tShort(x.start) : '') +
        ').' +
        (x.plan ? '' : ' Logged: ' + (x.people || 0) + ' came.') +
        ' 1. Open ' +
        (lead ? 'Events' : 'Event sign-ups in the Menu') +
        ' and tap the event. 2. Add each sign-up: name and how many. 3. On the day, tick Here as people arrive. 4. Someone not on the list? Add them under + Walk-in.'
      );
    },
  };
  // fixp11 (p24): "How did event nights do in December?": the events logged that month (managers and the owner, like the
  // impact report), with what "How it went" keeps. Plans not logged are counted apart.
  A.eventsIn = mk => {
    if (!can(MGR)) return null;
    const inM = x => String(x.date || '').startsWith(mk),
      ev = here().filter(x => !x.plan && inM(x)),
      sum = k => ev.reduce((a, x) => a + (+x[k] || 0), 0);
    return {
      ev,
      people: sum('people'),
      copies: sum('copiesSold'),
      sales: Math.round(sum('sales') * 100) / 100,
      raised: Math.round(sum('raised') * 100) / 100,
      plans: here().filter(x => x.plan && inM(x)).length,
    };
  };
  A.badges.signups = () => {
    const x = soon()[0];
    if (!x) return null;
    return {
      t:
        shortDay(x.date) +
        ': ' +
        x.title +
        (x.start && x.date <= A.addDays(today(), 1) ? ' ' + tShort(x.start) : '') +
        ' · ' +
        headcount(x) +
        ' signed up',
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
            // fixp6 (p15): count who can be texted; "Text the 2 signed up" read as 4 of 6 lost
            const L = (x.signups || []).filter(s => !s.remAt),
              reach = L.filter(s => {
                const c = contactOf(s.id) || {};
                return c.em || String(c.ph || '').replace(/\D/g, '').length >= 7;
              }).length,
              moved = L.some(s => s.remWas),
              n = headcount(x),
              when = x.date === t ? 'today' : shortDay(x.date).replace('Tomorrow', 'tomorrow');
            if (reach)
              out.push({
                t:
                  'Remind me: ' +
                  x.title +
                  ' is ' +
                  when +
                  '. ' +
                  (moved ? 'Date changed: remind again. ' : '') +
                  'Text the ' +
                  reach +
                  (reach === (x.signups || []).length && reach === n
                    ? ' signed up'
                    : ' with a phone or email (' + n + ' signed up)') +
                  ' ›',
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
