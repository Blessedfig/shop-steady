// What still works when the server can't be reached, for the screens that talk to the database directly (Christian,
// Dec 20 2026: "we need an offline and without AI version of everything"). The shared areas (sync.js), store facts
// (facts.js) and photos (taxlog.js) already wait on the device by themselves; the Tax year books, vendors and papers did
// not: an entry typed there with no signal was turned away.
//   A.outbox.write({table, op, row, id, label, same})
//       Sends one change now. With no connection it waits on this device and goes by itself later, in order.
//       op: 'insert' (default) | 'upsert' | 'update' | 'delete'. Gives back {id, waits}; throws only when the server says no.
//       same: for a table whose ids the database makes up: the columns that tell this row from any other, so a send whose
//       answer got lost is never entered twice.
//       base + match: for a whole record kept in one 'data' column (a tax year): the copy this change was made on. Sent
//       late, it is merged with what another device saved meanwhile instead of writing over it.
//       An update sends only the columns that differ from the row as over() last showed it, for the same reason.
//   A.outbox.over(table, rows)   the rows as they will be, with what still waits here on top (x._waits is true on those)
//   A.outbox.seen(key, read)     runs read() and keeps the answer; with no connection gives back the last one kept here.
//                                {data, at, old}: old is true when it is the kept one. Never for passwords or tax numbers.
//   A.outbox.asOf(r)             the line to show above an old answer ("Showing what this phone last saw, 3:10 PM")
//   A.netFail(e)                 true when an error means "no connection", not "the server said no"
//   A.offCard({what, hand, by})  the one card for a thing that can't work offline: says so plainly and gives the by-hand way
// Each person's waiting changes are their own (kept by who signed in), stay through a sign-out, and come off if the person
// is removed from the store (sync.js forget). The kept answers come off at every sign-out.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h } = A;
  const KEY = 'shop-steady-outbox';
  const WAIT_MS = 12000; // a send with no answer by then counts as no connection, and is tried again later

  const live = () => !!(A.sb && !A.demo);
  const who = () => (A.sync && A.sync.tag ? A.sync.tag(A.myEmail) : '');
  const isOff = () => navigator.onLine === false;
  const netFail = e =>
    isOff() ||
    (!!e && /failed to fetch|networkerror|load failed|network request failed|failed to send a request|functionsfetcherror|timed? ?out|aborterror|no-answer/i.test((e.name || '') + ' ' + (e.message || e)));
  const inTime = (p, ms) => Promise.race([p, new Promise((ok, no) => setTimeout(() => no(new Error('no-answer')), ms || WAIT_MS))]);

  // ---------- what waits ----------
  const readAll = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  };
  const mine = () => readAll()[who()] || [];
  // false when this device is full: then nothing was kept, and the screen must not say it was
  function keep(list) {
    const all = readAll();
    if (list.length) all[who()] = list;
    else delete all[who()];
    try {
      if (Object.keys(all).length) localStorage.setItem(KEY, JSON.stringify(all));
      else localStorage.removeItem(KEY);
      return true;
    } catch (e) {
      return false;
    }
  }
  const waiting = () => (live() ? mine().filter(x => !x.no) : []);
  const refused = () => (live() ? mine().filter(x => x.no) : []);

  // The database gives no error when a change reaches no row, so it is asked for the row it changed.
  const noRow = () => new Error('It is no longer in the store’s records, or this login can’t change it.');
  async function send(x) {
    const t = A.sb.from(x.table);
    if (x.base !== undefined && x.late) {
      const now = await inTime(t.select('data').match(x.match).maybeSingle());
      if (now.error) throw now.error;
      if (now.data) x = Object.assign({}, x, { row: Object.assign({}, x.row, { data: A.sync.merge(x.base, x.row.data, now.data.data) }) });
    }
    if (x.op === 'insert' && x.same && x.tried) {
      // the last try may have gone in without its answer reaching this device
      const there = await inTime(t.select('*').match(x.same).limit(1));
      if (there.error) throw there.error;
      if ((there.data || []).length) return;
    }
    const r = await inTime(
      x.op === 'insert'
        ? A.sb.from(x.table).insert(x.row)
        : x.op === 'upsert'
          ? A.sb.from(x.table).upsert(x.row, x.on ? { onConflict: x.on } : undefined)
          : x.op === 'update'
            ? A.sb.from(x.table).update(x.row).eq('id', x.id).select('id')
            : A.sb.from(x.table).delete().eq('id', x.id).select('id'),
    );
    if (!r.error && x.op === 'update' && !(r.data || []).length) throw noRow();
    if (!r.error && x.op === 'delete' && !(r.data || []).length) {
      // gone already is fine; still there means this login may not remove it
      const left = await inTime(A.sb.from(x.table).select('id').eq('id', x.id).limit(1));
      if (left.error) throw left.error;
      if ((left.data || []).length) throw new Error('This login can’t remove it.');
    }
    if (!r.error) return;
    if (x.op === 'insert' && x.tried && r.error.code === '23505') return; // it went in last time
    throw r.error;
  }
  // A sign-in that ran out while offline is not a "no": sync.js / offline.js renew it, then this tries again.
  const later = e => netFail(e) || /jwt|not authenticated|PGRST30/i.test((e.code || '') + ' ' + (e.message || ''));

  async function write(o) {
    // marks over() put on a row shown from here never go to the database
    const row = o.row && Object.fromEntries(Object.entries(o.row).filter(([k]) => !/^_(waits|no)$/.test(k)));
    const x = { q: A.uid(), table: o.table, op: o.op || 'insert', row, id: o.id || (o.row && o.row.id), label: o.label || 'A change', same: o.same, on: o.on, base: o.base, match: o.match, at: Date.now() };
    if (x.op === 'insert' && !x.same && !x.id) {
      x.id = crypto.randomUUID ? crypto.randomUUID() : A.uid();
      x.row = Object.assign({ id: x.id }, x.row);
    }
    const was = (shown[x.table] || {})[x.id];
    if (x.op === 'update' && was) {
      x.row = Object.fromEntries(Object.entries(row).filter(([k, v]) => k !== 'id' && !alike(v, was[k])));
      if (!Object.keys(x.row).length) return { id: x.id, waits: false };
    }
    const done = () => x.op === 'update' && was && Object.assign(was, x.row);
    if (!isOff() && !waiting().length) {
      try {
        await send(x);
        done();
        return { id: x.id, waits: false };
      } catch (e) {
        if (!later(e)) throw e;
        x.tried = 1;
      }
    }
    x.late = 1;
    if (!keep(mine().concat([x]))) throw new Error('This device is full and there is no connection, so this was not saved. Keep this screen open until the signal is back, then save again.');
    done();
    if (A.offline) A.offline.label(x.label);
    if (A.onSaved) A.onSaved();
    if (!isOff()) pump().catch(() => {});
    return { id: x.id, waits: true };
  }

  let pumping = null;
  // Sends what waits, oldest first. Gives back how many went; throws on no connection so sync.js tries again later.
  // One tab at a time: two open tabs must not both send the same change.
  const alone = f => (navigator.locks ? navigator.locks.request('shop-steady-outbox', f) : f());
  const pump = () => pumping || (pumping = alone(run).finally(() => (pumping = null)));
  async function run() {
    let n = 0;
    if (!live() || isOff() || !A.myEmail) return n;
    const me = who();
    for (const { q } of waiting()) {
      if (who() !== me) return n; // signed out meanwhile
      const x = waiting().find(y => y.q === q);
      if (!x) continue;
      const mark = f => keep(mine().flatMap(y => (y.q === x.q ? f(y) : [y])));
      // a change to something the server turned down waits for that one: on its own it would reach nothing
      const first = x.id != null && refused().find(y => y.table === x.table && y.id === x.id);
      if (first) {
        mark(y => [Object.assign(y, { no: 'It waits for “' + first.label + '”.' })]);
        continue;
      }
      try {
        mark(y => [Object.assign(y, { tried: 1 })]);
        await send(x);
        mark(() => []);
        n++;
      } catch (e) {
        if (later(e)) throw e;
        mark(y => [Object.assign(y, { no: A.plain(e.message || 'The server said no.') })]); // never dropped: it shows with what to do
        A.toast(x.label + ' could not be saved to the store: ' + A.plain(e.message || '') + ' It is still on this device.');
      }
    }
    return n;
  }

  function over(table, rows) {
    let out = (rows || []).slice();
    (live() ? mine() : []).forEach(x => {
      if (x.table !== table) return;
      const i = out.findIndex(r => r.id != null && r.id === x.id);
      if (x.op === 'delete') out = out.filter(r => r.id !== x.id);
      else if (i >= 0) out[i] = Object.assign({}, out[i], x.row, { _waits: true });
      else if (x.op !== 'update') out.push(Object.assign({ id: x.id || 'w-' + x.q }, x.row, { _waits: true, _no: x.no }));
    });
    shown[table] = {};
    out.forEach(r => r.id != null && (shown[table][r.id] = JSON.parse(JSON.stringify(r))));
    return out;
  }
  const shown = {}; // table -> id -> the row as a screen last got it
  const alike = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
  const drop = q => keep(mine().filter(x => x.q !== q));
  const sameThing = (x, y) => y.q === x.q || (x.id != null && y.table === x.table && y.id === x.id);

  // ---------- the last answer, kept on this device ----------
  let db = null;
  const open = () =>
    db ||
    (db = new Promise((ok, no) => {
      const r = indexedDB.open('shop-steady-seen', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('s');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    }));
  const store = async (mode, fn) => {
    const d = await open();
    return new Promise((ok, no) => {
      const t = d.transaction('s', mode),
        q = fn(t.objectStore('s'));
      t.oncomplete = () => ok(q && q.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  };
  // A screen can ask for ten things: after one got no answer the rest use the kept copy for a while, not 12 seconds each.
  // With a kept copy to show, a read gets 4 seconds; with none it always asks: 12 seconds, or 4 when another just got no answer. Asking again by hand
  // (Try again, Look again) or the internet coming back always asks.
  let downAt = 0;
  let gen = 0; // goes up each time the kept answers come off, so one still on its way can't be put back
  async function seen(key, read) {
    const mark = gen,
      k = who() + '|' + key,
      had = live() ? await store('readonly', s => s.get(k)).catch(() => null) : null;
    if (!live() || (!isOff() && (!had || Date.now() - downAt > 8000))) {
      try {
        const data = await (live() ? inTime(read(), had || Date.now() - downAt < 30000 ? 4000 : 0) : read());
        if (live()) store('readwrite', s => (gen === mark ? s.put({ at: Date.now(), data }, k) : null)).catch(() => {});
        return { data, at: Date.now(), old: false };
      } catch (e) {
        if (!netFail(e)) throw e;
        downAt = Date.now();
      }
    }
    if (had) return { data: had.data, at: had.at, old: true };
    const e = new Error('offline-nothing-kept');
    e.offline = true;
    throw e;
  }
  const again = go => {
    downAt = 0;
    A.keepTyped = true; // what is typed on the screen stays (shell.js)
    go();
  };
  const clearSeen = () => (gen++, store('readwrite', s => s.clear()).catch(() => {}));
  const dev = () => (A.offline ? A.offline.where() : 'this device');
  function when(at) {
    const d = new Date(at),
      t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return A.isoDay(d) === A.isoDay(new Date()) ? t : A.fmtDate(A.isoDay(d)) + ', ' + t;
  }
  const asOf = r =>
    r && r.old ? h('p', { class: 'small warn offasof', role: 'status' }, 'No connection: showing what ' + dev() + ' last saw (' + when(r.at) + '). It may have changed since. ', h('button', { class: 'linkbtn', type: 'button', onclick: () => again(A.route) }, 'Look again')) : null;

  // ---------- the one card for what can't work offline ----------
  // what: 'Live stock from Shopify' · by: one sentence on the by-hand way · hand: [['Open the count sheet', '#/count'], ['Copy the list', fn]]
  function offCard(o) {
    // a screen that is switched off or above this person's level is not offered
    const open = go => typeof go !== 'string' || !/^#\//.test(go) || !A.viewOn || A.viewOn(go.slice(2).split('/')[0]);
    const acts = (o.hand || []).filter(([, go]) => open(go)).map(([t, go]) => (typeof go === 'string' ? h('a', { class: 'btn sm ghost', href: go }, t) : h('button', { class: 'btn sm ghost', type: 'button', onclick: go }, t)));
    return h(
      'div',
      { class: 'card warn offcard', role: 'status' },
      h('p', null, h('b', null, o.what + ' ' + (o.many ? 'need' : 'needs') + ' the internet. '), isOff() ? "You're offline right now." : "The app can't reach it right now."),
      o.by ? h('p', null, 'By hand: ' + o.by) : null,
      h('div', { class: 'row' }, acts, h('button', { class: 'btn sm', type: 'button', onclick: () => again(o.retry || A.route) }, 'Try again')),
    );
  }
  // back online: a screen that shows this card draws itself again, unless someone is typing on it
  window.addEventListener('online', () => (downAt = 0));
  window.addEventListener('online', () =>
    setTimeout(() => {
      downAt = 0;
      const a = document.activeElement;
      if (!document.querySelector('main .offcard, main .offasof') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
      A.keepTyped = true;
      A.route();
    }, 2500),
  );

  // What the server turned down: shown until someone deals with it (offline.js puts this in its list)
  const refusedList = () =>
    refused().map(x =>
      h('li', null, x.label + ': not saved. ' + x.no + ' ', h('button', { class: 'linkbtn', type: 'button', onclick: () => { keep(mine().map(y => (sameThing(x, y) ? Object.assign(y, { no: undefined }) : y))); A.sync.push(); } }, 'Try again'), ' ',
        h('button', { class: 'linkbtn', type: 'button', onclick: () => { if (confirm('Remove "' + x.label + '" from this device? It was never saved to the store.')) { keep(mine().filter(y => !(x.op === 'insert' ? sameThing(x, y) : y.q === x.q))); A.route(); } } }, 'Remove')),
    );

  Object.assign(A, { netFail, offCard, inTime });
  A.outbox = {
    write, over, pump, seen, asOf, clearSeen, drop, refusedList,
    count: () => waiting().length,
    refused: () => refused().length,
    list: () => waiting().map(x => ({ label: x.label, at: x.at })),
    // a removed person's waiting changes come off with the rest (sync.js)
    forget: async dropMine => {
      if (dropMine) keep([]);
      await clearSeen();
    },
  };
})();
