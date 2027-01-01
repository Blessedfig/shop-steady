// Setup: the owner names each location, picks its business type (bookstore, retail, café, services...)
// and can rename the role tiers. The business type sets the default words and which modules start on.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, D, toast } = A;
  const S = () => A.state();
  // Your data is yours: one file with everything the store has saved (a backup you control,
  // and the way to leave at any time). Settings for this device only (which role you're viewing as) are left out.
  // Wave 7 (zv314 #1): also the Download button on Sign-in safety > Backups.
  const LOCAL_ONLY = [
    'tier',
    'site',
    'kioskWho',
    'tapId',
    'ownTier',
    'schedWeek',
    'tsWeek',
    'impactRange',
    'cover',
    'lastExport',
    'lastTry',
  ];
  // One zip with everything the store has saved (takeout.js). Says {ok, text}: a download with parts missing is not ok.
  // Wave 10 (zv335 #2, council r127 B): a part that fails is named and kept in lastTry, so "Try that part again"
  // fetches only it. Only a complete download (or the missing part fetched after) counts as the last download.
  const partName = x => (x === '*' ? "the store's records on the server" : String(x).replace(/[_-]/g, ' '));
  const partsOf = f => f.tables.map(partName).concat(f.buckets.map(b => partName(b) + ' files'));
  A.downloadAll = async (say, again) => {
    const out = {},
      only = again && S().lastTry && S().lastTry.failed;
    Object.keys(S())
      .filter(k => !LOCAL_ONLY.includes(k))
      .forEach(k => (out[k] = S()[k]));
    try {
      // each day's sales as a plain spreadsheet (owner only, the same totals as Money)
      const daily = !only && A.books && A.books.dailyAll ? await A.books.dailyAll().catch(() => null) : '';
      const r = await window.SSTakeout.build({ sb: A.demo ? null : A.sb, state: out, by: A.me(), say, only, daily });
      const a = h('a', {
        href: URL.createObjectURL(r.blob),
        download: 'downtown-stube-data-' + A.isoDay(new Date()) + (only ? '-missing-part' : '') + '.zip',
      });
      document.body.append(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 60000);
      const failed = r.failed || { tables: [], buckets: [] },
        names = partsOf(failed),
        dev = r.device || [],
        got = dev.length
          ? "The file has the parts that did download, with each area of this device's copy as a spreadsheet: " +
            dev.length +
            ' areas, ' +
            dev.reduce((a, x) => a + x[1], 0).toLocaleString() +
            ' records. Keep it. '
          : '';
      if (r.missing.length) {
        S().lastTry = {
          at: new Date().toISOString(),
          failed: names.length ? failed : { tables: ['*'], buckets: [] },
          noServer: !!r.noServer,
          got,
        };
        A.save(true);
        return {
          ok: false,
          parts: names,
          noServer: !!r.noServer,
          text: r.noServer
            ? "Not a full copy: the store's records on the server could not be added, because that part is not set up yet. " +
              got +
              'Send this to whoever set up your app.'
            : 'Not complete, so this is not a full copy yet. ' +
              (names.length ? 'This part would not download: ' + names.join(', ') + '. ' : '') +
              got +
              'Tap "Try that part again" on a good connection.',
        };
      }
      S().lastExport = new Date().toISOString();
      // Dec 27 (a05): the store's own record of it too (owner only, synced), so another device doesn't nag right after
      const du = (S().duties = S().duties && typeof S().duties === 'object' ? S().duties : {});
      A.D.SITES.forEach(x => ((du[x.id] = du[x.id] || {}).dlAt = S().lastExport));
      delete S().lastTry;
      A.save(true);
      return {
        ok: true,
        text: only
          ? 'Got the missing part. Keep both files together: together they are a full copy.'
          : 'Downloaded. Keep the file somewhere private, with your records.',
      };
    } catch (err) {
      return { ok: false, text: 'That did not work: ' + ((err && err.message) || err) + '. Nothing was downloaded.' };
    }
  };

  // Wave 4 (zv279, zv285; council r122 #10-11): what was typed here is kept until Save, even when the screen redraws
  // (a pick of business type was lost when the name was typed after it). The type itself saves the moment it's picked.
  const drafts = {};
  const draftOf = id => (drafts[id] = drafts[id] || { tiers: {} });
  // One place that sets a location's kind: Setup, the banner on Today and Money, and Business details use it.
  function setSiteType(id, type, name) {
    const st = (S().setup[id] = S().setup[id] || {});
    if (!D.BUSINESS_TYPES[type]) return;
    // Parts nobody touched follow the new kind's defaults. What the owner switched on or off stays: picking a kind used to
    // wipe every switch (stress test, Dec 24).
    st.type = type;
    if (name) st.name = String(name).trim().slice(0, 60);
    A.save();
    A.fillSwitchers();
  }
  A.setSiteType = setSiteType;
  // Words someone typed ("Hardware store", "coffee and gifts") to one of the app's kinds, or null. First match wins.
  const WORDS = [
    ['carlot', /used.?car|car lot|auto (sales|dealer)/],
    ['bookstore', /\bbook|manga|comics? and books/],
    ['cafe', /coffee|caf[eé]|espresso|tea ?(house|shop)/],
    ['bakery', /baker|pastr|donut/],
    ['diner', /restaurant|diner|grill|pizz|eatery/],
    ['games', /\bgames?\b|hobby|comic/],
    ['hardware', /hardware/],
    ['thrift', /thrift|consign|resale|second.?hand/],
    ['florist', /florist|flower/],
    ['pets', /\bpets?\b|pet (store|shop|supply)/],
    ['boutique', /boutique|cloth|apparel|fashion/],
    ['gift', /\bgifts?\b/],
    ['salon', /salon|barber|hair|nails?\b|\bspa\b|massage|esthetic|lash|brow|tattoo/],
    ['fitness', /fitness|\bgym\b|yoga|pilates/],
    ['autorepair', /auto repair|car repair|mechanic|garage/],
    ['daycare', /child ?care|day ?care|preschool/],
    ['lawn', /lawn|landscap/],
    ['contractor', /contractor|handyman|remodel/],
    ['cleaning', /clean/],
    ['stays', /airbnb|vrbo|short.?term|vacation rental/],
  ];
  A.typeFromWords = text => {
    const t = String(text || '').toLowerCase();
    const hit = t && WORDS.find(([id, re]) => D.BUSINESS_TYPES[id] && re.test(t));
    return hit ? hit[0] : null;
  };
  // the kinds, grouped like Quick start, for a <select>
  const typeOptions = cur =>
    ((D.BIZ && D.BIZ.FAMILIES) || [['', '']]).map(([f, label]) => {
      const ids = Object.keys(D.BUSINESS_TYPES).filter(id => (D.BUSINESS_TYPES[id].fam || '') === f);
      const opts = ids.map(id => h('option', { value: id, selected: id === cur }, D.BUSINESS_TYPES[id].name));
      return label ? h('optgroup', { label }, opts) : opts;
    });
  A.typeOptions = typeOptions;
  // Wave 10 (zv337, zv333): the kinds as tiles, the same full list in Quick start and on Today. A native list showed
  // only the first 12 on a tablet. The picked tile gets a check, and a line under the tiles says it out loud.
  // w29 (a01, a02): the pick and the way on (act: {t, fn, cls}) ride in a bar stuck to the bottom of the screen while the
  // tiles are in view. The "Picked:" line and Save were about 1,300px below the tile tapped.
  A.kindPicker = (cur, onPick, act) => {
    const T = D.BUSINESS_TYPES;
    const said = h(
      'p',
      { class: 'small kindsaid', 'aria-live': 'polite' },
      T[cur] ? 'Picked: ' + T[cur].name : act ? 'Pick one above.' : '',
    );
    const pick = h('div', { class: 'bizpick', role: 'radiogroup', 'aria-label': 'What do you run?' });
    const btn = id => {
      const t = T[id];
      const b = h(
        'button',
        {
          type: 'button',
          class: 'qstype',
          role: 'radio',
          'data-kind': id,
          'aria-checked': String(id === cur),
          onclick: () => {
            pick.querySelectorAll('.qstype').forEach(x => x.setAttribute('aria-checked', String(x === b)));
            said.textContent = 'Picked: ' + t.name;
            // w37 (a03): "Not saved: pick what you run" goes as soon as a kind is picked
            document.querySelectorAll('main .notsaved').forEach(x => x.remove());
            onPick(id);
          },
        },
        h('span', { class: 'ic', 'aria-hidden': 'true' }, t.ic || '🏪'),
        t.name,
        t.depth === 'starter' ? h('span', { class: 'small muted' }, 'Starter version') : null,
      );
      return b;
    };
    // w37 (a03): every section heading first, as jump links ("Salon, barber, spa" sat far below the fold on a phone)
    const jump = h('div', { class: 'row kindjump', 'aria-label': 'Jump to a group' });
    ((D.BIZ && D.BIZ.FAMILIES) || [['', '']]).forEach(([f, label]) => {
      const ids = Object.keys(T).filter(id => (T[id].fam || '') === f);
      if (!ids.length) return;
      const hd = label ? h('h3', { class: 'bizfam' }, label) : '';
      pick.append(hd, h('div', { class: 'qstypes' }, ids.map(btn)));
      const eg = ids
        .slice(0, 2)
        .map(id => T[id].name.split(/[ ,]/)[0].toLowerCase())
        .join(', ');
      if (hd)
        jump.append(
          h(
            'button',
            { class: 'btn quiet sm', type: 'button', onclick: () => hd.scrollIntoView({ block: 'start' }) },
            label + ' (' + eg + '…)',
          ),
        );
    });
    if (jump.children.length > 1) pick.prepend(jump);
    const bar = h(
      'div',
      { class: 'kindbar' },
      said,
      act ? h('button', { class: 'btn sm ' + (act.cls || ''), type: 'button', onclick: act.fn }, act.t) : null,
    );
    // w36 (a02): what "Starter version" on a tile means, in one line above the tiles
    const starter = Object.values(T).some(t => t.depth === 'starter')
      ? h(
          'p',
          { class: 'small muted kindstarter' },
          h('b', null, 'Starter version: '),
          'checklists and guides made for this kind of business are coming. Money and tax numbers work the same for every store.',
        )
      : null;
    return h('div', null, starter, pick, bar);
  };
  // "a gift shop", "an auto repair shop", "another kind of shop" (wave 8, zv317: "an another kind of shop")
  A.aKind = id => {
    const n = ((D.BUSINESS_TYPES[id] || {}).name || 'shop').toLowerCase();
    return (/^another\b/.test(n) ? '' : /^[aeiou]/.test(n) ? 'an ' : 'a ') + n;
  };

  // A location nobody has named or given a kind yet (zv285: the second location started as "Second location", an
  // "Another kind of service" with rental tools). Owner only, on Today and Money, until it's answered.
  const unset = id => {
    const o = S().setup[id] || {};
    return !A.setupOf(id).named || (!A.demo && id !== D.SITES[0].id && !D.BUSINESS_TYPES[o.type]);
  };
  A.siteUnset = unset;
  // A store made for someone (tools/new-store.mjs) has its name typed in already, kept with the rewards settings. The
  // card offers it in the name box; the owner still taps Save.
  let given = '';
  let givenAsked = false;
  const askGiven = () => {
    if (givenAsked || !A.sb || A.demo || !(window.STUBE && window.STUBE.other)) return;
    givenAsked = true;
    A.sb
      .from('rewards_program')
      .select('store_name')
      .eq('id', 1)
      .then(
        ({ data }) => {
          given = String((data && data[0] && data[0].store_name) || '').slice(0, 60);
          const box = document.querySelector('main .sitesetup .sitename');
          if (box && !box.value && draftOf(D.SITES[0].id).bname == null) box.value = given;
        },
        () => {},
      );
  };
  // Town and state for a first store, kept where Store facts keeps them. Sales tax, minimum wage and due dates follow the
  // state; neither stops Save (Quick start asks for the state again when it is empty).
  const placeBoxes = (site, dr) => {
    if (!A.facts || !A.US_STATES) return null;
    const was = k => A.facts.get(k, site) || '';
    const town = h('input', {
      type: 'text',
      class: 'sitetown',
      maxlength: '80',
      autocomplete: 'address-level2',
      value: dr.town != null ? dr.town : was('business.city'),
    });
    town.addEventListener('input', () => (dr.town = town.value));
    const now = dr.state != null ? dr.state : was('business.state');
    const state = h(
      'select',
      { class: 'sitestate', onchange: e => (dr.state = e.target.value) },
      h('option', { value: '' }, 'Pick your state'),
      Object.keys(A.US_STATES).map(k => h('option', { value: k, selected: k === now || null }, A.US_STATES[k])),
    );
    const save = async () => {
      for (const [k, v] of [
        ['business.city', town.value.trim()],
        ['business.state', state.value],
      ])
        if (v && v !== was(k)) await A.facts.set(k, v, { site });
    };
    return {
      save,
      el: h(
        'div',
        null,
        h(
          'div',
          { class: 'grid g2' },
          h('label', { class: 'f' }, 'Town or city', town),
          h('label', { class: 'f' }, 'State', state),
        ),
        h(
          'p',
          { class: 'small muted' },
          'We use it for your tax rate, tax dates where we have them, and the minimum wage.',
        ),
      ),
    };
  };
  A.siteSetupBanner = v => {
    const here = A.site();
    if (S().tier !== 'owner' || !unset(here.id)) return;
    // Wave 8 (zv321): what is typed and picked here stays until Save, even when Today redraws
    const dr = draftOf(here.id);
    const first = !A.demo && here.id === D.SITES[0].id; // the owner's first look at the app: a welcome, not a form
    if (first) askGiven();
    const place = first ? placeBoxes(here.id, dr) : null;
    const name = h('input', {
      type: 'text',
      class: 'sitename',
      maxlength: '60',
      value: dr.bname != null ? dr.bname : here.named ? here.name : first ? given : '',
      placeholder: first ? 'For example: Main Street Market' : 'For example: Main Street Gifts',
      'aria-label': first ? 'Your store’s name' : 'Name of this location',
    });
    name.addEventListener('input', () => (dr.bname = name.value));
    // Wave 10 (zv337): the same tiles as Quick start, every kind, with the picked one checked
    // w24 (a04): a new store starts with no kind picked (it was pre-set to Bookstore, and Save kept it); a kind saved
    // before stays picked
    const kind = { value: dr.bkind || (D.BUSINESS_TYPES[(S().setup[here.id] || {}).type] ? here.type : '') };
    const tiles = A.kindPicker(kind.value, id => (dr.bkind = kind.value = id), {
      t: 'Save',
      cls: 'sitesave',
      fn: () => save(),
    });
    const save = () => {
      const n = name.value.trim();
      if (!n) {
        name.focus();
        return toast(first ? 'Type your store’s name first.' : 'Type its name first.');
      }
      if (!D.BUSINESS_TYPES[kind.value]) {
        tiles.scrollIntoView({ block: 'center' });
        return toast('Pick what kind of business it is. Not on the list? Pick "Another kind of shop".');
      }
      setSiteType(here.id, kind.value, n);
      if (place) place.save().catch(e => toast(A.plain(e.message || String(e))));
      S().setup[here.id].kindOnToday = true; // w15 (a03, a04): Quick start then shows the kind folded, not asked again
      A.save();
      delete dr.bname;
      delete dr.bkind;
      delete dr.town;
      delete dr.state;
      toast('Saved. ' + n + ' is set up as: ' + D.BUSINESS_TYPES[kind.value].name + '.');
      // Dec 27 (a04): this card goes away once saved; the redraw kept the old place, 2,000px down on an empty spot
      window.scrollTo(0, 0);
      A.route();
    };
    name.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        save();
      }
    });
    v.append(
      h(
        'div',
        { class: 'card soft sitesetup', role: 'region', 'aria-label': 'Set up this location' },
        h('h2', null, first ? 'What’s your store called?' : "This location isn't set up yet: name and kind"),
        h(
          'p',
          { class: 'small' },
          first
            ? 'A few quick answers and the app fits your store. You can change them any time.'
            : (kind.value
                ? 'Right now it shows as "' + here.name + '", ' + D.BUSINESS_TYPES[here.type].name.toLowerCase() + '. '
                : '') + 'The kind sets the words, the checklists and which tools show.',
        ),
        h('label', { class: 'f' }, first ? 'Store name' : 'Its name', name),
        place && place.el,
        h('h3', null, first ? 'What do you sell or do?' : 'What kind of business it is'),
        tiles,
      ),
    );
  };

  // w31 (a03): "Add a second location" was in the top bar and one tap made one. It lives here, asks first, and says
  // how to remove one. Removing takes the name off: its records are kept, and naming it again brings it back.
  function placesCard() {
    const live = A.liveSites(),
      more = D.SITES.find(x => !live.includes(x)),
      first = D.SITES[0].id,
      to = id => {
        S().site = id;
        A.save();
        A.fillSwitchers();
        A.route();
      };
    const rm = x => {
      const nm = A.setupOf(x.id).name,
        was = (S().setup[x.id] || {}).name;
      if (!confirm('Remove ' + nm + '? Its records are kept, but it leaves the store picker and all-store totals.'))
        return;
      S().setup[x.id] = Object.assign(S().setup[x.id] || {}, { name: '' });
      to(S().site === x.id ? first : S().site);
      A.undoToast('Removed ' + nm + '.', () => {
        S().setup[x.id].name = was;
        A.save();
        A.fillSwitchers();
        A.route();
      });
    };
    return h(
      'div',
      { class: 'card placescard' },
      h('h2', null, 'Locations'),
      h('p', { class: 'small' }, live.map(x => A.setupOf(x.id).name).join(', ')),
      live
        .filter(x => x.id !== first)
        .map(x =>
          h(
            'p',
            null,
            h(
              'button',
              { class: 'btn ghost sm placerm', type: 'button', onclick: () => rm(x) },
              'Remove ' + A.setupOf(x.id).name,
            ),
          ),
        ),
      more && live.length < 2
        ? h(
            'p',
            null,
            h(
              'button',
              {
                class: 'btn ghost sm placeadd',
                type: 'button',
                onclick: () => {
                  if (!confirm('Add a second location? You name it next. You can remove it here later.')) return;
                  to(more.id);
                  toast('Second location added. Type its name below. Remove it here any time.');
                },
              },
              'Add a second location',
            ),
          )
        : null,
      h('p', { class: 'small muted' }, 'Remove a location here any time (Settings > Setup). Its records are kept.'),
    );
  }

  function setup(v) {
    const here = A.site(),
      dr = draftOf(here.id);
    v.append(
      head(
        'Owner · ' + here.name,
        'Set up this location',
        'Pick what kind of business this is and the names your team uses. You can change these any time.',
      ),
    );
    if (A.tier().id !== 'owner') {
      v.append(h('div', { class: 'card' }, 'Only the owner can change setup.'));
      return;
    }
    if (D.SITES.length > 1)
      v.append(
        h(
          'p',
          { class: 'msg' },
          h('b', null, 'You are changing: ' + here.name + '. '),
          'Pick another store at the top to set that one up.',
        ),
      );

    const form = h('form', { class: 'card grid' });
    const keep = (inp, set) => inp.addEventListener('input', () => set(inp.value));
    const nameIn = h('input', {
      type: 'text',
      name: 'name',
      value: dr.name != null ? dr.name : here.named ? here.name : '',
      placeholder: here.named ? '' : here.name,
      maxlength: '60',
      required: true,
    });
    keep(nameIn, x => (dr.name = x));
    const typeSel = h(
      'select',
      {
        name: 'type',
        onchange: e => {
          const t = e.target.value;
          setSiteType(here.id, t);
          toast('Saved: ' + here.name + ' is ' + A.aKind(t) + '. Role names and tools follow it.');
          A.route();
        },
      },
      typeOptions(here.type),
    );
    form.append(
      h('h2', null, 'The basics'),
      h('label', { class: 'f' }, 'Location name', nameIn),
      h('label', { class: 'f' }, 'Business type', typeSel),
      h(
        'p',
        { class: 'small muted' },
        'The business type saves as soon as you pick it. It sets the role names below and which modules start switched on. Changing it keeps your data.',
      ),
    );

    const typeDefaults = D.BUSINESS_TYPES[here.type].tiers || {};
    form.append(
      h('h2', null, 'What you call each role'),
      h('p', { class: 'small muted' }, 'Leave a box empty to use the usual name for this business type.'),
    );
    D.TIERS.forEach(t => {
      const inp = h('input', {
        type: 'text',
        name: 'tier-' + t.id,
        value: dr.tiers[t.id] != null ? dr.tiers[t.id] : here.tiers[t.id] || '',
        maxlength: '30',
        placeholder: typeDefaults[t.id] || t.name,
      });
      keep(inp, x => (dr.tiers[t.id] = x));
      form.append(
        h(
          'label',
          { class: 'f' },
          'Role ' + (D.TIERS.indexOf(t) + 1) + ' (usual name: ' + (typeDefaults[t.id] || t.name) + ')',
          inp,
        ),
      );
    });
    form.append(h('button', { class: 'btn', type: 'submit' }, 'Save setup'));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(form),
        tiers = {};
      D.TIERS.forEach(t => {
        const val = String(f.get('tier-' + t.id) || '').trim();
        if (val) tiers[t.id] = val;
      });
      const name = String(f.get('name')).trim();
      if (!name && !here.named) return toast('Type a name for this location first.');
      setSiteType(here.id, f.get('type'), name || here.name);
      S().setup[here.id].tiers = tiers; // keeps quick start, register and other answers saved with it
      A.save();
      delete drafts[here.id];
      toast('Setup saved');
      A.route();
    });
    v.append(form);
    v.append(placesCard());

    // Not every store counts a drawer. One switch, saved at once; see drawerOn in shell.js.
    const dw = h('input', {
      type: 'checkbox',
      name: 'countdrawer',
      checked: A.drawerOn(),
      onchange: e => {
        A.setDrawer(e.target.checked);
        toast(
          e.target.checked
            ? 'Drawer counts are on'
            : 'Drawer counts are off. Cash sales and refunds still show on the money pages.',
        );
      },
    });
    v.append(
      h(
        'div',
        { class: 'card', id: 'drawerswitch' },
        h('h2', null, 'Cash drawer'),
        h('label', { class: 'checkrow' }, dw, 'We count a cash drawer at the start and end of a shift'),
        A.setTillQuick
          ? h(
              'p',
              null,
              h(
                'button',
                {
                  class: 'btn ghost sm',
                  type: 'button',
                  onclick: () => {
                    const on = !(A.drawerOn() && A.tillQuick());
                    if (on) A.setDrawer(true);
                    A.setTillQuick(on, on ? 100 : 0);
                    toast(
                      on
                        ? 'Quick close is on. Change the $100 under Drawer settings on Cash drawer.'
                        : 'Back to counting in and out.',
                    );
                    A.route();
                  },
                },
                A.drawerOn() && A.tillQuick() ? 'Quick close is on. Go back to full counts' : 'Use quick close instead',
              ),
              h(
                'span',
                { class: 'small muted' },
                ' Leave $100 in the drawer, put the rest in a dated envelope, type one number.',
              ),
            )
          : null,
        h(
          'p',
          { class: 'small muted' },
          'Off hides the Cash drawer screen, the counting steps on the checklists, the cash training and the drawer reminders. You can still take cash: cash sales and refunds stay on the money pages, and nothing counted before is erased.',
        ),
      ),
    );

    // Your data is yours: one zip with everything the store has saved (A.downloadAll, above).
    v.append(A.downloadCard());

    // Demo only. Signed in, this would replace the shop's shared records (customers, schedule, expenses) for everyone.
    if (A.demo)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Sample data'),
          h(
            'p',
            { class: 'small muted' },
            'The demo keeps everything in this browser only. Starting over puts the made-up sample data back.',
          ),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn ghost sm',
                type: 'button',
                onclick: () => {
                  const keep = { site: S().site };
                  Object.keys(S()).forEach(k => delete S()[k]);
                  Object.assign(S(), A.fresh(), keep);
                  A.save();
                  A.fillSwitchers();
                  toast('Sample data restored');
                  A.route();
                },
              },
              'Start over with sample data',
            ),
          ),
        ),
      );
  }

  // The download card: on Setup and on Backups and download (safety.js). The status line names the last COMPLETE
  // download; a try with a part missing says which part and offers to fetch just that part.
  // Wave 11 (zv344 #6): store time, the same as the change log (A.storeTime, safety.js)
  const when = t => (A.storeTime ? A.storeTime(t) : A.fmtTime(t));
  // The last complete download: this device's, or the store's (made on another device), whichever is newer.
  A.lastDownload = () => {
    const here = S().lastExport || '',
      store = ((S().duties || {})[S().site] || {}).dlAt || '';
    return store > here ? { at: store, here: false } : here ? { at: here, here: true } : null;
  };
  A.downloadCard = () => {
    const says = h('p', { class: 'small', role: 'status' }),
      ld = A.lastDownload(),
      last = ld && ld.at,
      t = S().lastTry,
      open = t && (!last || t.at > last) ? t : null;
    const run = again => async e => {
      const btn = e.currentTarget;
      btn.disabled = true;
      const r = await A.downloadAll(x => (says.textContent = x), again);
      btn.disabled = false;
      if (r.ok) toast(again ? 'Got the missing part' : 'Downloaded everything');
      A.route();
      if (!r.ok) setTimeout(() => toast(r.text), 50);
    };
    return h(
      'div',
      { class: 'card grid downloadcard' },
      h('h2', null, 'Download all your data'),
      h(
        'p',
        { class: 'small muted' },
        'One file with every record the store has saved, plus photos, receipts, business papers and other uploads. Passwords, PINs, door and alarm codes, and the keys to other services are left out. Do it on a computer if you can: it may be large. It is yours if you ever stop using Downtown Stube.',
      ),
      h(
        'p',
        { class: 'small muted' },
        "It is a copy to read and keep. The app can't load it back in. To put back something that was wiped, use Undo a wipe on Backups and download. Keep your door and alarm codes written down somewhere safe too.",
      ),
      h(
        'p',
        { class: 'small muted' },
        "It holds staff and customer details and your business papers, so store it somewhere private, like an encrypted drive or your password manager's file vault.",
      ),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn ghost', type: 'button', onclick: run(false) }, 'Download everything (.zip)'),
        open && !open.noServer
          ? h('button', { class: 'btn sm', type: 'button', onclick: run(true) }, 'Try that part again')
          : null,
      ),
      says,
      h(
        'p',
        { class: 'small' },
        last
          ? 'Last complete download ' + (ld.here ? 'on this device: ' : '(on another device): ') + when(last)
          : 'No complete download on this device yet. Once a week is a good habit.',
      ),
      open
        ? h(
            'p',
            { class: 'small msg err' },
            'The try on ' +
              when(open.at) +
              ' was not complete, so it does not count. Missing: ' +
              partsOf(open.failed).join(', ') +
              (open.noServer ? ': that part is not set up on the server yet.' : '.'),
            open.got ? ' ' + open.got : null,
          )
        : null,
      // Wave 11 (zv341, zv344): trying again can't help until the server part is set up, so say who can fix it
      open && open.noServer
        ? h(
            'details',
            { class: 'techfold' },
            h('summary', { class: 'small' }, 'For whoever set up your app'),
            h(
              'p',
              { class: 'small' },
              'Download everything needs supabase/takeout.sql (part of go-live-everything.sql) run once in Supabase. Then download again.',
            ),
          )
        : null,
    );
  };

  A.ownerHooks.push(v => {
    const last = (A.lastDownload() || {}).at,
      days = last ? (Date.now() - new Date(last)) / 864e5 : 999;
    // Wave 10 (zv337): signed in, the backup reminder is one line on Today until nightly backups run (safety.js), not
    // another card on Money as well
    if (A.demo || days < 31 || (A.sb && A.backupLine)) return;
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Back up your data'),
        h(
          'p',
          null,
          last
            ? 'Your last complete download was ' + Math.floor(days) + ' days ago. '
            : "You haven't downloaded a copy of your data on this device yet. ",
        ),
        h('a', { href: '#/setup' }, 'Download it under Setup'),
      ),
    );
  });

  A.register({
    id: 'setup',
    name: 'Setup',
    what: 'Location name, business type and role names.',
    tiers: ['owner'],
    views: { setup: { t: 'Setup', ic: '⚙️', render: setup } },
  });
})();
