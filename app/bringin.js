// Bring in your old system (#/bringin, owner). Christian, Dec 27 2026: "can we build to have those other systems data
// easily transferable to ours for all of the closest ones that have pieces of this?"
//
//   1. The owner drops in the file the other system gives (Homebase, Square, Shopify, Owner, or any spreadsheet).
//   2. lib/bringin-read.js works out what it is and what each column means. The owner sees it and can correct it.
//   3. One tap saves it where the app keeps that kind of thing, and Undo takes it back:
//        team      -> Team (no PIN, no login; everyone starts as staff unless the owner picks a higher level)
//        hours     -> a record of old hours, kept with pay. Never time punches, so a pay run can't pay them twice.
//        shifts    -> Schedule
//        items     -> Inventory (only for a store whose stock is not already coming in from Shopify)
//        customers -> Who's this? (custmem.js does the merging and leaves out health and other private notes)
//        sales     -> Today's sales, which checks the days and the sales tax before saving
// The file is read on this device and never uploaded. Birth dates, Social Security and bank columns are dropped unread.
// "Yes to news" is never carried over: a customer says yes to this store, not to a file.
(function () {
  'use strict';
  const A = window.SSApp,
    R = window.SSBringRead;
  if (!A || !R) return;
  const { h, head, toast, isoDay, addDays, uid } = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner' && (A.demo || A.myRole === 'owner' || !A.sb);
  const today = () => isoDay(new Date());
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const onShopify = () => !A.usesShopify || A.usesShopify();
  const MAX_FILE = 15e6,
    MAX_ITEMS = 5000,
    SHOWN = 8;

  // Where each system keeps its export. Checked Dec 27 2026 on each one's own help pages.
  const HOW = [
    {
      n: 'Homebase',
      gets: 'Your team with jobs and pay, and the hours they worked.',
      steps: [
        'On a computer, sign in to Homebase and open Timesheets.',
        'Pick the dates. A few months is enough to find everyone.',
        'Tap Export (or Download), pick CSV, and pick Detailed if it asks.',
      ],
      note: 'Homebase’s help pages don’t show a file for the coming schedule. If you only have a printout, type next week in by hand.',
      href: 'https://support.joinhomebase.com/s/article/Step-7-Downloading-Exporting-Printing-Timesheets',
    },
    {
      n: 'Square',
      other: true,
      gets: 'Items, customers, team, hours and past sales. Each one is its own file.',
      steps: [
        'Items: Items & orders, Items, Actions, Export Library, CSV.',
        'Customers: Customers, Directory, Import / Export, Export Customers.',
        'Team: Staff, Team, Team members, Export.',
        'Hours: Shifts, Time tracking, Timecards, pick a person, Export shifts.',
        'Sales: Reports, pick the sales report, show it by day, Export.',
      ],
      href: 'https://squareup.com/help/us/en/article/8362',
    },
    {
      n: 'Shopify',
      gets: 'Connect it once and products, stock, sales and customers come in by themselves. Files are only for older sales.',
      steps: [
        'Open Shopify in this app and tap Connect.',
        'The connection reaches back 60 days. For older sales: in Shopify, open Orders, Export, CSV, and drop that file here.',
      ],
      href: '#/shopify',
      act: 'Open Shopify',
    },
    {
      n: 'Owner',
      gets: 'Your customer list.',
      steps: ['In the Owner dashboard, open Customers.', 'Tap Export, pick the dates, and tap Export again.'],
      href: 'https://help.owner.com/en/articles/11833364-how-do-i-export-my-guest-list',
    },
    {
      n: 'Anything else',
      gets: 'Any list with a row of headings: another scheduler, another register, or your own spreadsheet.',
      steps: ['Save or export it as CSV.', 'Drop it here, and check what each column is.'],
    },
  ];

  let src = null, // what was read from the file, as the owner has corrected it
    done = null; // the last thing saved, with its Undo

  const inv = () => {
    const s = S();
    s.inv = s.inv || {};
    return (s.inv[s.site] = s.inv[s.site] || []);
  };

  // ---------- the screen ----------
  function view(v) {
    v.append(
      head(
        'Setup · ' + A.site().name,
        'Bring in your old system',
        'Drop in the file your other system gives you. You see what is in it before anything is saved.',
      ),
    );
    if (!isOwner()) {
      v.append(
        h(
          'div',
          { class: 'card' },
          h('p', null, 'Only the owner can bring in a file, because it can hold pay and customers.'),
        ),
      );
      return;
    }
    const spot = h('div', { class: 'bringspot', 'aria-live': 'polite' });
    v.append(doneCard() || '', fileCard(spot), spot, howCard());
    const old = oldHoursCard();
    if (old && old.open) spot.before(old);
    else if (old) v.append(old);
    if (src) draw(spot);
  }

  function fileCard(spot) {
    const fi = h('input', {
      type: 'file',
      accept: '.csv,.tsv,.txt,text/csv,text/plain',
      'aria-label': 'File from your old system (.csv)',
    });
    const take = async f => {
      if (!f) return;
      if (f.size > MAX_FILE) return toast('That file is too big. Export fewer months at a time.');
      const got = R.read(await f.text(), f.name, today());
      src = Object.assign(got, { file: f.name.slice(0, 80) });
      done = null;
      await A.bringStaff.ready();
      draw(spot);
    };
    fi.addEventListener('change', () => take(fi.files[0]));
    const card = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Pick the file'),
      h(
        'label',
        { class: 'f' },
        'A .csv file from ' + (onShopify() ? 'Homebase' : 'Homebase, Square') + ', Shopify, Owner or a spreadsheet',
        fi,
      ),
      h(
        'p',
        { class: 'small muted' },
        'It is read on this device and not uploaded. Social Security numbers, birth dates and bank details are left out.',
      ),
    );
    card.addEventListener('dragover', e => e.preventDefault());
    card.addEventListener('drop', e => {
      e.preventDefault();
      take(e.dataTransfer.files[0]);
    });
    return card;
  }

  function howCard() {
    // Shopify asks that a store on Shopify's register isn't steered to another one, so Square's steps show only elsewhere.
    const list = HOW.filter(x => !(x.other && onShopify()));
    return h(
      'div',
      { class: 'card' },
      h('h2', null, 'Where to get the file'),
      list.map(x =>
        h(
          'details',
          null,
          h('summary', null, h('b', null, x.n), h('span', { class: 'small muted' }, ' · ' + x.gets)),
          h(
            'ol',
            { class: 'small' },
            x.steps.map(t => h('li', null, t)),
          ),
          x.note ? h('p', { class: 'small muted' }, x.note) : null,
          x.href
            ? h(
                'p',
                { class: 'small' },
                h(
                  'a',
                  x.href[0] === '#' ? { href: x.href } : { href: x.href, target: '_blank', rel: 'noopener' },
                  x.act || x.n + '’s own steps',
                ),
              )
            : null,
        ),
      ),
    );
  }

  function draw(spot) {
    if (src.err) return spot.replaceChildren(h('div', { class: 'card warn' }, h('p', null, src.err)));
    const kind = h(
      'select',
      {
        'aria-label': 'What is in this file',
        onchange: e => {
          src.kind = e.target.value;
          draw(spot);
        },
      },
      h('option', { value: '', selected: src.kind ? null : '' }, 'Pick one'),
      Object.entries(R.KINDS).map(([k, t]) => h('option', { value: k, selected: k === src.kind ? '' : null }, t)),
    );
    const out = h('div', { class: 'grid' });
    spot.replaceChildren(
      h(
        'div',
        { class: 'card bringfile' },
        h('h2', null, src.file),
        h('label', { class: 'f' }, src.kind ? 'This looks like' : 'What is in this file?', kind),
        columnPicker(spot),
        src.dropped.length ? h('p', { class: 'small' }, 'Left out as private: ' + src.dropped.join(', ') + '.') : null,
        out,
      ),
    );
    if (!src.kind) return;
    const left = leftSay(src);
    out.append(
      ...PREVIEW[src.kind](src, spot).filter(Boolean),
      left
        ? h(
            'p',
            { class: 'small bringleft' },
            left + ' ',
            h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                onclick: () => {
                  src.open = true;
                  draw(spot);
                  spot.querySelector('.bringcols').scrollIntoView({ block: 'start' });
                },
              },
              'Need it? Say what it is',
            ),
          )
        : '',
    );
  }
  const headOf = (s, i) => s.heads[i].slice(0, 40) || 'column ' + (i + 1) + ' (no heading)';
  // "Left out: what they like." for the columns that hold something and don't come in
  function leftSay(s) {
    const l = R.leftOut(s).map(i => headOf(s, i));
    return l.length
      ? 'Left out: ' + l.slice(0, 6).join(', ') + (l.length > 6 ? ' and ' + (l.length - 6) + ' more' : '') + '.'
      : '';
  }

  function columnPicker(spot) {
    const pick = i =>
      h(
        'select',
        {
          'aria-label': 'What "' + src.heads[i] + '" is',
          onchange: e => {
            src.cols[i] = e.target.value;
            src.open = true;
            draw(spot);
          },
        },
        Object.entries(R.PLAIN).map(([k, t]) => h('option', { value: k, selected: k === src.cols[i] ? '' : null }, t)),
      );
    // A meaning with no plain name (an item's code, an order's number) is used by the reader and not up for changing.
    const rows = src.heads
      .map((x, i) => ({ x, i }))
      .filter(({ x, i }) => (x || src.body.some(r => r[i])) && R.PLAIN[src.cols[i]]);
    return h(
      'details',
      { class: 'bringcols', open: src.open ? '' : null },
      h('summary', { class: 'small' }, 'Something in the wrong place? Check the columns'),
      h(
        'div',
        { class: 'grid g2' },
        rows.map(({ x, i }) => {
          // Dec 27 (security, v396): a column left out shows no sample value (it may be private).
          const eg = ['skip', 'never'].includes(src.cols[i]) ? '' : (src.body.find(r => r[i]) || [])[i];
          return h('label', { class: 'f' }, headOf(src, i) + (eg ? ' (like "' + eg.slice(0, 30) + '")' : ''), pick(i));
        }),
      ),
    );
  }

  // ---------- one preview per kind: each returns what to show, ending in the Save button ----------
  const none = t => [h('p', { class: 'msg err' }, t)];
  const line = (...x) => h('p', { class: 'small' }, ...x);
  const badLine = n =>
    n ? line(plural(n, 'row') + ' could not be read and ' + (n === 1 ? 'is' : 'are') + ' left out.') : null;
  // One gentle line when the file's sales tax rate isn't the store's
  const rateLine = s => {
    const f = R.taxRate(s),
      own = A.salesTax ? A.salesTax() : null;
    return f == null || own == null || Math.abs(f - own) < 0.1
      ? null
      : line(
          'Sales tax in this file works out to ' + f + '%. Your store is set to ' + own + '%. If yours looks wrong, ',
          h('a', { href: '#/facts' }, 'check it in Store facts'),
          '.',
        );
  };
  const sampleOf = (list, row) => [
    h(
      'ul',
      { class: 'small plainlist' },
      list.slice(0, SHOWN).map(x => h('li', null, row(x))),
    ),
    list.length > SHOWN ? line('and ' + (list.length - SHOWN) + ' more.') : null,
  ];
  function saveButton(label, save) {
    if (A.demo)
      return h(
        'p',
        { class: 'small muted' },
        'This is the sample store, so nothing is saved here. Sign in to your own store to bring in real records.',
      );
    return h(
      'button',
      {
        class: 'btn',
        type: 'button',
        onclick: async e => {
          e.currentTarget.disabled = true;
          const r = await save();
          if (!r) return;
          done = Object.assign(r, { left: leftSay(src), src });
          src = null;
          A.save();
          A.route();
          window.scrollTo(0, 0);
        },
      },
      label,
    );
  }

  // The people in a file who are not on the team, each with a tick and a level.
  function peoplePicker(list) {
    const LEVELS = ['staff', 'lead', 'manager'];
    const rows = list.map(p => {
      p.on = p.on !== false;
      p.tier = p.tier || 'staff';
      return h(
        'div',
        { class: 'row bringperson' },
        h(
          'label',
          { class: 'checkrow' },
          h('input', { type: 'checkbox', checked: p.on, onchange: e => (p.on = e.target.checked) }),
          h(
            'span',
            null,
            h('b', null, p.n),
            h(
              'span',
              { class: 'small muted' },
              [p.role, p.rate ? A.money(p.rate) + '/h' : 'pay not in the file']
                .filter(Boolean)
                .map(x => ' · ' + x)
                .join(''),
            ),
          ),
        ),
        h(
          'select',
          { 'aria-label': 'Level for ' + p.n, onchange: e => (p.tier = e.target.value) },
          LEVELS.map(t => h('option', { value: t, selected: t === p.tier ? '' : null }, A.tierName(t))),
        ),
      );
    });
    return h('div', { class: 'list' }, rows);
  }
  const newOnes = list => list.filter(p => !A.bringStaff.find(p.n));
  const lowPay = list => list.filter(p => p.rate && p.rate < 7.25);
  const lowLine = list => {
    const low = lowPay(list),
      under = underState(list.filter(p => !low.includes(p)));
    return low.length || under
      ? h(
          'div',
          null,
          low.length
            ? line('Pay below $7.25 an hour is left empty for you to check: ' + low.map(p => p.n).join(', ') + '.')
            : null,
          under,
        )
      : null;
  };
  // kept as the file has it (some people may be paid less), but said: below the store's own state minimum wage
  function underState(list) {
    const m = A.stateMinWage ? A.stateMinWage() : null,
      low = m && m.r ? list.filter(p => p.rate && p.rate < m.r) : [];
    return low.length
      ? line(
          m.label +
            "'s minimum wage is " +
            A.money(m.r) +
            ' an hour. Below it in this file: ' +
            low.map(p => p.n).join(', ') +
            ". Check their pay on Team. Some teens, new hires, people who get tips or small stores have a lower one: your state's labor office says.",
        )
      : null;
  }
  const pinLine = () =>
    line('They come in without a PIN or a login. Give each person a PIN on Team so they can clock in.');

  // The people behind a pile of time cards, with their newest job and pay.
  function peopleIn(cards) {
    const by = new Map();
    [...cards]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .forEach(c => {
        const p = by.get(R.keyOf(c.n)) || { n: c.n, email: '', role: '', rate: null, last: c.date };
        p.role = p.role || c.role;
        if (p.rate == null) p.rate = c.rate;
        by.set(R.keyOf(c.n), p);
      });
    return [...by.values()];
  }

  const PREVIEW = {
    team(s) {
      const t = R.team(s),
        fresh = newOnes(t.people),
        here = t.people.length - fresh.length;
      if (!t.people.length) return none('No names found. Check which column is the name.');
      if (!fresh.length) return none('Everyone in this file is already on your team.');
      return [
        h(
          'p',
          null,
          h('b', null, plural(fresh.length, 'person', 'people') + ' to add.'),
          here ? ' ' + here + ' already here, left as they are.' : '',
        ),
        peoplePicker(fresh),
        t.noRate ? line('A yearly salary is not an hourly rate, so that pay is left empty.') : null,
        lowLine(fresh),
        pinLine(),
        saveButton('Add them to the team', () => {
          const r = A.bringStaff.people(fresh.filter(p => p.on));
          return result(
            'team',
            plural(r.ids.length, 'person', 'people') + ' added to your team.',
            ['#/team', 'Open Team'],
            () => A.bringStaff.undo({ people: r.ids }),
          );
        }),
      ];
    },

    hours(s) {
      const { cards, bad } = R.cards(s),
        worked = cards.filter(c => c.h != null && c.date <= today());
      if (!worked.length) return none('No hours found. Check which columns are the name, the day and the hours.');
      const days = worked.map(c => c.date).sort(),
        total = worked.reduce((a, c) => a + c.h, 0),
        fresh = newOnes(peopleIn(worked)),
        cutoff = addDays(days[days.length - 1], -45),
        seen = hereAlready(worked);
      // Someone last seen months ago has probably left: listed, but not ticked.
      fresh.forEach(p => 'on' in p || (p.on = p.last >= cutoff));
      const week = addDays(today(), -new Date(today() + 'T12:00:00').getDay()),
        thisWeek = days[days.length - 1] >= week;
      return [
        h(
          'p',
          null,
          h('b', null, A.fmtHrs(total * 60) + ' for ' + plural(peopleIn(worked).length, 'person', 'people')),
          ', ' + A.fmtDate(days[0]) + ' to ' + A.fmtDate(days[days.length - 1]) + '.',
        ),
        line(
          'Kept as a record of old hours. They don’t go into Timesheets or a pay run here, so nobody is paid twice.',
        ),
        seen ? line(seen) : null,
        thisWeek
          ? h(
              'p',
              { class: 'small msg' },
              'Some of these hours are from this week. Timesheets here won’t count them, so pay this week from your old system, or check overtime by hand.',
            )
          : null,
        fresh.length ? h('h3', null, 'Also add these people to your team?') : null,
        fresh.length ? peoplePicker(fresh) : null,
        lowLine(fresh),
        fresh.length ? pinLine() : null,
        badLine(bad),
        line(
          'Keep the original file too: the law asks for time records for at least 2 years, and payroll records for 3.',
        ),
        saveButton('Save the hours', () => {
          const box = A.bringStaff.hours(),
            was = JSON.parse(JSON.stringify(box)),
            add = {};
          // Two shifts in one day add up. A day brought in before is replaced, so the same file twice changes nothing.
          worked.forEach(c => {
            const k = R.keyOf(c.n);
            add[k] = add[k] || { n: c.n, d: {}, p: {} };
            add[k].d[c.date] = Math.round(((add[k].d[c.date] || 0) + c.h) * 100) / 100;
            // p: what that day's hours paid, kept with pay, so Money can say it isn't in the month (A.bringPay)
            const pay = c.pay || (c.rate ? c.h * c.rate : 0);
            if (pay) add[k].p[c.date] = Math.round(((add[k].p[c.date] || 0) + pay) * 100) / 100;
          });
          Object.keys(add).forEach(k => {
            box[k] = box[k] || { n: add[k].n, d: {} };
            Object.assign(box[k].d, add[k].d);
            box[k].p = Object.assign(box[k].p || {}, add[k].p);
          });
          const r = A.bringStaff.people(fresh.filter(p => p.on));
          return result(
            'hours',
            A.fmtHrs(total * 60) +
              ' of old hours saved.' +
              (seen ? ' ' + seen : '') +
              (r.ids.length ? ' ' + plural(r.ids.length, 'person', 'people') + ' added to your team.' : ''),
            r.ids.length ? ['#/team', 'Open Team'] : null,
            () => {
              const now = A.bringStaff.hours();
              Object.keys(now).forEach(k => delete now[k]);
              Object.assign(now, was);
              A.bringStaff.undo({ people: r.ids });
            },
          );
        }),
      ];
    },

    shifts(s) {
      const { cards, bad } = R.cards(s),
        list = cards.filter(c => c.start && c.end && c.date >= today()),
        old = cards.length - list.length;
      if (!list.length)
        return none('No coming shifts found. Each row needs a name, a day from today on, a start and an end.');
      const fresh = newOnes(peopleIn(list));
      return [
        h(
          'p',
          null,
          h(
            'b',
            null,
            plural(list.length, 'shift') + ' for ' + plural(peopleIn(list).length, 'person', 'people') + '.',
          ),
        ),
        ...sampleOf(
          list,
          c =>
            c.n +
            ' · ' +
            A.fmtDate(c.date) +
            ' · ' +
            A.fmtTime(new Date(c.date + 'T' + c.start)) +
            ' to ' +
            A.fmtTime(new Date(c.date + 'T' + c.end)),
        ),
        old ? line(plural(old, 'row') + ' already past or without both times, left out.') : null,
        badLine(bad),
        fresh.length ? h('h3', null, 'Not on your team yet') : null,
        fresh.length ? peoplePicker(fresh) : null,
        fresh.length ? line('Untick someone and their shifts stay out too.') : null,
        lowLine(fresh),
        fresh.length ? pinLine() : null,
        line('Nobody is messaged. Tell your team when the schedule looks right.'),
        saveButton('Put them on the schedule', () => {
          const p = A.bringStaff.people(fresh.filter(x => x.on)),
            r = A.bringStaff.shifts(list);
          return result(
            'shifts',
            plural(r.ids.length, 'shift') +
              ' on the schedule.' +
              (r.twice ? ' ' + r.twice + ' were already there.' : '') +
              (r.noOne ? ' ' + r.noOne + ' left out with the people you unticked.' : ''),
            ['#/schedule', 'Open the schedule'],
            () => A.bringStaff.undo({ people: p.ids, shifts: r.ids }),
          );
        }),
      ];
    },

    items(s) {
      if (onShopify())
        return [
          h(
            'p',
            null,
            'Your items and counts come in from Shopify by themselves, so a list here would double them. Add new products in Shopify.',
          ),
          h('div', { class: 'row' }, h('a', { class: 'btn ghost sm', href: '#/shopify' }, 'Open Shopify')),
        ];
      const { items: found, bad, twice } = R.items(s),
        items = found.filter(x => x.price != null), // with no price, Ring up a sale would sell it for $0
        noPrice = found.length - items.length;
      if (!items.length)
        return none('No items with a price found. Check which columns are the item name and the price.');
      const keys = new Set(
          inv()
            .flatMap(x => [x.isbn, x.sku, x.t])
            .filter(Boolean)
            .map(R.keyOf),
        ),
        fresh = items.filter(x => ![x.code, x.sku, x.t].filter(Boolean).some(k => keys.has(R.keyOf(k)))),
        here = items.length - fresh.length,
        below = fresh.filter(x => x.below).length,
        blank = fresh.filter(x => x.blank).length,
        used = fresh.filter(x => x.used).length,
        noCost = A.noCostSay ? A.noCostSay(fresh) : '';
      if (!fresh.length) return none('Every item in this file is already in Inventory.');
      if (inv().length + fresh.length > MAX_ITEMS)
        return none(
          'That is ' +
            fresh.length +
            ' new items. Inventory holds up to ' +
            MAX_ITEMS +
            ' here. Split the file and leave out what you no longer sell.',
        );
      return [
        h(
          'p',
          null,
          h('b', null, plural(fresh.length, 'item') + ' to add.'),
          here ? ' ' + here + ' already here, left as they are.' : '',
        ),
        ...sampleOf(
          fresh,
          x =>
            x.t +
            (x.a ? ', ' + x.a : '') +
            ' · ' +
            A.money(x.price) +
            ' · ' +
            (x.blank ? 'no count' : x.have + ' on hand'),
        ),
        used ? line(plural(used, 'item') + ' marked used.') : null,
        noCost ? line(noCost) : null,
        blank
          ? line(plural(blank, 'item') + ' with no count in the file. Inventory says "not counted" until you count.')
          : null,
        noPrice
          ? line(
              plural(noPrice, 'item') +
                ' with no price, left out. Add ' +
                (noPrice === 1 ? 'it' : 'them') +
                ' in Inventory with a price.',
            )
          : null,
        below ? line(plural(below, 'item') + ' with a count below zero, set to 0.') : null,
        twice ? line(plural(twice, 'row') + ' repeating an item, left out.') : null,
        badLine(bad),
        rateLine(s),
        line('Counts are only as right as the old system’s. Count a shelf or two after.'),
        saveButton('Add to Inventory', () => {
          const ids = fresh.map(x => {
            const book =
                window.SSInventory && window.SSInventory.isbnOk(x.code) && /^97[89]|^\d{9}[\dX]$/i.test(x.code),
              it = {
                sku: x.sku || x.code || 'P' + uid(),
                t: x.t,
                cat: x.cat,
                have: x.have,
                min: x.min,
                sold30: 0,
                cost: x.cost == null ? null : Math.max(0, x.cost),
                price: x.price,
                vendor: x.vendor,
                lead: 0,
                src: x.used ? 'used' : 'stock',
              };
            if (x.blank) it.uncounted = true;
            if (book) it.isbn = x.code;
            else if (x.code) it.barcode = x.code;
            if (x.tax === false) it.tax = false;
            if (x.a) it.a = x.a;
            inv().push(it);
            return it;
          });
          const mark = new Set(ids.map(x => x.sku + '|' + x.t));
          return result(
            'items',
            plural(ids.length, 'item') + ' added to Inventory.' + (noCost ? ' ' + noCost : ''),
            ['#/inventory', 'Open Inventory'],
            () => {
              const s2 = S();
              s2.inv[s2.site] = inv().filter(x => !mark.has(x.sku + '|' + x.t));
            },
          );
        }),
      ];
    },

    customers(s) {
      const C = window.SSCustMem,
        c = R.customers(s),
        p = C && c.count ? C.planImport(c.csv) : { err: 'No customer names found. Check which column is the name.' };
      if (p.err) return none(p.err);
      const fresh = p.people.filter(x => !x.match).length;
      return [
        h(
          'p',
          null,
          h(
            'b',
            null,
            plural(p.people.length, 'customer') +
              ': ' +
              fresh +
              ' new, ' +
              (p.people.length - fresh) +
              ' already here.',
          ),
        ),
        ...sampleOf(p.people, x => [x.n, x.add.phone, x.add.email, ...x.add.notes].filter(Boolean).join(' · ')),
        c.nameless ? line(plural(c.nameless, 'row') + ' with no name, left out.') : null,
        p.dropped
          ? line(plural(p.dropped, 'note') + ' left out for looking like health or other private details.')
          : null,
        line('Nobody is signed up for news by this. Ask each customer, and mark their yes on their card.'),
        saveButton('Bring them in', () => {
          const list = () => S().people.customers[S().site] || [],
            before = new Set(list().map(x => x.id)),
            r = C.runImport(p, src.file);
          if (r.err) return void toast(r.err);
          const ids = new Set(
            list()
              .map(x => x.id)
              .filter(id => !before.has(id)),
          );
          return result(
            'customers',
            r.added + ' new, ' + r.merged + ' updated.',
            ['#/whois', 'Open Who’s this?'],
            () => {
              const s2 = S();
              s2.people.customers[s2.site] = list().filter(x => !ids.has(x.id) || (x.orders || []).length);
            },
            r.merged ? 'Undo removes the new ones. Details added to people already here stay.' : '',
          );
        }),
      ];
    },

    sales(s) {
      const x = R.sales(s);
      if (!x.days.length) return none('No sales found. Check which columns are the day and the total.');
      const minus = x.minus.map(d => A.fmtDate(d)).join(', ');
      return [
        h(
          'p',
          null,
          h('b', null, plural(x.days.length, 'day') + ' of sales'),
          ', ' +
            A.fmtDate(x.days[0]) +
            ' to ' +
            A.fmtDate(x.days[x.days.length - 1]) +
            ', ' +
            A.money(x.net) +
            (x.taxKnown ? ' before sales tax.' : ' in total.'),
        ),
        s.cols.includes('status')
          ? line(
              'Orders not paid are left out' +
                (x.skipped ? ' (' + x.skipped + ')' : '') +
                '. A refund comes off the day of the sale.',
            )
          : null,
        minus
          ? line(
              'More refunds than sales on ' +
                minus +
                '. Today’s sales can’t hold a day below zero, so take that amount off a day near it.',
            )
          : null,
        badLine(x.bad),
        rateLine(s),
        line('Next, Today’s sales checks for days it already has and asks about sales tax. You save it there.'),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              A.bringSales = x.csv;
              src = null;
              location.hash = '#/sales/import';
            },
          },
          'Check the days',
        ),
      ];
    },
  };

  // ---------- after saving ----------
  function result(kind, say, open, undo, undoNote) {
    // site: where it was saved. Undo takes it back from there, whichever store is picked by then.
    return { kind, say, open, undo, undoNote, site: S().site };
  }
  function doneCard() {
    if (!done) return null;
    const d = done;
    return h(
      'div',
      { class: 'card good bringdone', role: 'status' },
      h('p', null, h('b', null, 'Done. '), d.say, d.site === S().site ? '' : ' At ' + A.setupOf(d.site).name + '.'),
      h(
        'div',
        { class: 'row' },
        d.open ? h('a', { class: 'btn sm', href: d.open[0] }, d.open[1]) : null,
        h(
          'button',
          {
            class: 'btn ghost sm',
            type: 'button',
            onclick: () => {
              const here = S().site;
              takeBack(d);
              toast(d.site === here ? 'Taken back.' : 'Taken back at ' + A.setupOf(d.site).name + '.');
              A.route();
            },
          },
          'Undo',
        ),
      ),
      h(
        'p',
        { class: 'small bringundo' },
        (d.undoNote ? d.undoNote + ' ' : '') +
          'Undo works only until you close the app or pick another file. After that, what you brought in stays.',
      ),
      d.left && d.site === S().site
        ? h(
            'p',
            { class: 'small bringleft' },
            d.left + ' ',
            h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                onclick: () => {
                  takeBack(d);
                  src = Object.assign(d.src, { open: true });
                  A.route();
                },
              },
              'Bring it in',
            ),
            ' takes this back and opens the file again, so you can say what it is.',
          )
        : null,
    );
  }
  function takeBack(d) {
    const s = S(),
      here = s.site;
    s.site = d.site;
    try {
      d.undo();
    } finally {
      s.site = here;
    }
    done = null;
    A.save();
  }

  const oldHours = () => ((S().pay || {}).oldHours || {})[S().site] || {};
  // The same days brought in before: said, like items and customers already here. They are replaced, never doubled.
  function hereAlready(cards) {
    const box = oldHours(),
      days = new Set(cards.map(c => R.keyOf(c.n) + '|' + c.date)),
      n = [...days].filter(x => {
        const [k, d] = x.split('|');
        return box[k] && d in box[k].d;
      }).length;
    if (!n) return '';
    return n === days.size
      ? 'All of these hours were already here. Nothing is doubled.'
      : plural(n, 'day') + ' of these hours ' + (n === 1 ? 'was' : 'were') + ' already here. Nothing is doubled.';
  }
  // Old hours between two days and about what they paid, as an estimate for Money, the Weekly summary and the income tax
  // (A.books.oldPay asks with the month boxes typed on Tax year). Nothing is written to the books. Never twice: a day
  // counts only when that person has no clock-in on it, no paid pay run covers it, and no Payroll is logged for its month
  // (in Expenses, or typed on Tax year: typedPay says which months). cost: with the employer taxes, as clock pay counts.
  // Null for anyone who may not see pay. Hours brought in before pay was kept use that person's pay on Team.
  A.bringPay = (from, end, site, typedPay) => {
    if (A.demo || A.RANK[S().tier] < A.RANK.manager) return null;
    site = site || S().site;
    const people = (S().pay || {}).people || {},
      box = ((S().pay || {}).oldHours || {})[site] || {},
      logged = new Set(
        (S().exp || [])
          .filter(x => x.site === site && x.cat === 'Payroll' && x.date && !/^payroll:/.test(x.src || ''))
          .flatMap(x => [String(x.date).slice(0, 7), x.covers || '']),
      ),
      runs = ((S().payroll || {}).runs || []).filter(r => r.site === site && r.status === 'paid'),
      punches = ((S().shifts || {}).punches || {})[site] || [],
      covered = d =>
        logged.has(d.slice(0, 7)) ||
        (typedPay && typedPay(d.slice(0, 7))) ||
        runs.some(r => r.start <= d && r.end >= d);
    let hours = 0,
      pay = 0;
    const who = [];
    Object.values(box).forEach(x => {
      const days = Object.keys(x.d).filter(d => d >= from && d <= end && !covered(d));
      if (!days.length) return;
      const per = A.bringStaff && A.bringStaff.find(x.n),
        rate = per ? +(people[per.id] || {}).rate || 0 : 0,
        here = new Set(
          punches.filter(q => q.in && (per ? q.pid === per.id : q.who === x.n)).map(q => isoDay(new Date(q.in))),
        );
      days
        .filter(d => !here.has(d))
        .forEach(d => {
          hours += x.d[d];
          pay += (x.p || {})[d] || x.d[d] * rate;
          if (!who.includes(x.n)) who.push(x.n);
        });
    });
    const r2 = n => Math.round(n * 100) / 100;
    return hours ? { hours, pay: r2(pay), cost: r2(pay * (1 + A.PAYROLL_TAX)), who } : null;
  };
  // "about $3,858 pay for the hours you brought in, plus about $424 payroll taxes"
  A.oldPaySay = o => {
    const w = n => A.money(Math.round(n)).replace(/\.00$/, '');
    return (
      'about ' + w(o.pay) + ' pay for the hours you brought in, plus about ' + w(o.cost - o.pay) + ' payroll taxes'
    );
  };
  // One quiet way here from a screen that is still empty. Customers and stock come in from Shopify by themselves, so a
  // Shopify store isn't offered a file for those (notShopify).
  A.bringLink = (ask, act, notShopify) =>
    A.demo || !isOwner() || (notShopify && onShopify())
      ? null
      : h('p', { class: 'small bringlink' }, ask + ' ', h('a', { href: '#/bringin' }, act + ' ›'));

  // Timesheets and Pay period, a week or period with hours brought in: who worked, said as a record. Never pay owed here.
  A.bringHours = (from, end) => {
    if (A.demo || A.RANK[S().tier] < A.RANK.manager) return null;
    const who = Object.values(oldHours())
      .map(x => ({
        n: x.n,
        h: Object.keys(x.d)
          .filter(d => d >= from && d <= end)
          .reduce((a, d) => a + x.d[d], 0),
      }))
      .filter(x => x.h > 0)
      .sort((a, b) => a.n.localeCompare(b.n));
    if (!who.length) return null;
    const el = h(
      'p',
      { class: 'small msg bringhours' },
      h('b', null, 'Brought in from your old system: '),
      who.map(x => x.n + ' ' + A.fmtHrs(x.h * 60)).join(', ') + '. ',
      'This is a record only. It is not in the hours or pay below. ',
      isOwner() ? h('a', { href: '#/bringin/hours' }, 'See the old hours ›') : '',
    );
    return { who, el };
  };
  A.hasOldHours = () => A.RANK[S().tier] >= A.RANK.manager && Object.keys(oldHours()).length > 0;

  // The hours kept from the old system, by person, with the days as a download.
  function oldHoursCard() {
    const box = oldHours(),
      list = Object.values(box).sort((a, b) => a.n.localeCompare(b.n));
    if (!list.length) return null;
    const row = p => {
      const d = Object.keys(p.d).sort();
      return h(
        'li',
        null,
        h('b', null, p.n),
        ': ' +
          A.fmtHrs(d.reduce((a, x) => a + p.d[x], 0) * 60) +
          ', ' +
          A.fmtDate(d[0]) +
          ' to ' +
          A.fmtDate(d[d.length - 1]),
      );
    };
    const get = () =>
      A.download(
        'old-hours-' + today() + '.csv',
        'text/csv',
        A.toCsv([
          ['Name', 'Day', 'Hours'],
          ...list.flatMap(p =>
            Object.keys(p.d)
              .sort()
              .map(d => [p.n, d, p.d[d]]),
          ),
        ]),
      );
    return h(
      'details',
      { class: 'card oldhours', open: A.param && A.param() === 'hours' ? '' : null },
      h('summary', null, h('b', null, 'Old hours you brought in')),
      h('ul', { class: 'small plainlist' }, list.map(row)),
      h('button', { class: 'btn ghost sm', type: 'button', onclick: get }, 'Download them (.csv)'),
    );
  }

  A.register({
    id: 'setup',
    name: 'Setup',
    what: 'Location name, business type and role names.',
    tiers: ['owner'],
    views: {
      bringin: {
        t: 'Bring in your old system',
        ic: '📦',
        render: view,
        min: 'owner',
        area: 'settings',
        group: 'This store',
      },
    },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      bringin:
        'Pick the file, check the line that says what was found, then tap the button. Undo is on the same screen.',
    });
})();
