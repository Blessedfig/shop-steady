// Business papers kit (OWNER ONLY), part of Business details.
//   #/papers          every paper vendor applications ask for (papers-data.js): why vendors ask, why it helps you,
//                     where to get it, and a slot to upload it, take photos, or draw your signature. One S-211 per vendor.
//   #/papers/<id>     the same screen opened at one paper (links from vendor guides).
//   A.papersPanel(g)  "Papers this vendor needs" for a vendor guide (guides.js): each paper with this vendor's reason,
//                     and for the owner a tick for what's already on file.
//   A.papersReady()   {ready, total} for the kit (Business details card, hand-over plans).
// Live: rows in business_papers, files in the PRIVATE business-papers bucket, both owner only (supabase/papers.sql).
// Files open with a 5-minute signed link. Demo: the list is kept on this device and files only until you reload.
// Never kept: passwords, bank or card numbers, Social Security numbers, photo IDs.
(function () {
  const A = window.SSApp,
    P = window.SSPapers;
  if (!A || !P) return;
  const { h, head, toast } = A;
  const S = () => A.state();
  const BUCKET = 'business-papers',
    MAX = 10 * 1024 * 1024;
  const live = () => !A.demo && A.sb;
  const isOwner = () => S().tier === 'owner' && (A.demo || A.myRole === 'owner');
  const site = () => (A.site && A.site()) || {};
  const applies = p => !p.types || !site().type || p.types.includes(site().type);
  const prepay = () => S().papersPrepay !== false; // most new stores prepay; credit-only papers wait until they ask for terms
  const blobs = {}; // demo: files for this visit only

  // ---------- rows ----------
  let rows = null,
    lookedAt = null, // when the list was last read (outbox.js seen)
    loading = null,
    loadErr = '';
  const DEMO = () =>
    S().papersDemo ||
    (S().papersDemo = [
      { id: 'd1', paper: 'ein', status: 'file', file_name: 'CP575 sample.pdf', added_at: '2026-11-02' },
      {
        id: 'd2',
        paper: 's211',
        vendor: 'Faire',
        status: 'file',
        file_name: 'S-211 Faire sample.pdf',
        added_at: '2026-11-03',
      },
      { id: 'd3', paper: 'storefront', status: 'file', file_name: 'front-sign.jpg', added_at: '2026-11-03' },
    ]);
  function load(force) {
    if (rows && !force) return Promise.resolve(rows);
    if (!live()) {
      rows = DEMO();
      return Promise.resolve(rows);
    }
    if (loading && !force) return loading;
    loading = A.outbox
      .seen('papers', async () => {
        const r = await A.sb.from('business_papers').select('*').order('added_at', { ascending: false });
        if (r.error) throw r.error;
        return r.data || [];
      })
      .then(
        r => {
          loadErr = '';
          lookedAt = r;
          rows = A.outbox.over('business_papers', r.data);
          return rows;
        },
        e => {
          const off = A.netFail(e) || e.offline;
          loadErr = off ? 'offline' : e.message;
          lookedAt = null;
          rows = null; // couldn't look: asked again next time, never kept as "you have none"
          return [];
        },
      )
      .finally(() => (loading = null));
    return loading;
  }
  const norm = s =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  // 'file' | 'paper' | 'skip' | 'other' (an S-211 for other vendors only) | 'missing'
  // "Lunar" typed on the certificate matches the Lunar Distribution guide: same words, one inside the other, or the guide's own name pattern
  const sameVendor = (typed, vendor, g) => {
    const a = norm(typed),
      b = norm(vendor);
    if (!a || !b) return false;
    if (a === b || (a.length >= 3 && b.includes(a)) || (b.length >= 3 && a.includes(b))) return true;
    try {
      return !!(g && g.match && new RegExp(g.match, 'i').test(typed));
    } catch (_) {
      return false;
    }
  };
  function status(id, vendor, g) {
    const p = P.byId[id],
      all = (rows || []).filter(r => r.paper === id);
    if (p && p.per === 'vendor' && vendor) {
      const mine = all.filter(r => sameVendor(r.vendor, vendor, g) && r.status !== 'skip');
      if (mine.length) return mine.some(r => r.status === 'file') ? 'file' : 'paper';
      if (all.some(r => r.status === 'skip')) return 'skip';
      return all.some(r => r.status === 'file' || r.status === 'paper') ? 'other' : 'missing';
    }
    if (all.some(r => r.status === 'file')) return 'file';
    if (all.some(r => r.status === 'paper')) return 'paper';
    if (all.some(r => r.status === 'skip')) return 'skip';
    return 'missing';
  }
  const expired = r => r.expires && r.expires < A.isoDay(new Date());
  const soon = r => r.expires && !expired(r) && r.expires <= A.addDays(A.isoDay(new Date()), 45);
  // fixp5 (p11): a store not open yet has no space to photograph or lease to scan: those wait, and don't count as missing
  const SPACE = ['storefront', 'lease'];
  const notOpen = () => !!(A.openShop && A.openShop.notSelling && A.openShop.notSelling());
  const waits = p => SPACE.includes(p.id) && notOpen() && status(p.id) === 'missing';
  const counted = () => P.papers.filter(p => applies(p) && !(p.credit && prepay()) && !waits(p));
  A.papersReady = () => {
    const list = counted().filter(p => status(p.id) !== 'skip');
    return { ready: list.filter(p => ['file', 'paper'].includes(status(p.id))).length, total: list.length };
  };
  A.papersLoad = load;

  // ---------- saving ----------
  const safe = n =>
    String(n || 'file')
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(-80) || 'file';
  async function addRow(row, file) {
    if (!live()) {
      const r = Object.assign({ id: A.uid ? A.uid() : String(Date.now()), added_at: A.isoDay(new Date()) }, row);
      if (file) {
        r.file_name = file.name;
        r.size = file.size;
        blobs[r.id] = URL.createObjectURL(file);
      }
      DEMO().unshift(r);
      rows = DEMO();
      A.save(true);
      return true;
    }
    // a mark with no file ("kept on paper", "not needed") waits for the internet by itself
    if (!file) {
      try {
        const r = await A.outbox.write({ table: 'business_papers', row, label: 'Business paper' });
        rows = [Object.assign({ id: r.id, added_at: new Date().toISOString() }, row)].concat(rows || []);
        return true;
      } catch (e) {
        toast(e.message);
        return false;
      }
    }
    const NOFILE =
      'A file needs the internet to be saved here, so this one was not. Keep it on this device and add it once you\'re back online, or tap "Kept on paper" for now.';
    {
      const path = 'papers/' + row.paper + '/' + Date.now() + '-' + safe(file.name);
      const up = await A.sb.storage
        .from(BUCKET)
        .upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
      if (up.error) {
        toast(
          /bucket|not found/i.test(up.error.message)
            ? "Papers storage isn't set up yet: run supabase/papers.sql."
            : A.netFail(up.error)
              ? NOFILE
              : up.error.message,
        );
        return false;
      }
      Object.assign(row, { path, file_name: file.name.slice(0, 160), mime: file.type || null, size: file.size });
    }
    const r = await A.sb.from('business_papers').insert(row).select().single();
    if (r.error) {
      if (row.path) await A.sb.storage.from(BUCKET).remove([row.path]);
      toast(A.netFail(r.error) ? NOFILE : r.error.message);
      return false;
    }
    rows = [r.data].concat(rows || []);
    return true;
  }
  async function removeRow(r) {
    if (!live()) {
      const list = DEMO(),
        i = list.indexOf(r);
      if (i >= 0) list.splice(i, 1);
      A.save(true);
      return true;
    }
    if (r.path) {
      const x = await A.sb.storage.from(BUCKET).remove([r.path]);
      if (x.error) {
        toast(x.error.message);
        return false;
      }
    }
    try {
      await A.outbox.write({ table: 'business_papers', op: 'delete', id: r.id, label: 'Removed a business paper' });
    } catch (e) {
      toast(e.message);
      return false;
    }
    rows = (rows || []).filter(x => x.id !== r.id);
    return true;
  }
  async function open(r) {
    if (!live()) {
      if (blobs[r.id]) window.open(blobs[r.id], '_blank', 'noopener');
      else toast('Sample file: in your store, this opens the real file.');
      return;
    }
    const s = await A.sb.storage.from(BUCKET).createSignedUrl(r.path, 300);
    if (s.error)
      return toast(
        A.netFail(s.error)
          ? 'Opening a file needs the internet. Your own copy is where you filed it.'
          : s.error.message,
      );
    window.open(s.data.signedUrl, '_blank', 'noopener');
  }

  // ---------- vendor guide panel ----------
  const ICON = {
    file: ['✓', 'calm', 'On file'],
    paper: ['📁', 'calm', 'Kept on paper'],
    skip: ['–', 'grey', 'Not needed'],
    other: ['◐', 'amber', 'Make one for this vendor'],
    missing: ['○', 'amber', 'Not on file yet'],
    ink: ['✍️', 'amber', 'Sign by hand in ink'],
  };
  // fixp4 (p11): the S-211 is Wisconsin's. Another state's store gets its own state's resale certificate and tax department.
  const stateP = p => {
    const ts = A.taxState ? A.taxState() : { wi: true };
    if (!p || p.id !== 's211' || ts.wi) return p;
    const x = (A.stateTaxHelp && ts.code && A.stateTaxHelp(ts.code)) || {},
      nm = ts.picked ? ts.label + "'s" : "your state's";
    return Object.assign({}, p, {
      name: 'Signed resale certificate, one per vendor',
      short: 'Resale certificate',
      get:
        'Each state has its own resale certificate. Get ' +
        nm +
        ' form from its tax department (or ask your accountant), name the vendor, sign it and save the PDF.',
      links: x.site ? [[(x.label || 'Your state') + "'s tax department", x.site]] : [],
      guide: null,
    });
  };
  const vendorOf = g => g.vendor || String(g.name || '').replace(/\s*\(.*$/, '');
  A.papersPanel = g => {
    const needs = (g.needs || []).filter(k => P.byId[k] && applies(P.byId[k]));
    if (!needs.length) return null;
    const own = isOwner(),
      vendor = vendorOf(g),
      box = h('div', { class: 'papers-panel' }),
      opt = k => (g.needsOptional || []).includes(k);
    const draw = () => {
      const list = h(
        'ul',
        { class: 'plist' },
        needs.map(k => {
          const p = stateP(P.byId[k]),
            ink = (g.needsInk || []).includes(k),
            st = own && rows ? (ink ? 'ink' : status(k, vendor, g)) : null,
            ic = st && ICON[st];
          const why = (g.needsWhy && g.needsWhy[k]) || p.why;
          return h(
            'li',
            { class: 'pitem' + (st === 'file' || st === 'paper' ? ' ok' : '') },
            h(
              'div',
              { class: 'row' },
              ic ? h('span', { class: 'chip ' + ic[1], title: ic[2] }, ic[0] + ' ' + ic[2]) : null,
              h('b', null, p.ic + ' ' + p.short + (p.per === 'vendor' ? ' for ' + vendor : '')),
              p.credit
                ? h('span', { class: 'chip grey' }, 'only for credit terms')
                : opt(k)
                  ? h('span', { class: 'chip grey' }, 'optional')
                  : null,
            ),
            h('p', { class: 'small' }, h('b', null, g.group === 'docs' ? 'Why: ' : 'Why they ask: '), why),
            own && st && !['file', 'paper', 'skip', 'ink'].includes(st)
              ? h(
                  'a',
                  { class: 'btn quiet sm', href: '#/papers/' + k },
                  st === 'other' ? 'Make one for ' + vendor : 'Add it to your papers',
                )
              : h(
                  'a',
                  { class: 'small', href: own ? '#/papers/' + k : p.guide ? '#/guide/' + p.guide : '#/papers' },
                  own ? 'Open in Business papers' : 'Where to get it',
                ),
          );
        }),
      );
      // fixp4 (p11): count only papers she has. Optional ones, credit-only ones while prepaying and ink signatures
      // are left out of both numbers (they read "2 of 5 ready" with nothing on file).
      const counted = needs.filter(k => !opt(k) && !(P.byId[k].credit && prepay()) && !(g.needsInk || []).includes(k));
      const ready =
        own && rows ? counted.filter(k => ['file', 'paper', 'skip'].includes(status(k, vendor, g))).length : null;
      box.replaceChildren(
        h('h3', null, g.group === 'docs' ? 'Have these first' : 'Papers this vendor needs'),
        ready != null
          ? h(
              'p',
              { class: 'small' },
              ready === counted.length
                ? g.group === 'docs'
                  ? '✓ You have these.'
                  : '🎉 You have everything this vendor asks for.'
                : ready +
                    ' of ' +
                    counted.length +
                    ' ready.' +
                    (prepay() && needs.some(k => P.byId[k].credit)
                      ? " Credit-only papers don't count while you prepay."
                      : ''),
            )
          : !own
            ? h(
                'p',
                { class: 'small muted' },
                'The owner keeps these papers. If a vendor asks you for one, take their name and email and leave a Vendor note.',
              )
            : '',
        list,
      );
    };
    draw();
    if (own && !rows) load().then(draw);
    return box;
  };

  // ---------- signature pad ----------
  function signPad(onSave) {
    const c = h('canvas', { class: 'sigpad', width: '600', height: '200', 'aria-label': 'Draw your signature here' }),
      ctx = c.getContext('2d');
    let drawing = false,
      any = false;
    const pt = e => {
      const b = c.getBoundingClientRect();
      return [((e.clientX - b.left) * c.width) / b.width, ((e.clientY - b.top) * c.height) / b.height];
    };
    const clear = () => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      any = false;
    };
    clear();
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1b2a4a';
    c.addEventListener('pointerdown', e => {
      drawing = true;
      any = true;
      c.setPointerCapture(e.pointerId);
      ctx.beginPath();
      ctx.moveTo(...pt(e));
      e.preventDefault();
    });
    c.addEventListener('pointermove', e => {
      if (!drawing) return;
      ctx.lineTo(...pt(e));
      ctx.stroke();
      e.preventDefault();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t =>
      c.addEventListener(t, () => {
        drawing = false;
      }),
    );
    return h(
      'div',
      { class: 'grid' },
      h('p', { class: 'small muted' }, 'Sign in the box with your finger, a stylus or the mouse.'),
      c,
      h(
        'div',
        { class: 'row' },
        h('button', { type: 'button', class: 'btn quiet sm', onclick: clear }, 'Clear'),
        h(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            onclick: () => {
              if (!any) return toast('Draw your signature first.');
              c.toBlob(b => onSave(new File([b], 'signature.png', { type: 'image/png' })), 'image/png');
            },
          },
          'Save signature',
        ),
      ),
    );
  }

  // ---------- the kit ----------
  const known = () => {
    const G = (A.guideData && A.guideData.guides) || {};
    return Object.values(G)
      .filter(g => g.needs && g.needs.includes('s211'))
      .map(vendorOf);
  };
  // fixp5 (p11): a store not open yet sees only vendors of its own kind (a new bookstore: book vendors, not game shops)
  const KIND_GROUP = { bookstore: 'books', games: 'games' };
  const usedBy = id => {
    const G = (A.guideData && A.guideData.guides) || {},
      grp = notOpen() && KIND_GROUP[site().type || 'bookstore'];
    return Object.values(G).filter(
      g =>
        (g.needs || []).includes(id) &&
        (!g.types || !site().type || g.types.includes(site().type)) &&
        !(grp && ['books', 'games'].includes(g.group) && g.group !== grp),
    );
  };
  function paperCard(p, redraw, openId) {
    p = stateP(p);
    const st = status(p.id),
      mine = (rows || []).filter(r => r.paper === p.id),
      ic = waits(p) ? ['–', 'grey'] : ICON[st === 'other' ? 'file' : st];
    const expert = A.helpLevel && A.helpLevel() === 'expert';
    const d = h(
      'details',
      { class: 'card gbox paper', id: 'paper-' + p.id, open: openId === p.id },
      h(
        'summary',
        null,
        h('span', { class: 'chip ' + ic[1] }, ic[0]),
        ' ',
        h('b', null, p.ic + ' ' + p.name),
        p.credit ? h('span', { class: 'chip grey' }, prepay() ? 'not needed while you prepay' : 'for credit') : null,
        waits(p) ? h('span', { class: 'chip grey' }, 'after you have a space') : null,
        mine.some(expired)
          ? h('span', { class: 'chip red' }, 'expired')
          : mine.some(soon)
            ? h('span', { class: 'chip amber' }, 'renew soon')
            : null,
      ),
    );
    const body = h('div', { class: 'grid' });
    body.append(
      h('p', { class: 'small' }, h('b', null, 'Why vendors ask: '), p.why),
      h('p', { class: 'small' }, h('b', null, 'Why it helps you: '), p.mine),
    );
    if (!expert || st === 'missing') body.append(h('p', { class: 'small' }, h('b', null, 'Where to get it: '), p.get));
    if (p.links || p.guide)
      body.append(
        h(
          'div',
          { class: 'row' },
          ...(p.links || []).map(([t, u]) => h('a', { class: 'small', href: u, target: '_blank', rel: 'noopener' }, t)),
          p.guide && A.guideLink ? A.guideLink(p.guide, 'Full how-to') : null,
        ),
      );
    if (p.biz)
      body.append(
        h(
          'p',
          { class: 'small' },
          '🏷️ The number itself goes in ',
          h('a', { href: '#/bizinfo' }, 'Business details'),
          ', so the browser helper can type it into forms.',
        ),
      );
    if (p.keep) body.append(h('p', { class: 'small msg' }, '🔒 ' + p.keep));
    const users = usedBy(p.id);
    if (users.length)
      body.append(
        h(
          'p',
          { class: 'small' },
          h('b', null, 'Asked for by: '),
          ...users.map((g, i) => [i ? ', ' : '', h('a', { href: '#/guide/' + g.id }, vendorOf(g))]).flat(),
        ),
      );
    // what's on file
    if (mine.length)
      body.append(
        h(
          'div',
          { class: 'list' },
          mine.map(r =>
            h(
              'div',
              { class: 'item' },
              h(
                'div',
                null,
                h(
                  'b',
                  null,
                  r.status === 'file'
                    ? '📎 ' + (r.file_name || 'File')
                    : r.status === 'paper'
                      ? '📁 Kept on paper in the store'
                      : '– Marked not needed',
                ),
                r.vendor ? ' · for ' + r.vendor : '',
                h(
                  'div',
                  { class: 'small muted' },
                  'Added ' +
                    String(r.added_at).slice(0, 10) +
                    (r.expires ? ' · runs out ' + r.expires + (expired(r) ? ' (expired)' : '') : '') +
                    (r.note ? ' · ' + r.note : ''),
                ),
              ),
              h(
                'div',
                { class: 'row' },
                r.status === 'file'
                  ? h('button', { type: 'button', class: 'btn quiet sm', onclick: () => open(r) }, 'Open')
                  : null,
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'btn quiet sm',
                    onclick: async () => {
                      if (await removeRow(r)) {
                        toast('Removed');
                        redraw(p.id);
                      }
                    },
                  },
                  r.status === 'file' ? 'Remove' : 'Undo',
                ),
              ),
            ),
          ),
        ),
      );
    // add
    const add = h('div', { class: 'grid' });
    const vendorIn =
      p.per === 'vendor'
        ? h('input', {
            type: 'text',
            list: 'paper-vendors',
            placeholder: 'Which vendor is it for? e.g. Faire',
            'aria-label': 'Vendor this certificate names',
            maxlength: '80',
          })
        : null;
    const expIn = p.expires ? h('input', { type: 'date', 'aria-label': 'Runs out on (optional)' }) : null;
    const extra = () => {
      const row = { paper: p.id };
      if (vendorIn) {
        const v = vendorIn.value.trim();
        if (!v) {
          toast('Type the vendor this certificate names.');
          vendorIn.focus();
          return null;
        }
        row.vendor = v;
      }
      if (expIn && expIn.value) row.expires = expIn.value;
      return row;
    };
    const save = async (file, statusVal) => {
      const row = extra();
      if (!row) return;
      if (file && file.size > MAX) return toast('That file is over 10 MB. Save a smaller PDF or photo.');
      row.status = statusVal || 'file';
      if (await addRow(row, file)) {
        toast(
          statusVal === 'skip'
            ? 'Marked not needed'
            : statusVal === 'paper'
              ? 'Noted: kept on paper'
              : 'Saved to your papers',
        );
        redraw(p.id);
      }
    };
    const fileIn = h('input', {
      type: 'file',
      accept: p.kind === 'photo' ? 'image/*' : 'application/pdf,image/*',
      class: 'hide',
      multiple: p.kind === 'photo',
    });
    fileIn.addEventListener('change', async () => {
      for (const f of fileIn.files) await save(f);
    });
    const camIn = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'hide' });
    camIn.addEventListener('change', () => camIn.files[0] && save(camIn.files[0]));
    if (vendorIn) add.append(h('label', { class: 'f' }, 'Vendor on this certificate', vendorIn));
    if (expIn)
      add.append(
        h(
          'label',
          { class: 'f' },
          'Runs out on (optional)',
          expIn,
          h('span', { class: 'small muted' }, 'The app reminds you before then.'),
        ),
      );
    if (p.kind === 'sign') add.append(signPad(f => save(f)));
    add.append(
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          { type: 'button', class: 'btn sm', onclick: () => fileIn.click() },
          p.kind === 'photo' ? 'Add photos' : p.kind === 'sign' ? 'Upload a photo of it' : 'Upload PDF or photo',
        ),
        h('button', { type: 'button', class: 'btn quiet sm', onclick: () => camIn.click() }, '📷 Take a picture'),
        h(
          'button',
          { type: 'button', class: 'btn quiet sm', onclick: () => save(null, 'paper') },
          'I keep it on paper',
        ),
        st !== 'skip'
          ? h('button', { type: 'button', class: 'btn quiet sm', onclick: () => save(null, 'skip') }, "Don't need it")
          : null,
      ),
      fileIn,
      camIn,
    );
    body.append(h('h3', null, mine.length ? (p.per ? 'Add another' : 'Replace or add') : 'Add it'), add);
    d.append(body);
    return d;
  }

  async function view(v) {
    const openId = A.param ? A.param() : '';
    v.append(
      head(
        'Settings · owner only',
        'Business papers',
        'Every paper vendor applications ask for, in one place: why they ask, where to get it, and the file ready to attach.',
      ),
    );
    if (!isOwner()) {
      v.append(A.needLevel('owner', 'Business papers'));
      return;
    }
    const body = h('div', { class: 'grid' }, h('p', { class: 'muted' }, 'Loading…'));
    v.append(body);
    await load(true);
    const redraw = id => {
      body.replaceChildren(...draw(id));
      const el = id && document.getElementById('paper-' + id);
      if (el) {
        el.open = true;
        el.scrollIntoView({ block: 'nearest' });
      }
    };
    const draw = id => {
      const out = [],
        r = A.papersReady(),
        expert = A.helpLevel && A.helpLevel() === 'expert';
      if (loadErr === 'offline')
        return [
          A.offCard({
            what: 'Your list of papers',
            by: 'this device has no copy of the list yet. The papers themselves are wherever you filed them, and your store name, address and phone are on Store facts.',
            hand: [['Store facts', '#/facts']],
          }),
        ];
      if (lookedAt && lookedAt.old) out.push(A.outbox.asOf(lookedAt));
      if (loadErr)
        out.push(
          h(
            'div',
            { class: 'card' },
            h(
              'p',
              null,
              "Business papers aren't set up in the database yet. Run supabase/papers.sql, then reload.",
              A.sqlLinks ? A.sqlLinks('papers.sql') : null,
            ),
            h('p', { class: 'small muted' }, loadErr),
          ),
        );
      out.push(
        h(
          'div',
          { class: 'card grid' },
          h(
            'div',
            { class: 'gprog' + (r.ready === r.total ? ' all' : '') },
            h(
              'div',
              { class: 'gprog-bar' },
              h('span', { style: 'width:' + (r.total ? Math.round((r.ready / r.total) * 100) : 0) + '%' }),
            ),
            h(
              'span',
              { class: 'small' },
              r.ready === r.total
                ? '🎉 Your papers are ready. Any vendor application is a few minutes now.'
                : r.ready + ' of ' + r.total + ' papers ready.',
            ),
          ),
          expert
            ? null
            : h(
                'p',
                { class: 'small' },
                "Vendors won't open an account until they can see you're a real, tax-registered store. These are the papers they use to check. Get each one once, add it here, and every application after that is just attaching files. Each vendor's how-to guide shows which of these it needs and ticks off what you have.",
              ),
          h(
            'label',
            { class: 'checkrow' },
            h('input', {
              type: 'checkbox',
              checked: prepay(),
              onchange: e => {
                S().papersPrepay = e.target.checked;
                A.save(true);
                redraw();
              },
            }),
            'I prepay vendors for now (skip credit-only papers)',
          ),
          h(
            'p',
            { class: 'small muted' },
            '🔒 Only the owner can see these files. Never add passwords, bank or card numbers, voided checks, Social Security numbers or photo IDs.',
          ),
        ),
      );
      P.groups.forEach(([gk, gt]) => {
        const list = P.papers.filter(p => p.group === gk && applies(p));
        if (!list.length) return;
        out.push(h('h2', null, gt), ...list.map(p => paperCard(p, redraw, id)));
      });
      out.push(
        h(
          'datalist',
          { id: 'paper-vendors' },
          [...new Set(known())].map(n => h('option', { value: n })),
        ),
      );
      return out;
    };
    redraw(openId);
  }
  A.papersView = view;

  A.register({
    id: 'bizinfo',
    name: 'Business details',
    what: "Your business details for vendor forms (EIN, seller's permit, SAN, address), filled into vendor sites by the browser helper only when you click.",
    tiers: ['owner'],
    views: {
      papers: { t: 'Business papers', ic: '🗂️', render: view, min: 'owner', area: 'settings', group: 'This store' },
    },
  });

  // A reminder on the owner's Today when a permit, lease or insurance certificate runs out within 45 days.
  if (A.ownerHooks)
    A.ownerHooks.push(v => {
      if (!isOwner()) return;
      load()
        .then(list => {
          const due = list.filter(r => r.status !== 'skip' && (soon(r) || expired(r)));
          if (!due.length) return;
          v.append(
            h(
              'a',
              {
                class: 'card',
                href: '#/papers/' + due[0].paper,
                style: 'display:block;text-decoration:none;color:inherit',
              },
              h(
                'b',
                null,
                '🗂️ ' +
                  due.map(r => (stateP(P.byId[r.paper]) || {}).short || r.paper).join(', ') +
                  (due.some(expired) ? ' ran out' : ' runs out soon'),
              ),
              h(
                'div',
                { class: 'small' },
                'Vendors stop accepting expired papers. Tap to see the date and how to renew.',
              ),
            ),
          );
        })
        .catch(() => {});
    });
})();
