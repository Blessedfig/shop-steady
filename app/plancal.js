// The master calendar (#/calendar): everything on the store's plate in one place, with shifts you drag around and the
// full cost changing as you do. Christian, Dec 24 2026: "a master calendar that has a lot of the things ... that we can
// move around and see how that changes things ... drag and drop people's hours, everything else to the utmost cost of it."
//
// It keeps nothing twice. Each line is read from the screen that owns it and opens that screen:
//   shifts (Schedule) · boxes coming in (Receiving, Are my orders all in?) · customers' dates (special orders, requests)
//   · events (Store calendar list, #/calendar/list) · bills and paydays · guests in the apartments · the owner's to-dos
//
// Who sees what:
//   Front desk, shift lead   who works when, boxes, customers' dates and events. No pay, bills, hours totals or to-dos.
//   Store manager            all of that plus bills, guests and what the week costs; moves shifts
//   Owner                    plus paydays, duties, private to-dos and the cost after the write-off
//
// Moving anything is a trial: it lives here (TRIAL) and nothing on the Schedule changes until Save. A date someone else
// sets (a bill, a vendor's delivery date, a guest) stays put and says why. No AI is used anywhere on this screen.
(function () {
  const A = window.SSApp,
    PC = window.SSPlanCost;
  if (!A || !PC) return;
  const { h, head, toast, money, isoDay, addDays, uid } = A;
  const S = () => A.state();
  const isMgr = () => A.RANK[A.tierHere()] >= A.RANK.manager;
  const isLead = () => A.RANK[A.tierHere()] >= A.RANK.lead;
  const isOwner = () => A.tierHere() === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const today = () => isoDay(new Date());
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dow = d => new Date(d + 'T12:00:00').getDay();
  const weekStart = d => addDays(d, -dow(d));
  const weekDays = wk => [...Array(7)].map((_, i) => addDays(wk, i));
  const shortDay = d => DOW[dow(d)] + ' ' + A.fmtDate(d).replace(/, \d{4}$/, '');
  const isDay = d => /^\d{4}-\d\d-\d\d$/.test(d || '');
  const first = n =>
    String(n || '')
      .replace(' (sample)', '')
      .trim()
      .split(/\s+/)[0] || 'Someone';
  const plain = n => String(n || '').replace(' (sample)', '');
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const hours = min => Math.round(min / 6) / 10;
  const pad = n => String(n).padStart(2, '0');
  const hhmm = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  const clock = t => {
    const m = PC.toMin(t),
      hh = Math.floor(m / 60) % 24;
    return (hh % 12 || 12) + (m % 60 ? ':' + pad(m % 60) : '') + (hh < 12 ? 'am' : 'pm');
  };
  const span = s => clock(s.start) + ' to ' + clock(s.end);
  const signed = n => (n < 0 ? '−' : '+') + money(Math.abs(n));
  const narrow = () => window.matchMedia('(max-width:760px)').matches;
  const P = () => window.SSShifts.plan;

  // ---------- positions: what someone does on a shift ----------
  const POSITIONS = {
    bookstore: ['Front desk', 'Shelves and stock', 'Receiving', 'Events'],
    retail: ['Front desk', 'Floor', 'Stock room', 'Events'],
    food: ['Counter', 'Kitchen', 'Floor', 'Dishes'],
    services: ['Front desk', 'On the job', 'Supplies', 'Office'],
  };
  function positions() {
    const x = S().shifts,
      own = x && x.positions && x.positions[S().site];
    return own && own.length ? own : POSITIONS[A.words().kind] || POSITIONS.retail;
  }
  // `can` on a team member lists the positions they work; no list yet means any.
  const canWork = (p, pos) => !p || !pos || !p.can || !p.can.length || p.can.includes(pos);

  // ---------- the trial: every move until Save ----------
  // shifts: {id: {date, start, end, who, pos}} changed fields · add: new shifts · del: {id: true}
  // items: {key: new date} · was: {id: the saved shift when it was first touched}, to notice another device's change
  const EMPTY = () => ({ site: S().site, shifts: {}, add: [], del: {}, items: {}, was: {} });
  let TRIAL = null,
    history = [];
  const trial = () => {
    if (!TRIAL || TRIAL.site !== S().site) {
      TRIAL = EMPTY();
      history = [];
    }
    return TRIAL;
  };
  const changes = () => {
    const t = trial();
    return [Object.keys(t.shifts), t.add, Object.keys(t.del), Object.keys(t.items)].reduce((n, l) => n + l.length, 0);
  };
  const remember = () => history.push(JSON.stringify(trial()));
  // the Sunday of the earliest planned change (a moved, added or removed shift, or a moved item)
  const trialWeek = () => {
    const t = trial(),
      byId = {};
    P()
      .sched()
      .forEach(x => (byId[x.id] = x));
    const ds = [
      ...Object.entries(t.shifts).map(([id, x]) => x.date || (byId[id] || {}).date),
      ...t.add.map(x => x.date),
      ...Object.keys(t.del).map(id => (byId[id] || {}).date),
      ...Object.values(t.items),
    ].filter(isDay);
    return ds.length ? weekStart(ds.sort()[0]) : '';
  };
  function stepBack() {
    if (history.length) TRIAL = JSON.parse(history.pop());
  }
  function clearTrial() {
    TRIAL = EMPTY();
    history = [];
  }
  const FIELDS = ['date', 'start', 'end', 'who', 'pos'];
  const pick = s => Object.fromEntries(FIELDS.map(k => [k, s[k] || null]));
  const same = (a, b) => FIELDS.every(k => (a[k] || null) === (b[k] || null));
  function planned(t) {
    t = t || trial();
    return P()
      .sched()
      .filter(s => !t.del[s.id])
      .map(s => (t.shifts[s.id] ? Object.assign({}, s, t.shifts[s.id]) : s))
      .concat(t.add);
  }
  const findShift = id => planned().find(s => s.id === id);
  function changeShift(id, patch, t) {
    t = t || trial();
    const added = t.add.find(s => s.id === id);
    if (added) return void Object.assign(added, patch);
    const saved = P()
      .sched()
      .find(s => s.id === id);
    if (!saved) return;
    if (!t.was[id]) t.was[id] = pick(saved);
    const next = Object.assign(pick(saved), t.shifts[id], patch);
    if (same(next, saved)) {
      delete t.shifts[id];
      delete t.was[id];
    } else t.shifts[id] = next;
  }
  function removeShift(id) {
    const t = trial();
    if (t.add.some(s => s.id === id)) t.add = t.add.filter(s => s.id !== id);
    else {
      const saved = P()
        .sched()
        .find(s => s.id === id);
      if (!saved) return;
      t.was[id] = t.was[id] || pick(saved);
      delete t.shifts[id];
      t.del[id] = true;
    }
  }

  // Why a shift can't go there (stop), or what to know about it (heads up).
  function check(s, all) {
    const p = P().person(s.who);
    if (s.date < today()) return { stop: 'That day is over. Fix hours already worked on Timesheets.' };
    if (P().pastLast(p, s.date)) return { stop: plain(s.who) + "'s last day is " + shortDay(p.leaving) + '.' };
    const minor = P().minorProblem(p, s, all);
    if (minor) return { stop: minor };
    const say = [];
    const clash = P().overlapOf(s, all);
    if (clash) say.push(plain(s.who) + ' is already on ' + shortDay(clash.date) + ', ' + span(clash) + '.');
    if (P().isClosed(s.date)) say.push(shortDay(s.date) + ' is marked closed.');
    if (p && !canWork(p, s.pos)) say.push(plain(s.who) + " isn't marked for " + s.pos + '.');
    const rest = s.who && P().restProblem(s.who, all, null, s.id);
    if (rest) say.push(plain(rest));
    return { say };
  }

  // ---------- everything that isn't a shift ----------
  // item: {key, date, time, layer, ic, t, sub, href, amt, move: d => save it, fixed: why it can't move}
  const LAYERS = [
    ['shifts', '👥', 'Shifts'],
    ['box', '📦', 'Coming in'],
    ['customer', '🛍️', 'Customers'],
    ['event', '🎉', 'Events'],
    ['bill', '💵', 'Bills and payday', 'manager'],
    ['guest', '🛏️', 'Guests', 'manager'],
    ['todo', '🧭', 'My to-dos', 'owner'],
  ];
  // fixp8 (p19): a store with no rentals has no Guests to show or hide
  const rentals = () =>
    !!(A.VIEWS.stays && A.viewOn('stays')) || !!(((S().stays || {})[S().site] || {}).inc || []).length;
  const layersHere = () =>
    LAYERS.filter(l => (!l[3] || (l[3] === 'owner' ? isOwner() : isMgr())) && (l[0] !== 'guest' || rentals()));
  const LKEY = 'ss-plancal-hidden';
  const hiddenLayers = () => {
    try {
      return JSON.parse(localStorage.getItem(LKEY)) || [];
    } catch (e) {
      return [];
    }
  };
  const shows = l => !hiddenLayers().includes(l);
  function toggleLayer(l) {
    const hid = hiddenLayers(),
      next = hid.includes(l) ? hid.filter(x => x !== l) : hid.concat(l);
    try {
      localStorage.setItem(LKEY, JSON.stringify(next));
    } catch (e) {}
  }

  function boxes(add) {
    const t0 = today(),
      late = d => (isDay(d) && d < t0 ? { date: t0, sub: 'Expected ' + shortDay(d) + ', not in yet' } : { date: d });
    (S().receiving || [])
      .filter(x => x.site === S().site && x.status === 'ordered')
      .forEach(x => {
        const l = late(x.eta);
        add({
          key: 'recv-' + x.id,
          date: l.date,
          layer: 'box',
          ic: '📦',
          t: x.ven + (x.ref ? ' (' + x.ref + ')' : ''),
          sub: l.sub || 'Expected in',
          href: isMgr() ? '#/receiving' : '#/checkin',
          fixed: isMgr() ? '' : 'A manager sets this date.',
          move: isMgr() ? d => (x.eta = d) : null,
          moved: 'This is the day you expect it. The vendor still ships when they ship.',
        });
      });
    const X = window.SSAllIn;
    if (X && X.expected && (A.viewOn('allin') || A.viewOn('checkin')))
      X.expected().forEach(x => {
        const l = x.delivered ? { date: t0, sub: 'Delivered, not checked in yet' } : late(x.eta),
          size = x.units || x.size;
        add({
          key: 'mail-' + x.sh.id,
          date: l.date,
          layer: 'box',
          ic: '📦',
          t: x.ven + (x.brand ? ': ' + x.brand : '') + (size ? ' (' + plural(size, 'item') + ')' : ''),
          sub: l.sub || 'On the way',
          href: '#/checkin',
          fixed: 'This date comes from the vendor.',
        });
      });
  }
  function customerDates(add) {
    const done = ['Picked up', 'Cancelled', 'Canceled', 'Refunded'];
    (((S().people || {}).customers || {})[S().site] || []).forEach(c =>
      (c.orders || [])
        .filter(o => isDay(o.needBy) && !done.includes(o.status))
        .forEach((o, i) =>
          add({
            key: 'cust-' + (o.id || c.id + '-' + i),
            date: o.needBy,
            layer: 'customer',
            ic: '🛍️',
            t: first(c.n) + ' needs ' + (o.item || 'their order'),
            sub: o.status || '',
            href: '#/pickup',
            fixed: 'This is the day the customer needs it.',
          }),
        ),
    );
    ((S().wants || {}).list || [])
      .filter(x => x.site === S().site && x.status === 'request')
      .forEach(x => {
        const d = x.hold ? x.holdUntil : x.needBy;
        if (!isDay(d)) return;
        const what = String(x.title || x.text || 'a request').slice(0, 70);
        add({
          key: 'want-' + x.id,
          date: d,
          layer: 'customer',
          ic: '🛍️',
          t: x.hold ? 'Hold ends: ' + what : (x.name ? first(x.name) + ' needs ' : 'Needed: ') + what,
          sub: x.hold && x.name ? 'For ' + first(x.name) : '',
          href: '#/pickup',
          fixed: x.hold ? 'Change a hold on Customer pickup.' : 'This is the day the customer needs it.',
        });
      });
  }
  function storeEvents(add, from, to) {
    const C = window.SSCalendar;
    if (!C) return;
    C.items(from, to).forEach(x =>
      add({
        key: 'cal-' + x.id,
        date: x.date,
        time: x.time,
        layer: 'event',
        ic: (C.KINDS[x.kind] || C.KINDS.other)[0],
        t: x.t,
        sub: x.note || '',
        href: '#/calendar/list',
        closed: x.kind === 'closed',
        fixed: x.fromEvents ? 'Change this one on Events.' : isLead() ? '' : 'A shift lead or manager can move this.',
        move:
          x.fromEvents || !isLead()
            ? null
            : d =>
                ((S().cal || []).find(y => y.id === x.id) || {}).date !== d &&
                (((S().cal || []).find(y => y.id === x.id) || {}).date = d),
      }),
    );
  }
  function billsAndPay(add, from, to) {
    if (!isMgr()) return;
    const B = window.SSBills;
    if (A.viewOn('cashflow') && A.billDates) {
      if (B && B.syncForecast) B.syncForecast();
      A.billDates(from, to).forEach((b, i) =>
        add({
          key: 'bill-' + b.d + '-' + i,
          date: b.d,
          layer: 'bill',
          ic: '💵',
          t: b.t,
          sub: b.amt ? money(b.amt) + ' due' : 'Due',
          amt: b.amt,
          href: A.VIEWS.bills && A.viewOn('bills') ? '#/bills' : '#/cashflow',
          fixed: 'The due date is set by who you owe. Change it where the bill is kept.',
        }),
      );
    }
    const PP = A.payPeriods;
    if (isOwner() && PP && PP.isSet && PP.isSet()) {
      const seen = new Set();
      for (let d = addDays(from, -45); d < to; d = addDays(d, 5)) {
        const pay = PP.payday(PP.periodOf(d));
        if (pay < from || pay >= to || seen.has(pay)) continue;
        seen.add(pay);
        add({
          key: 'payday-' + pay,
          date: pay,
          layer: 'bill',
          ic: '💵',
          t: 'Payday',
          sub: '',
          href: '#/payperiod',
          fixed: 'Payday follows your pay schedule.',
        });
      }
    }
  }
  function guests(add) {
    const st = (S().stays || {})[S().site];
    if (!isMgr() || !st) return;
    (st.inc || [])
      .filter(r => (r.kind || 'stay') === 'stay' && !r.cancelled && isDay(r.checkIn))
      .forEach(r => {
        const where =
            r.unit ||
            String(r.listing || 'the apartment')
              .split(/[:,–-]/)[0]
              .trim(),
          who = r.guest ? first(r.guest) : 'Guest',
          base = { layer: 'guest', ic: '🛏️', href: '#/stays', fixed: 'The guest booked this date.' };
        add({
          ...base,
          key: 'in-' + r.id,
          date: r.checkIn,
          t: who + ' arrives, ' + where,
          sub: 'Clean and stocked first',
        });
        if (isDay(r.checkOut))
          add({ ...base, key: 'out-' + r.id, date: r.checkOut, t: who + ' leaves, ' + where, sub: 'Turnover' });
      });
  }
  // fixp18 (p40 #7): a decision's look-back date ("You'll be reminded on Oct 1") shows on its day
  function lookBacks(add) {
    ((Array.isArray(S().decisions) && S().decisions) || [])
      .filter(x => x.site === S().site && x.status === 'decided' && isDay(x.reviewAt) && !x.outcome)
      .forEach(x =>
        add({
          key: 'dec-' + x.id,
          date: x.reviewAt,
          layer: 'todo',
          ic: '🔁',
          t: 'Look back: ' + (x.title || 'a decision'),
          sub: 'Decision',
          href: '#/decision/' + x.id,
          fixed: 'Change the look-back date on the decision.',
        }),
      );
  }
  function ownerJobs(add, from, to) {
    const D = window.SSDuties;
    if (!isOwner() || !D || !A.viewOn('duties')) return;
    const box = (S().duties || {})[S().site];
    ((box && box.todos) || [])
      .filter(x => !x.done && isDay(x.due))
      .forEach(x =>
        add({
          key: 'todo-' + x.id,
          date: x.due,
          layer: 'todo',
          ic: '🧭',
          t: x.t,
          sub: x.note || '',
          href: '#/duties',
          move: d => (x.due = d),
        }),
      );
    // Daily and weekly routines would bury everything else, so only monthly and rarer duties show here.
    D.duties()
      .filter(x => !['day', 'week'].includes(x.every))
      .forEach(x =>
        D.dueDates(x, from, addDays(to, -1)).forEach(d => {
          if (D.stateOf(x, d).st === 'open')
            add({
              key: 'duty-' + x.id + '-' + d,
              date: d,
              layer: 'todo',
              ic: '🧭',
              t: x.t,
              sub: 'Owner duty',
              href: '#/duties',
              fixed: 'This duty comes around on its own schedule.',
            });
        }),
      );
  }
  // Everything between two dates, with trial dates applied. `none` holds boxes on the way with no date yet.
  function gather(from, to) {
    const out = [],
      none = [],
      moved = trial().items;
    const add = x => {
      if (moved[x.key] && x.move) x = Object.assign(x, { date: moved[x.key], isMoved: true });
      if (!isDay(x.date)) return void (x.layer === 'box' && none.push(x));
      out.push(x);
    };
    // Something moved into or out of these dates still has to be found, so read a little wider than shown.
    const lo = addDays(from, -60),
      hi = addDays(to, 60);
    [
      boxes,
      customerDates,
      a => storeEvents(a, lo, hi),
      a => billsAndPay(a, from, to),
      guests,
      a => ownerJobs(a, from, to),
      a => isMgr() && lookBacks(a),
    ].forEach(read => {
      try {
        read(add);
      } catch (e) {
        console.error(e); // one area's odd record must not blank the whole calendar
      }
    });
    return {
      none,
      items: out
        .filter(x => x.date >= from && x.date < to)
        .sort((a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99'))),
    };
  }

  // ---------- the cost ----------
  let sales = 0, // what-if: usual sales up or down, %
    raise = 0; // what-if: everyone's pay up, $ an hour
  const cashBox = () => {
    const s = S();
    s.cashflow = s.cashflow || {};
    return (s.cashflow[S().site] = s.cashflow[S().site] || {});
  };
  const compRate = () => (cashBox().compRate != null ? +cashBox().compRate : PC.RATES.wc);
  // Dec 28 (a09): the rate in force on day (a raise can start later), today when not given
  const people = day =>
    P()
      .team()
      .map(p => ({ n: p.n, rate: +A.rateOn(p, day || today()) || 0, owner: p.tier === 'owner', p }));
  // Wages each person earned this calendar year before week wk: paid runs or the time clock, whichever is more, plus
  // shifts already on the schedule between now and then. The unemployment taxes stop at a yearly amount per person.
  function earnedBefore(wk) {
    const year = addDays(wk, 6).slice(0, 4),
      jan = year + '-01-01',
      t0 = today(),
      out = {},
      who = {};
    people().forEach(p => (who[p.n] = p.p));
    const pay = (n, min, d) => ((who[n] ? +A.rateOn(who[n], d) || 0 : 0) * min) / 60;
    P()
      .punches()
      .forEach(p => {
        const d = window.SSShifts.dayOf(p.in),
          n = window.SSShifts.whoOf(S().site, p);
        if (d >= jan && d < wk) out[n] = (out[n] || 0) + pay(n, window.SSShifts.minutesOf(p), d);
      });
    const run = {};
    ((isOwner() && (S().payroll || {}).runs) || [])
      .filter(r => r.status === 'paid' && r.site === S().site && String(r.payday).slice(0, 4) === year)
      .forEach(r => (r.rows || []).forEach(x => (run[x.id] = (run[x.id] || 0) + (+x.gross || 0))));
    P()
      .team()
      .forEach(p => (out[p.n] = Math.max(out[p.n] || 0, run[p.id] || 0)));
    P()
      .sched()
      .filter(s => s.who && s.date >= jan && s.date >= t0 && s.date < wk)
      .forEach(s => (out[s.who] = (out[s.who] || 0) + pay(s.who, PC.shiftMin(s), s.date)));
    return out;
  }
  let ytdFor = '',
    ytd = {};
  function cost(wk, shifts, up) {
    const key = wk + S().site + A.tierHere();
    if (ytdFor !== key) {
      ytd = earnedBefore(wk);
      ytdFor = key;
    }
    return PC.weekCost({
      shifts: shifts.filter(s => s.date >= wk && s.date < addDays(wk, 7)),
      people: people(wk),
      ytd,
      rates: A.payroll && A.payroll.RATES,
      sui: ((S().payroll || {}).settings || {}).sui,
      wc: compRate(),
      raise: up || 0,
    });
  }

  // ---------- drag: mouse at once, a finger after a short hold (so the page still scrolls) ----------
  const HOLD_MS = 260;
  let drag = null;
  const dropAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return el && el.closest('.pc [data-day]');
  };
  function dropPatch(cell) {
    const patch = { date: cell.dataset.day };
    if (drag.shift && cell.dataset.row != null) patch[cell.dataset.by] = cell.dataset.row || null;
    return patch;
  }
  function lift() {
    const r = drag.el.getBoundingClientRect(),
      g = drag.el.cloneNode(true);
    g.className += ' pcghost';
    g.style.width = r.width + 'px';
    g.setAttribute('aria-hidden', 'true');
    document.body.append(g);
    Object.assign(drag, { on: true, ghost: g, dx: drag.x - r.left, dy: drag.y - r.top });
    drag.el.classList.add('pclifted');
    const root = drag.el.closest('.pc');
    root.dataset.keepopen = 'pcdrag'; // a background sync waits until the drop (sync.js)
    drag.root = root;
    if (navigator.vibrate) navigator.vibrate(12);
    place();
    drag.tick = requestAnimationFrame(edgeScroll);
  }
  function place() {
    drag.ghost.style.transform = 'translate(' + (drag.x - drag.dx) + 'px,' + (drag.y - drag.dy) + 'px)';
    const cell = dropAt(drag.x, drag.y);
    if (cell === drag.cell) return;
    if (drag.cell) drag.cell.classList.remove('pcover', 'pcno');
    drag.cell = cell;
    if (!cell) return void preview(null);
    let bad = cell.dataset.day < today();
    if (drag.shift) {
      const s = Object.assign({}, findShift(drag.id), dropPatch(cell));
      bad = !!check(s, planned()).stop;
      preview(bad ? null : s);
    }
    cell.classList.add(bad ? 'pcno' : 'pcover');
  }
  // While a shift hovers over a day, the bar already says what dropping it there would cost.
  function preview(s) {
    const el = document.querySelector('.pcbar .pcif');
    if (!el || !isMgr()) return;
    if (!s) return void (el.textContent = '');
    const all = planned(),
      diff = cost(shownWeek(), all.filter(x => x.id !== s.id).concat(s)).total - cost(shownWeek(), all).total;
    el.textContent = Math.abs(diff) < 0.005 ? 'Drop here: same cost' : 'Drop here: ' + signed(diff);
  }
  // The green top bar and the cost bar stay on screen, so the board starts below them.
  function topEdge() {
    const top = document.querySelector('.top');
    return top && getComputedStyle(top).position === 'sticky' ? top.offsetHeight : 0;
  }
  function edgeScroll() {
    if (!drag || !drag.on) return;
    const near = 70,
      up = topEdge() + near - drag.y,
      down = drag.y - (innerHeight - near);
    if (up > 0 || down > 0) {
      window.scrollBy(0, up > 0 ? -up / 5 : down / 5);
      place();
    }
    drag.tick = requestAnimationFrame(edgeScroll);
  }
  function letGo(keep) {
    if (!drag) return;
    const d = drag;
    drag = null;
    clearTimeout(d.timer);
    if (!d.on) return;
    cancelAnimationFrame(d.tick);
    d.ghost.remove();
    d.el.classList.remove('pclifted');
    delete d.root.dataset.keepopen;
    if (d.cell) d.cell.classList.remove('pcover', 'pcno');
    justDragged = true;
    setTimeout(() => (justDragged = false), 60);
    if (keep && d.cell) drop(d, d.cell);
    else redraw();
  }
  let justDragged = false; // the click that follows a drop must not open the editor
  function drop(d, cell) {
    if (d.shift) {
      drag = d;
      const patch = dropPatch(cell);
      drag = null;
      return moveShift(d.id, patch);
    }
    moveItem(d.id, cell.dataset.day);
  }
  function moveShift(id, patch) {
    const s = Object.assign({}, findShift(id), patch);
    if (same(s, findShift(id))) return redraw();
    const c = check(s, planned());
    if (c.stop) {
      toast(c.stop);
      return redraw();
    }
    remember();
    changeShift(id, patch);
    if (c.say.length) toast(c.say.join(' '));
    redraw();
  }
  function moveItem(key, date) {
    const x = seen[key];
    if (!x || !x.move || !isDay(date) || date === x.date) return redraw();
    if (date < today()) {
      toast('That day is over. Pick today or later.');
      return redraw();
    }
    remember();
    trial().items[key] = date;
    if (x.moved) toast(x.moved);
    redraw();
  }
  function canDrag(el, id, shift) {
    el.classList.add('pcdrag');
    el.addEventListener('pointerdown', e => {
      if (e.button || drag) return;
      drag = {
        el,
        id,
        shift,
        x: e.clientX,
        y: e.clientY,
        x0: e.clientX,
        y0: e.clientY,
        touch: e.pointerType !== 'mouse',
      };
      if (drag.touch) drag.timer = setTimeout(() => drag && lift(), HOLD_MS);
    });
    el.addEventListener('contextmenu', e => e.preventDefault()); // a long press would open the browser's own menu
    return el;
  }
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.on) return place();
    const far = Math.hypot(drag.x - drag.x0, drag.y - drag.y0);
    if (drag.touch ? far > 10 : far > 5) drag.touch ? letGo(false) : lift();
  });
  document.addEventListener('pointerup', () => letGo(true));
  document.addEventListener('pointercancel', () => letGo(false));
  document.addEventListener('touchmove', e => drag && drag.on && e.preventDefault(), { passive: false });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (drag) letGo(false);
    else if (sheet) closeSheet(true);
  });

  // ---------- the editor: tap a shift (also the way in by keyboard or screen reader) ----------
  let sheet = null; // {id, before: the trial when it opened, item}
  function openShift(id) {
    sheet = { id, before: JSON.stringify(trial()) };
    redraw();
    focusSheet();
  }
  function openItem(key) {
    sheet = { item: key };
    redraw();
    focusSheet();
  }
  const focusSheet = () => {
    const el = document.querySelector('.pcsheet h2');
    if (el) el.focus();
  };
  function closeSheet(undo) {
    const s = sheet;
    sheet = null;
    if (s && s.before) {
      if (undo) TRIAL = JSON.parse(s.before);
      else if (s.before !== JSON.stringify(trial())) history.push(s.before);
    }
    redraw();
    const back = s && document.querySelector('.pc [data-id="' + CSS.escape(s.id || s.item) + '"]');
    if (back) back.focus();
  }
  function addShift(date, row, by) {
    const last = planned()
      .filter(s => s.date <= date)
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
      .pop();
    const before = JSON.stringify(trial()),
      s = { id: uid(), date, start: '10:00', end: '15:00', who: null, pos: null };
    if (last && last.end > last.start) Object.assign(s, { start: last.start, end: last.end });
    if (row) s[by] = row;
    trial().add.push(s);
    sheet = { id: s.id, before, isNew: true };
    redraw();
    focusSheet();
  }
  function shiftSheet() {
    const s = findShift(sheet.id);
    if (!s) return null;
    const team = P()
        .active()
        .filter(p => p.tier !== 'owner' || p.n === s.who),
      locked = s.date < today(),
      say = h('div', { 'aria-live': 'polite' }),
      startMin = PC.toMin(s.start),
      len = PC.shiftMin(s);
    const update = patch => {
      changeShift(sheet.id, patch);
      tell();
      redrawBoard();
    };
    const tell = () => {
      const now = findShift(sheet.id),
        all = planned(),
        c = check(now, all),
        was = JSON.parse(sheet.before),
        wk = weekStart(now.date),
        k = cost(wk, all),
        diff = k.total - cost(wk, planned(was)).total;
      say.replaceChildren(
        h('p', { class: 'pcsay' }, h('b', null, span(now)), ' · ' + hours(PC.shiftMin(now)) + ' h'),
        now.who
          ? h(
              'p',
              { class: 'small' },
              'This shift costs ' + money(k.byShift[now.id] || 0) + ' in full',
              Math.abs(diff) >= 0.005 ? ' · the week ' + signed(diff) : '',
            )
          : h('p', { class: 'small' }, "Open shift: it isn't in the total until someone is on it."),
        ...(c.stop ? [c.stop] : c.say || []).map(t => h('p', { class: 'msg err' }, t)),
      );
      done.disabled = !!c.stop && !locked;
    };
    const choose = (label, name, value, options) =>
      h(
        'label',
        { class: 'f' },
        label,
        h(
          'select',
          { disabled: locked, onchange: e => update({ [name]: e.target.value || null }) },
          options.map(([v, t]) => h('option', { value: v, selected: (value || '') === v || null }, t)),
        ),
      );
    const slide = (label, min, max, value, set) =>
      h(
        'label',
        { class: 'f' },
        label,
        h('input', { type: 'range', min, max, step: 15, value, disabled: locked, oninput: e => set(+e.target.value) }),
      );
    let from = startMin,
      long = len;
    // The schedule doesn't take shifts past midnight, so the two sliders stop at 11:45 pm together.
    const times = () => {
      long = Math.min(long, 1425 - from);
      update({ start: hhmm(from), end: hhmm(from + long) });
    };
    const dates = weekDays(weekStart(s.date)).concat(weekDays(addDays(weekStart(s.date), 7)));
    const done = h('button', { class: 'btn', type: 'button', onclick: () => closeSheet() }, 'Done');
    const box = h(
      'div',
      { class: 'card pcsheet', role: 'dialog', 'aria-label': 'Change a shift', 'data-keepopen': 'pcsheet' },
      h('h2', { tabindex: '-1' }, sheet.isNew ? 'New shift' : plain(s.who) || 'Open shift'),
      locked ? h('p', { class: 'msg' }, 'This day is over. Fix hours already worked on Timesheets.') : null,
      h(
        'div',
        { class: 'grid g3' },
        choose(
          'Day',
          'date',
          s.date,
          dates.filter(d => d >= today() || d === s.date).map(d => [d, shortDay(d)]),
        ),
        choose('Who', 'who', s.who, [['', 'Open shift']].concat(team.map(p => [p.n, plain(p.n)]))),
        choose(
          'Position',
          'pos',
          s.pos,
          [['', 'Any']].concat([...new Set(positions().concat(s.pos || []))].map(p => [p, p])),
        ),
      ),
      slide('Starts', 300, 1380, startMin, m => {
        from = m;
        times();
      }),
      slide('How long', 60, 720, len, m => {
        long = m;
        times();
      }),
      say,
      h(
        'div',
        { class: 'row' },
        done,
        h('button', { class: 'btn ghost', type: 'button', onclick: () => closeSheet(true) }, 'Cancel'),
        locked || sheet.isNew
          ? null
          : h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                onclick: () => {
                  removeShift(sheet.id);
                  closeSheet();
                },
              },
              'Remove this shift',
            ),
      ),
    );
    tell();
    return box;
  }
  function itemSheet() {
    const x = seen[sheet.item];
    if (!x) return null;
    return h(
      'div',
      { class: 'card pcsheet', role: 'dialog', 'aria-label': x.t, 'data-keepopen': 'pcsheet' },
      h('h2', { tabindex: '-1' }, x.ic + ' ' + x.t),
      h(
        'p',
        null,
        (isDay(x.date) ? shortDay(x.date) + (x.time ? ', ' + clock(x.time) : '') : 'No date yet') +
          (x.sub ? ' · ' + x.sub : ''),
      ),
      x.move
        ? h(
            'label',
            { class: 'f' },
            'Move it to',
            h('input', {
              type: 'date',
              value: x.date || '',
              min: today(),
              onchange: e => {
                const d = e.target.value;
                sheet = null;
                moveItem(x.key, d);
              },
            }),
          )
        : h('p', { class: 'small muted' }, x.fixed || ''),
      h(
        'div',
        { class: 'row' },
        A.VIEWS[x.href.slice(2).split('/')[0]] && A.viewOn(x.href.slice(2).split('/')[0])
          ? h('a', { class: 'btn sm', href: x.href, onclick: () => (sheet = null) }, 'Open it')
          : null,
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => closeSheet() }, 'Close'),
      ),
    );
  }

  // ---------- saving ----------
  function save() {
    const t = trial(),
      list = P().sched(),
      find = id => list.find(s => s.id === id),
      undo = [],
      lost = [],
      who = new Set();
    const touched = s => s && s.who && who.add(plain(s.who));
    // Another device may have changed a shift since it was moved here: leave theirs alone and say so.
    const fresh = id => {
      const s = find(id);
      if (s && same(s, t.was[id])) return s;
      lost.push(plain(t.was[id].who || 'An open shift') + ' ' + shortDay(t.was[id].date));
      return null;
    };
    const stops = Object.keys(t.shifts)
      .concat(t.add.map(s => s.id))
      .map(id => check(findShift(id), planned()).stop)
      .filter(Boolean);
    if (stops.length) return toast(stops[0]);
    Object.entries(t.shifts).forEach(([id, next]) => {
      const s = fresh(id);
      if (!s) return;
      const old = Object.assign({}, s);
      touched(old);
      Object.assign(s, next);
      if (!s.pos) delete s.pos;
      touched(s);
      undo.push(() => {
        const x = P()
          .sched()
          .find(y => y.id === id);
        if (x) Object.assign(x, pick(old));
      });
    });
    Object.keys(t.del).forEach(id => {
      const s = fresh(id);
      if (!s) return;
      touched(s);
      list.splice(list.indexOf(s), 1);
      undo.push(() => P().sched().push(s));
    });
    t.add.forEach(s => {
      const x = Object.assign({}, s);
      if (!x.pos) delete x.pos;
      list.push(x);
      touched(x);
      undo.push(() => {
        const l = P().sched(),
          i = l.findIndex(y => y.id === x.id);
        if (i >= 0) l.splice(i, 1);
      });
    });
    const now = {};
    // as far as the furthest move: more than 200 days ahead said Saved and moved nothing (stress test, Dec 24)
    const reach = Object.entries(t.items)
      .flatMap(([k, d]) => [d, before[k]])
      .filter(isDay)
      .concat(addDays(today(), 200))
      .sort();
    gather([addDays(today(), -60), reach[0]].sort()[0], reach[reach.length - 1]).items.forEach(x => (now[x.key] = x));
    Object.entries(t.items).forEach(([key, date]) => {
      const x = now[key];
      if (!x || !x.move) return;
      const old = before[key];
      x.move(date);
      if (isDay(old)) undo.push(() => x.move(old));
    });
    clearTrial();
    A.save();
    redraw();
    const names = [...who];
    A.undoToast(
      'Saved.' +
        (names.length ? ' Let them know: ' + names.join(', ') + '.' : '') +
        (lost.length ? ' Left alone, because someone else changed it first: ' + lost.join(', ') + '.' : ''),
      () => {
        undo.reverse().forEach(f => f());
        A.save();
        redraw();
      },
      15000,
    );
  }

  // ---------- the screen ----------
  let from = null, // first day shown: a Sunday (week) or the 1st (month)
    mode = 'week', // week | month
    by = 'who', // rows: who | pos
    root = null,
    seen = {}, // items on screen now, by key
    before = {}; // each moved item's saved date
  const shownWeek = () => from || weekStart(today());
  window.addEventListener('hashchange', e => {
    if (!/^#\/calendar/.test(location.hash)) {
      // fixp17 (p40 #10): planned changes are kept in this tab when you look elsewhere; say so once on the way out
      // fixp18 (p40 #6): it names the week and links to it, and coming back opens that week (not this one)
      const wk = TRIAL && changes() ? trialWeek() : '';
      if (wk && /#\/calendar/.test((e && e.oldURL) || ''))
        A.undoToast(
          plural(changes(), 'planned change') +
            ' kept on the Master calendar for the week of ' +
            A.fmtDate(wk) +
            ', not saved yet.',
          () => {
            location.hash = '#/calendar';
          },
          15000,
          'Open that week ›',
        );
      from = wk && mode === 'week' ? wk : null;
      sheet = null;
      sales = raise = 0;
    }
  });
  // fixp17 (p40 #2): a reload or closing the tab lost "Trying 3 changes" with no word: the browser asks first
  window.addEventListener('beforeunload', e => {
    if (TRIAL && TRIAL.site === S().site && changes()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  // a store tablet's next person doesn't inherit someone's planned moves
  document.addEventListener('ss-lock', () => clearTrial());
  function redraw() {
    if (!root || !root.isConnected) return;
    ytdFor = '';
    root.style.setProperty('--pctop', topEdge() + 6 + 'px');
    root.replaceChildren(...build().filter(Boolean));
  }
  // Keep the open editor (and the finger on its slider) while the board behind it changes.
  function redrawBoard() {
    const board = root.querySelector('.pcboard'),
      bar = root.querySelector('.pcbar'),
      panel = root.querySelector('.pccost');
    if (board) board.replaceWith(drawBoard());
    if (bar) bar.replaceWith(drawBar());
    if (panel) panel.replaceWith(costPanel());
  }

  function shiftChip(s, wide) {
    const t = trial(),
      changed = !!t.shifts[s.id] || t.add.includes(s),
      mine = !isMgr() && s.who === window.SSShifts.meName(),
      name = plain(s.who) || 'Open shift',
      label =
        wide === 'who'
          ? [h('b', null, clock(s.start) + '–' + clock(s.end)), s.pos]
          : [h('b', null, name), clock(s.start) + '–' + clock(s.end) + (wide ? '' : s.pos ? ' · ' + s.pos : '')];
    const el = h(
      isMgr() ? 'button' : 'div',
      {
        class: 'pcchip pcshift' + (s.who ? '' : ' open') + (changed ? ' changed' : '') + (mine ? ' mine' : ''),
        type: isMgr() ? 'button' : null,
        'data-id': s.id,
        'aria-label':
          name +
          ', ' +
          shortDay(s.date) +
          ', ' +
          span(s) +
          (s.pos ? ', ' + s.pos : '') +
          (changed ? ', not saved yet' : ''),
        onclick: isMgr() ? () => !justDragged && openShift(s.id) : null,
      },
      label[0],
      label[1] ? h('span', null, label[1]) : null,
    );
    return isMgr() && s.date >= today() ? canDrag(el, s.id, true) : el;
  }
  function itemChip(x) {
    seen[x.key] = x;
    if (!x.isMoved) before[x.key] = x.date;
    const el = h(
      'button',
      {
        class: 'pcchip pcitem ' + x.layer + (x.isMoved ? ' changed' : ''),
        type: 'button',
        'data-id': x.key,
        onclick: () => !justDragged && openItem(x.key),
      },
      h('span', { 'aria-hidden': 'true' }, x.ic),
      h(
        'span',
        { class: 'pct' },
        (x.time ? clock(x.time) + ' ' : '') + x.t,
        x.amt ? h('small', null, money(x.amt)) : null,
      ),
    );
    return x.move ? canDrag(el, x.key, false) : el;
  }
  const plusFor = (d, row, label) =>
    isMgr() && d >= today()
      ? h(
          'button',
          {
            class: 'pcplus',
            type: 'button',
            'aria-label': 'Add a shift ' + shortDay(d) + label,
            onclick: () => addShift(d, row, by),
          },
          // fixp10 (p21): the text names it too ("+" alone read as "+" x 50)
          h('span', { 'aria-hidden': 'true' }, '+'),
          h('span', { class: 'sr' }, 'Add a shift ' + shortDay(d) + label),
        )
      : null;
  const cellClass = d =>
    'pccell' + (d === today() ? ' now' : '') + (d < today() ? ' past' : '') + (P().isClosed(d) ? ' shut' : '');

  // Tablet and computer: a row per person (or position), a column per day.
  function weekGrid(days, items, shifts, k) {
    const byDay = d => items.filter(x => x.date === d);
    const grid = h('div', { class: 'pcgrid', role: 'group', 'aria-label': 'The week' });
    grid.append(
      h(
        'div',
        { class: 'pcrow pchead' },
        h('div', { class: 'pcname' }, ''),
        days.map(d =>
          h(
            'div',
            { class: cellClass(d) },
            h('b', null, DOW[dow(d)]),
            ' ' + +d.slice(8),
            P().isClosed(d) ? h('small', null, ' closed') : null,
            dayFlag(d) ? h('small', { class: 'pcflag' }, ' ' + dayFlag(d)) : null,
          ),
        ),
      ),
      h(
        'div',
        { class: 'pcrow' },
        h('div', { class: 'pcname' }, h('b', null, 'What’s on')),
        days.map(d => h('div', { class: cellClass(d), 'data-day': d }, byDay(d).map(itemChip))),
      ),
    );
    if (!shows('shifts')) return grid;
    const me = window.SSShifts.meName(),
      used = new Set(shifts.map(s => s[by] || ''));
    let rows;
    if (by === 'pos')
      rows = positions()
        .concat([...used].filter(p => p && !positions().includes(p)))
        .map(p => [p, p]);
    else
      rows = P()
        .team()
        .filter(p => used.has(p.n) || (isMgr() && p.tier !== 'owner' && P().active().includes(p)))
        .sort((a, b) => (b.n === me) - (a.n === me))
        .map(p => [p.n, plain(p.n)]);
    if (used.has('') || isMgr()) rows.push(['', by === 'pos' ? 'Any position' : 'Open shifts']);
    rows.forEach(([row, name]) => {
      const w = k && by === 'who' && k.byWho[row];
      grid.append(
        h(
          'div',
          { class: 'pcrow' },
          h(
            'div',
            { class: 'pcname' },
            h('b', null, name),
            w ? h('small', null, hours(w.min) + ' h · ' + (w.owner ? 'no wage' : money(w.total))) : null,
            w && w.otMin ? h('span', { class: 'chip amber' }, hours(w.otMin) + ' h overtime') : null,
          ),
          days.map(d =>
            h(
              'div',
              { class: cellClass(d), 'data-day': d, 'data-row': row, 'data-by': by },
              shifts.filter(s => s.date === d && (s[by] || '') === row).map(s => shiftChip(s, by)),
              // someone already on that day needs no +, which keeps ten people on one screen
              by === 'who' && row && shifts.some(s => s.date === d && s.who === row)
                ? null
                : plusFor(d, row, ', ' + name),
            ),
          ),
        ),
      );
    });
    if (k)
      grid.append(
        h(
          'div',
          { class: 'pcrow pcfoot' },
          h('div', { class: 'pcname' }, h('b', null, 'Full cost')),
          days.map(d => h('div', { class: cellClass(d) }, k.byDay[d] ? money(k.byDay[d]) : '–')),
        ),
      );
    return grid;
  }
  // Phone: one day under another; hold a shift and drag it to another day, tap it to change who, when or what.
  function dayList(days, items, shifts, k) {
    return h(
      'div',
      { class: 'pcdays' },
      days.map(d => {
        const on = shows('shifts') ? shifts.filter(s => s.date === d) : [],
          its = items.filter(x => x.date === d);
        return h(
          'section',
          { class: 'pcday ' + cellClass(d), 'data-day': d, 'aria-label': shortDay(d) },
          h(
            'h3',
            null,
            d === today() ? 'Today, ' + shortDay(d) : shortDay(d),
            P().isClosed(d) ? h('span', { class: 'chip grey' }, 'Closed') : null,
            dayFlag(d) ? h('span', { class: 'chip calm pcflag' }, dayFlag(d)) : null,
            k && k.byDay[d] ? h('span', { class: 'pcdaycost' }, money(k.byDay[d])) : null,
          ),
          its.map(itemChip),
          on.map(s => shiftChip(s, '')),
          !its.length && !on.length ? h('p', { class: 'small muted' }, 'Nothing on') : null,
          plusFor(d, '', ''),
        );
      }),
    );
  }
  function monthGrid(items, shifts, start) {
    const d0 = weekStart(start),
      cells = [...Array(42)]
        .map((_, i) => addDays(d0, i))
        .filter((d, i, all) => all[i - (i % 7)].slice(0, 7) <= start.slice(0, 7));
    const room = narrow() ? 2 : 4;
    return h(
      'div',
      { class: 'pcmonth', role: 'group', 'aria-label': 'The month' },
      DOW.map(n => h('div', { class: 'pcdow' }, n)),
      cells.map(d => {
        const its = items.filter(x => x.date === d),
          on = shows('shifts') ? new Set(shifts.filter(s => s.date === d && s.who).map(s => s.who)).size : 0;
        return h(
          'div',
          { class: cellClass(d) + (d.slice(0, 7) === start.slice(0, 7) ? '' : ' other'), 'data-day': d },
          h(
            'button',
            {
              class: 'pcnum',
              type: 'button',
              'aria-label': 'Open the week of ' + shortDay(d),
              onclick: () => {
                mode = 'week';
                from = weekStart(d);
                redraw();
              },
            },
            String(+d.slice(8)),
          ),
          dayFlag(d) ? h('small', { class: 'pcflag' }, dayFlag(d)) : null,
          its.slice(0, room).map(itemChip),
          its.length > room ? h('small', null, '+' + (its.length - room) + ' more') : null,
          on ? h('small', { class: 'pcon' }, on + ' working') : null,
        );
      }),
    );
  }

  const monthStart = () => shownWeek().slice(0, 8) + '01';
  const range = () =>
    mode === 'month'
      ? [weekStart(monthStart()), addDays(weekStart(monthStart()), 42)]
      : [shownWeek(), addDays(shownWeek(), 7)];
  function drawBoard() {
    const [lo, hi] = range(),
      all = planned()
        .filter(s => s.date >= lo && s.date < hi)
        .sort((a, b) => a.start.localeCompare(b.start)),
      g = gather(lo, hi),
      items = g.items.filter(x => shows(x.layer)),
      k = isMgr() && mode === 'week' ? cost(shownWeek(), planned(), raise) : null;
    const board = h('div', { class: 'pcboard' });
    if (mode === 'month') board.append(monthGrid(items, all, monthStart()));
    else board.append((narrow() ? dayList : weekGrid)(weekDays(shownWeek()), items, all, k));
    if (g.none.length && shows('box'))
      board.append(h('div', { class: 'pcnone' }, h('b', null, 'On the way, no date yet'), g.none.map(itemChip)));
    return board;
  }

  // What the plan leaves out: days nobody is on, boxes with no one to open them, short notice.
  function warnings() {
    if (mode !== 'week' || !isMgr()) return null;
    const days = weekDays(shownWeek()).filter(d => d >= today()),
      all = planned(),
      on = d => all.filter(s => s.date === d && s.who),
      items = gather(shownWeek(), addDays(shownWeek(), 7)).items,
      say = [];
    const empty = P()
      .openDays(days)
      .filter(d => !on(d).length && !items.some(x => x.closed && x.date === d));
    if (empty.length) say.push('Nobody is on ' + empty.map(shortDay).join(', ') + '.');
    days
      .filter(d => !on(d).length && items.some(x => x.layer === 'box' && x.date === d))
      .forEach(d => say.push('A box is due ' + shortDay(d) + ' with nobody here to take it in.'));
    const t = trial(),
      soon = [
        ...new Set(
          all
            .filter(s => s.who && (t.shifts[s.id] || t.add.includes(s)) && s.date < addDays(today(), 14))
            .map(s => first(s.who)),
        ),
      ];
    if (soon.length) say.push('Less than two weeks’ notice for ' + soon.join(', ') + '. Ask before you save.');
    return say.length
      ? h(
          'div',
          { class: 'msg err', role: 'status' },
          say.map(x => h('p', null, x)),
        )
      : null;
  }

  function drawBar() {
    const n = changes();
    const bar = h('div', { class: 'pcbar' + (n ? ' trying' : ''), role: 'status' });
    if (!isMgr() && !n) {
      bar.hidden = true;
      return bar;
    }
    const wk = shownWeek(),
      k = isMgr() ? cost(wk, planned(), raise) : null,
      diff = k ? k.total - cost(wk, P().sched()).total : 0;
    bar.append(
      h(
        'div',
        { class: 'pcsum' },
        k ? h('b', { class: 'pctotal' }, money(k.total)) : null,
        h(
          'span',
          { class: 'small' },
          k ? 'full cost of this week' + (Math.abs(diff) >= 0.005 ? ', ' + signed(diff) : '') : '',
        ),
        h('span', { class: 'small pcif' }),
      ),
    );
    if (n)
      bar.append(
        h(
          'div',
          { class: 'row' },
          h('span', { class: 'chip amber' }, 'Trying ' + plural(n, 'change')),
          h('button', { class: 'btn sm', type: 'button', onclick: save }, 'Save'),
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              disabled: !history.length,
              onclick: () => {
                stepBack();
                redraw();
              },
            },
            'Undo',
          ),
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: () => {
                remember();
                TRIAL = EMPTY();
                redraw();
              },
            },
            'Put all back',
          ),
        ),
      );
    return bar;
  }

  function costPanel() {
    const wk = shownWeek(),
      box = h('section', { class: 'card pccost', 'aria-label': 'What this week costs' });
    const draw = () => {
      const k = cost(wk, planned(), raise),
        was = cost(wk, P().sched()),
        c = A.cashNumbers ? A.cashNumbers() : { sales: 0, restockPct: 55 },
        bills = gather(wk, addDays(wk, 7)).items.reduce((a, x) => a + (x.layer === 'bill' ? +x.amt || 0 : 0), 0),
        ly = lastYearWeek(wk), // fixp17 (p40 #6): a holiday week reads last year's same week, not a usual week
        usual = (ly ? ly.net : c.sales) * (1 + sales / 100),
        need = PC.salesNeeded(k.total + bills, c.restockPct),
        left = usual * (1 - c.restockPct / 100) - k.total - bills;
      const line = (label, now, then, hint) =>
        h(
          'tr',
          null,
          h('th', { scope: 'row' }, label, hint ? h('small', null, hint) : null),
          h('td', null, money(now)),
          h('td', { class: 'pcdiff' }, Math.abs(now - then) >= 0.005 ? signed(now - then) : ''),
        );
      const Rp = window.Ripple,
        after = isOwner() && Rp && Rp.taxRate ? k.total * (1 - Rp.taxRate(Rp.DEFAULTS).all) : 0;
      out.replaceChildren(
        ...[
          h(
            'table',
            { class: 'pctable' },
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                h('th', null, h('span', { class: 'sr' }, 'Part')),
                h('th', null, 'Plan'),
                h('th', null, 'Change'),
              ),
            ),
            h(
              'tbody',
              null,
              line('Wages', k.wages, was.wages, hours(k.min) + ' hours'),
              line(
                'Overtime extra',
                k.otExtra,
                was.otExtra,
                k.otMin ? hours(k.otMin) + ' hours past 40' : 'nobody past 40 hours',
              ),
              line('Social Security and Medicare', k.fica, was.fica, 'your 7.65% on top of wages'),
              line('Unemployment taxes', k.unemployment, was.unemployment, 'highest early in the year'),
              line("Workers' comp", k.wc, was.wc, 'about ' + money(compRate()) + ' per $100 of pay'),
            ),
            h('tfoot', null, line('Full cost', k.total, was.total)),
          ),
          k.noRate.length
            ? h(
                'p',
                { class: 'msg err' },
                'No pay rate for ' + k.noRate.map(plain).join(', ') + ', so their hours count as $0. ',
                h('a', { href: '#/team' }, 'Add it on Team'),
              )
            : null,
          k.open.n
            ? h(
                'p',
                { class: 'msg' },
                plural(k.open.n, 'open shift') +
                  ' (' +
                  hours(k.open.min) +
                  ' h) not in the total. Filling ' +
                  (k.open.n === 1 ? 'it' : 'them') +
                  ' adds about ' +
                  money(k.open.about) +
                  '.',
              )
            : null,
          h('h3', null, 'Can the week carry it?'),
          bills ? h('p', null, 'Bills due this week: ', h('b', null, money(bills)), '.') : null,
          usual > 0
            ? h(
                'p',
                null,
                'Sales needed to cover people' + (bills ? ', bills' : '') + ' and restocking: ',
                h('b', null, money(need)),
                ly
                  ? '. The same week last year brought in about ' +
                      money(usual) +
                      (sales ? ' (with your what-if)' : '') +
                      ', so labor is '
                  : '. A usual week brings in about ' + money(usual) + ', so labor is ',
                h('b', null, Math.round((k.total / usual) * 100) + '%'),
                ' of sales and ',
                h('b', null, left >= 0 ? money(left) + ' is left' : 'you are ' + money(-left) + ' short'),
                '.',
              )
            : h(
                'p',
                null,
                'Type your usual sales on ',
                h('a', { href: '#/cashflow' }, 'Can I pay my bills?'),
                ' to see if the week covers this.',
              ),
          after
            ? h(
                'p',
                { class: 'small' },
                'Pay is a write-off. After the income tax it saves, this week costs you about ' +
                  money(after) +
                  ' if the year makes a profit.',
              )
            : null,
        ].filter(Boolean),
      );
    };
    const slider = (label, min, max, step, value, text, set) => {
      const o = h('output', null, text(value));
      return h(
        'label',
        { class: 'f' },
        h('span', null, label + ': ', o),
        h('input', {
          type: 'range',
          min,
          max,
          step,
          value,
          oninput: e => {
            o.textContent = text(+e.target.value);
            set(+e.target.value);
            draw();
            const b = root.querySelector('.pcbar');
            if (b) b.replaceWith(drawBar());
          },
        }),
      );
    };
    const out = h('div', { class: 'grid' });
    draw();
    box.append(
      h('h2', null, 'What this week costs'),
      out,
      h(
        'details',
        null,
        h('summary', null, 'What if pay or sales change?'),
        h(
          'div',
          { class: 'grid' },
          slider(
            'Everyone’s pay',
            0,
            5,
            0.25,
            raise,
            x => (x ? '+' + money(x) + ' an hour' : 'as it is'),
            x => (raise = x),
          ),
          slider(
            'Sales',
            -50,
            50,
            5,
            sales,
            x => (x ? (x > 0 ? '+' : '−') + Math.abs(x) + '%' : 'a usual week'),
            x => (sales = x),
          ),
          slider(
            "Workers' comp, per $100 of pay",
            0,
            10,
            0.1,
            compRate(),
            x => money(x),
            x => {
              cashBox().compRate = x;
              A.save();
            },
          ),
          h(
            'p',
            { class: 'small muted' },
            'Pay and sales here are only a what-if. The workers’ comp rate is kept: copy it from your policy.',
          ),
        ),
      ),
      h(
        'p',
        { class: 'small muted' },
        'A planning estimate at ' +
          ((window.Ripple && window.Ripple.RATES.year) || 'this year’s') +
          ' tax rates, as if every shift is worked as written with breaks paid. Your own hours show no wage.',
      ),
    );
    return box;
  }

  function positionsCard() {
    const names = h('input', { type: 'text', value: positions().join(', '), maxlength: '200' });
    const x = S().shifts;
    return h(
      'details',
      { class: 'card' },
      h('summary', null, 'Positions, and who can work them'),
      h('label', { class: 'f' }, 'Positions at this store, with commas between', names),
      h(
        'button',
        {
          class: 'btn ghost sm',
          type: 'button',
          onclick: () => {
            const list = [
              ...new Set(
                names.value
                  .split(',')
                  .map(t => t.trim().slice(0, 30))
                  .filter(Boolean),
              ),
            ].slice(0, 12);
            x.positions = x.positions || {};
            x.positions[S().site] = list;
            A.save();
            toast(list.length ? 'Positions saved' : 'Back to the usual positions');
            redraw();
          },
        },
        'Save positions',
      ),
      h(
        'p',
        { class: 'small muted' },
        'Tick what each person can do. Nobody ticked means they can do any of it. You get a heads-up, never a block.',
      ),
      P()
        .active()
        .filter(p => p.tier !== 'owner')
        .map(p =>
          h(
            'fieldset',
            { class: 'pccan' },
            h('legend', null, plain(p.n)),
            positions().map(pos =>
              h(
                'label',
                { class: 'checkrow' },
                h('input', {
                  type: 'checkbox',
                  checked: (p.can || []).includes(pos),
                  onchange: e => {
                    p.can = (p.can || []).filter(q => q !== pos).concat(e.target.checked ? pos : []);
                    A.save();
                  },
                }),
                pos,
              ),
            ),
          ),
        ),
    );
  }

  function build() {
    seen = {};
    const month = mode === 'month',
      at = month ? monthStart() : shownWeek();
    const go = n => {
      if (month) {
        const d = new Date(at + 'T12:00:00');
        d.setMonth(d.getMonth() + n);
        from = isoDay(d);
      } else from = addDays(at, 7 * n);
      redraw();
    };
    const seg = (label, on, fn) =>
      h(
        'button',
        {
          type: 'button',
          'aria-pressed': String(on),
          onclick: () => {
            fn();
            redraw();
          },
        },
        label,
      );
    const title = month
      ? new Date(at + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : 'Week of ' + A.fmtDate(at).replace(/, \d{4}$/, '');
    const word = month ? 'month' : 'week';
    return [
      h(
        'div',
        { class: 'pctools' },
        h(
          'div',
          { class: 'weeknav' },
          h(
            'button',
            { class: 'btn quiet sm', type: 'button', 'aria-label': 'Earlier ' + word, onclick: () => go(-1) },
            '‹',
          ),
          h('b', null, title),
          h(
            'button',
            { class: 'btn quiet sm', type: 'button', 'aria-label': 'Later ' + word, onclick: () => go(1) },
            '›',
          ),
        ),
        h(
          'div',
          { class: 'seg' },
          seg('Week', !month, () => {
            mode = 'week';
            from = month && at.slice(0, 7) === today().slice(0, 7) ? null : weekStart(at);
          }),
          seg('Month', month, () => (mode = 'month')),
        ),
        // fixp17 (p40 #6): next November was 11 taps of › away
        h(
          'label',
          { class: 'pcjump small' },
          'Jump to ',
          h('input', {
            type: 'date',
            'aria-label': 'Jump to a date',
            onchange: e => {
              const d = e.target.value;
              if (!isDay(d)) return;
              from = month ? d.slice(0, 8) + '01' : weekStart(d);
              redraw();
            },
          }),
        ),
        !month && !narrow()
          ? h(
              'div',
              { class: 'seg' },
              seg('By person', by === 'who', () => (by = 'who')),
              seg('By position', by === 'pos', () => (by = 'pos')),
            )
          : null,
      ),
      h(
        'div',
        { class: 'chips', role: 'group', 'aria-label': 'Show on the calendar' },
        layersHere().map(([id, ic, t]) =>
          h(
            'button',
            {
              class: 'chip',
              type: 'button',
              'aria-pressed': String(shows(id)),
              onclick: () => {
                toggleLayer(id);
                redraw();
              },
            },
            ic + ' ' + t,
          ),
        ),
      ),
      month && isMgr() && !changes() ? null : drawBar(),
      drawBoard(),
      warnings(),
      sheet ? (sheet.item ? itemSheet() : shiftSheet()) : null,
      isMgr() && !month ? costPanel() : null,
      isMgr() ? positionsCard() : null,
      isMgr() && A.viewOn('season')
        ? h('p', null, h('a', { href: '#/season' }, 'Last holiday season: busiest weeks, days and hours ›'))
        : null,
      isLead()
        ? h(
            'p',
            null,
            h(
              'a',
              { href: '#/calendar/list' },
              'Add an event, a visit or a closed day, or bring in another calendar ›',
            ),
          )
        : null,
    ];
  }
  function view(v) {
    v.classList.add('pcwide');
    v.append(
      head(
        A.site().name,
        isMgr() ? 'Master calendar' : 'What’s coming up',
        isMgr()
          ? 'Drag a shift to another day or person (or tap it to change its day and person) and watch the full cost change. Nothing is real until you press Save.'
          : 'Who’s working, what’s arriving and what’s on.' + (isLead() ? ' Hold an event to move it.' : ''),
      ),
    );
    root = h('div', { class: 'pc' });
    v.append(root);
    if (isMgr() && A.loadShopSales) A.loadShopSales();
    return window.SSShifts.ensure().then(redraw);
  }
  // ---------- Last holiday season (#/season) ----------
  // fixp17 (p40 #1, #6): planning next Nov–Dec starts from last year's: sales by week and weekday for Nov 15 to Dec 31,
  // the 10 busiest days, the same weeks the year before, and who was on the clock by hour (time clock punches).
  // Sales come from Shopify's days when connected, else the days typed on Today's sales. Owner and managers.
  const SEASON_FROM = '-11-15',
    SEASON_TO = '-12-31';
  const fourthThu = y => {
    const d = new Date(y, 10, 1, 12);
    return y + '-11-' + pad(1 + ((4 - d.getDay() + 7) % 7) + 21);
  };
  // fixp17 (p40 #6): the retail days a store plans around, flagged on the Master calendar
  const FLAGS = ['Thanksgiving', 'Black Friday', 'Small Business Saturday'];
  const dayFlag = d => {
    const t = /-11-2[2-9]$|-11-30$|-12-01$/.test(d) ? retailTag(d) : '';
    return FLAGS.includes(t) ? t : '';
  };
  // the retail days a bookstore plans around
  function retailTag(d) {
    const y = +d.slice(0, 4),
      tg = fourthThu(y);
    if (d === tg) return 'Thanksgiving';
    if (d === addDays(tg, 1)) return 'Black Friday';
    if (d === addDays(tg, 2)) return 'Small Business Saturday';
    if (d === y + '-12-24') return 'Christmas Eve';
    return A.holidayName ? A.holidayName(d) : '';
  }
  // fixp18 (p40 #5): the busiest-days list also names the last Saturday before Christmas and the day after Christmas
  const seasonTag = d => {
    const y = d.slice(0, 4),
      xmas = new Date(y + '-12-25T12:00:00'),
      sat = addDays(y + '-12-25', -((xmas.getDay() + 1) % 7 || 7));
    return (
      retailTag(d) ||
      (d === sat ? 'Super Saturday (last Saturday before Christmas)' : d === y + '-12-26' ? 'Day after Christmas' : '')
    );
  };
  const salesCache = {},
    shopHad = new Set(); // the days that came from Shopify, to name the source
  // {day: sales} from `from` up to (not including) `to`: Shopify's days, then typed days Shopify doesn't have
  async function daySales(from, to) {
    const key = S().site + from + to;
    if (salesCache[key] && Date.now() - salesCache[key].at < 120000) return salesCache[key].out;
    const out = {},
      D = A.daySales;
    if (A.demo) {
      if (D && D.demoShop && D.demoShop())
        for (let d = from; d < to; d = addDays(d, 1)) {
          const n = A.demoSales(d, addDays(d, 1)).net;
          if (n) ((out[d] = n), shopHad.add(d));
        }
    } else if (A.sb && (!A.shopHere || A.shopHere(S().site))) {
      // fixp18 (security): the server gives at most 1,000 rows a read, so read them in pages of 1,000, in order.
      // A page that fails means the totals would be too low: none are shown (out.failed), and nothing is kept.
      const got = [];
      try {
        for (let page = 0; ; page++) {
          if (page >= 200) throw new Error('too many');
          const r = await A.sb
            .from('shopify_order_lines')
            .select('day,net')
            .gte('day', from)
            .lt('day', to)
            .eq('cancelled', false)
            .order('line_id')
            .range(page * 1000, page * 1000 + 999);
          if (r.error || !r.data) throw r.error || new Error('no rows');
          got.push(...r.data);
          if (r.data.length < 1000) break;
        }
      } catch (e) {
        Object.defineProperty(out, 'failed', { value: true });
        return out;
      }
      got.forEach(x => {
        const d = String(x.day).slice(0, 10);
        out[d] = (out[d] || 0) + (+x.net || 0);
        shopHad.add(d);
      });
    }
    if (D && D.typed)
      D.typed(from, to, S().site).forEach(x => {
        if (out[x.d] == null && +x.net) out[x.d] = +x.net;
      });
    salesCache[key] = { at: Date.now(), out };
    return out;
  }
  const seasonYear = () => {
    const t = today(),
      y = +t.slice(0, 4);
    return t >= y + SEASON_TO ? y : y - 1;
  };
  // people on the clock, by hour of the day, over the season's worked days (from the time clock)
  function clockByHour(from, to) {
    const SH = window.SSShifts,
      hrs = {},
      days = new Set(),
      most = {};
    P()
      .punches()
      .forEach(p => {
        if (!p.in || !p.out || (SH.staleOpen && SH.staleOpen(p))) return;
        const a = new Date(p.in),
          b = new Date(p.out),
          d = SH.dayOf(p.in);
        if (d < from || d >= to || !(b > a) || b - a > 16 * 36e5) return;
        days.add(d);
        for (let t = new Date(a); t < b; t = new Date(t.getTime() + 15 * 6e4)) {
          const hh = t.getHours(),
            k = d + ' ' + hh;
          hrs[hh] = (hrs[hh] || 0) + 0.25;
          most[k] = (most[k] || 0) + 0.25;
        }
      });
    const top = {};
    Object.entries(most).forEach(([k, n]) => {
      const hh = +k.split(' ')[1];
      top[hh] = Math.max(top[hh] || 0, Math.round(n));
    });
    return {
      days: days.size,
      list: [...days].sort(),
      rows: Object.keys(hrs)
        .map(Number)
        .sort((x, y) => x - y)
        .map(hh => ({ hh, avg: hrs[hh] / days.size, most: top[hh] || 0 })),
    };
  }
  const hourSay = hh => (hh % 12 || 12) + (hh < 12 ? ' AM' : ' PM');
  async function seasonView(v) {
    v.append(
      head(
        A.site().name,
        'Last holiday season',
        'Nov 15 to Dec 31: which weeks, weekdays and days were busiest, and how many people were on the clock. Start next season’s plan here.',
      ),
    );
    if (!isMgr())
      return v.append(A.needLevel ? A.needLevel('manager', 'Last holiday season') : h('p', null, 'For managers.'));
    const y = seasonYear(),
      from = y + SEASON_FROM,
      to = addDays(y + SEASON_TO, 1),
      wait = h('p', { class: 'muted' }, 'Adding up ' + y + '…');
    v.append(wait);
    await window.SSShifts.ensure();
    const [now, before] = await Promise.all([
      daySales(addDays(weekStart(from), 0), to),
      daySales(addDays(weekStart(from), -364), addDays(to, -364)),
    ]);
    wait.remove();
    const failed = now.failed || before.failed;
    if (failed)
      v.append(
        h(
          'div',
          { class: 'card', role: 'status' },
          h('h2', null, 'Could not read all of Shopify’s sales'),
          h(
            'p',
            null,
            'Part of the sales did not arrive, so no totals are shown: they would be too low. Check the internet and try again.',
          ),
          h(
            'div',
            { class: 'row' },
            h('button', { class: 'btn ghost', type: 'button', onclick: () => A.route() }, 'Try again'),
          ),
        ),
      );
    // The year run: in October nothing said when to hire or how much to buy, and this screen hid at the foot of the
    // Calendar. The plan leads now, worked back from Black Friday: an ad up 5 weeks before, hired 2 weeks before.
    const nextY = y + (today() > y + SEASON_TO ? 1 : today() < y + SEASON_FROM ? 0 : 1),
      bf = addDays(fourthThu(nextY), 1),
      say = d => A.fmtDate(d).replace(/, \d{4}$/, ''),
      cash = A.cashNumbers ? A.cashNumbers() : null,
      pct = cash && +cash.restockPct > 0 ? +cash.restockPct : 0,
      sold = failed
        ? 0
        : Object.keys(now)
            .filter(d => d >= from && d < to)
            .reduce((a, d) => a + now[d], 0);
    if (sold > 0 && bf > today())
      v.append(
        h(
          'div',
          { class: 'card seasonplan' },
          h('h2', null, 'Plan the ' + nextY + ' holidays'),
          h(
            'ol',
            { class: 'small' },
            h(
              'li',
              null,
              h('b', null, 'People: '),
              'put the ad up by ' +
                say(addDays(bf, -35)) +
                ' and hire by ' +
                say(addDays(bf, -14)) +
                ', so there are 2 weeks to train before Black Friday (' +
                say(bf) +
                '). ',
              A.viewOn('ripple') ? h('a', { href: '#/ripple/hire.seasonal' }, 'What the help costs ›') : null,
            ),
            h(
              'li',
              null,
              h('b', null, 'Stock: '),
              'Nov 15 to Dec 31 of ' +
                y +
                ' sold ' +
                money(sold) +
                '. ' +
                (pct
                  ? 'At your ' +
                    pct +
                    '% cost of stock, that took about ' +
                    money(Math.round((sold * pct) / 100)) +
                    ' of stock. '
                  : '') +
                'Order it in October and early November. ',
              A.viewOn('buybudget') ? h('a', { href: '#/buybudget' }, 'Buying budget ›') : null,
            ),
            h(
              'li',
              null,
              h('b', null, 'Hours: '),
              'set the longer hours and the days you close. ',
              h('a', { href: '#/handover/hours' }, 'Holiday hours ›'),
            ),
            h(
              'li',
              null,
              h('b', null, 'Shifts: '),
              'the busiest weeks and days are below. ',
              A.viewOn('calendar') ? h('a', { href: '#/calendar' }, 'Calendar ›') : null,
            ),
          ),
        ),
      );
    const days = failed
        ? []
        : Object.keys(now)
            .filter(d => d >= from && d < to)
            .sort(),
      nShop = days.filter(d => shopHad.has(d)).length,
      src = nShop ? (nShop < days.length ? 'Shopify and typed days' : 'Shopify') : 'the days typed on Today’s sales';
    if (failed) {
      // nothing: the card above says why
    } else if (!days.length) {
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'No sales for Nov 15 to Dec 31, ' + y + ' yet'),
          h(
            'p',
            null,
            'Type last season’s days on Today’s sales (or their month totals on Tax year) and this fills in. ' +
              (A.usesShopify && A.usesShopify() ? 'Shopify’s days come in once it is connected.' : ''),
          ),
          h(
            'div',
            { class: 'row' },
            A.viewOn('sales') ? h('a', { class: 'btn ghost', href: '#/sales' }, 'Today’s sales') : null,
          ),
        ),
      );
    } else {
      const total = days.reduce((a, d) => a + now[d], 0);
      // weeks (Sunday to Saturday), each beside the same week a year earlier (364 days back: same weekdays)
      const wkRows = [];
      for (let wk = weekStart(from); wk < to; wk = addDays(wk, 7)) {
        const ds = [...Array(7)].map((_, i) => addDays(wk, i)).filter(d => d >= from && d < to),
          sum = ds.reduce((a, d) => a + (now[d] || 0), 0),
          had = ds.filter(d => now[d] != null).length,
          prev = ds.map(d => before[addDays(d, -364)]).filter(x => x != null),
          ly = prev.reduce((a, x) => a + x, 0);
        wkRows.push({ wk, ds, sum, had, ly: prev.length ? ly : null });
      }
      const top = wkRows.reduce((m, r) => Math.max(m, r.sum), 0) || 1,
        noLy = wkRows.every(r => r.ly == null);
      const bar = n => h('span', { class: 'pcsbar', style: 'width:' + Math.round((n / top) * 100) + '%' });
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'By week, ' + y),
          h(
            'p',
            { class: 'small muted' },
            money(total) + ' over ' + plural(days.length, 'day') + ' with sales, from ' + src + '.',
          ),
          noLy
            ? h(
                'p',
                { class: 'small muted pcnoly' },
                'No sales typed for ' +
                  (y - 1) +
                  ', so the last column is empty. Type them on Today’s sales to compare.',
              )
            : null,
          h(
            'div',
            { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Sales by week' },
            h(
              'table',
              { class: 't pcseason' },
              h(
                'thead',
                null,
                h('tr', null, h('th', null, 'Week of'), h('th', null, 'Sales'), h('th', null, 'Same week ' + (y - 1))),
              ),
              h(
                'tbody',
                null,
                wkRows.map(r =>
                  h(
                    'tr',
                    null,
                    h(
                      'td',
                      null,
                      A.fmtDate(r.ds[0]).replace(/, \d{4}$/, '') +
                        (r.ds.length < 7 ? ' (' + r.ds.length + ' days)' : ''),
                    ),
                    h('td', null, r.had ? [money(r.sum), bar(r.sum)] : '—'),
                    h(
                      'td',
                      null,
                      r.ly != null
                        ? money(r.ly) +
                            (r.had && r.ly
                              ? ' (' +
                                (r.sum >= r.ly ? '+' : '−') +
                                Math.abs(Math.round(((r.sum - r.ly) / r.ly) * 100)) +
                                '%)'
                              : '')
                        : '—',
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      // weekdays
      const wd = [...Array(7)].map(() => ({ n: 0, sum: 0 }));
      days.forEach(d => {
        wd[dow(d)].n++;
        wd[dow(d)].sum += now[d];
      });
      const avgTop = Math.max(...wd.map(x => (x.n ? x.sum / x.n : 0))) || 1;
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'By weekday'),
          h(
            'table',
            { class: 't pcseason' },
            h('thead', null, h('tr', null, h('th', null, 'Day'), h('th', null, 'Average day'), h('th', null, 'Days'))),
            h(
              'tbody',
              null,
              [1, 2, 3, 4, 5, 6, 0].map(i =>
                h(
                  'tr',
                  null,
                  h('td', null, DOW[i]),
                  h(
                    'td',
                    null,
                    wd[i].n
                      ? [
                          money(wd[i].sum / wd[i].n),
                          h('span', {
                            class: 'pcsbar',
                            style: 'width:' + Math.round((wd[i].sum / wd[i].n / avgTop) * 100) + '%',
                          }),
                        ]
                      : '—',
                  ),
                  h('td', null, String(wd[i].n)),
                ),
              ),
            ),
          ),
        ),
      );
      // the 10 busiest days
      const best = days
        .slice()
        .sort((a, b) => now[b] - now[a])
        .slice(0, 10);
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'The 10 busiest days'),
          h(
            'ol',
            { class: 'pcbest' },
            best.map(d => {
              const tag = seasonTag(d),
                ly = before[addDays(d, -364)];
              return h(
                'li',
                null,
                h('b', null, shortDay(d)),
                ' ' +
                  money(now[d]) +
                  (tag ? ' · ' + tag : '') +
                  (ly != null ? ' · same weekday ' + (y - 1) + ': ' + money(ly) : ''),
              );
            }),
          ),
          // fixp18 (p40 #5): Black Friday and Small Business Saturday always get a line, in the top 10 or not
          h(
            'p',
            { class: 'small pcbfsbs' },
            [1, 2]
              .map(k => {
                const d = addDays(fourthThu(y), k);
                return (
                  (k === 1 ? 'Black Friday' : 'Small Business Saturday') +
                  ' (' +
                  shortDay(d) +
                  '): ' +
                  (now[d] != null ? money(now[d]) + (best.includes(d) ? ', in the top 10' : '') : 'no sales typed')
                );
              })
              .join(' · ') + '.',
          ),
        ),
      );
    }
    // on the clock, by hour
    const ck = clockByHour(from, to);
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'People on the clock, by hour'),
        ck.days
          ? [
              h(
                'p',
                { class: 'small muted' },
                'From the time clock, over ' +
                  plural(ck.days, 'day') +
                  ' someone clocked in (' +
                  ck.list.map(d => A.fmtDate(d).replace(/, \d{4}$/, '')).join(', ') +
                  '). Average at once, and the most at once.',
              ),
              h(
                'table',
                { class: 't pcseason' },
                h('thead', null, h('tr', null, h('th', null, 'Hour'), h('th', null, 'Average'), h('th', null, 'Most'))),
                h(
                  'tbody',
                  null,
                  ck.rows.map(r =>
                    h(
                      'tr',
                      null,
                      h('td', null, hourSay(r.hh)),
                      h('td', null, (Math.round(r.avg * 10) / 10).toString()),
                      h('td', null, String(r.most)),
                    ),
                  ),
                ),
              ),
            ]
          : h('p', { class: 'small muted' }, 'Nobody clocked in on the app between Nov 15 and Dec 31, ' + y + '.'),
        h(
          'p',
          { class: 'small muted' },
          'Sales by hour are in ' +
            (A.usesShopify && A.usesShopify()
              ? 'Shopify (Analytics › Reports › Sales by hour).'
              : 'your register’s sales-by-hour report.') +
            ' Put the two side by side to see where you were short.',
        ),
      ),
    );
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Plan next season'),
        h(
          'p',
          { class: 'small' },
          'On the Master calendar, the weeks from Nov 15 to Dec 31 use the same week last year as their sales, so “Can the week carry it?” reads the holiday weeks, not a usual week.',
        ),
        h(
          'div',
          { class: 'row' },
          h('a', { class: 'btn ghost', href: '#/calendar' }, 'Master calendar'),
          // fixp18 (p40 #3): the two planning tools, one tap from here
          A.VIEWS.ripple && A.viewOn('ripple')
            ? [
                h('a', { class: 'btn ghost pchours', href: '#/ripple/hours.season' }, 'Change store hours (cost)'),
                h('a', { class: 'btn ghost pchire', href: '#/ripple/hire.seasonal' }, 'Seasonal hire cost'),
              ]
            : h('a', { class: 'btn ghost', href: '#/decide' }, 'Decision planner'),
          isOwner() || isMgr()
            ? h('a', { class: 'btn ghost pcholi', href: '#/handover/hours' }, 'Holiday hours')
            : null,
        ),
      ),
    );
  }
  // the same week a year ago (364 days back), for a shown week in the holiday season: {net, n} or null (and a load)
  const LY = {};
  function lastYearWeek(wk) {
    const m = addDays(wk, 3).slice(5);
    if (!(m >= '11-08' && m <= '12-31') && !(m <= '01-03')) return null;
    if (LY[wk] === undefined) {
      LY[wk] = null;
      daySales(addDays(wk, -364), addDays(wk, -357))
        .then(o => {
          if (o.failed) return (LY[wk] = false);
          const L = Object.values(o);
          LY[wk] = L.length >= 4 ? { net: L.reduce((a, x) => a + x, 0), n: L.length } : false;
          if (LY[wk] && root && root.isConnected && shownWeek() === wk) redrawBoard();
        })
        .catch(() => (LY[wk] = false));
    }
    return LY[wk] || null;
  }
  A.register({
    id: 'season',
    name: 'Last holiday season',
    what: 'Nov 15 to Dec 31 of last year: sales by week and weekday, the 10 busiest days, the same weeks the year before, and people on the clock by hour. Managers and the owner.',
    tiers: ['manager', 'owner'],
    views: {
      season: { t: 'Last holiday season', ic: '🎄', render: seasonView, hidden: true, min: 'manager', area: 'home' },
    },
  });
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => {
    if (t.modules && !t.modules.includes('season')) t.modules.push('season');
  });
  // Sep 20 to Nov 20: one quiet line on Today for the people who plan it, once there is a season to look back on
  if (window.SSAreas && SSAreas.needs)
    SSAreas.needs.push(() => {
      const t = today(),
        md = t.slice(5);
      if (!['manager', 'owner'].includes(S().tier) || md < '09-20' || md > '11-20' || !A.daySales) return [];
      const ly = +t.slice(0, 4) - 1;
      return A.daySales.typed(ly + '-12-01', ly + '-12-25', S().site).length > 5 || (A.shopHere && A.shopHere(S().site))
        ? [
            {
              t: 'Plan the holidays: hire-by date, stock and hours, from last year',
              href: '#/season',
              area: 'home',
              last: md < '10-01' || md > '11-10',
            },
          ]
        : [];
    });
  if (window.SSWhy)
    Object.assign(SSWhy.screens, {
      season: [
        'Last year’s busy days are the best guess for this year’s. Staffing from them beats guessing a holiday bump.',
        'decisions',
      ],
    });
  if (A.addScreenTips)
    A.addScreenTips({ season: 'Read the weeks first, then the 10 busiest days. Plan shifts on the Master calendar.' });

  // Turning a tablet switches between the grid and the day list.
  window.matchMedia('(max-width:760px)').addEventListener('change', () => redraw());

  A.masterCalendar = view;
  window.SSPlanCal = { gather, trial, planned, changes, save, clearTrial, moveShift, positions };
})();
