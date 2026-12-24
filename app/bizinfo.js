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
        ['entity_type', 'Business type', 'For example: LLC (single member)'],
        ['store_type', 'Kind of store', 'For example: Independent bookstore'],
        ['year_started', 'Year started', null, { inputmode: 'numeric', maxlength: '4' }],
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
    zip: '54409',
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
  // Typing the store's name here names the store everywhere (Setup and Quick start read the same name)
  function saveName(n) {
    const st = A.state(),
      cur = A.setupOf('main');
    if (!n || (cur.named !== false && cur.name === n)) return;
    const o = (st.setup.main = st.setup.main || {});
    o.name = n.slice(0, 60);
    A.save();
    if (A.fillSwitchers) A.fillSwitchers();
  }
  async function view(v) {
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
      p = DEMO;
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
    }
    body.replaceChildren();
    // Address, website, kind of store, year started and selling floor are store facts (facts.js, supabase/facts.sql):
    // typed once here or on Store facts, read by every screen that needs them.
    const FX = A.facts && A.facts.ready() ? A.facts : null;
    if (FX) {
      p = Object.assign({}, p);
      for (const k in SHARED) {
        const x = FX.info(SHARED[k]);
        if (!['missing', 'default'].includes(x.src)) p[k] = x.val;
      }
    }
    // The store's name is one fact: the one typed in Quick start or Setup (zv255: it never reached this screen)
    const here = A.setupOf('main');
    if (here.named !== false) p = Object.assign({}, p, { dba: here.name });
    const ts = A.taxState();
    const helpOf = (k, help) =>
      k === 'seller_permit' && !ts.wi
        ? "The number on the seller's permit or sales tax license your state gave you. Vendors ask for it with your state's resale certificate."
        : help;
    const f = h('form', { id: 'bizinfo', class: 'card grid', autocomplete: 'off' });
    GROUPS.forEach(([g, fields]) => {
      f.append(h('h2', null, g));
      const grid = h('div', { class: 'grid g2' });
      fields.forEach(([k, t, help, attrs]) =>
        grid.append(
          h(
            'label',
            { class: 'f' },
            t,
            k === 'notes'
              ? h('textarea', Object.assign({ name: k, rows: '3' }, attrs || {}), p[k] || '')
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
        ...(ts.wi ? ['ein', 'permit', 's211', 'san'] : ['ein', 'san']).map(id =>
          A.guide ? A.guide(id, 'Where to find it') : null,
        ),
        ts.wi ? null : h('p', { class: 'small' }, "Seller's permit and resale certificate: " + ts.check),
      ),
      h(
        'p',
        { class: 'small muted' },
        'Never put passwords, bank or card numbers, or Social Security numbers here. The helper never fills those boxes.',
      ),
      h('button', { class: 'btn', type: 'submit' }, 'Save'),
    );
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const d = new FormData(f),
        out = {};
      GROUPS.forEach(([, fields]) => fields.forEach(([k]) => (out[k] = String(d.get(k) || '').trim())));
      ['ship_street', 'ship_city', 'ship_state', 'ship_zip'].forEach(k => (out[k] = String(d.get(k) || '').trim()));
      out.ship_same = !!d.get('ship_same');
      if (out.ein && !/^\d{2}-?\d{7}$/.test(out.ein)) return toast('EIN: 9 digits, like 12-3456789');
      if (out.san && !/^[0-9-]{7,12}$/.test(out.san)) return toast('SAN: digits only, like 123-4567');
      if (out.year_started && !/^\d{4}$/.test(out.year_started)) return toast('Year started: 4 digits');
      if (!live()) {
        if (FX)
          for (const k in SHARED) {
            if (k in out && !(k === 'square_feet' && FX.info(SHARED[k]).src === 'rooms')) {
              const v = String(out[k] || '').trim();
              try {
                await FX.set(SHARED[k], v === '' ? null : /year_started|square_feet/.test(k) ? +v : v);
              } catch (err) {
                return toast(err.message);
              }
            }
          }
        saveName(out.dba);
        return toast('Demo: saved');
      }
      saveName(out.dba);
      const r = await A.sb.rpc('business_profile_save', { p: out });
      // the phone is a store fact too (Store facts showed it as not set, zv255); the database keeps the rest in step
      if (!r.error && FX)
        await FX.set('business.phone', out.phone || null, { site: 'main' }).catch(err => toast(err.message));
      toast(r.error ? r.error.message : 'Saved');
      if (!r.error && FX) FX.pull().catch(() => {});
    });
    if (FX) {
      const sq = f.querySelector('input[name=square_feet]'),
        x = FX.info('building.sales_floor_sqft');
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
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'The browser helper'),
        h(
          'p',
          null,
          'Downtown Stube Helper sits beside vendor sites (Faire, Amazon, PRH Self-Service, Macmillan, Lunar, S&S, Scholastic, Bookazine and more) in Chrome, Edge or Firefox. It shows your shelf count, sales, cost and margin, open orders and who is waiting next to each book, adds items to your open orders, reads order confirmations into the app with AI after you check them, and fills these details into vendor forms when you click.',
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
