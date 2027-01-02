// Keep in stock + the order log + the "already ordered" guard.
//   Keep in stock : how many of each series to keep on the shelf (vol 1, and every other volume), editable right on the
//                   screen, loaded from a spreadsheet (keep-in-stock.csv) or typed in. Reorder screens use it.
//   Order log     : every order you placed anywhere (Faire, PRH, Amazon, eBay, AbeBooks, by hand), built from the vendor
//                   emails "Are my orders all in?" keeps (read by themselves through Email watch). What is still coming,
//                   what came in but isn't in Shopify's counts yet, and Faire orders whose full list isn't known.
//   Guard         : every reorder suggestion takes off what is already ordered or in a box not counted into Shopify yet,
//                   and says so in big letters: "Already ordered 3 on Nov 4 (Faire ABCD123456), came in Nov 11, not in
//                   Shopify's count yet". A line that would go past the keep-in-stock number says that too.
// Over-ordering is easy when a box is on the way and not counted yet. So the guard runs on
// Restock what sold, Reorder suggestions and every Add to order, and can't be scrolled past.
(function () {
  'use strict';
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, isoDay, uid } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const can = () => (RANK[S().tier] || 0) >= 2;
  const site = () => S().site;
  const today = () => isoDay(new Date());
  const days = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
  function K() {
    const s = S();
    s.keep = s.keep || [];
    return s.keep;
  }
  const mine = () => K().filter(x => x.site === site());

  // ---------- words and matching ----------
  const norm = t =>
    String(t || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const STOP =
    /^(the|a|an|of|and|vol|volume|vols|hc|pb|tp|ln|light|novel|manga|edition|deluxe|omnibus|paperback|hardcover|trade|book|no)$/;
  const words = t =>
    norm(t)
      .split(' ')
      .filter(w => w && !STOP.test(w) && !/^\d+$/.test(w));
  const codeOf = c =>
    /^t:/.test(String(c || ''))
      ? String(c)
      : String(c || '')
          .replace(/^sku:/, '')
          .replace(/[\s-]/g, '');
  function volOf(t) {
    const s = String(t || '');
    const m =
      /\bvol(?:ume)?s?\.?\s*(\d{1,3})\b/i.exec(s) ||
      /\b(\d{1,3})\s*\(manga\)/i.exec(s) ||
      /(?:,|#|\bno\.?)\s*(\d{1,3})\b/i.exec(s) ||
      /\b(\d{1,3})\s*$/.exec(s.replace(/\(.*?\)\s*$/, '').trim());
    return m ? +m[1] : null;
  }
  // a series name matches a title when every word of the series is in the title, at the start if possible
  function seriesMatch(series, title) {
    const sw = words(series.replace(/\(.*?\)/g, '')),
      tw = ' ' + words(title).join(' ') + ' ';
    if (!sw.length) return 0;
    if (!sw.every(w => tw.includes(' ' + w + ' '))) return 0;
    return sw.length + (tw.trim().startsWith(sw.join(' ')) ? 5 : 0);
  }
  function targetFor(title) {
    let best = null,
      score = 0;
    mine().forEach(r => {
      const s = seriesMatch(r.series, title);
      if (s > score) {
        score = s;
        best = r;
      }
    });
    if (!best) return null;
    const v = volOf(title),
      keep = v === 1 || v === null || (v === 0 && best.zero) ? +best.v1 || 0 : +best.other || 0;
    return { row: best, vol: v, keep };
  }

  // ---------- what is already on order (from the vendor emails and orders typed in "Are my orders all in?") ----------
  // One entry per order line that isn't on the shelf in Shopify's count yet:
  //   waiting   : ordered, not shipped (or backordered)
  //   coming    : shipped, not delivered
  //   delivered : delivered, not checked in
  //   uncounted : checked in, not added to Shopify's counts yet (Faire's Shopify app adds its own, so not those)
  const PLACEHOLDER = /^Faire order [A-Z0-9]{10}$/;
  function openLines() {
    const X = window.SSAllIn;
    if (!X) return { lines: [], partial: [] };
    const r = X.check(),
      lines = [],
      partial = [],
      seen = new Set();
    const push = (g, l, state, extra) => {
      if (!l || PLACEHOLDER.test(l.t || '')) return;
      lines.push(
        Object.assign(
          {
            ven: g.ven,
            order: g.order || '',
            po: g.po || '',
            date: g.date || '',
            code: codeOf(l.code),
            t: l.t || l.code,
            qty: l.qty || 0,
            state,
          },
          extra || {},
        ),
      );
    };
    r.back.forEach(x => push(x.g, { code: x.code, t: x.t, qty: x.qty }, 'waiting'));
    const boxLines = x => ((x.sh.lines || []).length ? x.sh.lines : x.g.orders.flatMap(o => o.lines || []));
    r.ontheway.forEach(x => boxLines(x).forEach(l => push(x.g, l, 'coming', { eta: x.sh.eta || '' })));
    r.tocheck.forEach(x => boxLines(x).forEach(l => push(x.g, l, 'delivered', { on: x.delivered })));
    r.after.forEach(x => x.stock.forEach(l => push(x.g, l, 'uncounted', { on: x.delivered })));
    // a Faire order is followed as a whole, and its emails name only the first few products
    const groups = [...r.back.map(x => x.g), ...r.ontheway.map(x => x.g)];
    groups.forEach(g => {
      const k = g.ven + '|' + g.order;
      if (seen.has(k) || !/faire/i.test(g.ven)) return;
      seen.add(k);
      if (g.orders.some(o => o.full)) return;
      const n = g.orders.flatMap(o => o.lines || []).filter(l => !PLACEHOLDER.test(l.t || '')).length;
      partial.push({
        ven: g.ven,
        order: g.order,
        brand: (g.orders[0] || {}).ref || '',
        date: g.date,
        known: n,
        size: (g.orders.find(o => o.size) || {}).size || null,
      });
    });
    return { lines, partial };
  }
  const STATE = {
    waiting: 'not shipped yet',
    coming: 'on the way',
    delivered: 'delivered, not checked in',
    uncounted: "came in, not in Shopify's count yet",
  };
  function alreadyFor(item) {
    const code = codeOf(item.code),
      tw = words(item.title).slice(0, 5),
      vol = volOf(item.title);
    return openLines().lines.filter(l => {
      if (code && !/^t:/.test(code) && l.code === code) return true;
      if (tw.length < 2) return false;
      const lw = ' ' + words(l.t).join(' ') + ' ';
      return tw.every(w => lw.includes(' ' + w + ' ')) && volOf(l.t) === vol;
    });
  }
  // The guard for one suggested line. want: what the screen would order; shelf: Shopify's count; po: what the order
  // database already counts as on order (sent purchase orders), so a PO and its emails aren't taken off twice.
  function guard(item) {
    const already = alreadyFor(item),
      emailQty = already.reduce((a, l) => a + l.qty, 0),
      po = +item.po || 0;
    const onOrder = Math.max(emailQty, po),
      extra = Math.max(0, emailQty - po);
    const want = Math.max(0, +item.want || 0),
      suggest = Math.max(0, want - extra);
    const t = targetFor(item.title),
      shelf = +item.shelf || 0;
    const keep = t ? t.keep : null,
      over = keep != null ? Math.max(0, shelf + onOrder + suggest - keep) : 0;
    return { already, onOrder, suggest, keep, series: t && t.row.series, over, cut: want - suggest, shelfNow: shelf };
  }
  const ago = d => {
    if (!d) return '';
    const n = days(d, today());
    return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago';
  };
  const lineText = l =>
    'Already ordered ' +
    l.qty +
    ' on ' +
    A.fmtDate(l.date) +
    ' (' +
    l.ven +
    (l.order ? ' ' + l.order : l.po ? ' PO ' + l.po : '') +
    '), ' +
    ago(l.date) +
    ': ' +
    STATE[l.state] +
    '.';
  // the big box: not a footnote
  function guardBox(g, qtyInput) {
    const box = h('div', { class: 'guard', role: 'status' });
    const paint = () => {
      const want = qtyInput ? +qtyInput.value || 0 : g.suggest,
        over = g.keep != null ? Math.max(0, (g.shelfNow || 0) + g.onOrder + want - g.keep) : 0;
      box.replaceChildren(
        ...g.already.map(l => h('p', { class: 'guard-line' }, h('b', null, '⚠ '), lineText(l))),
        g.cut > 0 ? h('p', { class: 'small' }, 'So the suggestion went down by ' + g.cut + '.') : '',
        over > 0
          ? h(
              'p',
              { class: 'guard-line' },
              h('b', null, '⚠ '),
              'This would be ' + over + ' more than your keep-in-stock number (' + g.keep + ' for ' + g.series + ').',
            )
          : '',
      );
      box.hidden = !box.childNodes.length;
    };
    if (qtyInput) qtyInput.addEventListener('input', paint);
    paint();
    return box;
  }
  // top of every reorder screen: Faire orders whose full list isn't known yet
  function partialBanner(onLog) {
    const p = openLines().partial;
    if (!p.length) return null;
    return h(
      'div',
      { class: 'card guard' },
      h('h2', null, '⚠ Check these Faire orders before you order'),
      h(
        'p',
        null,
        'Faire\'s emails name only the first few products, so the app can\'t see everything in these yet. Open each one on Faire (Orders, then the order, then "View all products") before ordering from that brand, or paste its list in the Order log.',
      ),
      h(
        'ul',
        null,
        p.map(x =>
          h(
            'li',
            null,
            h('b', null, (x.brand || 'Faire') + ' · ' + x.order),
            ' placed ' +
              A.fmtDate(x.date) +
              (x.size ? ', ' + x.size + ' items' : '') +
              ', ' +
              x.known +
              ' named in the emails',
          ),
        ),
      ),
      onLog ? null : h('a', { href: '#/orderlog' }, 'Open the order log'),
    );
  }

  // ---------- Faire: paste an order's full list ----------
  // From the order page on Faire ("View all products") or a receipt: "<title> $15.00 Qty: 2", or "<title>  2" per line.
  function readFaireList(text) {
    const out = [],
      t = String(text || '');
    for (const m of t.matchAll(/([^\n$]{3,200}?)\s*\$\s?[\d,]+\.\d\d\s*(?:\/\s*\w+\s*)?Qty:?\s*(\d{1,4})/gi))
      out.push({
        t: m[1]
          .replace(/\s+/g, ' ')
          .replace(/^[\s·•|-]+/, '')
          .trim(),
        qty: +m[2],
      });
    if (!out.length)
      for (const m of t.matchAll(/([^\n|]{3,200}?)\s*\|\s*[^\n]*?\s(\d{1,4})\s+\$[\d.,]+\s+\$[\d.,]+/g))
        out.push({ t: m[1].trim(), qty: +m[2] }); // receipt rows
    if (!out.length)
      t.split(/\n/).forEach(line => {
        const m = /^\s*(.{3,200}?)\s*(?:\t|\s{2,}|\sx\s?|\s×\s?)(\d{1,4})\s*$/i.exec(line);
        if (m) out.push({ t: m[1].trim(), qty: +m[2] });
      });
    const merged = [];
    out.forEach(l => {
      const x = merged.find(y => norm(y.t) === norm(l.t));
      if (x) x.qty += l.qty;
      else if (l.t && l.qty > 0) merged.push(l);
    });
    return merged;
  }
  function fillFaireOrder(order, list) {
    const X = window.SSAllIn,
      here = (S().arrivals || []).filter(n => n.site === site() && /faire/i.test(n.ven) && n.order === order);
    const orders = here.filter(n => n.kind === 'order');
    if (!orders.length || !list.length) return 0;
    const brand = orders[0].ref || '',
      date = orders.map(o => o.date).sort()[0];
    orders.forEach(o => {
      o.lines = [];
      o.full = true;
    });
    X.addNotices(
      [
        {
          kind: 'order',
          ven: 'Faire',
          order,
          po: '',
          ref: brand,
          date,
          whole: true,
          autoCounted: true,
          full: true,
          how: 'full list pasted',
          lines: list.map(l => ({ code: 't:' + norm(l.t).slice(0, 80), t: l.t, qty: l.qty })),
        },
      ],
      'full list pasted',
    );
    A.save();
    return list.length;
  }

  // ---------- spreadsheet in and out ----------
  function parseCsv(text) {
    const rows = [];
    let row = [],
      cell = '',
      q = false;
    const s = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) {
        if (c === '"') {
          if (s[i + 1] === '"') {
            cell += '"';
            i++;
          } else q = false;
        } else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') {
        row.push(cell);
        cell = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && s[i + 1] === '\n') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else cell += c;
    }
    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter(r => r.some(x => String(x).trim()));
  }
  const COLS = {
    series: /^series|title/i,
    through: /order through|vendor|route/i,
    v1: /vol(ume)? ?1/i,
    other: /other/i,
    why: /why|reason/i,
    tier: /tier/i,
    reviewed: /review/i,
  };
  function importKeep(text) {
    const rows = parseCsv(text);
    if (rows.length < 2) return { added: 0, updated: 0 };
    const hd = rows[0],
      col = {};
    Object.entries(COLS).forEach(([k, re]) => {
      const i = hd.findIndex(x => re.test(String(x).trim()));
      if (i >= 0) col[k] = i;
    });
    if (col.series == null) return { added: 0, updated: 0, error: 'No "Series" column' };
    let added = 0,
      updated = 0;
    rows.slice(1).forEach(r => {
      const series = String(r[col.series] || '')
        .trim()
        .slice(0, 120);
      if (!series) return;
      const num = k => {
        const n = parseInt(r[col[k]], 10);
        return isFinite(n) && n >= 0 ? Math.min(n, 999) : null;
      };
      let x = mine().find(y => norm(y.series) === norm(series));
      if (!x) {
        x = { id: uid(), site: site(), series };
        K().push(x);
        added++;
      } else updated++;
      Object.assign(x, {
        through:
          col.through != null
            ? String(r[col.through] || '')
                .trim()
                .slice(0, 80)
            : x.through || '',
        v1: num('v1') ?? x.v1 ?? 1,
        other: num('other') ?? x.other ?? 1,
        why:
          col.why != null
            ? String(r[col.why] || '')
                .trim()
                .slice(0, 300)
            : x.why || '',
        tier: /core/i.test(r[col.tier] || '') ? 'Core' : col.tier != null ? 'Carry' : x.tier || 'Carry',
        reviewed: today(),
        by: A.me(),
      });
    });
    A.save();
    return { added, updated };
  }

  // ---------- screens ----------
  function keepView(v) {
    v.append(
      head(
        'Stock · ' + A.site().name,
        'Keep in stock',
        'How many of each series to keep on the shelf. Reorder suggestions use these numbers and warn you before you go past them.',
      ),
    );
    if (!can()) {
      v.append(h('div', { class: 'card' }, 'A shift lead, manager or owner sets the keep-in-stock numbers.'));
      return;
    }
    // p5 (p12): Series on the shelf sits far down the Stock tiles; one link from the screen that holds the series
    if (A.listed && A.listed('series'))
      v.append(
        h(
          'p',
          { class: 'small' },
          h('a', { href: '#/series' }, '📚 Series on the shelf: gaps and what to order, volume by volume ›'),
        ),
      );
    const list = mine()
      .slice()
      .sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'Core' ? -1 : 1) || a.series.localeCompare(b.series));
    const find = h('input', { type: 'search', placeholder: 'Find a series', 'aria-label': 'Find a series' });
    const tbody = h('tbody');
    const num = (x, k, label) => {
      const i = h('input', {
        type: 'number',
        min: '0',
        max: '999',
        value: String(x[k] ?? ''),
        style: 'width:4.5em',
        'aria-label': label + ' for ' + x.series,
      });
      i.addEventListener('change', () => {
        x[k] = Math.max(0, Math.min(999, parseInt(i.value, 10) || 0));
        x.reviewed = today();
        x.by = A.me();
        A.save();
        toast('Saved');
      });
      return i;
    };
    const paint = () => {
      const q = norm(find.value);
      tbody.replaceChildren(
        ...list
          .filter(x => !q || norm(x.series).includes(q))
          .map(x => {
            const tier = h(
              'select',
              { 'aria-label': 'Tier for ' + x.series, style: 'min-width:6.5em' },
              ['Core', 'Carry'].map(t => h('option', { value: t, selected: x.tier === t }, t)),
            );
            tier.addEventListener('change', () => {
              x.tier = tier.value;
              x.reviewed = today();
              A.save();
            });
            return h(
              'tr',
              null,
              h(
                'td',
                null,
                h('b', null, x.series),
                x.why ? h('div', { class: 'small muted' }, x.why) : null,
                x.through ? h('div', { class: 'small muted' }, 'Order through ' + x.through) : null,
                x.zero ? h('div', { class: 'small muted' }, 'Vol 0 keeps the vol 1 number too.') : null,
              ),
              h('td', null, num(x, 'v1', 'Vol 1 to keep')),
              h('td', null, num(x, 'other', 'Other volumes to keep')),
              h('td', null, tier),
              h(
                'td',
                null,
                h(
                  'button',
                  {
                    class: 'linkbtn small',
                    type: 'button',
                    onclick: () => {
                      // p12: a slip on Remove has a way back
                      const all = K(),
                        at = all.indexOf(x);
                      S().keep = all.filter(y => y !== x);
                      A.save();
                      A.route();
                      A.undoToast(
                        'Stopped keeping ' + x.series + ' in stock.',
                        () => {
                          const now = K();
                          if (now.some(y => y === x || (x.id && y.id === x.id))) return;
                          now.splice(Math.min(Math.max(at, 0), now.length), 0, x);
                          A.save();
                          A.route();
                        },
                        10000,
                        'Undo',
                        { strict: true },
                      );
                    },
                  },
                  'Remove',
                ),
              ),
            );
          }),
      );
    };
    find.addEventListener('input', paint);
    paint();
    const core = list.filter(x => x.tier === 'Core').length;
    v.append(
      h(
        'div',
        { class: 'card' },
        h(
          'p',
          null,
          list.length
            ? list.length + ' series, ' + core + ' of them Core (always on the shelf).'
            : 'No series yet. Load your keep-in-stock spreadsheet below, or add one.',
        ),
        list.length ? h('div', { class: 'row' }, find) : null,
        list.length
          ? h(
              'div',
              { class: 'tablewrap' },
              h(
                'table',
                { class: 'small' },
                h(
                  'thead',
                  null,
                  h(
                    'tr',
                    null,
                    h('th', null, 'Series'),
                    h('th', null, 'Vol 1'),
                    h('th', null, 'Other vols'),
                    h('th', null, 'Tier'),
                    h('th', null, ''),
                  ),
                ),
                tbody,
              ),
            )
          : null,
      ),
    );

    const name = h('input', { type: 'text', placeholder: 'Series name', 'aria-label': 'New series name' });
    v.append(
      h(
        'form',
        {
          class: 'card row',
          onsubmit: e => {
            e.preventDefault();
            const s = name.value.trim();
            if (!s) return;
            if (mine().some(x => norm(x.series) === norm(s))) return toast('Already on the list');
            K().push({
              id: uid(),
              site: site(),
              series: s.slice(0, 120),
              v1: 2,
              other: 1,
              tier: 'Carry',
              why: '',
              through: '',
              reviewed: today(),
              by: A.me(),
            });
            A.save();
            A.route();
          },
        },
        name,
        h('button', { class: 'btn', type: 'submit' }, 'Add a series'),
      ),
    );

    const file = h('input', { type: 'file', accept: '.csv,text/csv', 'aria-label': 'Keep-in-stock spreadsheet' });
    file.addEventListener('change', async () => {
      const f = file.files[0];
      if (!f) return;
      const r = importKeep(await f.text());
      toast(r.error ? r.error : r.added + ' added, ' + r.updated + ' updated');
      A.route();
    });
    v.append(
      h(
        'details',
        { class: 'card' },
        h('summary', null, h('b', null, 'Load or download the spreadsheet')),
        h(
          'p',
          { class: 'small' },
          'Columns: Series, Order through, Vol 1 keep, Other vols keep, Why, Tier (Core or Carry). Loading it again updates the numbers; nothing is removed.',
        ),
        h(
          'div',
          { class: 'row' },
          file,
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () =>
                A.download(
                  'keep-in-stock-' + today() + '.csv',
                  'text/csv',
                  A.toCsv([
                    ['Series', 'Order through', 'Vol 1 keep', 'Other vols keep', 'Why', 'Tier', 'Last reviewed'],
                    ...mine().map(x => [
                      x.series,
                      x.through || '',
                      x.v1,
                      x.other,
                      x.why || '',
                      x.tier || '',
                      x.reviewed || '',
                    ]),
                  ]),
                ),
            },
            'Download',
          ),
        ),
      ),
    );
  }

  const ST = {
    waiting: ['Not shipped yet', 'amber'],
    coming: ['On the way', ''],
    delivered: ['Delivered: check it in', 'amber'],
    uncounted: ['In: add to Shopify', 'amber'],
    done: ['All in', 'calm'],
    cancelled: ['Cancelled', 'grey'],
  };
  function logRows() {
    const X = window.SSAllIn;
    if (!X) return [];
    const r = X.check(),
      stat = {};
    const mark = (g, s) => {
      const k = g.ven + '|' + (g.po || g.order);
      const order = ['waiting', 'delivered', 'uncounted', 'coming', 'done', 'cancelled'];
      if (!stat[k] || order.indexOf(s) < order.indexOf(stat[k].s)) stat[k] = { g, s };
    };
    r.allin.forEach(g => mark(g, g.orders.length && g.cancels.length && !g.ships.length ? 'cancelled' : 'done'));
    r.ontheway.forEach(x => mark(x.g, 'coming'));
    r.after.forEach(x => mark(x.g, 'uncounted'));
    r.tocheck.forEach(x => mark(x.g, 'delivered'));
    r.back.forEach(x => mark(x.g, 'waiting'));
    r.cancelled.forEach(x => mark(x.g, x.g.ships.length ? 'done' : 'cancelled'));
    return Object.values(stat).sort((a, b) => String(b.g.date).localeCompare(String(a.g.date)));
  }
  // Round 3 (ozzie): comics come as issues, manga as volumes. Said on the series' own row (Series on the shelf).
  const unitOf = r => (r && r.unit === 'issue' ? 'issue' : 'vol');
  // The highest one already out, as far as the store knows: what is typed for the shelf, or the one before the next due.
  const topOf = r =>
    Math.max(0, ...Object.keys((r && r.shelf) || {}).map(Number), r && r.next && +r.next.vol > 0 ? +r.next.vol - 1 : 0);

  // ---------- start an order by hand ----------
  // Round 3 (priya 016, 018): a store with no books had no way to start a supplier order: Orders sent it to Title search.
  // Who from, what, how many, cost each. It lands in the order log (no prices there: everyone signed in reads that list)
  // and waits in Receiving, which keeps costs to managers and the owner (read_docs leaves them out for everyone else).
  let orderDraft = null; // what is typed so far: a redraw (a sync landing) keeps it
  const itemCode = it => it.isbn || it.barcode || it.sku || '';
  const stockNamed = t => {
    const k = norm(t),
      c = codeOf(t).toUpperCase();
    return (
      ((S().inv || {})[site()] || []).find(
        it => norm(it.t) === k || [it.isbn, it.barcode, it.sku].some(y => y && codeOf(y).toUpperCase() === c),
      ) || null
    );
  };
  function nextRef() {
    const n = (S().arrivals || [])
      .filter(x => x.site === site())
      .map(x => +(/^OUR-(\d+)$/.exec(x.po || '') || [])[1] || 0);
    return 'OUR-' + (Math.max(100, ...n) + 1);
  }
  // {ven, ref, eta, lines:[{t, qty, cost}]} -> the order's number, or '' when nothing was saved
  function placeOrder(o) {
    const X = window.SSAllIn;
    if (!X) return '';
    const lines = o.lines.map(l => {
      const it = stockNamed(l.t),
        bare = codeOf(l.t);
      return {
        code:
          (it && codeOf(itemCode(it))) ||
          (/^\d{9}[\dX]$|^\d{12,13}$/i.test(bare) ? bare : 't:' + norm(l.t).slice(0, 80)),
        t: it ? it.t : l.t,
        qty: l.qty,
        cost: l.cost == null ? null : l.cost,
      };
    });
    const id = uid(),
      po = o.ref || nextRef();
    const n = X.addNotices(
      [
        {
          id,
          kind: 'order',
          ven: o.ven,
          order: '',
          po,
          ref: '',
          date: today(),
          eta: o.eta || '',
          lines: lines.map(({ code, t, qty }) => ({ code, t, qty })),
        },
      ],
      'started here',
    );
    if (!n) return '';
    const note = (S().arrivals || []).find(x => x.id === id),
      shipId = X.startCheckIn(note, lines, true),
      ship = (S().receiving || []).find(x => x.id === shipId);
    if (ship) {
      ship.eta = o.eta || '';
      ship.lines.forEach((l, i) => (l.cost = lines[i].cost));
    }
    A.save();
    return { po, id: ship && ship.id };
  }
  function startCard() {
    if (!can() || !window.SSAllIn) return null;
    const mgr = RANK[S().tier] >= 3,
      blank = () => ({ t: '', qty: '', cost: '' }),
      d = (orderDraft =
        orderDraft && orderDraft.site === site()
          ? orderDraft
          : { site: site(), ven: '', ref: '', eta: '', lines: [blank()], open: false });
    const inv = (S().inv || {})[site()] || [],
      vens = [
        ...new Set(
          [
            ...((S().people && S().people.vendors && S().people.vendors[site()]) || []).map(x => x.name),
            ...inv.map(x => x.vendor),
            ...(S().arrivals || []).filter(x => x.site === site()).map(x => x.ven),
          ].filter(Boolean),
        ),
      ].sort();
    const put = (o, k, more) => Object.assign({ value: o[k], oninput: e => (o[k] = e.target.value) }, more);
    const rows = h('div', { class: 'grid' }),
      sum = h('p', { class: 'small muted', role: 'status' });
    const total = () => {
      const L = d.lines.filter(l => l.t.trim() && +l.qty > 0),
        no = L.filter(l => l.cost === '').length,
        t = L.reduce((a, l) => a + +l.qty * (+l.cost || 0), 0);
      sum.textContent =
        mgr && L.length
          ? 'Total ' +
            A.money(t) +
            (no ? ', without ' + no + (no === 1 ? ' line' : ' lines') + ' with no cost typed' : '') +
            '. Shipping is extra.'
          : '';
    };
    const draw = () => {
      rows.replaceChildren(
        ...d.lines.map((l, i) =>
          h(
            'div',
            { class: 'row', oninput: total },
            h(
              'label',
              { class: 'f' },
              'Item',
              h(
                'input',
                put(l, 't', {
                  type: 'text',
                  list: 'soItems',
                  maxlength: '120',
                  onchange: e => {
                    const it = stockNamed(e.target.value);
                    // only the cost box: drawing the row again took the cursor out of How many
                    const box = e.target.closest('.row').querySelector('[name=cost]');
                    if (box && it && it.cost != null && l.cost === '') {
                      l.cost = box.value = String(it.cost);
                      total();
                    }
                  },
                }),
              ),
            ),
            h(
              'label',
              { class: 'f' },
              'How many',
              h(
                'input',
                put(l, 'qty', {
                  type: 'number',
                  min: '1',
                  max: '9999',
                  step: '1',
                  inputmode: 'numeric',
                  style: 'width:5.5em',
                }),
              ),
            ),
            mgr
              ? h(
                  'label',
                  { class: 'f' },
                  'Cost each ($)',
                  h(
                    'input',
                    put(l, 'cost', {
                      name: 'cost',
                      type: 'number',
                      min: '0',
                      step: '0.01',
                      inputmode: 'decimal',
                      style: 'width:6.5em',
                    }),
                  ),
                )
              : null,
            d.lines.length > 1
              ? h(
                  'button',
                  {
                    class: 'btn quiet sm',
                    type: 'button',
                    'aria-label': 'Take out line ' + (i + 1),
                    onclick: () => (d.lines.splice(i, 1), draw()),
                  },
                  'Take out',
                )
              : null,
          ),
        ),
      );
      total();
    };
    draw();
    const f = h(
      'form',
      { class: 'grid' },
      h(
        'label',
        { class: 'f' },
        'Who are you buying from?',
        h('input', put(d, 'ven', { type: 'text', name: 'ven', list: 'soVens', maxlength: '80', required: true })),
      ),
      h(
        'datalist',
        { id: 'soVens' },
        vens.map(x => h('option', { value: x })),
      ),
      h(
        'datalist',
        { id: 'soItems' },
        inv.slice(0, 500).map(x => h('option', { value: x.t })),
      ),
      rows,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          { class: 'btn quiet sm', type: 'button', onclick: () => (d.lines.push(blank()), draw()) },
          '+ Another item',
        ),
      ),
      sum,
      h(
        'details',
        { class: 'small' },
        h('summary', null, 'Their order number, expected day (optional)'),
        h(
          'div',
          { class: 'row' },
          h(
            'label',
            { class: 'f' },
            'Their order number',
            h('input', put(d, 'ref', { type: 'text', maxlength: '40' })),
          ),
          h('label', { class: 'f' }, 'Expected by', h('input', put(d, 'eta', { type: 'date' }))),
        ),
      ),
      h('button', { class: 'btn', type: 'submit' }, 'Save the order'),
      h(
        'p',
        { class: 'small muted' },
        'This keeps track of it. It does not send anything: place the order with them on their site, by email or by phone.',
      ),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const lines = d.lines
        .map(l => ({
          t: l.t.trim(),
          qty: Math.round(+l.qty) || 0,
          cost: mgr && l.cost !== '' && +l.cost >= 0 ? +l.cost : null,
        }))
        .filter(l => l.t || l.qty);
      if (!d.ven.trim()) return toast('Type who you are buying from.');
      if (!lines.length || lines.some(l => !l.t)) return toast('Type what you are ordering.');
      if (lines.some(l => !(l.qty > 0))) return toast('Type how many of each.');
      const r = placeOrder({ ven: d.ven.trim(), ref: d.ref.trim(), eta: d.eta, lines });
      if (!r) return toast('That order is already saved.');
      orderDraft = null;
      toast('Order ' + r.po + ' saved. When the box comes, check it in on Receiving.');
      A.route();
    });
    const box = h(
      'details',
      { class: 'card startorder', open: d.open || null },
      h('summary', null, h('b', null, 'Start an order')),
      f,
    );
    box.addEventListener('toggle', () => (d.open = box.open));
    return box;
  }
  // The newest open orders, on Orders too (the order log has all of them).
  function openCard() {
    if (!can()) return null;
    const L = logRows().filter(
      x => x.g.orders.some(o => o.how === 'started here') && !['done', 'cancelled'].includes(x.s),
    );
    if (!L.length) return null;
    const ship = g =>
      (S().receiving || []).find(x => x.site === site() && x.fromArrival === g.orders[0].id && x.status !== 'done');
    return h(
      'div',
      { class: 'card openorders' },
      h('h2', null, 'Ordered, not in yet'),
      h(
        'div',
        { class: 'list' },
        L.slice(0, 6).map(x => {
          const s = ship(x.g),
            ls = x.g.orders.flatMap(o => o.lines || []);
          return h(
            'div',
            { class: 'item' },
            h('b', null, x.g.ven + (x.g.po || x.g.order ? ' · ' + (x.g.po || x.g.order) : '')),
            h(
              'span',
              { class: 'small muted' },
              A.fmtDate(x.g.date) +
                ' · ' +
                ls
                  .slice(0, 4)
                  .map(l => (l.t || l.code) + ' ×' + l.qty)
                  .join(' · ') +
                (ls.length > 4 ? '…' : ''),
            ),
            s ? h('a', { class: 'btn ghost sm', href: '#/shipment/' + s.id }, 'The box is here: check it in') : null,
          );
        }),
      ),
      A.viewOn('orderlog')
        ? h('p', { class: 'small' }, h('a', { href: '#/orderlog' }, 'All orders: Order log ›'))
        : null,
    );
  }

  function logView(v) {
    v.append(
      head(
        'Stock · ' + A.site().name,
        'Order log',
        'Everything you ordered, from every vendor, and where it is. Built from the vendor emails, which Email watch reads by itself.',
      ),
    );
    if (!can()) {
      v.append(h('div', { class: 'card' }, 'A shift lead, manager or owner sees the order log.'));
      return;
    }
    const b = partialBanner(true),
      so = startCard();
    if (b) v.append(b);
    if (so) v.append(so);
    const rows = logRows(),
      find = h('input', {
        type: 'search',
        placeholder: 'Find a title, vendor or order number',
        'aria-label': 'Find in the order log',
      });
    const out = h('div', { class: 'list' });
    const paint = () => {
      const q = norm(find.value);
      out.replaceChildren(
        ...rows
          .filter(
            x =>
              !q ||
              norm(
                [
                  x.g.ven,
                  x.g.order,
                  x.g.po,
                  (x.g.orders[0] || {}).ref,
                  ...x.g.orders.flatMap(o => (o.lines || []).map(l => l.t)),
                ].join(' '),
              ).includes(q),
          )
          .slice(0, 200)
          .map(x => {
            const g = x.g,
              lines = g.orders.flatMap(o => o.lines || []).filter(l => !PLACEHOLDER.test(l.t || '')),
              st = ST[x.s];
            const isFaire = /faire/i.test(g.ven),
              open = !['done', 'cancelled'].includes(x.s);
            const paste =
              isFaire && open && !g.orders.some(o => o.full)
                ? (() => {
                    const ta = h('textarea', {
                      rows: '4',
                      'aria-label': 'Paste the full list of Faire order ' + g.order,
                      placeholder:
                        'On Faire: Orders, this order, "View all products". Select the list, copy, paste here.',
                    });
                    return h(
                      'details',
                      null,
                      h('summary', { class: 'small' }, "Paste this order's full list from Faire"),
                      ta,
                      h(
                        'button',
                        {
                          class: 'btn sm',
                          type: 'button',
                          onclick: () => {
                            const l = readFaireList(ta.value);
                            if (!l.length) return toast('No titles with quantities found in that');
                            fillFaireOrder(g.order, l);
                            toast(l.length + ' titles saved to ' + g.order);
                            A.route();
                          },
                        },
                        'Save the list',
                      ),
                    );
                  })()
                : null;
            return h(
              'div',
              { class: 'item' },
              h(
                'b',
                null,
                A.fmtDate(g.date) +
                  ' · ' +
                  g.ven +
                  ((g.orders[0] || {}).ref && isFaire ? ' (' + g.orders[0].ref + ')' : '') +
                  (g.order ? ' · ' + g.order : '') +
                  (g.po ? ' · PO ' + g.po : ''),
              ),
              h('span', null, h('span', { class: 'chip ' + st[1] }, st[0])),
              h(
                'span',
                { class: 'small' },
                lines.length
                  ? lines.map(l => (l.t || l.code) + ' ×' + l.qty).join(' · ')
                  : "The emails didn't list the products.",
              ),
              isFaire && !g.orders.some(o => o.full)
                ? h(
                    'span',
                    { class: 'small muted' },
                    "Faire's emails name only the first few products. Paste the full list so nothing in it gets ordered twice.",
                  )
                : null,
              paste,
            );
          }),
      );
    };
    find.addEventListener('input', paint);
    paint();
    v.append(
      h(
        'div',
        { class: 'card' },
        h(
          'p',
          null,
          rows.length +
            (rows.length === 1 ? ' order. ' : ' orders. ') +
            rows.filter(x => !['done', 'cancelled'].includes(x.s)).length +
            ' still open.',
        ),
        h(
          'div',
          { class: 'row' },
          find,
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () =>
                A.download(
                  'order-log-' + today() + '.csv',
                  'text/csv',
                  A.toCsv([
                    ['Date', 'Vendor', 'Brand', 'Order', 'PO', 'Status', 'Title', 'Qty'],
                    ...rows.flatMap(x => {
                      const ls = x.g.orders.flatMap(o => o.lines || []);
                      return (ls.length ? ls : [{ t: '', qty: '' }]).map(l => [
                        x.g.date,
                        x.g.ven,
                        (x.g.orders[0] || {}).ref || '',
                        x.g.order || '',
                        x.g.po || '',
                        ST[x.s][0],
                        l.t || l.code || '',
                        l.qty,
                      ]);
                    }),
                  ]),
                ),
            },
            'Download (.csv)',
          ),
        ),
        h(
          'p',
          { class: 'small muted' },
          'Add an order by hand, or paste an email, on ',
          h('a', { href: '#/allin' }, 'Are my orders all in?'),
          A.VIEWS && A.VIEWS.mailwatch ? [' or ', h('a', { href: '#/mailwatch' }, 'Email watch')] : null,
          '.',
        ),
      ),
      out,
    );
  }

  A.register({
    id: 'keepstock',
    name: 'Keep in stock',
    what: 'How many of each series to keep on the shelf, the log of every order you placed, and the "already ordered" warning on every reorder.',
    tiers: ['lead', 'manager', 'owner'],
    views: {
      keepstock: { t: 'Keep in stock', ic: '📚', render: keepView },
      orderlog: { t: 'Order log', ic: '📒', render: logView },
    },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      keepstock: 'Set how many of each series to keep. Reorders use these numbers.',
      orderlog: "Every order from every vendor. Open Faire orders whose full list isn't known are at the top.",
    });
  window.SSKeep = {
    unitOf,
    topOf,
    startCard,
    openCard,
    placeOrder,
    guard,
    guardBox,
    partialBanner,
    openLines,
    alreadyFor,
    targetFor,
    volOf,
    seriesMatch,
    importKeep,
    parseCsv,
    readFaireList,
    fillFaireOrder,
    logRows,
    lineText,
  };
})();
