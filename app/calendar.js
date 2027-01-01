// Store calendar: what is coming up at this store (events, visits, deliveries and rep visits, closed days, meetings,
// deadlines), on the owner's Today and in one list for everyone.
//   #/calendar       the master calendar (plancal.js), which reads this list along with everything else
//   #/calendar/list  everyone sees it; shift leads and up add, change and remove. Import a .ics file from Google, Apple or
//               Outlook calendar. Each item goes to a phone calendar (.ics or Google link).
// Ties in: past events turn into a logged event (Grow > Events, the community impact report) in one tap, and an item
// marked "ask the team to post about it" shows as a quest for staff (quests.js) the week before.
// Data: S().cal (shared area 'cal'): [{id, site, date, time, dur, t, kind, note, promote, by, logged}].
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, isoDay, addDays, uid } = A;
  const S = () => A.state();
  const LEAD = ['lead', 'manager', 'owner'];
  const can = () => LEAD.includes(S().tier);
  const KINDS = {
    event: ['🎉', 'Event'],
    visit: ['👋', 'Visitor or group visit'],
    delivery: ['📦', 'Delivery or sales rep'],
    closed: ['🚪', 'Closed or hours change'],
    meeting: ['🗣️', 'Team meeting or training'],
    deadline: ['⏰', 'Deadline'],
    other: ['📌', 'Other'],
  };
  // k07 (Jan 1 2027): a business that works at the customer's place puts its visits here, and they can repeat
  const jobKind = () => (A.suits({ only: ['cleaning'] }) ? ['🧹', 'Cleaning visit'] : ['🏠', "Job at a customer's"]);
  const kindOf = k => (k === 'job' ? jobKind() : KINDS[k] || KINDS.other);
  const kindList = now => (A.noCounter() || now === 'job' ? [['job', jobKind()]] : []).concat(Object.entries(KINDS));
  // Calendar kinds that can become a logged event (and which Events kind they become)
  const TO_EVENT = { event: 'other', visit: 'school' };
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('calendar')) t.modules.push('calendar');
  });

  function C() {
    const s = S();
    s.cal = s.cal || [];
    return s.cal;
  }
  const today = () => isoDay(new Date());
  const here = () => C().filter(x => x.site === S().site);
  const fmtTime = t => {
    if (!t) return '';
    const [hh, mm] = t.split(':').map(Number);
    return (hh % 12 || 12) + (mm ? ':' + String(mm).padStart(2, '0') : '') + (hh < 12 ? ' am' : ' pm');
  };
  const dayName = d =>
    new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const when = d => (d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : dayName(d));

  // Everything on the calendar between two dates: store items plus logged events with a date ahead.
  function items(from, to) {
    const out = here().filter(x => x.date >= from && x.date < to);
    (S().events || [])
      .filter(e => e.site === S().site && e.date >= from && e.date < to && e.date >= today())
      .forEach(e =>
        out.push({
          id: 'ev-' + e.id,
          site: e.site,
          date: e.date,
          t: e.title,
          kind: 'event',
          note: e.note,
          fromEvents: true,
        }),
      );
    return out.sort((a, b) => (a.date + (a.time || '00:00')).localeCompare(b.date + (b.time || '00:00')));
  }
  const ics = x => ({
    id: x.id,
    date: x.date,
    time: x.time,
    dur: x.dur || 60,
    title: x.t + ' · ' + A.site().name,
    note: x.note || '',
    link: '#/calendar',
  });

  // ---------- .ics import (Google, Apple and Outlook calendars all export this) ----------
  function parseIcs(text) {
    const lines = String(text)
        .replace(/\r?\n[ \t]/g, '')
        .split(/\r?\n/),
      out = [];
    let ev = null;
    const un = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
    for (const ln of lines) {
      if (ln === 'BEGIN:VEVENT') {
        ev = {};
        continue;
      }
      if (ln === 'END:VEVENT') {
        if (ev && ev.date && ev.t) out.push(ev);
        ev = null;
        continue;
      }
      if (!ev) continue;
      const m = ln.match(/^([A-Z-]+)((?:;[^:]*)?):(.*)$/);
      if (!m) continue;
      const [, key, params, val] = m;
      if (key === 'SUMMARY') ev.t = un(val).trim().slice(0, 120);
      else if (key === 'DESCRIPTION') ev.note = un(val).trim().slice(0, 300);
      else if (key === 'LOCATION' && val) ev.where = un(val).trim().slice(0, 120);
      else if (key === 'DTSTART' || key === 'DTEND') {
        const d = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?(Z?)/);
        if (!d) continue;
        let date = d[1] + '-' + d[2] + '-' + d[3],
          time = d[4] ? d[4] + ':' + d[5] : '';
        if (d[6] === 'Z' && time) {
          const t = new Date(Date.UTC(+d[1], +d[2] - 1, +d[3], +d[4], +d[5]));
          date = isoDay(t);
          time = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
        }
        if (key === 'DTSTART') {
          ev.date = date;
          ev.time = /VALUE=DATE(?!-)/.test(params) ? '' : time;
        } else if (ev.time && time && date === ev.date) {
          const [a1, a2] = ev.time.split(':').map(Number),
            [b1, b2] = time.split(':').map(Number);
          ev.dur = Math.max(15, b1 * 60 + b2 - (a1 * 60 + a2));
        }
      }
    }
    return out.map(e => ({ ...e, note: [e.where, e.note].filter(Boolean).join(' · ') }));
  }

  // ---------- the screen ----------
  let showPast = false,
    editing = null;
  function form(x) {
    // "Booked" on a customer request (frontdesk.js) fills this in
    const pre = !x && A.calPre && Date.now() - A.calPre.at < 30 * 6e4 ? A.calPre : null;
    x = x || Object.assign({ date: today(), kind: A.noCounter() ? 'job' : 'event' }, pre || {});
    if (pre && !pre.date) x.date = '';
    const f = h(
      'form',
      { class: 'card grid g2' },
      h('h2', null, x.id ? 'Change it' : pre ? 'Pick the day for ' + pre.t : 'Add to the calendar'),
      h('label', { class: 'f' }, 'Date', h('input', { type: 'date', name: 'date', value: x.date, required: true })),
      h(
        'label',
        { class: 'f' },
        'Time (leave empty for all day)',
        h('input', { type: 'time', name: 'time', value: x.time || '' }),
      ),
      h(
        'label',
        { class: 'f' },
        'What',
        h('input', {
          type: 'text',
          name: 't',
          value: x.t || '',
          required: true,
          maxlength: '120',
          placeholder: A.words().isBook
            ? 'Story time with the preschool'
            : A.noCounter()
              ? 'Smith house, cleaning'
              : 'What is happening',
        }),
      ),
      h(
        'label',
        { class: 'f' },
        'Kind',
        h(
          'select',
          { name: 'kind' },
          kindList(x.kind).map(([k, [ic, t]]) => h('option', { value: k, selected: x.kind === k }, ic + ' ' + t)),
        ),
      ),
      !x.id && A.noCounter()
        ? h(
            'div',
            { class: 'row calrep' },
            h(
              'label',
              { class: 'f' },
              'Repeats',
              h(
                'select',
                { name: 'rep' },
                [
                  ['', 'No, just once'],
                  ['1', 'Every week'],
                  ['2', 'Every 2 weeks'],
                  ['4', 'Every 4 weeks'],
                ].map(([k, t]) => h('option', { value: k, selected: k === (x.rep || '') }, t)),
              ),
            ),
            h(
              'label',
              { class: 'f' },
              'How many visits to add (up to 26)',
              h('input', { type: 'number', name: 'reps', min: '1', max: '26', step: '1', value: '12' }),
            ),
          )
        : null,
      h(
        'label',
        { class: 'f' },
        'How long (minutes)',
        h('input', { type: 'number', name: 'dur', min: '15', step: '15', value: x.dur || 60 }),
      ),
      h(
        'label',
        { class: 'f' },
        'Note (optional)',
        h('input', {
          type: 'text',
          name: 'note',
          value: x.note || '',
          maxlength: '300',
          placeholder: A.noCounter()
            ? 'Address, how to get in, what to bring (no door codes)'
            : 'Who, where, what to set up',
        }),
      ),
      h(
        'p',
        { class: 'small muted' },
        'Everyone on the team sees the calendar, notes too. Keep a private talk (pay, HR, one on one) out of it and write it in Meeting notes.',
      ),
      h(
        'label',
        { class: 'checkrow' },
        h('input', { type: 'checkbox', name: 'promote', checked: !!x.promote }),
        A.noCounter()
          ? 'Remind the team to post about it the week before'
          : 'Ask the team to post about it (shows as a quest the week before)',
      ),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn', type: 'submit' }, x.id ? 'Save' : 'Add it'),
        x.id
          ? h(
              'button',
              {
                class: 'btn ghost',
                type: 'button',
                onclick: () => {
                  editing = null;
                  A.route();
                },
              },
              'Cancel',
            )
          : null,
      ),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f);
      const rec = {
        date: d.get('date'),
        time: d.get('time') || '',
        dur: Math.max(15, +d.get('dur') || 60),
        t: String(d.get('t')).trim(),
        kind: d.get('kind'),
        note: String(d.get('note') || '').trim(),
        promote: !!d.get('promote'),
      };
      if (x.id) {
        Object.assign(C().find(y => y.id === x.id) || {}, rec);
        toast('Saved');
      } else {
        const n = d.get('rep') ? Math.min(26, Math.max(1, parseInt(d.get('reps'), 10) || 1)) : 1,
          rep = n > 1 ? uid() : '';
        for (let i = 0; i < n; i++)
          C().push({
            id: uid(),
            site: S().site,
            by: A.me(),
            ...rec,
            date: addDays(rec.date, i * 7 * (+d.get('rep') || 0)),
            ...(rep ? { rep } : {}),
          });
        A.calPre = null;
        toast(
          n > 1
            ? n +
                ' visits on the calendar, the last on ' +
                dayName(addDays(rec.date, (n - 1) * 7 * +d.get('rep'))) +
                '.'
            : 'On the calendar',
        );
      }
      editing = null;
      A.save();
      A.route();
    });
    return f;
  }
  function importBox() {
    const inp = h('input', { type: 'file', accept: '.ics,text/calendar', 'aria-label': 'Calendar file (.ics)' });
    inp.addEventListener('change', async () => {
      const file = inp.files[0];
      if (!file) return;
      if (file.size > 2e6) return toast('That file is too big. Export a shorter date range.');
      const got = parseIcs(await file.text()).filter(e => e.date >= addDays(today(), -30));
      const have = new Set(here().map(x => x.date + '|' + x.t.toLowerCase()));
      const add = got.filter(e => !have.has(e.date + '|' + e.t.toLowerCase())).slice(0, 300);
      add.forEach(e => C().push({ id: uid(), site: S().site, by: A.me(), kind: 'event', dur: 60, ...e }));
      A.save();
      toast(add.length ? 'Added ' + add.length + ' from ' + file.name : 'Nothing new in that file');
      A.route();
    });
    return h(
      'details',
      { class: 'card' },
      h('summary', null, 'Bring in a calendar file (.ics)'),
      h(
        'p',
        { class: 'small muted' },
        "From Google Calendar: Settings › Import and export › Export. Apple Calendar: File › Export. Outlook: Save calendar. Or an invite's .ics attachment. Things already on the calendar are skipped.",
      ),
      inp,
    );
  }
  function logIt(x) {
    // a past event becomes a logged event in one step (counts toward the impact report)
    const n = h('input', {
      type: 'number',
      min: '0',
      step: '1',
      value: '0',
      'aria-label': 'How many came',
      style: 'max-width:7rem',
    });
    return h(
      'div',
      { class: 'row' },
      h('span', { class: 'small' }, 'How many came?'),
      n,
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            const s = S();
            s.events = s.events || [];
            s.events.push({
              id: uid(),
              site: x.site,
              date: x.date,
              kind: TO_EVENT[x.kind] || 'other',
              title: x.t,
              people: Math.max(0, parseInt(n.value, 10) || 0),
              partners: [],
              raised: 0,
              hours: 0,
              note: x.note || '',
              by: A.me(),
            });
            x.logged = true;
            A.save();
            toast('Logged in Events');
            A.route();
          },
        },
        'Log it in Events',
      ),
    );
  }
  function row(x) {
    const [ic, kt] = kindOf(x.kind),
      past = x.date < today();
    return h(
      'div',
      { class: 'item' },
      h('b', null, ic + ' ' + x.t),
      h(
        'span',
        { class: 'small muted' },
        (x.time ? fmtTime(x.time) + ' · ' : 'All day · ') +
          kt +
          (x.promote ? ' · team asked to post' : '') +
          (x.fromEvents ? ' · from Events' : ''),
      ),
      x.note ? h('span', { class: 'small' }, x.note) : null,
      past && can() && !x.logged && !x.fromEvents && TO_EVENT[x.kind] && A.viewOn('events') ? logIt(x) : null,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'linkbtn',
            type: 'button',
            onclick: () =>
              A.download(
                (x.t.replace(/[^\w]+/g, '-').slice(0, 40) || 'event') + '.ics',
                'text/calendar',
                A.toIcs([ics(x)]),
              ),
          },
          'Add to my calendar',
        ),
        h('a', { class: 'linkbtn', href: A.gcalUrl(ics(x)), target: '_blank', rel: 'noopener' }, 'Google'),
        can() && !x.fromEvents
          ? h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                onclick: () => {
                  editing = x.id;
                  A.route();
                },
              },
              'Change',
            )
          : null,
        can() && !x.fromEvents
          ? h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                onclick: () => {
                  if (!confirm('Take "' + x.t + '" off the calendar?')) return;
                  S().cal = C().filter(y => y.id !== x.id);
                  A.save();
                  A.route();
                },
              },
              'Remove',
            )
          : null,
        // a customer who stops: this visit and the later ones of the same repeat
        can() && x.rep && C().some(y => y.rep === x.rep && y.date > x.date)
          ? h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                onclick: () => {
                  const L = C().filter(y => y.rep === x.rep && y.date >= x.date);
                  if (
                    !confirm('Take "' + x.t + '" off the calendar on this day and ' + (L.length - 1) + ' later ones?')
                  )
                    return;
                  S().cal = C().filter(y => !L.includes(y));
                  A.save();
                  A.route();
                  A.undoToast('Took ' + L.length + ' visits off.', () => {
                    S().cal = C().concat(L);
                    A.save();
                    A.route();
                  });
                },
              },
              'Remove this and later ones',
            )
          : null,
      ),
    );
  }
  // Round 3 (k07): a house booked every 2 weeks gave no sign of when its visits run out
  function goesOn(t) {
    const last = {};
    here().forEach(x => {
      if (x.rep && x.date >= t && !(last[x.rep] && last[x.rep].date >= x.date)) last[x.rep] = x;
    });
    const L = Object.values(last).sort((a, b) => a.date.localeCompare(b.date));
    return L.length
      ? h(
          'details',
          { class: 'small calgoes', open: L.length < 4 ? true : null },
          h('summary', null, h('b', null, 'Repeating visits')),
          h(
            'ul',
            null,
            L.map(x => h('li', null, x.t + ': visits go on to ' + dayName(x.date) + '. Add more below before then.')),
          ),
        )
      : null;
  }
  function byDay(list) {
    const wrap = h('div', { class: 'list calendar' });
    let last = '';
    list.forEach(x => {
      if (x.date !== last) {
        last = x.date;
        wrap.append(h('h3', { class: 'calday' + (x.date === today() ? ' now' : '') }, when(x.date)));
      }
      wrap.append(row(x));
    });
    return wrap;
  }
  function view(v) {
    if (A.masterCalendar && A.param() !== 'list') return A.masterCalendar(v); // the master calendar (plancal.js)
    if (A.masterCalendar) v.append(h('a', { class: 'small', href: '#/calendar' }, '‹ Master calendar'));
    v.append(
      head(
        'Today · ' + A.site().name,
        A.noCounter() ? 'Calendar' : 'Store calendar',
        A.noCounter()
          ? "What's coming up: customer visits, closed days, meetings and deadlines."
          : "What's coming up at the store: events, visits, deliveries, closed days and meetings.",
      ),
    );
    if (editing) {
      const x = C().find(y => y.id === editing);
      if (x) {
        v.append(form(x));
        return;
      }
      editing = null;
    }
    const t = today(),
      ahead = items(t, addDays(t, 120));
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Coming up'),
        ahead.length
          ? [goesOn(t), byDay(ahead)]
          : h(
              'p',
              { class: 'muted' },
              can()
                ? 'Nothing on the calendar yet. Add ' +
                    A.forKind(
                      {
                        bookstore: 'the next story time, a school visit or a delivery day',
                        games: 'the next game night, a release day or a delivery day',
                        cafe: 'the next big order, a music night or a delivery day',
                        nocounter: 'the next visit, a day off or a supply run',
                      },
                      'the next event, a visit or a delivery day',
                    ) +
                    ' below.'
                : 'Nothing on the calendar yet.',
            ),
        ahead.length
          ? h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => A.download('store-calendar.ics', 'text/calendar', A.toIcs(ahead.map(ics))),
              },
              'Add all of these to my calendar (.ics)',
            )
          : null,
      ),
    );
    if (can()) {
      const fm = form();
      if (A.calPre) {
        v.insertBefore(fm, v.lastChild);
        setTimeout(() => {
          if (A.calPre && !A.calPre.seen) {
            A.calPre.seen = true;
            fm.scrollIntoView({ block: 'start' });
          }
        }, 60);
      } else v.append(fm);
      v.append(importBox());
    }
    const past = items(addDays(t, -60), t).reverse();
    if (past.length)
      v.append(
        h(
          'details',
          {
            class: 'card',
            open: showPast,
            ontoggle: e => {
              showPast = e.target.open;
            },
          },
          h('summary', null, 'The last 60 days (' + past.length + ')'),
          byDay(past),
        ),
      );
  }

  A.register({
    id: 'calendar',
    name: 'Store calendar',
    what: "What's coming up: events, visits, deliveries, closed days and meetings, on Today and in one list. Imports .ics files and adds items to phone calendars.",
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: { calendar: { t: 'Calendar', ic: '🗓️', render: view, area: 'home', group: 'Coming up' } },
  });

  // Today: the next 7 days at a glance (everyone past the front desk; front desk sees today's items in the greeting).
  A.homeHooks.push(v => {
    if (!A.viewOn('calendar')) return;
    const t = today(),
      list = items(t, addDays(t, 7));
    const card = h('div', { class: 'card' }, h('h2', null, '🗓️ Coming up this week'));
    if (!list.length)
      card.append(
        h(
          'p',
          { class: 'small muted' },
          'Nothing on the calendar this week. ',
          can() ? h('a', { href: '#/calendar' }, 'Add something') : '',
        ),
      );
    else
      card.append(
        h(
          'ul',
          { class: 'needlist' },
          list
            .slice(0, 5)
            .map(x =>
              h(
                'li',
                null,
                h(
                  'a',
                  { href: '#/calendar' },
                  h('span', null, kindOf(x.kind)[0] + ' ' + x.t),
                  h(
                    'span',
                    { class: 'chip grey' },
                    when(x.date).replace(/,.*$/, '') + (x.time ? ' ' + fmtTime(x.time) : ''),
                  ),
                ),
              ),
            ),
        ),
        list.length > 5 ? h('a', { class: 'small', href: '#/calendar' }, 'And ' + (list.length - 5) + ' more') : '',
      );
    v.append(card);
  });
  // Front desk greeting line: what's on at the store today.
  const before = A.badges._today;
  A.badges._today = () => {
    const mine = before ? before() : '',
      on = items(today(), addDays(today(), 1))
        .slice(0, 2)
        .map(x => (x.time ? fmtTime(x.time) + ' ' : '') + x.t)
        .join(', ');
    return [mine, on ? (A.noCounter() ? 'Today: ' : 'Today at the store: ') + on : ''].filter(Boolean).join(' · ');
  };
  window.SSCalendar = { items, parseIcs, KINDS, kindOf, fmtTime, when };
})();
