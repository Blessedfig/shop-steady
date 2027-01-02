// Series on the shelf (#/series), feature 4 (the owner OK'd the list Dec 31): manga, comics and graphic novels come in
// numbered volumes, and a missing or sold-out volume stops a reader cold. One row per series:
//   1. the volumes the store carries, with on-hand and sold in the last 30/90 days, and the GAPS (a volume number missing
//      between owned ones, a sold-out volume that was selling). Series that need you come first.
//   2. a run health line (rough guide, labelled): are readers moving past vol 1, or stuck there?
//   3. what to order to meet the Keep in stock numbers, minus what is already ordered or on the running order list
//      (the keepstock.js guard), with "Add to order" onto the running order list (#/tobuy).
//   4. who asked: customer wants and special orders that name the series (names for managers and the owner only).
//   5. next volume: a manager types "12, out Mar 3"; Today shows it in the 7 days before.
//   6. no Shopify: an honest empty state, and "Type what's on the shelf" for one series at a time.
// Reuses What will sell (SSTrends.matches/seriesOf) and Keep in stock (SSKeep.volOf/seriesMatch/alreadyFor/targetFor).
// Data: only the 'keep' area (shared; keep rows get .shelf {vol: count} typed by hand and .next {vol, on}). Nothing
// personal is stored here. Names come from 'wants' and 'listorders', already kept by the app, and are shown to manager
// and owner logins only. Sales come from Shopify (buying_sold, managers and the owner), listings from shopify_variants.
(function () {
  'use strict';
  const A = window.SSApp;
  if (!A) return;
  const W = window;
  const { h, head, toast, uid } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const lvl = () => RANK[S().tier] || 0;
  const can = () => lvl() >= 2;
  const isMgr = () => lvl() >= 3;
  const site = () => S().site;
  const today = () => A.isoDay(new Date());
  const TR = () => W.SSTrends;
  const K = () => W.SSKeep;
  const svc = () => !!(A.words && A.words().kind === 'services');
  const noShop = () => !!(A.usesShopify && !A.usesShopify());
  const norm = t =>
    String(t || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const keepRows = () => (S().keep || []).filter(x => x.site === site());
  const volMarked = t => /\bvol(ume)?s?\.?\s*\d|#\s*\d|\(manga\)/i.test(String(t || ''));
  const phone = x =>
    String(x || '')
      .replace(/\D/g, '')
      .slice(-10);
  const range = ns => {
    const out = [];
    ns.forEach(n => {
      const l = out[out.length - 1];
      if (l && l[1] === n - 1) l[1] = n;
      else out.push([n, n]);
    });
    return out.map(([a, b]) => (a === b ? String(a) : a + '-' + b));
  };
  const volsSay = ns =>
    (ns.length === 1 && range(ns).length === 1 && !/-/.test(range(ns)[0]) ? 'vol ' : 'vols ') + range(ns).join(', ');
  // an ask on Customer wants that is still open (not turned down, cancelled, here or picked up)
  const wantGone = w =>
    /^(declined|skip)$/.test(w.status || '') || !!(w.cancelledAt || w.arrivedAt || w.pickedAt || w.doneAt);
  // vol 0 (a prequel like "Jujutsu Kaisen 0") keeps the vol 1 number when the keep row says it starts there (k.zero)
  const startVol = (k, v) => v === 1 || (v === 0 && !!(k && k.zero));
  const keepOf = (k, v) => (startVol(k, v) ? +k.v1 || 0 : +k.other || 0);
  const keepSay = k =>
    'keep ' +
    (+k.v1 || 0) +
    ' of ' +
    (k.zero ? 'vol 0 and vol 1' : 'vol 1') +
    ', ' +
    (+k.other || 0) +
    ' of the others';
  const dayName = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' });

  // ---------- the rows: pure apart from the helpers above, so the test can run it on made-up data ----------
  // inp: {keep:[rows], shelf:[{title, isbn, available}], sold30/sold90:[{title, isbn, qty}], live, sales (bool),
  //       wants:[{id, text, title, name, contact, at}], lists:[{id, cust, contact, at, lines:[{title}]}],
  //       onOrder(line) -> [order lines], queued(line) -> qty, now}
  function build(inp) {
    const T = TR(),
      KS = K();
    if (!T || !KS) return [];
    const groups = [];
    const add = (name, keep) => {
      const g = { series: name, keep: keep || null, vols: {}, fans: [] };
      groups.push(g);
      return g;
    };
    (inp.keep || []).forEach(k => add(k.series, k));
    const find = t => {
      let best = null,
        sc = 0;
      groups.forEach(g => {
        const s = KS.seriesMatch(g.series, t);
        if (s > sc) {
          sc = s;
          best = g;
        }
      });
      return best;
    };
    const place = (t, make) => {
      const v = KS.volOf(t);
      if (v == null || v < 0 || v > 300) return null; // vol 0 is a real volume (p12)
      let g = find(t);
      if (!g && make && volMarked(t)) {
        const name = T.seriesOf(t).replace(/[\s,:;-]+$/, '');
        if (name && norm(name) !== norm(t)) g = add(name, null);
      }
      if (!g) return null;
      const x = (g.vols[v] = g.vols[v] || { v, have: 0, listed: false, s30: 0, s90: 0, title: '', isbn: '' });
      if (!x.title) x.title = t;
      return x;
    };
    if (inp.live)
      (inp.shelf || []).forEach(s => {
        const x = place(s.title, true);
        if (!x) return;
        x.listed = true;
        x.have += Math.max(0, +s.available || 0);
        if (!x.isbn && s.isbn) x.isbn = s.isbn;
      });
    (inp.sold90 || []).forEach(s => {
      const x = place(s.title, true);
      if (!x) return;
      x.s90 += +s.qty || 0;
      if (!x.isbn && s.isbn) x.isbn = s.isbn;
    });
    (inp.sold30 || []).forEach(s => {
      const x = place(s.title, false);
      if (x) x.s30 += +s.qty || 0;
    });
    // no Shopify (or Shopify lists none of this series): what a manager typed stands in for the listings
    groups.forEach(g => {
      const sh = g.keep && g.keep.shelf;
      if (!sh || (inp.live && Object.values(g.vols).some(x => x.listed))) return;
      Object.keys(sh).forEach(k => {
        const v = +k;
        if (!(v >= 0) || k === '') return;
        const x = (g.vols[v] = g.vols[v] || { v, have: 0, listed: false, s30: 0, s90: 0, title: '', isbn: '' });
        x.listed = true;
        x.typed = true;
        x.have = Math.max(0, +sh[k] || 0);
        if (!x.title) x.title = g.series + ', Vol. ' + v;
        // p5: no sales source here: the rough sold counts typed with the shelf stand in
        const sold = g.keep.sold90 && g.keep.sold90[k];
        if (!inp.sales && sold != null) {
          x.s90 = Math.max(0, +sold || 0);
          x.soldTyped = true;
        }
      });
    });
    // who asked: customer wants and special orders that name the series
    const since = A.addDays(inp.now, -365);
    // p12: "Chainsaw Man Vol. 2" names the series AND the volume; an open ask nobody ordered yet counts toward the order
    // free text too: "saw hound 2 for my kid" is vol 2 (the number right after the series name)
    const volIn = (t, g) => {
      let v = KS.volOf(t);
      if (v == null && g) {
        const m = new RegExp('\\b' + norm(g.series) + ' (?:vol(?:ume)? )?(\\d{1,3})\\b').exec(norm(t));
        v = m ? +m[1] : null;
      }
      return v != null && v >= 0 && v <= 300 ? v : null;
    };
    (inp.wants || []).forEach(w => {
      if (String(w.at || '').slice(0, 10) < since || wantGone(w)) return;
      const t = find(w.title || '') ? w.title : w.text || '';
      const g = find(t);
      if (!g) return;
      const ord = w.status === 'special' || !!w.orderedAt;
      g.fans.push({
        n: w.name || '',
        c: w.contact || '',
        href: '#/wants',
        k: ord ? 'ordered' : 'asked',
        id: w.id,
        v: volIn(t, g),
      });
    });
    // special orders taken on "Take a customer order" (one record per book); they are ordered on their own
    (inp.cust || []).forEach(c =>
      (c.orders || []).forEach(o => {
        if (String(o.at || '').slice(0, 10) < since || /^(Picked up|Back to stock|Not coming)$/.test(o.status || ''))
          return;
        const g = find(o.item || '');
        if (g)
          g.fans.push({ n: c.n || '', c: c.c || '', href: '#/trace', k: 'ordered', id: o.id, v: volIn(o.item, g) });
      }),
    );
    (inp.lists || []).forEach(l => {
      if (String(l.at || '').slice(0, 10) < since) return;
      const g = [...new Set((l.lines || []).map(x => find(x.title || x.t || '')).filter(Boolean))];
      g.forEach(x =>
        x.fans.push({
          n: l.cust || '',
          c: l.contact || '',
          href: '#/listorder/' + l.id,
          k: 'ordered',
          id: l.id,
          v: volIn(((l.lines || []).find(y => find(y.title || '') === x) || {}).title || '', x),
        }),
      );
    });
    return groups.map(g => finish(g, inp)).filter(Boolean);
  }
  function finish(g, inp) {
    const vs = Object.values(g.vols)
      .filter(x => x.listed || x.s90 > 0)
      .sort((a, b) => a.v - b.v);
    if (!vs.length && !g.keep) return null;
    const nums = vs.map(x => x.v),
      missing = [];
    if (nums.length > 1 && nums[nums.length - 1] - nums[0] <= 120)
      for (let v = nums[0] + 1; v < nums[nums.length - 1]; v++) if (!nums.includes(v)) missing.push(v);
    // the people who asked, each once (same full name and phone = one person; never first names alone)
    const who = f => (f.n ? norm(f.n) + '|' + phone(f.c) : 'x|' + f.id),
      by = new Map(),
      askV = {};
    g.fans.forEach(f => {
      const k = who(f),
        had = by.get(k);
      if (!had || (f.k === 'ordered' && had.k !== 'ordered'))
        by.set(k, Object.assign({}, f, { vs: (had && had.vs) || [] }));
      if (f.v != null && !by.get(k).vs.includes(f.v)) by.get(k).vs.push(f.v);
    });
    // open asks per volume, each person once; a person whose book is already on a special order doesn't count twice
    g.fans.forEach(f => {
      const k = who(f);
      if (f.k !== 'asked' || f.v == null) return;
      if (g.fans.some(y => y.k === 'ordered' && who(y) === k && (y.v === f.v || y.v == null))) return;
      (askV[f.v] = askV[f.v] || new Set()).add(k);
    });
    const fans = [...by.values()];
    const asks = v => (askV[v] ? askV[v].size : 0);
    // p12: "Nothing to order" only with real counts (Shopify listings or a typed shelf), never from no data
    const counted = vs.some(x => x.listed);
    // reorder: the Keep in stock numbers plus open asks, minus the shelf, what is already ordered, and the order list
    // p5: cover[v] = copies already on order or on the list for a volume that needs nothing more
    let order = null;
    const cover = {};
    // fixp11 (p26): a row made only for a customer's series hold (keep 0 and 0) has no keep numbers to order to
    const holdOnly = g.keep && g.keep.holdOnly && !(+g.keep.v1 || 0) && !(+g.keep.other || 0);
    if (holdOnly) order = null;
    else if (g.keep && !counted) order = { unknown: true, lines: [], already: [], qty: 0 };
    else if (g.keep) {
      const lines = [],
        already = [],
        rows = vs.concat(missing.map(v => ({ v, have: 0, title: g.series + ', Vol. ' + v, isbn: '', s90: 0 })));
      Object.keys(askV)
        .map(Number)
        .filter(v => !rows.some(x => x.v === v))
        .forEach(v => rows.push({ v, have: 0, title: g.series + ', Vol. ' + v, isbn: '', s90: 0 }));
      rows
        .sort((a, b) => a.v - b.v)
        .forEach(x => {
          const keep = keepOf(g.keep, x.v);
          const l = { isbn: x.isbn || '', title: x.title || g.series + ', Vol. ' + x.v };
          const on = inp.onOrder ? inp.onOrder(l) : [];
          const onQty = on.reduce((a, y) => a + (+y.qty || 0), 0),
            q = inp.queued ? inp.queued(l) : 0;
          on.forEach(y => already.push(y));
          const want = Math.max(0, keep + asks(x.v) - Math.max(0, x.have) - onQty - q);
          if (want > 0) lines.push(Object.assign(l, { v: x.v, qty: want, keep, asks: asks(x.v) }));
          else if (onQty + q > 0) cover[x.v] = onQty + q;
        });
      order = { lines, already, qty: lines.reduce((a, l) => a + l.qty, 0) };
    }
    const covered = v => cover[v] > 0;
    // sold out: listed with none on the shelf (Shopify), or typed as 0; a volume already on order is not a gap (p5)
    const out = vs.filter(x => (x.listed || inp.live) && x.have <= 0);
    const outSold = out.filter(x => x.s90 > 0 && !covered(x.v));
    const gaps = [];
    outSold.forEach(x =>
      gaps.push({ k: 'sold', v: x.v, t: 'Vol ' + x.v + ' sold out, sold ' + x.s90 + ' in 90 days' }),
    );
    const gone = missing.filter(v => !covered(v));
    if (gone.length) {
      const has = nums.filter(n => n < gone[0]).pop();
      const next = nums.find(n => n > gone[gone.length - 1]);
      gaps.push({ k: 'missing', t: 'No ' + volsSay(gone) + ' (you carry ' + has + ' and ' + next + ')' });
    }
    const outQuiet = out.filter(x => !x.s90 && !covered(x.v)).map(x => x.v);
    if (outQuiet.length) gaps.push({ k: 'out', t: 'None on the shelf: ' + volsSay(outQuiet) });
    // "vols 2, 5: 3 on order": empty or missing volumes that are already coming
    const coming = out
      .map(x => x.v)
      .concat(missing)
      .filter(covered)
      .sort((a, b) => a - b);
    const onWay = coming.length ? volsSay(coming) + ': ' + coming.reduce((a, v) => a + cover[v], 0) + ' on order' : '';
    const asked = Object.keys(askV)
      .map(Number)
      .sort((a, b) => a - b)
      .map(v => ({ v, n: asks(v) }));
    const s90 = vs.reduce((a, x) => a + x.s90, 0);
    const score =
      outSold.length * 100 +
      (gone.length ? 30 : 0) +
      (order && order.qty ? 10 : 0) +
      (order && order.unknown ? 5 : 0) +
      outQuiet.length * 2;
    return {
      series: g.series,
      keep: g.keep,
      vols: vs,
      missing,
      gaps,
      onWay,
      health: health(g.vols, inp),
      order,
      fans,
      asked,
      s90,
      score,
    };
  }
  // Rough guide (our rule of thumb, not research): vol 2 selling at least half of what vol 1 sells means readers go on.
  // p5: no sales source, but a manager typed rough 90-day sold counts: the same line, marked as typed
  function health(vols, inp) {
    const typed = !inp.sales && Object.values(vols).some(x => x.soldTyped);
    if (!inp.sales && !typed) return null;
    const r = rawHealth(vols);
    if (r && typed) r.t += ' (from the sold counts you typed)';
    return r;
  }
  function rawHealth(vols) {
    const s = n => (vols[n] ? vols[n].s90 : 0);
    const v1 = s(1);
    if (v1 < 3) return null;
    const line = [1, 2, 3]
      .filter(n => vols[n] && (vols[n].listed || vols[n].s90))
      .map(n => 'vol ' + n + ' sold ' + s(n))
      .join(', ');
    const v2 = vols[2];
    if (!v2 || !(v2.listed || v2.s90))
      return { k: 'blocked', t: "No vol 2 on the shelf, so readers can't go on: vol 1 sold " + v1 + '.' };
    if (v2.have <= 0 && s(2) < v1 / 2)
      return { k: 'blocked', t: "Vol 2 is sold out, so readers can't go on yet: " + line + '.' };
    const r = s(2) / v1;
    if (r >= 0.5) return { k: 'moving', t: 'Readers are moving: ' + line + '.' };
    if (r < 0.25)
      return {
        k: 'stuck',
        t: 'Stuck at vol 1: ' + v1 + ' sold, later vols barely move. Keep vol 1 up, fewer later vols.',
      };
    return { k: 'some', t: 'Some readers go on: ' + line + '.' };
  }
  const sortRows = rows =>
    rows.sort(
      (a, b) => b.score - a.score || b.fans.length - a.fans.length || b.s90 - a.s90 || a.series.localeCompare(b.series),
    );

  // ---------- this store's data ----------
  const localShelf = () =>
    ((S().inv || {})[site()] || [])
      .filter(x => x && x.t && x.src !== 'supply')
      .map(x => ({ isbn: x.isbn || '', title: x.t, available: +x.have || 0 }));
  async function liveShelf(names) {
    const seen = new Map(),
      pats = [...new Set(names.map(s => norm(s).split(' ').join('%')).filter(Boolean))].slice(0, 90);
    for (let i = 0; i < pats.length; i += 15) {
      const or = pats
        .slice(i, i + 15)
        .map(s => 'product_title.ilike.%' + s + '%')
        .join(',');
      for (let from = 0; from < 5000; from += 1000) {
        const r = await A.sb
          .from('shopify_variants')
          .select('variant_id,product_title,variant_title,barcode,sku,available')
          .neq('status', 'ARCHIVED')
          .or(or)
          .order('variant_id')
          .range(from, from + 999);
        if (r.error) throw r.error;
        (r.data || []).forEach(x => seen.set(x.variant_id, x));
        if ((r.data || []).length < 1000) break;
      }
    }
    return [...seen.values()].map(x => ({
      isbn:
        [x.barcode, x.sku].map(c => String(c || '').replace(/[\s-]/g, '')).find(c => /^97[89]\d{10}$/.test(c)) || '',
      title:
        x.product_title + (x.variant_title && !/default/i.test(x.variant_title) ? ' (' + x.variant_title + ')' : ''),
      available: +x.available || 0,
    }));
  }
  // -> {live, sales, why} plus the lists. live: listings are real (Shopify, or the sample store); sales: sales are real.
  async function load() {
    const B = W.SSBuyBudget;
    const base = {
      now: today(),
      keep: keepRows(),
      wants: wantsHere(),
      lists: listsHere(),
      cust: custHere(),
      onOrder,
      queued,
    };
    if (A.demo) {
      const [a, b] = B
        ? await (async () => {
            const n = await B.soldRows(90);
            return [await B.soldRows(30), n];
          })()
        : [{ rows: [] }, { rows: [] }];
      return Object.assign(base, {
        live: true,
        sales: true,
        sample: true,
        shelf: localShelf(),
        sold30: a.rows,
        sold90: b.rows,
      });
    }
    if (!A.sb) return Object.assign(base, { live: false, why: 'none' });
    let sold30 = [],
      sold90 = [],
      sales = false;
    if (isMgr() && B) {
      const b = await B.soldRows(90);
      // p5: Shopify with no sales at all in 90 days is no sales source (its zeros read as "nobody buys this")
      if (b.src === 'shopify' && b.rows.length) {
        sold90 = b.rows;
        sold30 = (await B.soldRows(30)).rows;
        sales = true;
      }
    }
    const names = keepRows()
      .map(x => x.series)
      .concat(sold90.filter(x => volMarked(x.title)).map(x => TR().seriesOf(x.title)));
    let shelf = [];
    try {
      shelf = names.length ? await liveShelf(names) : [];
    } catch (e) {
      return Object.assign(base, { live: false, why: 'read' });
    }
    if (!sales && !shelf.length) return Object.assign(base, { live: false, why: isMgr() ? 'none' : 'lead' });
    return Object.assign(base, { live: true, sales, shelf, sold30, sold90 });
  }
  function wantsHere() {
    return ((S().wants || {}).list || [] || [])
      .filter(w => w && w.site === site())
      .map(w => ({
        id: w.id,
        text: w.text || '',
        title: w.title || '',
        name: w.name || '',
        contact: w.contact || '',
        at: w.at || '',
        status: w.status || '',
        orderedAt: w.orderedAt || '',
        cancelledAt: w.cancelledAt || '',
        arrivedAt: w.arrivedAt || '',
        pickedAt: w.pickedAt || '',
      }));
  }
  // special orders from "Take a customer order" (people.js customers[site][].orders, one record per book)
  function custHere() {
    const P = A.peopleData && A.peopleData();
    return (((P && P.customers) || {})[site()] || []).filter(Boolean).map(c => ({
      n: c.n || '',
      c: c.phone || c.email || '',
      orders: (c.orders || []).map(o => ({ id: o.id, item: o.item || '', status: o.status || '', at: o.at || '' })),
    }));
  }
  function listsHere() {
    const m = (S().listorders || {})[site()];
    return ((m && m.lists) || []).filter(Boolean).map(l => ({
      id: l.id,
      cust: l.cust || '',
      contact: l.contact || '',
      at: l.at || '',
      lines: (l.lines || []).map(x => ({ title: x.title || x.t || '' })),
    }));
  }
  const onOrder = l => (K() && K().alreadyFor ? K().alreadyFor({ code: l.isbn, title: l.title }) : []);
  // fixp11: copies on the list for a customer's series hold are spoken for: they don't fill the shelf's keep numbers
  const holdQ = l =>
    ((W.SSListOrder && W.SSListOrder.ui && W.SSListOrder.ui.Q()) || [])
      .filter(x => x.hold && !x.placed && !x.gone && ((l.isbn && x.isbn === l.isbn) || norm(x.title) === norm(l.title)))
      .reduce((a, x) => a + (+x.qty || 0), 0);
  const queued = l =>
    W.SSBuyBudget && W.SSBuyBudget.queuedFor ? Math.max(0, W.SSBuyBudget.queuedFor(l) - holdQ(l)) : 0;

  // ---------- the screen ----------
  // p5: the message names the vendor, and says so when that vendor's account isn't open (the books wait there)
  function addToOrder(r, btn) {
    const LO = W.SSListOrder;
    if (!LO || !LO.ui) return toast("The order list isn't ready yet. Try again in a moment.");
    const st = LO.ui.set(),
      ids = [],
      to = {};
    r.order.lines.forEach(l => {
      const id = uid(),
        ch = LO.preferred(l.isbn, '', st);
      ids.push(id);
      to[ch] = (to[ch] || 0) + l.qty;
      LO.ui.Q().push({
        id,
        at: today(),
        isbn: l.isbn,
        title: l.title,
        qty: l.qty,
        ch,
        src: 'Series',
        status: 'Order',
        note: r.series + ': keep ' + l.keep,
      });
    });
    A.save();
    const vend = Object.keys(to).map(k => {
        const c = (LO.ui.chan && LO.ui.chan(k)) || { t: k, open: true };
        return { t: String(c.t || k).replace(/ \(.*\)$/, ''), open: c.open !== false, why: c.why || '' };
      }),
      wait = vend.filter(c => !c.open);
    btn.disabled = true;
    btn.textContent = 'On the order list ✓';
    if (wait.length)
      btn.after(
        h(
          'p',
          { class: 'small msg', role: 'status' },
          'Waiting: ' +
            wait
              .map(
                c => c.t + "'s account isn't open" + (c.why && c.why !== 'account not open' ? ' (' + c.why + ')' : ''),
              )
              .join(', ') +
            '. ',
          h('a', { href: '#/tobuy' }, 'Move them on the running order list ›'),
        ),
      );
    const t = A.undoToast(
      r.order.qty +
        ' of ' +
        r.series +
        ' on the order list for ' +
        vend.map(c => c.t + (c.open ? '' : ' (waiting: account not open)')).join(' and ') +
        '. Nothing is bought yet.',
      () => {
        LO.ui.Q().forEach(x => {
          if (ids.includes(x.id) && !x.placed) x.gone = true;
        });
        A.save();
        A.route();
      },
    );
    if (wait.length && t) t.append(' ', h('a', { href: '#/tobuy' }, 'Move them ›'));
  }
  function nextForm(r) {
    const k = r.keep,
      n = k.next || {};
    const vol = h('input', {
      type: 'number',
      min: '0',
      max: '300',
      value: n.vol || '',
      style: 'width:5em',
      'aria-label': 'Next volume for ' + r.series,
    });
    const on = h('input', { type: 'date', value: n.on || '', 'aria-label': 'Out on (' + r.series + ')' });
    // p12: warn (never block) on a day already past or a volume the store already carries past
    const warn = h('p', { class: 'msg small', role: 'status', hidden: true });
    let asked = '';
    const reset = () => {
      warn.hidden = true;
      asked = '';
    };
    vol.addEventListener('input', reset);
    on.addEventListener('input', reset);
    return h(
      'details',
      { class: 'sr-next' },
      h(
        'summary',
        { class: 'small' },
        n.vol != null && n.vol !== '' ? 'Change the next volume' : 'Next volume coming?',
      ),
      h(
        'div',
        { class: 'row' },
        h('label', { class: 'small' }, 'Next volume ', vol),
        h('label', { class: 'small' }, 'Out on ', on),
      ),
      warn,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              const v = parseInt(vol.value, 10);
              if (!(v >= 0) || !on.value) return toast('Type the volume number and the day it comes out');
              const top = r.vols.length ? r.vols[r.vols.length - 1].v : null,
                odd = [
                  on.value < today() ? A.fmtDate(on.value) + ' is already past' : '',
                  top != null && v <= top ? 'you already carry up to vol ' + top : '',
                ].filter(Boolean);
              const key = v + '|' + on.value;
              if (odd.length && asked !== key) {
                asked = key;
                warn.textContent = 'Check this: ' + odd.join(', and ') + '. Tap Save again to keep it.';
                warn.hidden = false;
                return;
              }
              k.next = { vol: v, on: on.value, by: A.me(), at: today() };
              A.save();
              toast(r.series + ' ' + v + ': out ' + A.fmtDate(on.value));
              A.route();
            },
          },
          'Save',
        ),
        n.vol != null && n.vol !== ''
          ? h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                onclick: () => {
                  delete k.next;
                  A.save();
                  A.route();
                },
              },
              'Clear',
            )
          : null,
      ),
    );
  }
  const nextSay = (k, t) => {
    const n = k && k.next;
    if (!n || n.vol == null || n.vol === '' || !n.on) return '';
    return 'Vol ' + n.vol + (n.on < t ? ' came out ' : ' out ') + A.fmtDate(n.on);
  };
  // "3 people asked about X (2 not ordered yet, vol 2 · 1 ordered)"
  const fanSay = r => {
    const n = r.fans.length,
      a = r.fans.filter(f => f.k === 'asked').length,
      vs = r.asked.length
        ? ', ' + r.asked.map(x => 'vol ' + x.v + (r.asked.length > 1 ? ': ' + x.n : '')).join(', ')
        : '',
      parts = [a ? a + ' not ordered yet' + vs : '', n - a ? n - a + ' ordered' : ''].filter(Boolean);
    return n + (n === 1 ? ' person' : ' people') + ' asked about ' + r.series + ' (' + parts.join(' · ') + ')';
  };
  function fanLine(r) {
    if (!r.fans.length) return null;
    const say = fanSay(r);
    if (!isMgr()) return h('p', { class: 'small' }, '🙋 ' + say + '. ', h('a', { href: '#/wants' }, 'See the asks'));
    return h(
      'details',
      { class: 'small' },
      h('summary', null, '🙋 ' + say),
      h(
        'ul',
        null,
        r.fans.slice(0, 12).map(f =>
          h(
            'li',
            null,
            h(
              'a',
              { href: f.href },
              (f.n || 'No name') +
                ' (' +
                (f.vs.length ? volsSay(f.vs.slice().sort((a, b) => a - b)) + ', ' : '') +
                (f.k === 'ordered' ? 'special order' : 'asked') +
                ')',
            ),
            // p5: managers and the owner call from here (this list is never drawn for lower levels)
            !/@/.test(f.c) && phone(f.c).length === 10
              ? [
                  ' · ',
                  h('a', { href: 'tel:+1' + phone(f.c), 'aria-label': 'Call ' + (f.n || 'this customer') }, '📞 Call'),
                ]
              : null,
          ),
        ),
      ),
    );
  }
  // p5: without a sales source the sold column shows "—" (no sales data) or the rough counts a manager typed
  function volTable(r, sales) {
    if (!r.vols.length) return null;
    const typed = !sales && r.vols.some(x => x.soldTyped);
    return h(
      'div',
      { class: 'tablewrap' },
      h(
        'table',
        { class: 'small sr-vols' },
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            h('th', null, 'Vol'),
            h('th', null, 'On hand'),
            sales
              ? [h('th', null, 'Sold 30 d'), h('th', null, 'Sold 90 d')]
              : h('th', null, typed ? 'Sold 90 d (typed)' : 'Sold'),
          ),
        ),
        h(
          'tbody',
          null,
          r.vols.map(x =>
            h(
              'tr',
              { class: x.have <= 0 ? 'sr-out' : '' },
              h('td', null, String(x.v)),
              h('td', null, x.have <= 0 ? h('b', null, '0') : String(x.have)),
              sales
                ? [h('td', null, String(x.s30)), h('td', null, String(x.s90))]
                : h('td', { title: x.soldTyped ? '' : 'No sales data' }, x.soldTyped ? String(x.s90) : '—'),
            ),
          ),
        ),
      ),
    );
  }
  // what the keep numbers ask for when nothing is counted: "2 of vol 1, 1 of each other volume, plus 1 of vol 2 for asks"
  const needSay = r => {
    const k = r.keep,
      a = r.asked.filter(x => x.n);
    return (
      (+k.v1 || 0) +
      ' of ' +
      (k.zero ? 'each of vol 0 and vol 1' : 'vol 1') +
      ', ' +
      (+k.other || 0) +
      ' of each other volume' +
      (a.length ? ', plus ' + a.map(x => x.n + ' of vol ' + x.v).join(', ') + ' for the people who asked' : '')
    );
  };
  // "Type what's on the shelf ›": the typing card, with this series picked
  function typeFor(e, r) {
    e.preventDefault();
    const card = document.querySelector('.sr-type');
    if (!card) return;
    const pick = card.querySelector('select');
    if (pick && r.keep && [...pick.options].some(x => x.value === r.keep.id)) {
      pick.value = r.keep.id;
      pick.dispatchEvent(new Event('change'));
    }
    card.scrollIntoView({ block: 'start' });
    const box = card.querySelector('input[type=number]');
    if (box) box.focus({ preventScroll: true });
  }
  // ---------- series holds (standing orders), fixp11 (p26) ----------
  // A regular's "Hold every new volume" lives in the private customer memory (custmem.js). The keep row carries only
  // the count (k.held), so a shift lead sees "Held for 2 regulars" and never a name.
  const CH = () => A.custHolds;
  function addHolds(r, due, btn) {
    const LO = W.SSListOrder;
    if (!LO || !LO.ui) return toast("The order list isn't ready yet. Try again in a moment.");
    const st = LO.ui.set(),
      by = {},
      ids = [];
    due.forEach(o => (by[o.v] = (by[o.v] || 0) + 1));
    Object.keys(by).forEach(v => {
      const x = r.vols.find(y => y.v === +v) || {},
        id = uid(),
        isbn = x.isbn || '';
      ids.push(id);
      LO.ui.Q().push({
        id,
        at: today(),
        by: A.me(),
        isbn,
        title: x.title || r.series + (unit(r) === 'issue' ? ' #' : ', Vol. ') + v,
        qty: by[v],
        ch: LO.routeOf ? LO.routeOf(LO.groupOf(isbn, '').g, st).pick : LO.preferred(isbn, '', st), // fixp12 (p26): an open account
        src: 'Series hold',
        status: 'Order',
        note: 'held for ' + by[v] + (by[v] === 1 ? ' regular' : ' regulars'),
        hold: true,
      });
    });
    due.forEach(o => ((o.x.listed = o.x.listed || {})[o.v] = today()));
    A.save();
    btn.disabled = true;
    btn.textContent = 'On the order list ✓';
    // Round 3 (ozzie 029, 030): the message named a list nobody could find
    btn.after(h('a', { class: 'small', href: '#/tobuy' }, 'See the running order list ›'));
    const t = A.undoToast(
      due.length + ' of ' + r.series + ' on the order list for holds. Nothing is bought yet.',
      () => {
        LO.ui.Q().forEach(x => {
          if (ids.includes(x.id) && !x.placed) x.gone = true;
        });
        due.forEach(o => delete o.x.listed[o.v]);
        A.save();
        A.route();
      },
    );
    if (t) t.append(' ', h('a', { href: '#/tobuy' }, 'See the list ›'));
  }
  const unit = r => (K() && K().unitOf ? K().unitOf(r.keep) : 'vol');
  // Round 3 (ozzie 030): what is waiting to be ordered for customers' holds, on Orders too. Titles and counts, no names.
  function holdList() {
    const LO = W.SSListOrder,
      L = (LO && LO.ui ? LO.ui.Q() : []).filter(x => x.hold && !x.placed && !x.gone);
    if (!L.length || !A.viewOn('tobuy')) return null;
    return h(
      'div',
      { class: 'card holdorders' },
      h('h2', null, "To order for customers' holds"),
      h('p', { class: 'small muted' }, 'On the running order list. Nothing is bought yet.'),
      h(
        'ul',
        { class: 'list' },
        L.slice(0, 20).map(x => h('li', null, x.title + ' ×' + x.qty)),
      ),
      L.length > 20 ? h('p', { class: 'small muted' }, 'And ' + (L.length - 20) + ' more.') : null,
      h('a', { class: 'btn ghost sm', href: '#/tobuy' }, 'Order them on the running order list ›'),
    );
  }
  function holdCard(r) {
    const k = r.keep,
      n = (k && k.held && k.held.n) || 0;
    if (!n && !isMgr()) return null;
    const say = n ? 'Held for ' + n + (n === 1 ? ' regular' : ' regulars') : '';
    if (!isMgr() || !CH()) return n ? h('p', { class: 'small sr-held' }, '📌 ' + say + '.') : null;
    // a series with no Keep in stock row yet gets one (keep 0 and 0) with its first hold
    const mine = k
        ? CH()
            .holds()
            .filter(x => !x.off && x.keepId === k.id)
        : [],
      top = r.vols.length ? r.vols[r.vols.length - 1].v : 0,
      due = k ? CH().due(k.id, top) : [],
      u = unit(r),
      out = Math.max(top, K() && K().topOf ? K().topOf(k) : 0);
    const q = h('input', {
        type: 'search',
        autocomplete: 'off',
        maxlength: '60',
        placeholder: 'Customer name',
        'aria-label': 'Customer to hold ' + r.series + ' for',
      }),
      has = h('input', {
        type: 'number',
        min: '0',
        max: '300',
        style: 'width:5em',
        placeholder: out ? String(out) : '',
        'aria-label': 'They have up to ' + u,
      }),
      hits = h('div', { class: 'list' });
    const find = () => {
      const t = q.value.trim(),
        L = t && W.SSCustMem ? W.SSCustMem.search(t).slice(0, 5) : [];
      hits.replaceChildren(
        ...L.map(({ c }) =>
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              onclick: () => {
                // blank: "every new one" starts at the next one out, not at number 1 (ozzie: the shelf was at 72)
                const x = CH().add(c.id, r.series, has.value === '' ? out : parseInt(has.value, 10) || 0);
                if (!x) return toast('Not saved');
                toast(
                  'Holding every new ' + x.series + ' for ' + c.n + ', from ' + u + ' ' + ((+x.has || 0) + 1) + '.',
                );
                A.route();
              },
            },
            'Hold for ' + c.n,
          ),
        ),
        t && !L.length
          ? h('p', { class: 'small muted' }, 'No customer by that name. Add them in Who\u2019s this? first.')
          : '',
      );
    };
    q.addEventListener('input', find);
    return h(
      'div',
      { class: 'sr-holds' },
      mine.length
        ? h(
            'details',
            { class: 'small' },
            h('summary', null, '📌 ' + say),
            h(
              'ul',
              null,
              mine.map(x => {
                const c = CH().byId(x.cust);
                return h(
                  'li',
                  null,
                  h(
                    'a',
                    { href: '#/regular/' + encodeURIComponent(x.cust) },
                    (c ? c.n : 'A customer') +
                      ' (has ' +
                      (+x.has || 0) +
                      ', next ' +
                      u +
                      ' ' +
                      ((+x.has || 0) + 1) +
                      ')',
                  ),
                );
              }),
            ),
          )
        : null,
      due.length
        ? h(
            'button',
            { class: 'btn sm', type: 'button', onclick: e => addHolds(r, due, e.target) },
            'Add ' + due.length + ' to the order list for holds ›',
          )
        : null,
      h(
        'details',
        { class: 'small sr-holdadd' },
        h('summary', null, 'Hold every new ' + (u === 'issue' ? 'issue' : 'volume') + ' for a customer'),
        h('div', { class: 'row' }, q, h('label', { class: 'small' }, 'They have up to ' + u + ' ', has)),
        out
          ? h(
              'p',
              { class: 'small muted' },
              'Leave it empty to start with ' + u + ' ' + (out + 1) + ', the next one out.',
            )
          : null,
        hits,
        h(
          'p',
          { class: 'small muted' },
          'Each new ' +
            (u === 'issue' ? 'issue' : 'volume') +
            ' goes on the order list for them, and check-in tells you when it comes. Names stay with managers and the owner.',
        ),
      ),
    );
  }
  function rowCard(r, d) {
    const t = today(),
      nx = nextSay(r.keep, t);
    const o = r.order,
      addBtn =
        o && o.qty && isMgr()
          ? h('button', { class: 'btn sm', type: 'button', onclick: e => addToOrder(r, e.target) }, 'Add to order ›')
          : o && (o.qty || o.unknown)
            ? // p12: the help names this button, so it shows, greyed, with the reason
              h(
                'p',
                { class: 'small' },
                h('button', { class: 'btn sm', type: 'button', disabled: true }, 'Add to order ›'),
                ' ',
                h(
                  'span',
                  { class: 'muted' },
                  o.unknown ? 'Count the shelf first.' : 'A manager or the owner adds this to the order.',
                ),
              )
            : null;
    return h(
      'div',
      { class: 'card sr-row' + (r.gaps.some(g => g.k === 'sold') ? ' warn' : '') },
      h('h3', null, r.series, nx ? h('span', { class: 'chip calm' }, nx) : null),
      r.gaps.length
        ? h(
            'ul',
            { class: 'sr-gaps' },
            r.gaps.map(g => h('li', null, h('b', null, '⚠ '), g.t)),
          )
        : r.vols.length && !r.onWay
          ? h('p', { class: 'small muted' }, 'No gaps.')
          : null,
      r.onWay ? h('p', { class: 'small sr-onway' }, r.onWay + '.') : null,
      r.health ? h('p', { class: 'small sr-health' }, r.health.t) : null,
      volTable(r, d.sales),
      o && o.unknown
        ? h(
            'div',
            { class: 'sr-order' },
            h(
              'p',
              { class: 'small' },
              h('b', null, "Can't tell yet: no shelf counts"),
              d.live ? ' (Shopify lists no volumes of this series). ' : ' (no Shopify listings here). ',
              isMgr()
                ? h('a', { href: '#/series', onclick: e => typeFor(e, r) }, "Type what's on the shelf ›")
                : 'A manager or the owner can type what is on the shelf.',
            ),
            h('p', { class: 'small muted' }, 'Your keep numbers would need ' + needSay(r) + '.'),
            addBtn,
          )
        : o
          ? h(
              'div',
              { class: 'sr-order' },
              h(
                'p',
                { class: 'small' },
                o.qty
                  ? h(
                      'b',
                      null,
                      'To order: ' +
                        o.lines
                          .map(
                            l =>
                              (l.qty > 1 ? l.qty + ' × ' : '') +
                              'vol ' +
                              l.v +
                              (l.asks ? ' (' + l.asks + ' asked)' : ''),
                          )
                          .join(', '),
                    )
                  : 'Nothing to order: the shelf and open orders meet your keep numbers',
                ' (' + keepSay(r.keep) + ').',
              ),
              o.already.length
                ? h(
                    'div',
                    { class: 'guard', role: 'status' },
                    o.already
                      .slice(0, 3)
                      .map(l => h('p', { class: 'guard-line' }, h('b', null, '⚠ '), K().lineText(l))),
                  )
                : null,
              addBtn,
            )
          : isMgr()
            ? h(
                'p',
                { class: 'small' },
                'No keep numbers for this series yet. ',
                h(
                  'button',
                  {
                    class: 'linkbtn small',
                    type: 'button',
                    onclick: () => {
                      const list = (S().keep = S().keep || []);
                      if (r.keep) {
                        Object.assign(r.keep, { v1: 2, other: 1, reviewed: t, by: A.me() });
                        delete r.keep.holdOnly;
                      } else
                        list.push({
                          id: uid(),
                          site: site(),
                          series: r.series.slice(0, 120),
                          v1: 2,
                          other: 1,
                          tier: 'Carry',
                          why: 'from Series on the shelf',
                          through: '',
                          reviewed: t,
                          by: A.me(),
                        });
                      A.save();
                      toast(r.series + ': keep 2 of vol 1, 1 of the others. Change it in Keep in stock.');
                      A.route();
                    },
                  },
                  'Keep it in stock (2 of vol 1, 1 of the others)',
                ),
              )
            : null,
      fanLine(r),
      holdCard(r),
      r.keep && isMgr() ? nextForm(r) : null,
    );
  }
  // no Shopify: type what's on the shelf for one series
  // p5 (p12): the sold boxes show when there is no sales source; a redraw keeps the name box while "Another series…" is
  // picked (a select is put back without a change event), and counts typed before a pick stay in their boxes
  function typeCard(rows, d) {
    if (!isMgr())
      return h(
        'p',
        { class: 'card small muted' },
        'A manager or the owner can type what is on the shelf for a series here.',
      );
    const list = keepRows(),
      askSold = !(d && d.sales);
    const pick = h(
      'select',
      { 'aria-label': 'Series' },
      h('option', { value: '' }, 'Pick a series…'),
      list.map(x => h('option', { value: x.id }, x.series)),
      h('option', { value: 'new' }, 'Another series…'),
    );
    const name = h('input', {
      type: 'text',
      placeholder: 'Series name',
      'aria-label': 'New series name',
      hidden: true,
    });
    const showName = () => {
      name.hidden = pick.value !== 'new';
    };
    const upto = h('input', {
      type: 'number',
      min: '1',
      max: '80',
      style: 'width:5em',
      'aria-label': 'Highest volume out',
    });
    const zero = h('input', { type: 'checkbox' });
    const single = h('input', { type: 'checkbox' });
    const boxes = h('div', { class: 'row sr-boxes' });
    const soldBoxes = h('div', { class: 'row sr-boxes' });
    const sold = h(
      'details',
      { class: 'small sr-sold', hidden: true },
      h('summary', null, 'Sold in the last 90 days? (rough is fine)'),
      h('p', { class: 'muted' }, 'No sales data here. A rough count per volume shows whether readers keep going.'),
      soldBoxes,
    );
    // what someone typed (not what was filled in from a saved shelf) stays when the boxes are drawn again
    const typedIn = host => {
      const m = {};
      host.querySelectorAll('input[data-vol]').forEach(i => {
        if (i.value !== '' && i.value !== i.defaultValue) m[i.dataset.vol] = i.value;
      });
      return m;
    };
    const volBoxes = (n, from, had, kept, label) =>
      Array.from({ length: n >= from ? n - from + 1 : 0 }, (_, i) => {
        const v = i + from,
          box = h('input', {
            type: 'number',
            min: '0',
            max: '999',
            style: 'width:4em',
            value: had[v] != null ? had[v] : '',
            'data-vol': String(v),
            'aria-label': (single.checked ? 'Issue ' : 'Vol ') + v + ' ' + label,
          });
        if (kept[v] != null) box.value = kept[v];
        return h('label', { class: 'small' }, (single.checked ? 'Issue ' : 'Vol ') + v + ' ', box);
      });
    const draw = () => {
      showName();
      const x = list.find(y => y.id === pick.value),
        n = Math.min(80, parseInt(upto.value, 10) || 0),
        from = zero.checked ? 0 : 1;
      const k1 = typedIn(boxes),
        k2 = typedIn(soldBoxes);
      boxes.replaceChildren(...volBoxes(n, from, (x && x.shelf) || {}, k1, 'on the shelf'));
      soldBoxes.replaceChildren(...volBoxes(n, from, (x && x.sold90) || {}, k2, 'sold in 90 days'));
      sold.hidden = !askSold || !n;
      if (x && x.sold90 && Object.keys(x.sold90).length) sold.open = true;
    };
    pick.addEventListener('change', () => {
      const x = list.find(y => y.id === pick.value);
      zero.checked = !!(x && (x.zero || (x.shelf && x.shelf[0] != null)));
      single.checked = !!(x && x.unit === 'issue');
      if (x && x.shelf) upto.value = Math.max(...Object.keys(x.shelf).map(Number));
      draw();
      if (pick.value === 'new') name.focus();
    });
    // a redraw puts the name back (with an input event) but not the pick's change: show the box again
    name.addEventListener('input', () => {
      if (name.value && pick.value !== 'new') pick.value = 'new';
      showName();
    });
    upto.addEventListener('input', draw);
    zero.addEventListener('change', draw);
    single.addEventListener('change', draw);
    return h(
      'div',
      { class: 'card sr-type' },
      h('h2', null, "Type what's on the shelf for one series"),
      h(
        'p',
        { class: 'small' },
        'Count one series, type the copies of each volume (0 if none). Gaps and what to order work from that.',
      ),
      h(
        'div',
        { class: 'row' },
        pick,
        name,
        h('label', { class: 'small' }, 'Highest volume out ', upto),
        h('label', { class: 'small' }, zero, ' Has a vol 0'),
        h('label', { class: 'small' }, single, ' Single issues (comics)'),
      ),
      boxes,
      sold,
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            let x = list.find(y => y.id === pick.value);
            if (pick.value === 'new') {
              const s = name.value.trim().slice(0, 120);
              if (!s) {
                showName();
                name.focus();
                return toast('Type the series name');
              }
              x = keepRows().find(y => norm(y.series) === norm(s));
              if (!x) {
                x = {
                  id: uid(),
                  site: site(),
                  series: s,
                  v1: 2,
                  other: 1,
                  tier: 'Carry',
                  why: 'from Series on the shelf',
                  through: '',
                  reviewed: today(),
                  by: A.me(),
                };
                (S().keep = S().keep || []).push(x);
              }
            }
            if (!x) return toast('Pick a series first');
            const read = host => {
              const m = {};
              host.querySelectorAll('input[data-vol]').forEach(i => {
                if (i.value !== '') m[i.dataset.vol] = Math.max(0, Math.min(999, parseInt(i.value, 10) || 0));
              });
              return m;
            };
            const sh = read(boxes),
              sd = askSold ? read(soldBoxes) : null;
            if (!Object.keys(sh).length) return toast('Type at least one volume');
            Object.assign(x, { shelf: sh, shelfAt: today(), shelfBy: A.me() });
            if (single.checked) x.unit = 'issue';
            else delete x.unit;
            if (sh[0] != null) x.zero = true;
            if (sd && Object.keys(sd).length) x.sold90 = sd;
            else if (sd) delete x.sold90;
            A.save();
            toast(
              x.series +
                ': ' +
                Object.keys(sh).length +
                ' volumes saved' +
                (sd && Object.keys(sd).length ? ', with rough sold counts' : ''),
            );
            A.route();
          },
        },
        'Save the shelf',
      ),
    );
  }
  const SAYS = {
    none: "No Shopify listings or sales here, so the app can't see the shelf. It works from what you type below, one series at a time.",
    read: "Shopify's listings couldn't be read just now. Check the connection (Stock > Shopify) and open this again.",
    lead: 'Shopify sales and counts show here for a manager or the owner.',
  };
  // p12: an empty screen says why and what to do
  function emptyWhy(d) {
    const keep = keepRows().length;
    const why = [
      d.why === 'read'
        ? "Shopify's listings couldn't be read just now"
        : d.live
          ? 'Shopify shows no titles with a volume number yet'
          : "there are no Shopify listings or sales here, so the app can't see your shelf",
      keep ? '' : 'Keep in stock has no series yet',
    ].filter(Boolean);
    const shop =
      lvl() >= 4
        ? h('a', { href: '#/shopify' }, 'Connect Shopify ›')
        : 'Ask the owner to connect Shopify (Stock > Shopify).';
    return h(
      'div',
      { class: 'small' },
      h('p', null, 'Why: ' + why.join(', and ') + '.'),
      isMgr()
        ? h(
            'ol',
            null,
            h('li', null, "Type what's on the shelf for one series (below)."),
            h('li', null, 'Or add the series you carry in ', h('a', { href: '#/keepstock' }, 'Keep in stock'), '.'),
            (d.live && d.why !== 'read') || noShop() ? null : h('li', null, shop),
          )
        : h(
            'p',
            null,
            'Ask a manager to type what is on the shelf, or the owner to connect Shopify. You can add series in ',
            h('a', { href: '#/keepstock' }, 'Keep in stock'),
            '.',
          ),
    );
  }
  function paint(out, d) {
    const rows = sortRows(build(d));
    const need = rows.filter(r => r.gaps.length || (r.order && (r.order.qty || r.order.unknown))).length;
    // p12: the typing card shows whenever something has no shelf counts, not only without Shopify
    const noShelf = !d.live || (!d.sample && !(d.shelf || []).length),
      typing = noShelf || rows.some(r => r.order && r.order.unknown);
    const top = h(
      'div',
      { class: 'card' },
      h(
        'p',
        null,
        rows.length
          ? rows.length + (rows.length === 1 ? ' series' : ' series') + ', ' + need + ' need you.'
          : 'No series found yet.',
      ),
      rows.length ? null : emptyWhy(d),
      h(
        'p',
        { class: 'small muted' },
        d.live
          ? d.sample
            ? 'Sample store: made-up shelf and sales. '
            : noShelf
              ? 'Sales: Shopify, last 30 and 90 days. Shopify has no shelf counts for these series. '
              : d.sales
                ? 'Shelf and sales: Shopify, last 30 and 90 days. '
                : isMgr()
                  ? 'Shelf: Shopify. No sales data, so Sold shows —. '
                  : 'Shelf: Shopify. Sales show for a manager or the owner. '
          : 'Sold shows — (no sales data) unless a rough count was typed below. ',
        'A series is any title with a volume number, grouped like ',
        h('a', { href: '#/trends' }, 'What will sell'),
        '; keep numbers come from ',
        h('a', { href: '#/keepstock' }, 'Keep in stock'),
        '.',
      ),
      d.sales || rows.some(r => r.health)
        ? h(
            'p',
            { class: 'small muted' },
            'Rough guide for the reader line (our rule of thumb, not research): when vol 2 sells at least half as many as vol 1, readers are going on.',
          )
        : null,
    );
    out.replaceChildren(
      top,
      ...(d.live || !rows.length ? [] : [h('div', { class: 'card warn' }, h('p', null, SAYS[d.why] || SAYS.none))]),
      ...(!d.live && (rows.length || isMgr()) ? [typeCard(rows, d)] : []),
      ...rows.map(r => rowCard(r, d)),
      ...(d.live && typing && (rows.length || isMgr()) ? [typeCard(rows, d)] : []),
    );
  }
  function view(v) {
    v.append(
      head(
        'Stock · ' + A.site().name,
        'Series on the shelf',
        'Every series you carry, volume by volume: gaps, what readers buy next, and what to order.',
      ),
    );
    if (svc())
      return v.append(
        h('div', { class: 'card' }, 'This is for stores that sell books, manga or comics in numbered volumes.'),
      );
    if (!can()) return v.append(h('div', { class: 'card' }, 'A shift lead, manager or the owner sees this.'));
    const out = h('div', { class: 'grid' }, h('p', { class: 'muted', role: 'status' }, 'Reading the shelf…'));
    v.append(out);
    load()
      .then(d => {
        if (out.isConnected) paint(out, d);
      })
      .catch(e => {
        console.error(e);
        if (out.isConnected)
          paint(out, { now: today(), keep: keepRows(), wants: [], lists: [], live: false, why: 'read' });
      });
  }

  A.register({
    id: 'series',
    name: 'Series on the shelf',
    what: 'Each series volume by volume: gaps, sold-out volumes that were selling, whether readers go on past vol 1, what to order and who asked.',
    tiers: ['lead', 'manager', 'owner'],
    views: { series: { t: 'Series on the shelf', ic: '📚', render: view } },
  });
  // starts on wherever Keep in stock does, except service kinds
  Object.values(A.D.BUSINESS_TYPES || {}).forEach(t => {
    if (t.modules && t.modules.includes('keepstock') && !t.modules.includes('series') && t.base !== 'services')
      t.modules.push('series');
  });
  if (A.addScreenTips)
    A.addScreenTips({
      series:
        'Series with a gap come first. When the counts show a shortfall, a manager or the owner can tap "Add to order" to put it on the order list. Nothing is bought here.',
    });
  // Today: a new volume in the next 7 days
  if (W.SSAreas && W.SSAreas.needs)
    W.SSAreas.needs.push(() => {
      if (!can() || !A.viewOn('series') || svc()) return [];
      const t = today(),
        end = A.addDays(t, 7),
        wants = wantsHere(),
        lists = listsHere(),
        cust = custHere();
      return keepRows()
        .filter(k => k.next && k.next.on >= t && k.next.on <= end && k.next.vol != null && k.next.vol !== '')
        .map(k => {
          const asked = build({ now: t, keep: [k], wants, lists, cust, live: false })[0],
            n = asked ? asked.fans.length : 0,
            held = (k.held && k.held.n) || 0,
            keep = keepOf(k, +k.next.vol);
          return {
            t:
              k.series +
              ' ' +
              k.next.vol +
              ' out ' +
              (k.next.on === t ? 'today' : dayName(k.next.on)) +
              (n ? ': ' + n + ' asked' : '') +
              (held ? (n ? ', ' : ': ') + held + ' held' : '') +
              (keep ? (n || held ? ', ' : ': ') + 'keep ' + keep : ''),
            href: '#/series',
            area: 'stock',
          };
        });
    });
  // Learn: a rough guide in the Keep-in-stock numbers lesson
  const B = W.SSBasicsData;
  if (B) {
    B.learnAt = Object.assign(B.learnAt || {}, { series: ['keepmin', 'trends'] });
    const les = B.lessons && B.lessons.keepmin;
    if (les && Array.isArray(les.deep) && !les.deep.some(x => /^Keeping a series going/.test(x.t)))
      les.deep.push({
        t: 'Keeping a series going (rough guide, not a rule)',
        p: [
          '1. Keep vol 1 on the shelf. It is how new readers start.',
          '2. A sold-out volume in the middle stops readers. Fill those first.',
          '3. If later volumes barely sell, keep fewer of them and more of vol 1.',
          '4. Write down when the next volume comes out, so it is on the shelf that day.',
        ],
      });
  }
  W.SSSeries = { holdList, build, health, sortRows, load, paint };
})();
