// Your space (Christian, Dec 5 2026): the building and its rooms, entered once with their sizes, then reused
// everywhere: the tax split for a mixed-use building, license forms (short-term rental, kitchen), an occupancy
// estimate, How you compare (sales per square foot and per foot of shelf), and training locations ("manga is on
// the back wall"). On top of that record:
//   Floor walk   yes/no questions answered standing in the store -> ranked moves, each with the why, how strong
//                the evidence is, and how to do it in a small shop (rules in space-data.js)
//   Could become what each room could be used for, what it would earn and cost, and what the inspector checks
//   For forms    the numbers each form asks for, worked out from the rooms, with copy and .csv
//
// Christian's rule: no AI data dump. Rooms live in one fixed structure (store_spaces via A.facts, from the
// "store facts" layer); every number here is plain arithmetic on it. Until A.facts is loaded, the same shape is
// kept on this device (state.spaces) so nothing is lost; the facts layer can import it.
(function () {
  const A = window.SSApp,
    SD = window.SSSpaceData;
  if (!A || !SD) return;
  const { h, head, toast } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const canEdit = () => (RANK[S().tier] || 0) >= 3;
  const expert = () => A.helpLevel && A.helpLevel() === 'expert';
  const num = v => (v === '' || v == null || !isFinite(+v) ? null : +v);
  const sqftOf = r => (num(r.sqft) != null ? +r.sqft : num(r.len) && num(r.wid) ? +r.len * +r.wid : null);
  const fmtSq = n => (n == null ? '—' : Math.round(n).toLocaleString() + ' sq ft');
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 + '%' : '—');
  const whole = n => (n == null || !isFinite(n) ? '—' : '$' + Math.round(n).toLocaleString());
  const levelName = l => (SD.LEVELS.find(x => x[0] === +l) || [0, 'Floor ' + l])[1];
  const uid = () => 'sp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- storage: the shared facts layer, or the same shape on this device ----------
  const local = {
    list() {
      const s = S();
      s.spaces = s.spaces || {};
      return (s.spaces[s.site] = s.spaces[s.site] || []);
    },
    spaces(o) {
      o = o || {};
      return local
        .list()
        .filter(x => !o.kind || x.kind === o.kind)
        .slice()
        .sort((a, b) => (a.level || 0) - (b.level || 0) || (a.sort || 0) - (b.sort || 0));
    },
    saveSpace(x) {
      const l = local.list();
      if (!x.id) x.id = uid();
      const i = l.findIndex(y => y.id === x.id);
      if (i >= 0) l[i] = Object.assign(l[i], x);
      else l.push(x);
      A.save(true);
      return x.id;
    },
    removeSpace(id) {
      const s = S(),
        l = local.list();
      s.spaces[s.site] = l.filter(x => x.id !== id && x.parent !== id);
      A.save(true);
    },
  };
  const F = () =>
    A.facts && typeof A.facts.spaces === 'function' && (typeof A.facts.ready !== 'function' || A.facts.ready())
      ? A.facts
      : local;
  const shared = () => F() !== local;
  async function all() {
    try {
      return (await F().spaces({ site: S().site })) || [];
    } catch (e) {
      return local.spaces();
    }
  }
  async function save(x) {
    x.site = x.site || S().site;
    const u = SD.USES[x.use] || {};
    if (x.taxUse == null) x.taxUse = u.tax || 'shared';
    if (x.customer == null) x.customer = !!u.customer;
    if (!x.ic) x.ic = u.ic || '';
    return await F().saveSpace(x);
  }
  async function remove(id) {
    return await F().removeSpace(id);
  }
  // Zones for other screens (training "where", know-how) until the facts layer provides its own.
  if (!A.floorZones)
    A.floorZones = () =>
      local
        .spaces()
        .filter(x => x.kind === 'room' || x.kind === 'section')
        .map(x => ({
          id: x.id,
          name: x.name,
          room: x.kind === 'section' ? (local.list().find(r => r.id === x.parent) || {}).name || '' : x.name,
          ic: x.ic,
        }));

  // ---------- totals (plain arithmetic on the rooms) ----------
  function totals(list) {
    const rooms = list.filter(x => x.kind === 'room'),
      t = {
        total: 0,
        known: 0,
        unknown: [],
        byUse: {},
        byTax: { business: 0, rental: 0, personal: 0, shared: 0 },
        sales: 0,
        floors: new Set(),
      };
    rooms.forEach(r => {
      const a = sqftOf(r);
      t.floors.add(+r.level || 0);
      if (a == null) {
        t.unknown.push(r);
        return;
      }
      t.total += a;
      t.byUse[r.use] = (t.byUse[r.use] || 0) + a;
      t.byTax[r.taxUse || 'shared'] = (t.byTax[r.taxUse || 'shared'] || 0) + a;
      if (['sales', 'register', 'entry'].includes(r.use)) t.sales += a;
    });
    const direct = t.byTax.business + t.byTax.rental + t.byTax.personal;
    // Shared space (halls, stairs, mechanical) is split in the same ratio as the rest.
    t.split = ['business', 'rental', 'personal'].reduce((o, k) => {
      o[k] = direct ? t.byTax[k] + (t.byTax.shared * t.byTax[k]) / direct : 0;
      return o;
    }, {});
    t.splitPct = ['business', 'rental', 'personal'].reduce((o, k) => {
      o[k] = t.total ? (t.split[k] / t.total) * 100 : 0;
      return o;
    }, {});
    t.rooms = rooms;
    return t;
  }

  // ---------- export: one building as plain JSON (format 'space/1'), for floor-plan tools and game maps ----------
  // Rooms may carry meta.x / meta.y (feet from the building's front-left corner), meta.doors and meta.windows
  // ([{wall:'N'|'E'|'S'|'W', at:feet from the wall's left end, w:feet, to:room id or 'outside'}]); they pass through as is.
  function exportJson(list) {
    const b = list.find(x => x.kind === 'building') || {},
      pick = x => ({
        id: x.id,
        name: x.name,
        use: x.use,
        taxUse: x.taxUse,
        customer: !!x.customer,
        len: num(x.len),
        wid: num(x.wid),
        sqft: sqftOf(x),
        notes: x.notes || '',
        meta: x.meta || {},
      });
    const rooms = list.filter(x => x.kind === 'room');
    return {
      format: 'space/1',
      units: 'ft',
      exported: new Date().toISOString(),
      building: {
        name: b.name || '',
        frontage: num(b.len),
        depth: num(b.wid),
        notes: b.notes || '',
        meta: b.meta || {},
      },
      floors: [...new Set(rooms.map(r => +r.level || 0))]
        .sort((a, c) => a - c)
        .map(l => ({
          level: l,
          name: levelName(l),
          rooms: rooms
            .filter(r => (+r.level || 0) === l)
            .map(r =>
              Object.assign(pick(r), {
                sections: list
                  .filter(x => x.kind === 'section' && x.parent === r.id)
                  .map(x => Object.assign(pick(x), { shelfFt: num(x.shelfFt) })),
              }),
            ),
        })),
    };
  }

  // ---------- section numbers: sales per foot of shelf, joined to the stock list by category ----------
  function sectionNumbers(list) {
    const secs = list.filter(x => x.kind === 'section');
    if (!secs.length) return [];
    const by = {};
    ((A.compare && A.compare.sections && A.compare.sections()) || []).forEach(
      x => (by[(x.sec || '').toLowerCase()] = x),
    );
    return secs
      .map(s => {
        const keys = [s.name].concat((s.meta && s.meta.types) || []).map(k => String(k || '').toLowerCase());
        const hits = Object.keys(by)
          .filter(k => keys.includes(k))
          .map(k => by[k]);
        const sales = hits.length ? hits.reduce((a, x) => a + x.sales, 0) : null,
          ft = num(s.shelfFt != null ? s.shelfFt : s.shelf_ft),
          sq = sqftOf(s);
        return {
          s,
          sales,
          ft,
          sq,
          perFt: sales != null && ft ? sales / ft : null,
          perSq: sales != null && sq ? sales / sq : null,
        };
      })
      .sort((a, b) => (b.perFt || 0) - (a.perFt || 0));
  }

  // ---------- the walk and the moves ----------
  const W = () => {
    const s = S();
    s.spacewalk = s.spacewalk || {};
    const w = (s.spacewalk[s.site] = s.spacewalk[s.site] || {});
    w.a = w.a || {};
    w.done = w.done || {};
    return w;
  };
  function moves() {
    const w = W(),
      out = [];
    SD.QUESTIONS.forEach(q => {
      const r = SD.RULES[q.id];
      if (!r) return;
      if (w.a[q.id] === 'no' && !w.done[q.id]) out.push(Object.assign({ id: q.id, zone: q.zone }, r));
    });
    return out.sort((a, b) => b.w - a.w);
  }

  // ---------- screen ----------
  let tab = 'rooms';
  async function view(v) {
    v.append(
      head(
        'Grow · your building',
        'Your space',
        'Your rooms with their sizes, entered once. The app turns them into layout moves, tax and license numbers, and ideas for what each room could become.',
      ),
    );
    if ((RANK[S().tier] || 0) < 3) {
      v.append(A.needLevel('manager', 'Your space'));
      return;
    }
    const tabs = [
      ['rooms', '🏠 Rooms'],
      ['walk', '🚶 Floor walk'],
      ['could', '✨ Could become'],
      ['forms', '🧾 For forms'],
    ];
    v.append(
      h(
        'div',
        { class: 'tabs', role: 'tablist' },
        tabs.map(([k, t]) =>
          h(
            'button',
            {
              type: 'button',
              role: 'tab',
              'aria-selected': String(tab === k),
              onclick: () => {
                tab = k;
                A.route();
              },
            },
            t,
          ),
        ),
      ),
    );
    const box = h('div', { class: 'grid' }, h('p', { class: 'muted' }, 'Loading your rooms…'));
    v.append(box);
    const list = await all(),
      t = totals(list);
    box.replaceChildren(
      ...(tab === 'walk'
        ? walkTab(list, t)
        : tab === 'could'
          ? couldTab(list, t)
          : tab === 'forms'
            ? formsTab(list, t)
            : roomsTab(list, t)),
    );
  }

  // ----- Rooms -----
  function roomsTab(list, t) {
    const out = [],
      bld = list.find(x => x.kind === 'building');
    if (!shared())
      out.push(
        h(
          'p',
          { class: 'small muted' },
          "💾 Saved on this device for now. When the store facts layer is on, these rooms move to your store's shared record automatically.",
        ),
      );
    // Building
    const bcard = h('div', { class: 'card' }, h('h2', null, '🏢 The building'));
    if (bld) {
      bcard.append(
        h(
          'p',
          null,
          h('b', null, bld.name || 'Building'),
          ' · ',
          num(bld.len) && num(bld.wid)
            ? bld.len + ' × ' + bld.wid + ' ft lot/footprint (' + fmtSq(bld.len * bld.wid) + ')'
            : 'size not entered',
          bld.notes ? h('span', { class: 'small muted' }, ' · ' + bld.notes) : null,
        ),
      );
      if (canEdit())
        bcard.append(h('details', null, h('summary', { class: 'small' }, 'Edit the building'), editBuilding(bld)));
    } else if (canEdit())
      bcard.append(
        h(
          'p',
          { class: 'small muted' },
          'Start with the outside: the lot or footprint from public records. Then add rooms.',
        ),
        editBuilding({ kind: 'building', name: (A.site && A.site().name) || 'Our building' }),
      );
    if (!expert() || !bld)
      bcard.append(
        h(
          'details',
          null,
          h('summary', { class: 'small' }, SD.parcelHelp.t),
          h(
            'ol',
            { class: 'small' },
            SD.parcelHelp.steps.map(s => h('li', null, s)),
          ),
          h(
            'p',
            { class: 'small' },
            SD.parcelHelp.links.map(([l, u]) => h('a', { href: u, target: '_blank', rel: 'noopener' }, l)),
          ),
        ),
      );
    out.push(bcard);
    // Totals
    if (t.rooms.length)
      out.push(
        h(
          'div',
          { class: 'card' },
          h('h2', null, '📐 Totals'),
          h(
            'div',
            { class: 'chips' },
            h('span', { class: 'chip' }, 'All rooms ' + fmtSq(t.total)),
            h('span', { class: 'chip calm' }, 'Selling floor ' + fmtSq(t.sales)),
            h('span', { class: 'chip' }, t.floors.size + (t.floors.size === 1 ? ' floor' : ' floors')),
          ),
          t.unknown.length
            ? h(
                'p',
                { class: 'small cmpwarn' },
                '○ No size yet: ' + t.unknown.map(r => r.name).join(', ') + '. Totals leave them out.',
              )
            : null,
          h(
            'p',
            { class: 'small muted' },
            'How you compare uses the selling floor (sales, counter and entry rooms). The tax split is under For forms.',
          ),
        ),
      );
    // Rooms by floor, with a sketch
    const levels = [...new Set(t.rooms.map(r => +r.level || 0))].sort((a, b) => a - b);
    levels.forEach(l => {
      const rooms = t.rooms.filter(r => (+r.level || 0) === l);
      const card = h('div', { class: 'card' }, h('h2', null, levelName(l)), sketch(rooms));
      rooms.forEach(r => card.append(roomRow(r, list)));
      out.push(card);
    });
    if (!t.rooms.length)
      out.push(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'No rooms yet'),
          h(
            'p',
            null,
            'Add each room once: the shop floor, the back room, the office, restrooms, any rentals or home space, and shared halls or stairs. A tape measure and ten minutes does it.',
          ),
        ),
      );
    if (canEdit())
      out.push(
        h('div', { class: 'card' }, h('h2', null, '➕ Add a room'), roomForm({ kind: 'room', level: 0, use: 'sales' })),
      );
    if (list.length)
      out.push(
        h(
          'p',
          { class: 'small' },
          h(
            'button',
            {
              class: 'linkbtn small',
              type: 'button',
              onclick: () =>
                A.download(
                  'building-' + S().site + '.json',
                  'application/json',
                  JSON.stringify(exportJson(list), null, 2),
                ),
            },
            'Download this building as JSON',
          ),
          h('span', { class: 'muted' }, ' · rooms, sizes, uses and sections, for floor-plan tools or a game map.'),
        ),
      );
    // Section numbers
    const nums = sectionNumbers(list);
    if (nums.length)
      out.push(
        h(
          'div',
          { class: 'card' },
          h('h2', null, '📊 What each section earns'),
          h(
            'p',
            { class: 'small muted' },
            'Sales a year ≈ last 30 days on your stock list × 12, matched by section name or the categories you linked. Shelf feet are what you measured.',
          ),
          h(
            'div',
            { class: 'tablewrap' },
            h(
              'table',
              { class: 't' },
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  ['Section', 'Sales a year ≈', 'Shelf ft', 'Per shelf ft', 'Per sq ft'].map(x => h('th', null, x)),
                ),
              ),
              h(
                'tbody',
                null,
                nums.map(n =>
                  h(
                    'tr',
                    null,
                    h('td', null, (n.s.ic || '') + ' ' + n.s.name),
                    h('td', null, n.sales == null ? 'No match' : whole(n.sales)),
                    h('td', null, n.ft == null ? '—' : n.ft),
                    h('td', null, whole(n.perFt)),
                    h('td', null, whole(n.perSq)),
                  ),
                ),
              ),
            ),
          ),
          nums.filter(n => n.perFt != null).length >= 2
            ? h(
                'p',
                { class: 'cmptry' },
                '💡 ' +
                  nums[0].s.name +
                  ' earns the most per foot. Before adding shelves anywhere, take them from the section at the bottom.',
              )
            : null,
        ),
      );
    return out;
  }
  function sketch(rooms) {
    const sized = rooms.filter(r => num(r.len) && num(r.wid));
    if (!sized.length) return null;
    const W0 = 600,
      gap = 8;
    let x = 0,
      y = 0,
      rowH = 0;
    const maxLen = Math.max(...sized.map(r => +r.len)),
      scale = Math.min(6, (W0 - gap) / Math.max(maxLen, 40));
    const parts = sized.map(r => {
      const w = +r.len * scale,
        hh = +r.wid * scale;
      if (x + w > W0) {
        x = 0;
        y += rowH + gap;
        rowH = 0;
      }
      const g = { x, y, w, hh, r };
      x += w + gap;
      rowH = Math.max(rowH, hh);
      return g;
    });
    const H = y + rowH + 2,
      NS = 'http://www.w3.org/2000/svg',
      svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W0 + ' ' + H);
    svg.setAttribute('class', 'spsketch');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Sketch of rooms to scale');
    parts.forEach(p => {
      const rc = document.createElementNS(NS, 'rect');
      Object.entries({
        x: p.x + 1,
        y: p.y + 1,
        width: p.w,
        height: p.hh,
        rx: 4,
        class: 'sp-' + (p.r.customer ? 'cust' : 'back'),
      }).forEach(([k, v]) => rc.setAttribute(k, v));
      const tx = document.createElementNS(NS, 'text');
      tx.setAttribute('x', p.x + 8);
      tx.setAttribute('y', p.y + 20);
      tx.textContent = (p.r.ic || '') + ' ' + p.r.name + ' · ' + p.r.len + '×' + p.r.wid;
      svg.append(rc, tx);
    });
    return h(
      'div',
      { class: 'spsketchwrap' },
      svg,
      h(
        'p',
        { class: 'small muted' },
        'To scale, not to position: rooms are placed side by side. Green = customers go here.',
      ),
    );
  }
  function roomRow(r, list) {
    const secs = list.filter(x => x.kind === 'section' && x.parent === r.id),
      a = sqftOf(r),
      u = SD.USES[r.use] || {};
    const row = h(
      'div',
      { class: 'item spsroom' },
      h('b', null, (r.ic || u.ic || '') + ' ' + r.name),
      h(
        'span',
        { class: 'small muted' },
        [
          u.t || r.use,
          num(r.len) && num(r.wid) ? r.len + ' × ' + r.wid + ' ft' : null,
          fmtSq(a),
          SD.TAXUSE[r.taxUse] || '',
        ]
          .filter(Boolean)
          .join(' · '),
      ),
      r.notes ? h('span', { class: 'small muted' }, r.notes) : null,
    );
    if (secs.length)
      row.append(
        h(
          'ul',
          { class: 'small' },
          secs.map(s =>
            h(
              'li',
              null,
              (s.ic || '📚') +
                ' ' +
                s.name +
                (num(s.shelfFt) ? ' · ' + s.shelfFt + ' ft of shelf' : '') +
                (s.meta && s.meta.types && s.meta.types.length ? ' · ' + s.meta.types.join(', ') : ''),
              canEdit()
                ? [
                    ' ',
                    h(
                      'button',
                      {
                        class: 'linkbtn small',
                        type: 'button',
                        onclick: async () => {
                          await remove(s.id);
                          A.route();
                        },
                      },
                      'Remove',
                    ),
                  ]
                : null,
            ),
          ),
        ),
      );
    if (canEdit())
      row.append(
        h(
          'details',
          null,
          h('summary', { class: 'small' }, 'Edit or add a section'),
          roomForm(r),
          h('h3', { class: 'small' }, 'Add a section in ' + r.name),
          sectionForm(r),
          h(
            'p',
            null,
            h(
              'button',
              {
                class: 'btn quiet sm',
                type: 'button',
                onclick: async () => {
                  await remove(r.id);
                  toast('Removed ' + r.name);
                  A.route();
                },
              },
              'Remove this room',
            ),
          ),
        ),
      );
    return row;
  }
  const field = (label, el) => h('label', { class: 'f' }, label, el);
  function editBuilding(b) {
    const name = h('input', { value: b.name || '' }),
      len = h('input', { type: 'number', min: '0', step: '0.1', value: b.len || '', placeholder: 'e.g. 31' }),
      wid = h('input', { type: 'number', min: '0', step: '0.1', value: b.wid || '', placeholder: 'e.g. 88' });
    const notes = h('input', { value: b.notes || '', placeholder: 'Parcel number, year built, floors' });
    return h(
      'form',
      {
        class: 'row',
        onsubmit: async e => {
          e.preventDefault();
          await save(
            Object.assign({}, b, {
              kind: 'building',
              name: name.value.trim() || 'Building',
              len: num(len.value),
              wid: num(wid.value),
              sqft: num(len.value) && num(wid.value) ? +len.value * +wid.value : null,
              use: 'other',
              taxUse: 'shared',
              notes: notes.value.trim(),
            }),
          );
          toast('Building saved');
          A.route();
        },
      },
      field('Name', name),
      field('Frontage (ft)', len),
      field('Depth (ft)', wid),
      field('Notes', notes),
      h('button', { class: 'btn sm', type: 'submit' }, b.id ? 'Save' : 'Add building'),
    );
  }
  function roomForm(r) {
    const name = h('input', { value: r.name || '', required: true, placeholder: 'Shop floor, back room, Apt A' });
    const lvl = h(
      'select',
      null,
      SD.LEVELS.map(([k, t]) => h('option', { value: k, selected: +r.level === k }, t)),
    );
    const use = h(
      'select',
      null,
      Object.entries(SD.USES).map(([k, u]) => h('option', { value: k, selected: r.use === k }, u.ic + ' ' + u.t)),
    );
    const tax = h(
      'select',
      null,
      Object.entries(SD.TAXUSE).map(([k, t]) =>
        h('option', { value: k, selected: (r.taxUse || (SD.USES[r.use] || {}).tax) === k }, t),
      ),
    );
    use.addEventListener('change', () => {
      tax.value = (SD.USES[use.value] || {}).tax || 'shared';
    });
    const len = h('input', { type: 'number', min: '0', step: '0.1', value: r.len || '', placeholder: 'ft' }),
      wid = h('input', { type: 'number', min: '0', step: '0.1', value: r.wid || '', placeholder: 'ft' });
    const sq = h('input', {
      type: 'number',
      min: '0',
      step: '1',
      value: num(r.sqft) != null && !(num(r.len) && num(r.wid)) ? r.sqft : '',
      placeholder: 'only if not a rectangle',
    });
    const notes = h('input', { value: r.notes || '', placeholder: "Doors, windows, what's here" });
    return h(
      'form',
      {
        class: 'row',
        onsubmit: async e => {
          e.preventDefault();
          const L = num(len.value),
            Wd = num(wid.value);
          await save(
            Object.assign({}, r, {
              kind: 'room',
              name: name.value.trim(),
              level: +lvl.value,
              use: use.value,
              taxUse: tax.value,
              customer: !!(SD.USES[use.value] || {}).customer,
              ic: (SD.USES[use.value] || {}).ic,
              len: L,
              wid: Wd,
              sqft: num(sq.value) != null ? +sq.value : L && Wd ? L * Wd : null,
              notes: notes.value.trim(),
            }),
          );
          toast((r.id ? 'Saved ' : 'Added ') + name.value.trim());
          A.route();
        },
      },
      field('Room', name),
      field('Floor', lvl),
      field('Used for', use),
      field('Length (ft)', len),
      field('Width (ft)', wid),
      field('Or square feet', sq),
      field('Counts as', tax),
      field('Notes', notes),
      h('button', { class: 'btn sm', type: 'submit' }, r.id ? 'Save room' : 'Add room'),
    );
  }
  function sectionForm(room) {
    const cats = [...new Set(((S().inv && S().inv[S().site]) || []).map(x => x.cat).filter(Boolean))].sort(),
      dl = 'spcats-' + room.id;
    const name = h('input', { required: true, placeholder: 'Manga, Kids, Used fiction', list: dl }),
      ft = h('input', { type: 'number', min: '0', step: '0.5', placeholder: 'feet' });
    const types = h('input', { placeholder: 'Stock categories it holds, comma-separated', list: dl });
    return h(
      'form',
      {
        class: 'row',
        onsubmit: async e => {
          e.preventDefault();
          await save({
            kind: 'section',
            parent: room.id,
            level: room.level,
            name: name.value.trim(),
            use: 'sales',
            shelfFt: num(ft.value),
            ic: '📚',
            meta: {
              types: types.value
                .split(',')
                .map(x => x.trim())
                .filter(Boolean),
            },
          });
          toast('Added section ' + name.value.trim());
          A.route();
        },
      },
      h(
        'datalist',
        { id: dl },
        cats.map(c => h('option', { value: c })),
      ),
      field('Section', name),
      field('Shelf feet', ft),
      field('Categories', types),
      h('button', { class: 'btn sm', type: 'submit' }, 'Add section'),
    );
  }

  // ----- Floor walk -----
  function walkTab(list, t) {
    const w = W(),
      answered = SD.QUESTIONS.filter(q => w.a[q.id]).length,
      mv = moves(),
      bk = (A.btype && A.btype() === 'bookstore') || /book/i.test((A.site && A.site().type) || '');
    const out = [];
    out.push(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Your moves, best first'),
        h(
          'p',
          { class: 'small muted' },
          answered +
            ' of ' +
            SD.QUESTIONS.length +
            ' questions answered' +
            (w.at ? ' · last walk ' + A.fmtDate(w.at) : '') +
            '. Legal musts come first, then what saves your hours, then sales.',
        ),
        !mv.length
          ? h(
              'p',
              null,
              answered
                ? '✓ Nothing to fix from what you answered. Walk again next season.'
                : 'Answer the floor walk below, standing in the store. Each "No" becomes a move here.',
            )
          : null,
      ),
    );
    mv.forEach((m, i) => {
      const sv = SD.SAVES[m.saves] || ['', ''],
        ev = m.ev || [],
        st = SD.STRENGTH[ev[0]] || '';
      const body = [
        h('p', null, h('b', null, 'Why: '), m.why),
        h('p', null, h('b', null, 'How: '), m.how),
        bk && m.bookstore ? h('p', null, h('b', null, 'In a bookstore: '), m.bookstore) : null,
        h(
          'p',
          { class: 'small muted' },
          '📚 ' + st + ': ' + ev[1] + ' ',
          ev[3] ? h('a', { href: ev[3], target: '_blank', rel: 'noopener' }, ev[2]) : ev[2],
        ),
      ];
      out.push(
        h(
          'div',
          { class: 'card spmove' },
          h('h3', null, i + 1 + '. ' + m.t),
          h(
            'div',
            { class: 'chips' },
            h(
              'span',
              { class: 'chip ' + (m.saves === 'law' ? 'red' : m.saves === 'hours' ? 'calm' : 'amber') },
              sv[0] + ' ' + sv[1],
            ),
            h('span', { class: 'chip' }, st),
            h('span', { class: 'chip' }, m.zone),
          ),
          expert()
            ? h('details', null, h('summary', { class: 'small' }, 'Why and how'), ...body)
            : h('div', null, ...body),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: () => {
                  W().done[m.id] = new Date().toISOString().slice(0, 10);
                  A.save(true);
                  toast('Nice. Give it 2-4 weeks, then check sales.');
                  A.route();
                },
              },
              '✓ Done',
            ),
            h('a', { class: 'btn quiet sm', href: '#/trial' }, 'Try it as a trial'),
          ),
        ),
      );
    });
    // The questions
    const zones = [...new Set(SD.QUESTIONS.map(q => q.zone))];
    const qcard = h(
      'div',
      { class: 'card' },
      h('h2', null, '🚶 The floor walk'),
      h(
        'p',
        { class: 'small muted' },
        'Stand in the store. Start outside, walk in like a customer, end at the counter. "Yes" means the store already does it.',
      ),
    );
    zones.forEach(z => {
      qcard.append(h('h3', { class: 'small' }, z));
      SD.QUESTIONS.filter(q => q.zone === z).forEach(q => {
        const cur = w.a[q.id];
        const btn = (val, label) =>
          h(
            'button',
            {
              class: 'btn sm ' + (cur === val ? '' : 'quiet'),
              type: 'button',
              'aria-pressed': String(cur === val),
              onclick: () => {
                const ww = W();
                ww.a[q.id] = val;
                ww.at = new Date().toISOString().slice(0, 10);
                if (val !== 'no') delete ww.done[q.id];
                A.save(true);
                A.route();
              },
            },
            label,
          );
        qcard.append(
          h(
            'div',
            { class: 'item spq' },
            h('span', null, q.q + (w.done[q.id] ? ' ✓ fixed ' + w.done[q.id] : '')),
            h('div', { class: 'row' }, btn('yes', 'Yes'), btn('no', 'No'), btn('na', 'Not sure')),
          ),
        );
      });
    });
    if (Object.keys(w.a).length)
      qcard.append(
        h(
          'p',
          null,
          h(
            'button',
            {
              class: 'linkbtn small',
              type: 'button',
              onclick: () => {
                const ww = W();
                ww.a = {};
                ww.done = {};
                A.save(true);
                A.route();
              },
            },
            'Start a new walk',
          ),
        ),
      );
    out.push(qcard);
    if (!t.rooms.length)
      out.push(
        h(
          'p',
          { class: 'small muted' },
          'Tip: add your rooms too (Rooms tab), so the app can show what each one could become and what each section earns.',
        ),
      );
    return out;
  }

  // ----- Could become -----
  function couldTab(list, t) {
    const out = [
      h(
        'div',
        { class: 'card' },
        h('h2', null, '✨ What your space could become'),
        h(
          'p',
          { class: 'small muted' },
          'Ideas for each room from its size and use. ⏱️ means it gives you hours back; ⚠️ means it adds work. Anything that changes how a room is used: check with your building inspector first.',
        ),
      ),
    ];
    if (!t.rooms.length) {
      out.push(h('p', null, 'Add your rooms first (Rooms tab).'));
      return out;
    }
    t.rooms.forEach(r => {
      const a = sqftOf(r),
        ideas = SD.IDEAS.filter(i => i.from.includes(r.use) && (a == null || a >= i.min));
      if (!ideas.length) return;
      out.push(
        h(
          'div',
          { class: 'card' },
          h('h3', null, (r.ic || '') + ' ' + r.name + ' · ' + fmtSq(a)),
          ideas
            .sort((x, y) => y.hours - x.hours)
            .map(i => {
              const occ = i.id === 'events' && a ? Math.floor((a * 0.8) / 15) : null;
              return h(
                'details',
                { class: 'spidea' },
                h(
                  'summary',
                  null,
                  i.ic +
                    ' ' +
                    i.t +
                    (i.hours > 0 ? ' ⏱️' : i.hours < 0 ? ' ⚠️' : '') +
                    (a == null ? ' (measure to check it fits)' : ''),
                ),
                h('p', { class: 'small' }, h('b', null, 'What it does: '), i.earn),
                h('p', { class: 'small' }, h('b', null, 'Cost: '), i.cost),
                h('p', { class: 'small' }, h('b', null, 'Check: '), i.check),
                occ
                  ? h(
                      'p',
                      { class: 'small muted' },
                      'Roughly ' +
                        occ +
                        ' people seated at tables (about 80% usable floor ÷ 15 sq ft each). Only the inspector sets the real number.',
                    )
                  : null,
              );
            }),
        ),
      );
    });
    return out;
  }

  // ----- For forms -----
  function formsTab(list, t) {
    const out = [];
    if (!t.rooms.length) {
      out.push(
        h(
          'div',
          { class: 'card' },
          h('p', null, 'Add your rooms first (Rooms tab). Every number here comes from them.'),
        ),
      );
      return out;
    }
    if (t.unknown.length)
      out.push(
        h(
          'p',
          { class: 'small cmpwarn' },
          '○ Not counted yet (no size): ' + t.unknown.map(r => r.name).join(', ') + '.',
        ),
      );
    const rows = [];
    SD.FORMS.forEach(f => {
      const card = h(
        'div',
        { class: 'card' },
        h('h2', null, f.ic + ' ' + f.t),
        h('p', { class: 'small muted' }, f.what),
      );
      if (f.id === 'tax') {
        const tr = ['business', 'rental', 'personal', 'shared'].map(k => [
          SD.TAXUSE[k],
          fmtSq(t.byTax[k]),
          k === 'shared' ? 'split below' : pct(t.split[k], t.total),
        ]);
        card.append(
          h(
            'table',
            { class: 't' },
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                ['Counts as', 'Square feet', 'Share (shared space spread in)'].map(x => h('th', null, x)),
              ),
            ),
            h(
              'tbody',
              null,
              tr.map(r =>
                h(
                  'tr',
                  null,
                  r.map(c => h('td', null, c)),
                ),
              ),
            ),
          ),
        );
        card.append(
          h(
            'p',
            null,
            h('b', null, 'Split for your preparer: '),
            'store ' +
              pct(t.split.business, t.total) +
              ', rentals ' +
              pct(t.split.rental, t.total) +
              ', personal ' +
              pct(t.split.personal, t.total) +
              ' (shared space spread in the same ratio).',
          ),
        );
        ['business', 'rental', 'personal'].forEach(k =>
          rows.push(['Tax split', SD.TAXUSE[k], Math.round(t.split[k]), pct(t.split[k], t.total)]),
        );
      } else if (f.id === 'rental') {
        const rr = t.rooms.filter(r => r.use === 'rental');
        card.append(
          rr.length
            ? h(
                'ul',
                null,
                rr.map(r => {
                  rows.push(['Rental', r.name, sqftOf(r) || '', levelName(r.level)]);
                  return h(
                    'li',
                    null,
                    r.name + ' · ' + levelName(r.level) + ' · ' + fmtSq(sqftOf(r)) + (r.notes ? ' · ' + r.notes : ''),
                  );
                }),
              )
            : h('p', { class: 'small' }, 'No rooms marked "Rental unit" yet.'),
          h(
            'p',
            { class: 'small' },
            rr.length +
              ' rental unit' +
              (rr.length === 1 ? '' : 's') +
              ', ' +
              fmtSq(rr.reduce((a, r) => a + (sqftOf(r) || 0), 0)) +
              ' in all.',
          ),
        );
      } else if (f.id === 'occupancy') {
        let sum = 0;
        const li = t.rooms
          .map(r => {
            const L = (SD.USES[r.use] || {}).load,
              a = sqftOf(r);
            if (!L || !a) return null;
            const n = Math.ceil((a * (L[1] === 'n' ? 0.8 : 1)) / L[0]);
            sum += n;
            rows.push(['Occupancy', r.name, a, n]);
            return h(
              'tr',
              null,
              h('td', null, r.name),
              h('td', null, fmtSq(a)),
              h('td', null, L[2] + ', ' + L[0] + ' sq ft ' + (L[1] === 'n' ? 'net' : 'gross')),
              h('td', null, String(n)),
            );
          })
          .filter(Boolean);
        card.append(
          h(
            'table',
            { class: 't' },
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                ['Room', 'Size', 'Code use', 'People ≈'].map(x => h('th', null, x)),
              ),
            ),
            h('tbody', null, li),
          ),
          h(
            'p',
            { class: 'small' },
            'About ' + sum + ' people in all. Net rooms assume about 80% of the floor is usable.',
          ),
        );
      } else if (f.id === 'food') {
        const kk = t.rooms.filter(r => r.use === 'kitchen');
        card.append(
          kk.length
            ? h(
                'ul',
                null,
                kk.map(r => {
                  rows.push(['Kitchen', r.name, sqftOf(r) || '', (r.len || '') + ' x ' + (r.wid || '')]);
                  return h(
                    'li',
                    null,
                    r.name +
                      ' · ' +
                      (num(r.len) && num(r.wid) ? r.len + ' × ' + r.wid + ' ft · ' : '') +
                      fmtSq(sqftOf(r)) +
                      (r.notes ? ' · ' + r.notes : ''),
                  );
                }),
              )
            : h('p', { class: 'small' }, 'No rooms marked "Kitchen".'),
        );
      } else if (f.id === 'insure') {
        card.append(
          h(
            'ul',
            null,
            h('li', null, 'Total square feet: ' + fmtSq(t.total)),
            h('li', null, 'Used by the business: ' + fmtSq(t.split.business)),
            h('li', null, 'Selling floor: ' + fmtSq(t.sales)),
            h('li', null, 'Floors: ' + t.floors.size),
          ),
        );
        rows.push(
          ['Building', 'Total', Math.round(t.total), ''],
          ['Building', 'Business use', Math.round(t.split.business), ''],
          ['Building', 'Selling floor', Math.round(t.sales), ''],
          ['Building', 'Floors', t.floors.size, ''],
        );
      }
      if (f.src)
        card.append(
          h(
            'p',
            { class: 'small muted' },
            'Source: ',
            h('a', { href: f.src[1], target: '_blank', rel: 'noopener' }, f.src[0]),
          ),
        );
      out.push(card);
    });
    const csv = [['Form', 'Item', 'Square feet', 'Share or count'], ...rows];
    const text = csv
      .slice(1)
      .map(r => r.filter(x => x !== '').join(': '))
      .join('\n');
    out.unshift(
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          { class: 'btn sm', type: 'button', onclick: e => A.copy(text, e.currentTarget) },
          'Copy all numbers',
        ),
        h(
          'button',
          {
            class: 'btn quiet sm',
            type: 'button',
            onclick: () => A.download('building-numbers.csv', 'text/csv', A.toCsv(csv)),
          },
          'Download .csv',
        ),
      ),
      h(
        'p',
        { class: 'small muted' },
        'Estimates from your measurements. Your preparer, inspector or licensing office has the final say.',
      ),
    );
    return out;
  }

  A.register({
    id: 'space',
    name: 'Your space',
    what: 'Your building and rooms with their sizes, entered once and reused for the tax split, licenses and How you compare; a floor walk that turns into ranked layout moves with the why; and what each room could become.',
    tiers: ['manager', 'owner'],
    views: { space: { t: 'Your space', ic: '🗺️', render: view, area: 'grow', group: 'Your space' } },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('space')) t.modules.push('space');
  });
  A.space = { all, save, remove, totals, moves, sectionNumbers, exportJson };
})();
