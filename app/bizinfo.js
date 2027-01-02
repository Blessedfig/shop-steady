// Business details + the browser helper. Owner only.
//   #/bizinfo  the store's business details that vendor forms ask for (legal name, address, EIN, seller's permit, SAN...),
//              typed once here. The Downtown Stube Helper browser extension (extension/) fills them into a vendor's form
//              only when the owner clicks, and every use is listed here with the website it was for.
// Data: supabase/extension.sql (business_profile, owner only through business_profile_get / _save / _log).
// Never stored: passwords, bank or card numbers, Social Security numbers.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast } = A;
  const live = () => !A.demo && A.sb;
  const GROUPS = [
    [
      'The business',
      [
        ['legal_name', 'Legal business name', 'As on your IRS and state papers'],
        ['dba', 'Store name (doing business as)'],
        ['entity_type', 'Business type', 'As on your IRS papers. Not sure? Ask your accountant.'],
        ['store_type', 'Kind of store', 'For example: Independent bookstore'],
        ['year_started', 'Year started', 'For example: 2025, or March 2025', { maxlength: '20' }],
        ['square_feet', 'Selling space (square feet)', null, { inputmode: 'numeric' }],
        ['website', 'Website', null, { type: 'url' }],
      ],
    ],
    [
      'Tax and trade numbers',
      [
        [
          'ein',
          'Federal EIN',
          '9 digits, like 12-3456789',
          { inputmode: 'numeric', maxlength: '10', autocomplete: 'off' },
        ],
        [
          'seller_permit',
          "Seller's permit / sales tax number",
          "The number on your Wisconsin seller's permit, which goes on the S-211 resale certificate",
          { autocomplete: 'off' },
        ],
        ['resale_state', 'State that issued it', null, { maxlength: '40' }],
        ['san', 'SAN (Standard Address Number)', "Your store's book-trade address number, if you have one"],
        ['duns', 'DUNS number', 'Only if a vendor asks'],
      ],
    ],
    [
      'Who to contact',
      [
        ['contact_name', 'Your name'],
        ['contact_first', 'First name'],
        ['contact_last', 'Last name'],
        ['contact_title', 'Your title', 'For example: Owner'],
        ['email', 'Email', null, { type: 'email' }],
        ['phone', 'Phone', null, { type: 'tel' }],
      ],
    ],
    [
      'Address',
      [
        ['street', 'Street'],
        ['street2', 'Suite or unit'],
        ['city', 'City'],
        ['state', 'State', null, { maxlength: '40' }],
        ['zip', 'ZIP', null, { inputmode: 'numeric', maxlength: '10' }],
        ['country', 'Country'],
      ],
    ],
    [
      'Anything else vendors ask',
      [['notes', 'Notes', 'Kept with your details. Shown to you, not filled into forms.', { maxlength: '600' }]],
    ],
  ];
  // fixw35 (a02): Business type is a choice (the lender package reads "Sole" or "Single" as one owner, 100%)
  const ENTITY = [
    'Sole proprietor',
    'Single-member LLC',
    'LLC (more than one owner)',
    'S corp',
    'Partnership',
    'Other',
  ];
  const entityBox = (v, attrs) =>
    h(
      'select',
      Object.assign({ name: 'entity_type' }, attrs || {}),
      h('option', { value: '' }, 'Pick one'),
      ...(v && !ENTITY.includes(v) ? [v] : []).concat(ENTITY).map(x => h('option', { value: x, selected: x === v }, x)),
    );
  // The same answer runs Owner duties (which tax returns apply), which asked again after it was saved here. An answer
  // given there stays; both are the owner's alone.
  const ENTITY_DUTY = [
    [/^sole prop/i, 'sole', ''],
    [/^(single-member llc|llc \(single member\))/i, 'llc', 'one'],
    [/^llc \(more than one/i, 'llc', 'more'],
    [/^s corp/i, 'corp', ''],
  ];
  function entityToDuties(type, sid, changed) {
    const m = ENTITY_DUTY.find(x => x[0].test(type || '')),
      s = A.state();
    if (!m || s.tier !== 'owner' || !window.SSDuties) return;
    s.duties = s.duties && typeof s.duties === 'object' ? s.duties : {};
    const d = (s.duties[sid] = s.duties[sid] || {}),
      a = (d.a = d.a || {});
    if (a.entity && !changed) return;
    if (a.entity === m[1] && (!m[2] || a.owners === m[2])) return;
    a.entity = m[1];
    if (m[2]) a.owners = m[2];
    A.save();
  }
  const DEMO = {
    legal_name: 'Sample Books LLC',
    dba: 'Sample Books',
    entity_type: 'LLC (single member)',
    store_type: 'Independent bookstore',
    year_started: 2022,
    contact_name: 'Sam Sample',
    contact_title: 'Owner',
    email: 'owner@example.com',
    phone: '(715) 555-0100',
    street: '100 Main St',
    city: 'Anytown',
    state: 'WI',
    zip: '54999',
    country: 'United States',
    ship_same: true,
  };

  const SHARED = {
    street: 'business.street',
    city: 'business.city',
    state: 'business.state',
    zip: 'business.zip',
    website: 'business.website',
    phone: 'business.phone',
    store_type: 'business.store_type',
    year_started: 'business.year_started',
    square_feet: 'building.sales_floor_sqft',
  };
  // Wave 4 (zv285; council r122 #11): with two stores, these are kept per store. Legal name, EIN, permits and the
  // contact are the business's (shared); the store name, kind, address, phone, website, year and floor are the store's.
  const PER = ['dba'].concat(Object.keys(SHARED));
  let dirty = false;
  // Dec 27 (a02): after Save, a redraw put back "Nothing changed yet". The last save per store, said until reload.
  const savedAt = {};
  const savedSay = t => '✓ Saved ' + A.clockAt(t);
  window.addEventListener('beforeunload', e => {
    if (dirty && location.hash.startsWith('#/bizinfo')) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  // Typing the store's name here names the store everywhere (Setup and Quick start read the same name)
  function saveName(n, id) {
    const st = A.state(),
      cur = A.setupOf(id);
    if (!n || (cur.named !== false && cur.name === n)) return;
    const o = (st.setup[cur.id] = st.setup[cur.id] || {});
    o.name = n.slice(0, 60);
    A.save();
    if (A.fillSwitchers) A.fillSwitchers();
  }
  // w35 (a03): "Change the sales tax rate" opens the rate box alone (#/bizinfo/rate), not the vendor-form page
  function rateOnly(v) {
    const sid = A.state().site,
      ts = A.taxState ? A.taxState() : { picked: false },
      r0 = A.storeTax(sid),
      said = h('span', { class: 'small muted', 'aria-live': 'polite' }),
      rate = h('input', {
        type: 'number',
        min: '0',
        max: '20',
        step: '0.001',
        inputmode: 'decimal',
        value: r0 == null ? '' : r0,
        'aria-label': 'Sales tax rate (%)',
      });
    const keep = n => {
      if (n != null && !(n >= 0 && n <= 20)) return toast('Type the rate as a percent, like 6.875');
      A.setStoreTax(n, sid);
      rate.value = n == null ? '' : A.storeTax(sid);
      said.textContent = n == null ? 'Cleared.' : '✓ Saved: sales tax ' + A.storeTax(sid) + '%. Money uses it too.';
    };
    if (A.noSalesTax && A.noSalesTax(sid)) said.textContent = A.noSalesTaxSay();
    rate.addEventListener('change', () => keep(rate.value === '' ? null : +rate.value));
    const sug = r0 == null && A.taxSuggest ? A.taxSuggest(n => (keep(n), sug && sug.remove())) : null;
    v.append(
      head(
        'Settings · owner only',
        'Sales tax rate',
        "One rate, state and local together. Money and Today's sales use it.",
      ),
      h(
        'div',
        { class: 'card grid', id: 'taxrate' },
        h(
          'p',
          { class: 'small' },
          'State: ' + (ts.picked ? ts.label : 'not picked yet') + '. ',
          h('a', { href: '#/bizinfo' }, 'Change it'),
        ),
        h('label', { class: 'f' }, 'Sales tax rate (%)', rate),
        A.rateLookup ? A.rateLookup() : null,
        sug,
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            { class: 'btn', type: 'button', onclick: () => keep(rate.value === '' ? null : +rate.value) },
            'Save rate',
          ),
          said,
        ),
      ),
      h('p', { class: 'small' }, h('a', { href: '#/bizinfo' }, 'All business details ›')),
    );
  }
  async function view(v) {
    if (A.param() === 'rate') return rateOnly(v);
    v.append(
      head(
        'Settings · owner only',
        'Business details',
        "What vendor forms ask for, typed once. The browser helper fills these into a vendor's form only when you click, and never presses Submit.",
      ),
    );
    const body = h('div', { class: 'grid' }, h('p', { class: 'muted' }, 'Loading…'));
    v.append(body);
    let p,
      log = [];
    if (!live()) {
      p = A.state().bizDemo || DEMO; // the demo keeps what was saved on this device (zv288)
    } else {
      const r = await A.sb.rpc('business_profile_get', { p_site: 'app', p_purpose: 'view' });
      if (r.error) {
        body.replaceChildren(
          h(
            'div',
            { class: 'card' },
            /owner-only/.test(r.error.message)
              ? A.needLevel('owner', 'Business details')
              : h(
                  'p',
                  null,
                  "Business details aren't set up in the database yet. Run supabase/extension.sql (or the go-live file), then reload.",
                  A.sqlLinks('extension.sql'),
                ),
            h('p', { class: 'small muted' }, r.error.message),
          ),
        );
        return;
      }
      p = r.data || {};
      const l = await A.sb.rpc('business_profile_log', { p_limit: 30 });
      log = (l.data || []).filter(x => x.site !== 'app');
      // saved here before Owner duties read it
      if (A.state().site === A.D.SITES[0].id) entityToDuties(p.entity_type, A.state().site, false);
    }
    body.replaceChildren();
    dirty = false;
    const sid = A.state().site,
      here = A.setupOf(sid),
      first = sid === A.D.SITES[0].id,
      many = A.D.SITES.length > 1,
      raw = Object.assign({}, p);
    // Address, website, kind of store, year started and selling floor are store facts (facts.js, supabase/facts.sql):
    // typed once here or on Store facts, read by every screen that needs them.
    const FX = A.facts && A.facts.ready() ? A.facts : null;
    if (FX) {
      p = Object.assign({}, p);
      for (const k in SHARED) {
        const x = FX.info(SHARED[k], sid);
        if (!['missing', 'default'].includes(x.src)) p[k] = x.val;
        else if (!first)
          p[k] = ''; // another store never shows the first store's address or kind
        else if (k === 'state' && !live()) p[k] = ''; // wave 10: the demo's sample "WI" is not this store's state
      }
    } else if (!first) PER.forEach(k => (p = Object.assign({}, p, { [k]: '' })));
    // The store's name is one fact: the one typed in Quick start or Setup (zv255: it never reached this screen)
    p = Object.assign({}, p, { dba: here.named !== false ? here.name : '' });
    const ts = A.taxState();
    // Wave 9 (zv323 #5): the State box shows the state picked in Quick start, and the kind example fits the store.
    if (!p.state && ts.picked) p = Object.assign({}, p, { state: ts.wi ? 'WI' : ts.code });
    const kind = (A.D.BUSINESS_TYPES || {})[here.type] || {},
      kindEx =
        here.type === 'bookstore'
          ? 'Independent bookstore'
          : !kind.name || /^Another kind/.test(kind.name)
            ? 'Fabric and quilting shop'
            : kind.name;
    // Wave 10 (zv333): the kind picked in Quick start or on Today fills an empty "Kind of store" box (tap Save to keep it)
    if (!p.store_type && (A.state().setup[sid] || {}).type && kind.name && !/^Another kind/.test(kind.name))
      p = Object.assign({}, p, { store_type: kind.name });
    // w15 (a02): the owner's name typed in Quick start fills an empty "Your name" box too (tap Save to keep it)
    const owners = A.ownerNames ? A.ownerNames() : [];
    if (!p.contact_name && !p.contact_first && owners.length)
      p = Object.assign({}, p, { contact_name: owners.join(' and ') });
    const helpOf = (k, help) =>
      k === 'seller_permit' && !ts.wi
        ? "The number on the seller's permit or sales tax license your state gave you. Vendors ask for it with your state's resale certificate."
        : k === 'store_type'
          ? 'For example: ' + kindEx
          : help;
    const f = h('form', { id: 'bizinfo', class: 'card grid', autocomplete: 'off' });
    GROUPS.forEach(([g, fields]) => {
      f.append(h('h2', null, g));
      const grid = h('div', { class: 'grid g2' });
      // Wave 8 (zv317): the SAN is a book-trade number; other kinds see it only if one is already saved
      const book = A.words().isBook;
      fields
        .filter(([k]) => k !== 'san' || book || p.san)
        .forEach(([k, t, help, attrs]) =>
          grid.append(
            h(
              'label',
              { class: 'f' },
              t,
              many && PER.includes(k) ? h('span', { class: 'chip grey small' }, 'this store') : null,
              k === 'notes'
                ? h('textarea', Object.assign({ name: k, rows: '3' }, attrs || {}), p[k] || '')
                : k === 'entity_type'
                  ? entityBox(p[k] || '', attrs)
                  : h('input', Object.assign({ name: k, type: 'text', value: p[k] ?? '' }, attrs || {})),
              helpOf(k, help) ? h('span', { class: 'small muted' }, helpOf(k, help)) : null,
            ),
          ),
        );
      f.append(grid);
      if (g === 'Address') {
        const ship = h(
          'div',
          { class: 'grid g2' + (p.ship_same === false ? '' : ' hide') },
          ...[
            ['ship_street', 'Ship-to street'],
            ['ship_city', 'Ship-to city'],
            ['ship_state', 'Ship-to state'],
            ['ship_zip', 'Ship-to ZIP'],
          ].map(([k, t]) => h('label', { class: 'f' }, t, h('input', { name: k, type: 'text', value: p[k] ?? '' }))),
        );
        f.append(
          h(
            'label',
            { class: 'checkrow' },
            h('input', {
              type: 'checkbox',
              name: 'ship_same',
              checked: p.ship_same !== false,
              onchange: e => ship.classList.toggle('hide', e.target.checked),
            }),
            'Ship to the same address',
          ),
          ship,
        );
      }
    });
    f.append(
      h(
        'div',
        { class: 'grid' },
        h('b', { class: 'small' }, 'Where to find these numbers'),
        ...(ts.wi ? ['ein', 'permit', 's211', 'san'] : ['ein', 'san'])
          .filter(id => id !== 'san' || A.words().isBook)
          .map(id => (A.guide ? A.guide(id, 'Where to find it') : null)),
        ts.wi ? null : h('p', { class: 'small' }, "Seller's permit and resale certificate: " + ts.check),
      ),
      h(
        'p',
        { class: 'small muted' },
        'Never put passwords, bank or card numbers, or Social Security numbers here. The helper never fills those boxes.',
      ),
    );
    // One Save that stays on screen while you scroll, and says plainly whether what's typed is saved (zv285)
    const status = h(
      'span',
      { class: 'small savestate', 'aria-live': 'polite' },
      savedAt[sid] ? savedSay(savedAt[sid]) : 'Nothing changed yet',
    );
    f.append(
      h(
        'div',
        { class: 'stickybar bizsave' },
        h('button', { class: 'btn', type: 'submit' }, many ? 'Save for ' + here.name : 'Save'),
        status,
      ),
    );
    f.addEventListener('input', () => {
      dirty = true;
      status.textContent = 'Not saved yet. Tap Save.';
    });
    // Kind of store, in your words: offer the app's matching kind when it isn't the one set (zv280: "Hardware store"
    // typed here left the whole app a bookstore)
    const kindIn = f.querySelector('input[name=store_type]'),
      offer = h('div', { class: 'kindoffer' });
    const kindCheck = () => {
      const id = A.typeFromWords ? A.typeFromWords(kindIn.value) : null,
        cur = A.setupOf(sid).type;
      offer.replaceChildren();
      if (!id || id === cur || !A.setSiteType) return;
      const T = A.D.BUSINESS_TYPES;
      offer.append(
        h(
          'p',
          { class: 'msg small' },
          'That sounds like: ' + T[id].name + '. The app is set up as: ' + T[cur].name + '. ',
          h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                A.setSiteType(sid, id);
                toast('Done. ' + here.name + ' is set up as: ' + T[id].name + '. Words and tools follow it.');
                kindCheck();
              },
            },
            'Make it ' + T[id].name,
          ),
        ),
      );
    };
    // Wave 9 (zv328 #6): the opening day sits right under Year started (the same day Tax year asks for).
    const yearIn = f.querySelector('input[name=year_started]');
    if (yearIn) {
      const st = A.state(); // st.tax is made only when a day is saved: other screens read a missing one as "not set up"
      const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
      const day = h('input', {
        type: 'date',
        max: A.isoDay(new Date()),
        value: (st.tax || {}).opened || '',
        'aria-label': 'Day the store opened',
      });
      const said = h('span', { class: 'small muted', 'aria-live': 'polite' });
      const keep = guess => {
        const d = day.value;
        if (d && d > A.isoDay(new Date())) return toast('That day has not happened yet.');
        if (!d && !st.tax) return;
        st.tax = st.tax || {};
        st.tax.opened = d || undefined;
        A.save();
        said.textContent = !d
          ? ''
          : '✓ Saved: opened ' + A.fmtDate(d) + '.' + (guess ? ' Change the day if you know it.' : '');
      };
      day.addEventListener('change', () => keep(false));
      day.addEventListener('input', e => e.stopPropagation()); // saves by itself, so the form's Save isn't asked for
      yearIn.addEventListener('input', () => {
        const m = /([a-z]{3})[a-z]*\.?\s+(\d{4})/i.exec(yearIn.value),
          i = m ? MON.indexOf(m[1].toLowerCase()) : -1;
        if (i < 0 || day.value) return;
        day.value = m[2] + '-' + String(i + 1).padStart(2, '0') + '-01';
        keep(true);
      });
      yearIn.closest('label').after(h('label', { class: 'f' }, 'Day the store opened (if you know it)', day, said));
      // fixp1 (p04): a new owner who bought a running store: taxes before this day were the previous owner's
      const du = () => ((st.duties = st.duties || {})[sid] = st.duties[sid] || {}),
        own = h('input', {
          type: 'date',
          max: A.isoDay(new Date()),
          value: ((st.duties || {})[sid] || {}).ownedFrom || '',
          'aria-label': 'New owner since',
        }),
        ownSaid = h('span', { class: 'small muted', 'aria-live': 'polite' });
      own.addEventListener('change', () => {
        const d = own.value;
        if (d && d > A.isoDay(new Date())) return toast('That day has not happened yet.');
        if (d) du().ownedFrom = d;
        else delete du().ownedFrom;
        A.save();
        ownSaid.textContent = d
          ? '✓ Saved. Taxes before ' + A.fmtDate(d) + " were the previous owner's: Money won't ask about them."
          : '✓ Saved.';
      });
      own.addEventListener('input', e => e.stopPropagation());
      day
        .closest('label')
        .after(
          h('label', { class: 'f bizowned' }, 'Bought this store? New owner since (leave empty if not)', own, ownSaid),
        );
    }
    // w18 (a03): the sales tax rate next to the state, the same one rate as Money > Your register (A.setStoreTax). It
    // saves by itself, like the opening day.
    const stateIn = f.querySelector('input[name=state]');
    if (stateIn && A.setStoreTax) {
      const r0 = A.storeTax(sid),
        said = h('span', { class: 'small muted', 'aria-live': 'polite' }),
        rate = h('input', {
          type: 'number',
          min: '0',
          max: '20',
          step: '0.001',
          inputmode: 'decimal',
          value: r0 == null ? '' : r0,
          'aria-label': 'Sales tax rate (%)',
        });
      const keepRate = n => {
        A.setStoreTax(n, sid);
        rate.value = n == null ? '' : A.storeTax(sid);
        said.textContent = n == null ? 'Cleared.' : '✓ Saved: sales tax ' + A.storeTax(sid) + '%. Money uses it too.';
      };
      if (A.noSalesTax && A.noSalesTax(sid)) said.textContent = A.noSalesTaxSay();
      rate.addEventListener('input', e => e.stopPropagation()); // saves by itself, so the form's Save isn't asked for
      rate.addEventListener('change', () => {
        const n = rate.value === '' ? null : +rate.value;
        if (n != null && !(n >= 0 && n <= 20)) return toast('Type the rate as a percent, like 6.875');
        keepRate(n);
      });
      const sug = r0 == null && A.taxSuggest ? A.taxSuggest(n => (keepRate(n), sug && sug.remove())) : null;
      stateIn
        .closest('label')
        .after(
          h(
            'div',
            { class: 'f', id: 'taxrate' },
            h(
              'label',
              { class: 'f' },
              'Sales tax rate (%)',
              rate,
              h(
                'span',
                { class: 'small muted' },
                ts.wi
                  ? 'State and local together. Most Wisconsin counties: 5.5%.'
                  : "State and local together. Your state's tax department has your total rate.",
              ),
            ),
            A.rateLookup ? A.rateLookup() : null,
            sug,
            said,
          ),
        );
    }
    if (kindIn) {
      kindIn.parentNode.append(offer);
      kindIn.addEventListener('input', kindCheck);
      kindCheck();
    }
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const d = new FormData(f),
        out = {};
      GROUPS.forEach(([, fields]) => fields.forEach(([k]) => (out[k] = String(d.get(k) || '').trim())));
      ['ship_street', 'ship_city', 'ship_state', 'ship_zip'].forEach(k => (out[k] = String(d.get(k) || '').trim()));
      out.ship_same = !!d.get('ship_same');
      if (out.ein && !/^\d{2}-?\d{7}$/.test(out.ein)) return toast('EIN: 9 digits, like 12-3456789');
      if (out.san && !/^[0-9-]{7,12}$/.test(out.san)) return toast('SAN: digits only, like 123-4567');
      // Wave 9 (zv328 #6): "March 2025" was cut to "Marc". Keep the year; the month goes in the opening day box.
      if (out.year_started) {
        const y = /\b(1[89]\d\d|20\d\d)\b/.exec(out.year_started);
        if (!y) return toast('Year started: type the year, like 2025');
        out.year_started = y[1];
      }
      status.textContent = 'Saving…';
      const done = msg => {
        dirty = false;
        savedAt[sid] = Date.now();
        status.textContent = savedSay(savedAt[sid]);
        toast(msg);
      };
      // this store's own facts (another store's: always; the first store's in the demo, where nothing keeps them in step)
      const putFacts = async () => {
        if (FX)
          for (const k in SHARED) {
            if (k in out && !(k === 'square_feet' && FX.info(SHARED[k], sid).src === 'rooms')) {
              const v = String(out[k] || '').trim();
              await FX.set(SHARED[k], v === '' ? null : /year_started|square_feet/.test(k) ? +v : v, { site: sid });
            }
          }
      };
      if (!live()) {
        try {
          await putFacts();
        } catch (err) {
          status.textContent = 'Not saved: ' + err.message;
          return toast(err.message);
        }
        saveName(out.dba, sid);
        if (first) entityToDuties(out.entity_type, sid, out.entity_type !== raw.entity_type);
        const keep = Object.assign({}, out);
        if (!first) PER.forEach(k => (keep[k] = raw[k] ?? ''));
        A.state().bizDemo = keep;
        A.save();
        return done('Demo: saved' + (many ? ' for ' + here.name : ''));
      }
      saveName(out.dba, sid);
      if (first) entityToDuties(out.entity_type, sid, out.entity_type !== raw.entity_type);
      // the shared record keeps the first store's own details; another store's go to its own facts only
      const send = Object.assign({}, out);
      if (!first) PER.forEach(k => (send[k] = raw[k] ?? ''));
      const r = await A.sb.rpc('business_profile_save', { p: send });
      if (r.error) {
        status.textContent = 'Not saved: ' + r.error.message;
        return toast(r.error.message);
      }
      try {
        // the phone is a store fact too (Store facts showed it as not set, zv255); the database keeps the rest in step
        if (first && FX) await FX.set('business.phone', out.phone || null, { site: sid });
        else await putFacts();
      } catch (err) {
        status.textContent = 'Not saved: ' + err.message;
        return toast(err.message);
      }
      done(many ? 'Saved for ' + here.name : 'Saved');
      if (FX) FX.pull().catch(() => {});
    });
    if (FX) {
      const sq = f.querySelector('input[name=square_feet]'),
        x = FX.info('building.sales_floor_sqft', sid);
      if (sq && x.src === 'rooms') {
        sq.readOnly = true;
        sq.after(
          h(
            'span',
            { class: 'small muted' },
            'Added up from your rooms. ',
            h('a', { href: '#/facts' }, 'Change the rooms'),
            ' to change it.',
          ),
        );
      }
      f.prepend(
        h(
          'p',
          { class: 'small muted' },
          '🔗 Your store name, phone, address, website, kind of store, year started and selling floor are shared with the rest of the app through ',
          h('a', { href: '#/facts' }, 'Store facts'),
          ', so you type them once.',
        ),
      );
    }
    if (many)
      f.prepend(
        h(
          'p',
          { class: 'msg bizwhich' },
          h('b', null, 'You are editing: ' + here.name + '. '),
          'Boxes marked "this store" are for this store only. The legal name, EIN, permits and contact are shared by all your stores. Pick another store at the top to edit its own boxes.',
        ),
      );
    body.append(f);

    // the papers kit (papers.js): the files vendors ask for, kept beside the numbers
    if (A.papersReady) {
      const kit = h('a', {
        class: 'card',
        href: '#/papers',
        style: 'display:block;text-decoration:none;color:inherit',
      });
      const fill = () => {
        const r = A.papersReady();
        kit.replaceChildren(
          h('h2', null, '🗂️ Business papers'),
          h(
            'p',
            { class: 'small' },
            "The files vendor applications ask for: EIN letter, seller's permit, a signed " +
              (ts.wi ? 'S-211' : 'resale certificate') +
              ' per vendor, your signature, storefront photos and more, each with why vendors ask.',
          ),
          h(
            'b',
            { class: 'small' },
            r.ready === r.total ? '✓ All ' + r.total + ' ready' : r.ready + ' of ' + r.total + ' ready. Open the kit →',
          ),
        );
      };
      fill();
      if (A.papersLoad)
        A.papersLoad()
          .then(fill)
          .catch(() => {});
      body.append(kit);
    }
    body.append(
      // w35 (a03): the install steps are for whoever set up the app, folded
      h(
        'details',
        { class: 'card grid helperfold' },
        h('summary', null, 'For whoever set up your app: the browser helper'),
        h(
          'p',
          null,
          'Downtown Stube Helper sits beside vendor sites (' +
            // wave 9 (zv328 #5): book vendors only for a bookstore
            (A.words().isBook
              ? 'Faire, Amazon, PRH Self-Service, Macmillan, Lunar, S&S, Scholastic, Bookazine and more'
              : 'Faire, Amazon and more') +
            ') in Chrome, Edge or Firefox. It shows your shelf count, sales, cost and margin, open orders and who is waiting next to each ' +
            A.words().thing +
            ', adds items to your open orders, reads order confirmations into the app with AI after you check them, and fills these details into vendor forms when you click.',
        ),
        h(
          'p',
          { class: 'small muted' },
          'Staff can use it too: they see stock and orders, not cost, sales or these details.',
        ),
        A.guide ? A.guide('helper', 'How to install it') : null,
      ),
    );
    body.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Where your details were used'),
        log.length
          ? h(
              'ul',
              null,
              log.map(x =>
                h(
                  'li',
                  null,
                  new Date(x.at).toLocaleString() +
                    ' · ' +
                    x.site +
                    ' · ' +
                    (x.purpose === 'autofill' ? 'filled a form' : x.purpose === 'copy' ? 'opened to copy' : x.purpose),
                ),
              ),
            )
          : h(
              'p',
              { class: 'small muted' },
              live()
                ? 'Not used on any website yet.'
                : 'Sample data: this lists each website the helper filled your details into.',
            ),
      ),
    );
  }

  // The saved details for this store, for papers that print them (the lender package, zv288). Null when none are saved.
  // The address, phone and year started are this store's own (Store facts) when they are kept there.
  A.bizDetails = async () => {
    let p;
    if (!live()) p = A.state().bizDemo || null;
    else {
      const r = await A.sb.rpc('business_profile_get', { p_site: 'app', p_purpose: 'view' });
      p = r.error ? null : r.data || null;
    }
    if (!p) return null;
    const sid = A.state().site,
      FX = A.facts && A.facts.ready() ? A.facts : null;
    p = Object.assign({}, p);
    if (sid !== A.D.SITES[0].id) PER.forEach(k => (p[k] = ''));
    if (FX)
      for (const k in SHARED) {
        const x = FX.info(SHARED[k], sid);
        if (!['missing', 'default'].includes(x.src)) p[k] = x.val;
      }
    return p;
  };

  A.register({
    id: 'bizinfo',
    name: 'Business details',
    what: "Your business details for vendor forms (EIN, seller's permit, SAN, address), filled into vendor sites by the browser helper only when you click.",
    tiers: ['owner'],
    views: {
      bizinfo: { t: 'Business details', ic: '🏷️', render: view, min: 'owner', area: 'settings', group: 'This store' },
    },
  });
})();
