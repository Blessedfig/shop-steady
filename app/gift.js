// Gift cards and store credit (feature 3, Christian's pick Dec 31: "Everything in the app").
// The store sells gift cards as a custom item in Shopify POS, which keeps no balance, and old cards are on paper. This
// list is the balance record: one entry per card or credit slip, with every use kept as a line (never edited away; Undo
// adds a line that puts it back). Balance = starting amount + the lines.
// Data: 'gift' (gift[site].cards, gift[site].set). Every login reads and saves it, because the counter looks cards up by
// number or name and records uses. Screens: the front desk gets lookup, use, sell; only managers and the owner get the
// whole list and the totals (#/giftlist, Money > Cash). PRIVACY: store credit (any source) keeps its holder's name and
// phone out of 'gift': they go in the 'custmem' area (custmem[site].gcc[card id] = {n, ph}), which only manager and
// owner logins receive, like event sign-ups (used-book sellers' names were manager-only before). The front desk finds
// every card by number only. A gift card buyer's name is in 'gift' (c.who); the database leaves names out of what a login
// below manager gets (supabase/secure.sql gift_mask), and it keeps every card and line as it was first saved (gift_keep).
// What it couldn't match (no manager's PIN, no return or visit behind it, more used than was left) it marks with chk: a
// manager sees those under "Worth a look". What only a manager's own login can save is not shown on the store tablet.
// Fed by: used-book buys paid in store credit (usedin.js finish), Return or refund "Make the store credit" (away.js),
// paper cards typed in by a manager. A front desk use over $50 or a new card over $200 needs a manager's or the owner's
// PIN (A.pinAsk); the owner can change both numbers.
(function () {
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  const bal = c => r2((+c.amt || 0) + (c.hist || []).reduce((a, x) => a + (+x.amt || 0), 0));
  const norm = s =>
    String(s || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  // fixp7 (p17): a paper card's number the way people write it: "#088", "88" and "GC 88" are one card. Spaces, "#",
  // a GC/SC in front, leading zeros and case don't count.
  const noKey = s =>
    norm(s)
      .replace(/^(GC|SC)(?=\d)/, '')
      .replace(/^0+(?=.)/, '');
  // fixp7 (p17): a card typed by mistake is taken off with a line (mistake: true), never deleted (the database keeps every
  // card); an Undo adds a line back (unmistake: that line's id). Such a card counts nowhere, not even at an old month end.
  const removedLine = c => {
    const hs = c.hist || [];
    return hs.find(x => x.mistake && !hs.some(y => y.unmistake === x.id)) || null;
  };
  // fixp7 (p17): the list by number: numbers in number order (55, 88, 101), then the others
  const byNo = (a, b) => {
    const x = noKey(a.no),
      y = noKey(b.no),
      nx = /^\d+$/.test(x),
      ny = /^\d+$/.test(y);
    if (nx && ny) return +x - +y || x.length - y.length;
    if (nx !== ny) return nx ? -1 : 1;
    return x.localeCompare(y);
  };
  // What the card pays of a sale and what is still to collect. Never more than the card has, never below 0.
  const useSay = (b, total) => {
    const t = r2(Math.max(0, +total || 0)),
      use = r2(Math.min(Math.max(0, b), t));
    return { use, more: r2(t - use), left: r2(Math.max(0, b) - use) };
  };
  // The last day the card was used (or started), for "unused 12+ months"
  const lastDay = c =>
    (c.hist || [])
      .filter(x => +x.amt < 0 && !x.void && !x.mistake)
      .reduce((a, x) => (x.day > a ? x.day : a), c.day || '');
  const idle = (c, today) => bal(c) > 0 && !!lastDay(c) && lastDay(c) <= addDaysIso(today, -365);
  function addDaysIso(d, n) {
    const x = new Date(d + 'T12:00:00');
    x.setDate(x.getDate() + n);
    return (
      x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0')
    );
  }
  const owed = cards => {
    const open = cards.filter(c => bal(c) > 0);
    return { n: open.length, sum: r2(open.reduce((a, c) => a + bal(c), 0)) };
  };
  const rand = () =>
    typeof crypto !== 'undefined' && crypto.getRandomValues
      ? crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
      : Math.random();
  // A number the app makes: GC-4821-7305 for a gift card, SC-4821-7305 for store credit, never one already on the list.
  const makeNo = (kind, cards, rnd) => {
    const have = new Set(cards.map(c => norm(c.no)));
    for (let i = 0; i < 200; i++) {
      // Eight digits (GC-4821-7305): with four, a guess could be somebody's card
      const four = () => String(1000 + Math.floor((rnd || rand)() * 9000)),
        no = (kind === 'credit' ? 'SC-' : 'GC-') + four() + '-' + four();
      if (!have.has(norm(no))) return no;
    }
    return (kind === 'credit' ? 'SC-' : 'GC-') + Date.now().toString().slice(-6);
  };
  // Lookup: the number (dashes and spaces don't matter) or the name (3 letters or more, every word typed starts a word
  // of the name). A short guess lists nothing, so the counter never shows the whole list.
  const find = (cards, q, nameOf) => {
    nameOf = nameOf || (c => (c.kind === 'credit' ? '' : c.who));
    const n = norm(q),
      words = String(q || '')
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);
    if (!n) return [];
    // fixp8 (p17): "088" finds card 88, the way the type-in box already matches them (noKey)
    const k = noKey(q),
      byNo = cards.filter(
        c => norm(c.no) === n || noKey(c.no) === k || (/^\d{4,}$/.test(n) && norm(c.no).replace(/\D/g, '') === n),
      );
    if (byNo.length || !/[a-z]/i.test(q) || n.length < 3) return byNo;
    return cards.filter(c => {
      const nm = nameOf(c),
        w = String(nm || '')
          .toLowerCase()
          .split(/\s+/);
      return nm && words.every(q1 => w.some(x => x.startsWith(q1)));
    });
  };
  // fixp3 (p08): one day on the list, for Today's sales. sold: new gift cards sold at the counter that day (not paper
  // cards typed in, not free ones, not undone); used: what cards and store credit paid that day (uses less their Undo).
  const dayAct = (cards, day) => {
    let sold = 0,
      used = 0;
    (cards || []).forEach(c => {
      const hs = c.hist || [];
      if (c.kind !== 'credit' && c.from === 'sold' && c.day === day && !hs.some(x => x.void)) sold += +c.amt || 0;
      hs.forEach(x => {
        if (x.day === day && ((+x.amt < 0 && !x.void && !x.fix && !x.mistake) || x.undo)) used -= +x.amt || 0;
      });
    });
    return { sold: r2(sold), used: r2(Math.max(0, used)) };
  };
  // fixp3 (p08): owed split by kind, for "Gift cards $X · Store credit $Y"
  const owedBy = cards => ({
    gift: owed(cards.filter(c => c.kind !== 'credit')),
    credit: owed(cards.filter(c => c.kind === 'credit')),
  });
  // fixp4 (p09): what was owed at the end of a day, from each card's start and its dated lines (the month-end figure)
  // fixp8 (p17): a paper card typed in with no date on it starts the day it was typed (c.nodate; before pass 8, a card
  // whose date is its typing day). The owner can say it was owed on an earlier month end: c.owedFrom = that day.
  const localDay = at => {
    const x = new Date(at);
    return isNaN(x)
      ? ''
      : x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  };
  const undated = c =>
    c.from === 'paper' && (c.nodate === true || (c.nodate == null && !!c.at && c.day === localDay(c.at)));
  const startOf = c => c.owedFrom || c.day || '';
  const balOn = (c, d) =>
    startOf(c) > d
      ? 0
      : r2((+c.amt || 0) + (c.hist || []).filter(x => (x.day || '') <= d).reduce((a, x) => a + (+x.amt || 0), 0));
  const owedOn = (cards, d) => {
    cards = cards.filter(c => !removedLine(c));
    const one = L => {
      const b = L.map(c => balOn(c, d)).filter(x => x > 0);
      return { n: b.length, sum: r2(b.reduce((a, x) => a + x, 0)) };
    };
    return Object.assign(one(cards), {
      gift: one(cards.filter(c => c.kind !== 'credit')),
      credit: one(cards.filter(c => c.kind === 'credit')),
    });
  };
  // fixp8 (p17): undated paper cards typed in after month end d, not answered yet: were they owed on d?
  const lateOn = (cards, d) =>
    (cards || []).filter(
      c =>
        undated(c) &&
        !c.owedFrom &&
        c.owedNo !== d &&
        (c.day || '') > d &&
        !removedLine(c) &&
        !(c.hist || []).some(x => x.void) &&
        +c.amt > 0,
    );
  // fixp10 (p24 PAYING-BLOCKER): gift cards sold on the register and typed on Today's sales ("Gift cards sold",
  // cashflow days e.gcSold) came out of sales but were owed nowhere. The register keeps no numbers, so they are one
  // unnumbered balance ("Sold on the register"). The rule, one day at a time, up to and including day d:
  //   - cards on this list that start that day are taken to be some of the register's cards (the counter sells a card
  //     here and rings it up on the register too; a paper card typed in with that date was sold that day), so only
  //     what the register sold beyond them is added: max(0, gcSold - those cards)
  //   - "Paid with gift card or store credit" (gcPaid) beyond the list's own uses that day (dayAct) was paid with an
  //     unnumbered card, so it comes off: max(0, gcPaid - list uses)
  //   - the balance never goes below 0 (cards sold before the first typed day aren't known)
  // same: days where the register's figure is exactly the list's cards (nothing unnumbered that day).
  const listSold = (cards, day) =>
    r2(
      (cards || [])
        .filter(
          c =>
            c.kind !== 'credit' &&
            c.day === day &&
            (c.from === 'sold' || (c.from === 'paper' && !undated(c))) &&
            !removedLine(c) &&
            !(c.hist || []).some(x => x.void),
        )
        .reduce((a, c) => a + (+c.amt || 0), 0),
    );
  const regOn = (cards, days, d) => {
    let sum = 0,
      sold = 0,
      used = 0;
    const list = [],
      same = [];
    Object.keys(days || {})
      .filter(k => k <= d && days[k] && (+days[k].gcSold > 0 || +days[k].gcPaid > 0))
      .sort()
      .forEach(k => {
        const e = days[k],
          app = listSold(cards, k),
          s = r2(Math.max(0, (+e.gcSold || 0) - app)),
          u = r2(Math.max(0, (+e.gcPaid || 0) - dayAct(cards, k).used));
        if (+e.gcSold > 0 && s < 0.005 && app > 0) same.push({ d: k, amt: r2(+e.gcSold) });
        if (s > 0) list.push({ d: k, reg: r2(+e.gcSold), app, s });
        sold += s;
        used += u;
        sum = Math.max(0, sum + s - u);
      });
    return { sum: r2(sum), sold: r2(sold), used: r2(used), days: list, same };
  };
  const api = {
    bal,
    regOn,
    listSold,
    undated,
    lateOn,
    norm,
    noKey,
    removedLine,
    byNo,
    useSay,
    idle,
    lastDay,
    owed,
    owedBy,
    owedOn,
    makeNo,
    find,
    addDaysIso,
    dayAct,
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }
  window.SSGift = api;
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, uid, download, toCsv } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const isOwner = () => S().tier === 'owner';
  // The database keeps names, paper cards, free cards and balance fixes to a manager's own login, whoever typed a PIN here
  const canBoss = () => isMgr() && !(A.lowLogin && A.lowLogin());
  // fixp5 (p13): the owner's own login (View as a manager gets the manager's limit), like away.js
  const ownerNow = () => isOwner() && (A.demo || !A.myRole || A.myRole === 'owner');
  const today = () => A.isoDay(new Date());
  const newMode = () => !A.helpLevel || A.helpLevel() !== 'expert';
  const hint = t => (newMode() ? h('p', { class: 'small muted' }, t) : '');
  const FROM = {
    sold: 'Sold at the counter',
    usedbuy: 'Used-book buy',
    return: 'Return',
    paper: 'Paper card typed in',
    free: 'Given free (prize or donation)',
    prize: 'Event prize',
    trade: 'Card or game trade-in',
    lot: 'Books bought as a lot', // fixp3 (p08): Give store credit
    other: 'Given by a manager',
  };
  // fixp4 (p10): the one device-time helper (shell.js A.clockAt), like every other time on screen
  const hm = at =>
    A.clockAt ? A.clockAt(at) : new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const kindWord = c => (c.kind === 'credit' ? 'Store credit' : 'Gift card');
  function G() {
    const s = S();
    s.gift = s.gift || {};
    const m = (s.gift[s.site] = s.gift[s.site] || {});
    m.cards = m.cards || [];
    m.set = m.set || {};
    return m;
  }
  const cards = () => G().cards;
  const byId = id => cards().find(c => c.id === id);
  const lim = () => ({
    use: +G().set.useMax > 0 ? +G().set.useMax : 50,
    add: +G().set.newMax > 0 ? +G().set.newMax : 200,
  });
  // Phones stay private (custmem, manager and owner logins only), as with event sign-ups.
  const canKeep = () => A.demo || !A.sb || (RANK[A.loginRole || A.myRole] || 0) >= RANK.manager;
  const gcc = () => {
    const s = S();
    s.custmem = s.custmem || {};
    const m = (s.custmem[s.site] = s.custmem[s.site] || {});
    m.gcc = m.gcc || {};
    return m.gcc;
  };
  const privOf = id => (((S().custmem || {})[S().site] || {}).gcc || {})[id] || {};
  const phoneOf = id => privOf(id).ph || '';
  // a store credit ask's customer name (gift.js keeps it under the ask's log id), managers and the owner only
  // fixp12 (p21): a store credit given (lot, other) keeps its name under the card's id: found through the card's link
  const custOf = id => {
    if (!isMgr() || !id) return '';
    const c = privOf(id).n ? null : (((S().gift || {})[S().site] || {}).cards || []).find(x => x.link === id);
    return privOf(id).n || (c && privOf(c.id).n) || '';
  };
  A.creditCust = custOf;
  // fixp12 (p21): the customer's phone on an ask (Need a decision?, Give store credit) lives here too, under the ask's
  // log id, never in awayLog or the ask's words (staff phones receive both). Managers and the owner read it.
  A.creditPhone = id => (isMgr() && id ? privOf(id).ph || '' : '');
  // The name to show, managers and the owner only: a gift card's from the list, store credit's from the private area.
  const nameOf = c => (c.kind === 'credit' ? (isMgr() ? privOf(c.id).n || '' : '') : isMgr() ? c.who || '' : '');
  // Keeps a store credit holder's name (and phone) in the private area. A login that can't keep it drops it: a used-book
  // seller's name is still on the visit (under cost), and a manager's device copies it over (fromOld).
  const keepPriv = (id, o) => {
    if (!canKeep()) return;
    const m = Object.assign({}, gcc()[id] || {});
    ['n', 'ph'].forEach(k => {
      if (o[k] === undefined) return;
      const v = String(o[k] || '')
        .trim()
        .slice(0, k === 'n' ? 80 : 30);
      if (v) m[k] = v;
      else delete m[k];
    });
    if (Object.keys(m).length) gcc()[id] = m;
    else delete gcc()[id];
  };
  // fixp12 (p21): keeps an ask's customer phone. A login that may keep it writes it here; a Front desk or shift lead login
  // can't read this area, so the database adds it for them (cust_phone_add: only to an ask's entry, only when empty, and
  // nothing comes back). Resolves true when it is kept.
  A.creditKeepPh = (id, ph) => {
    ph = String(ph || '')
      .trim()
      .slice(0, 30);
    if (!id || !ph) return Promise.resolve(false);
    if (canKeep()) {
      keepPriv(id, { ph });
      A.save();
      return Promise.resolve(true);
    }
    if (!A.sb || A.demo) return Promise.resolve(false);
    const go = () =>
      A.sb.rpc('cust_phone_add', { p_site: S().site, p_id: id, p_ph: ph }).then(
        r => !r.error && r.data === true,
        () => false,
      );
    return go().then(ok => ok || new Promise(res => setTimeout(() => go().then(res), 5000)));
  };
  // fixp12 (p21): an older ask carries the phone on its log line (awayLog, which staff phones receive). A manager's or
  // the owner's device moves it here and leaves "phone on file" (hasPh) on the line.
  A.creditMovePh = L => {
    if (!canKeep() || !isMgr()) return;
    let n = 0;
    (L || []).forEach(x => {
      if (!x || !x.id || !x.phone) return;
      if (!privOf(x.id).ph) keepPriv(x.id, { ph: x.phone });
      x.hasPh = true;
      delete x.phone;
      n++;
    });
    if (n) A.save();
  };
  // Drafts (what is typed) belong to the person tapped in and go on a lock, like other drafts on staff screens.
  const whoKey = () => {
    const kw = A.whoNow && A.whoNow();
    return kw ? 'id:' + kw.id : A.me();
  };
  let dr = null;
  document.addEventListener('ss-lock', () => {
    dr = null;
  });
  // fixp3 (p06, p08): the card page's back link goes where you came from; "Add their name" opens the name box
  // The hash before this screen: the shell draws on hashchange before this listener runs, so `seen` is still the old one.
  // fixp7 (p17): a lesson opened from the card page, then Back, made "← Back" go to the lesson. A page you went to from
  // this card (left) and came back from keeps the card's own back link.
  let came = '',
    openMgr = '',
    seen = location.hash,
    left = null;
  window.addEventListener('hashchange', () => {
    if (/^#\/gift\/./.test(seen)) left = { from: seen, to: location.hash };
    seen = location.hash;
  });
  const cameFrom = () => {
    if (seen === location.hash || /^#\/gift\/./.test(seen) || (left && left.from === location.hash && left.to === seen))
      return came;
    const k = seen.replace(/^#\/?/, '').split('/')[0];
    return (came = k && k !== 'gift' && A.VIEWS && A.VIEWS[k] ? seen : '');
  };
  const BACK = { giftlist: 'Every card and store credit', usedin: 'Used-book buys', away: 'Back to the return' };
  const D = () => {
    if (!dr || dr.who !== whoKey())
      dr = { who: whoKey(), q: '', total: '', note: '', sell: false, done: null, sold: null, gave: null, undone: null };
    return dr;
  };
  const line = (amt, note, more) =>
    Object.assign(
      { id: 'g' + uid(), at: new Date().toISOString(), day: today(), amt: r2(amt), by: A.me() },
      note ? { note: String(note).slice(0, 200) } : {},
      more || {},
    );
  // fixp5 (p14): the black Undo toast covered the green "On the register" box. Undo sits in the box instead (15 seconds,
  // as the toast was), with Done, and the box stays until Done (a redraw keeps it: it lives in the draft).
  const UNDO_MS = 15000;
  // fixp6 (p14, big text): Undo sat next to Done at the same size, and one tap undid it with no question. Done is the
  // one big button; Undo is a small link below it that asks first (ask: "Put $18.99 back on the card?").
  const boxBtns = (at, undo, done, more, ask) => {
    const left = UNDO_MS - (Date.now() - Date.parse(at)),
      u = left > 0 && undo ? h('p', { class: 'gcundorow' }) : null;
    const plain = () =>
      u.replaceChildren(h('button', { class: 'linkbtn gcundo', type: 'button', onclick: () => sure() }, 'Undo'));
    const sure = () => {
      u.replaceChildren(
        h('span', { class: 'gcundoask' }, ask || 'Undo this?'),
        h(
          'span',
          { class: 'row' },
          h('button', { class: 'btn ghost sm gcundoyes', type: 'button', onclick: undo }, 'Yes, undo'),
          h('button', { class: 'btn quiet sm gcundono', type: 'button', onclick: plain }, 'No, keep it'),
        ),
      );
      const y = u.querySelector('.gcundoyes');
      if (y) y.focus();
    };
    if (u) {
      plain();
      setTimeout(() => u.remove(), left);
    }
    return h(
      'div',
      { class: 'gcbtns' },
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn gcok', type: 'button', onclick: done }, 'Done'),
        more || null,
      ),
      u,
    );
  };
  // what an Undo did, in the page where the box was (a message at the top covered the card's heading)
  const undoneLine = (t, quiet) => h('p', Object.assign({ class: 'msg gcundone' }, quiet ? {} : { role: 'status' }), t);
  const fresh = at => Date.now() - Date.parse(at) < 3000; // read out once, not again on every redraw

  // ---------- making a card ----------
  // o: {kind, amt, no, who, from, link, id, day, note, ok}. Returns the card. An id given (a used-book visit, a return)
  // is kept, so the same card is never made twice, even from two devices.
  function make(o) {
    if (o.id && byId(o.id)) return byId(o.id);
    const c = {
      id: o.id || 'gc' + uid(),
      no:
        String(o.no || '')
          .trim()
          .slice(0, 40) || makeNo(o.kind, cards()),
      kind: o.kind === 'credit' ? 'credit' : 'gift',
      who:
        o.kind === 'credit'
          ? ''
          : String(o.who || '')
              .trim()
              .slice(0, 80),
      amt: r2(o.amt),
      day: o.day || today(),
      from: o.from || 'sold',
      by: o.by || A.me(),
      at: new Date().toISOString(),
      hist: [],
    };
    if (!c.who) delete c.who;
    if (c.kind === 'credit' && String(o.who || '').trim()) keepPriv(c.id, { n: o.who });
    if (o.link) c.link = o.link;
    if (o.note) c.note = String(o.note).slice(0, 200);
    if (o.ok) c.ok = o.ok;
    cards().push(c);
    return c;
  }
  // Undo of a new card: a line that takes its whole amount off (kept in its history).
  window.addEventListener('hashchange', () => {
    if (!/^#\/gift/.test(location.hash)) A.giftPre = null;
  });
  // What an event gave out in prizes: store credit with its words at the start of the note, not undone
  A.giftPrizes = tag =>
    r2(
      cards()
        .filter(c => c.from === 'prize' && String(c.note || '').startsWith(tag) && !(c.hist || []).some(x => x.void))
        .reduce((a, c) => a + (+c.amt || 0), 0),
    );
  const voidCard = c => {
    const b = bal(c);
    if (b > 0) c.hist.push(line(-b, 'Undone: card not given', { void: true }));
  };

  A.giftNewMax = () => lim().add; // used-book store credit over this asks for a manager's PIN too (usedin.js)
  // A used-book buy paid in store credit (usedin.js). Returns what to tell the person.
  A.giftFromVisit = v => {
    const cst = v.cost || {};
    if (!(+cst.credit > 0)) return '';
    const had = byId('uv-' + v.id),
      c = make({
        id: 'uv-' + v.id,
        kind: 'credit',
        amt: +cst.credit,
        who: cst.seller,
        from: 'usedbuy',
        link: v.id,
        day: v.day,
        by: v.by,
      });
    if (!had && cst.phone) keepPriv(c.id, { ph: cst.phone });
    return 'Store credit ' + c.no + ' made. Give them the number.';
  };
  // Once: store credit from used-book buys before this list existed (the old owed list) joins it. The card's id comes
  // from the visit, so running it again, or on another device, adds nothing. "They used it" becomes a use line.
  function fromOld() {
    const u = ((S().usedin || {})[S().site] || {}).visits || [];
    let n = 0;
    // Store credit names written into 'gift' before Jan 1 move to the private area (or go, on a login that can't keep them).
    cards().forEach(c => {
      if (c.kind !== 'credit') return;
      if (c.who != null) {
        if (c.who && !privOf(c.id).n) keepPriv(c.id, { n: c.who });
        delete c.who;
        n++;
      }
      (c.hist || []).forEach(x => {
        if (x.note && /^Name: /.test(x.note)) {
          x.note = 'Name changed';
          n++;
        }
      });
      const v = c.link && u.find(x => x.id === c.link);
      if (v && canKeep() && (v.cost || {}).seller && !privOf(c.id).n) keepPriv(c.id, { n: v.cost.seller });
    });
    u.forEach(v => {
      const cst = v.cost || {};
      if (v.status !== 'done' || !(+cst.credit > 0) || byId('uv-' + v.id)) return;
      A.giftFromVisit(v);
      const c = byId('uv-' + v.id);
      if (cst.creditUsed)
        c.hist.push(
          Object.assign(line(-c.amt, 'Used (marked on the old owed list)'), {
            id: 'gm-' + v.id,
            day: cst.creditUsed,
            by: cst.usedBy || v.by,
          }),
        );
      n++;
    });
    if (n) A.save();
  }
  // Used-book buying's "Store credit owed" card (usedin.js visits page): the real list now.
  // fixp4 (p09): "Owed on Dec 31: $X" for the month close, the list and the month download (managers and owner)
  // fixp10 (p24): plus gift cards sold on the register with no number (regOn, the rule is there): sum holds both, cards
  // is the list's part, reg the register's. A.giftOwed() is the same for today (Ask the app, the month close).
  const daysHere = () => ((S().cashflow || {})[S().site] || {}).days || {};
  A.giftRegOn = d => (isMgr() ? regOn(((S().gift || {})[S().site] || {}).cards || [], daysHere(), d) : null);
  A.giftOwedOn = d => {
    if (!isMgr()) return null;
    const L = ((S().gift || {})[S().site] || {}).cards || [],
      rg = A.giftRegOn(d);
    if (!L.length && !(rg.sum > 0)) return null;
    const o = owedOn(L, d);
    return Object.assign(o, {
      cards: o.sum,
      sum: r2(o.sum + rg.sum),
      gift: { n: o.gift.n, sum: r2(o.gift.sum + rg.sum) },
      reg: rg,
    });
  };
  A.giftOwed = d => A.giftOwedOn(d || A.isoDay(new Date()));
  // fixp8 (p17): paper cards typed in after month end `end` with no date on them count from their typing day, so the
  // month-end figure leaves them out. One line asks; the owner's "Yes, count them" saves owedFrom on each (the database
  // keeps a card as first saved below the owner's login, so only the owner answers).
  A.giftLateAsk = end => {
    if (!isMgr()) return null;
    const L = lateOn(cards(), end),
      day = A.fmtDate(end).replace(/, \d{4}$/, '');
    if (!L.length) return null;
    const sum = r2(L.reduce((a, c) => a + (+c.amt || 0), 0)),
      set = (k, v) => {
        L.forEach(c => (v == null ? delete c[k] : (c[k] = v)));
        A.save();
        A.route();
      };
    return h(
      'div',
      { class: 'small gclate' },
      h(
        'p',
        null,
        L.length +
          (L.length === 1 ? ' paper card' : ' paper cards') +
          ' typed in after ' +
          day +
          ' with no date on ' +
          (L.length === 1 ? 'it' : 'them') +
          ' (' +
          money(sum) +
          '): ' +
          (L.length === 1 ? 'was it' : 'were they') +
          ' owed on ' +
          day +
          '? ',
        ownerNow() ? '' : 'The owner answers this on their login.',
      ),
      ownerNow()
        ? h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn sm gclateyes',
                type: 'button',
                onclick: () => {
                  set('owedFrom', end);
                  A.undoToast('Counted: ' + money(sum) + ' more owed on ' + day + '.', () => set('owedFrom', null));
                },
              },
              L.length === 1 ? 'Yes, count it' : 'Yes, count them',
            ),
            h(
              'button',
              { class: 'btn quiet sm gclateno', type: 'button', onclick: () => set('owedNo', end) },
              L.length === 1 ? 'No, it was new' : 'No, they were new',
            ),
          )
        : null,
    );
  };
  A.giftOwedCard = () => {
    if (!isMgr()) return null;
    fromOld();
    if (!cards().some(c => c.from === 'usedbuy')) return null;
    const L = cards().filter(c => c.from === 'usedbuy' && bal(c) > 0);
    return h(
      'div',
      { class: 'card ub-owed' },
      h('h2', null, 'Store credit owed: ' + money(owed(L).sum)),
      L.length
        ? L.map(c =>
            h(
              'div',
              { class: 'item' },
              h('a', { href: '#/gift/' + c.id }, h('b', null, (nameOf(c) || 'Seller') + ': ' + money(bal(c)))),
              h('span', { class: 'small' }, ' ' + c.no + ' · given ' + A.fmtDate(c.day) + ' by ' + c.by),
            ),
          )
        : h('p', { class: 'small muted' }, 'None owed right now.'),
      h(
        'p',
        { class: 'small' },
        'They spend it a bit at a time at the counter (Gift card or store credit). ',
        h('a', { href: '#/giftlist' }, 'Every gift card and store credit ›'),
      ),
    );
  };
  // Return or refund (away.js): after "Yes, as store credit", one tap makes the entry.
  // fixp3 (p06): once made, the register steps and Check my limit go (away.js asks A.giftMadeFor), the block says
  // "Done. Give the customer the number", and the one Undo is the return's own (it takes the credit back too:
  // A.giftUndoFor). "Add their name" only where a name can be typed (managers and the owner).
  const madeFor = entry => cards().find(c => c.link === entry.id && !(c.hist || []).some(x => x.void)) || null;
  A.giftMadeFor = entry => (entry && entry.id && A.viewOn('gift') ? madeFor(entry) : null);
  A.giftUndoFor = entry => {
    const c = entry && madeFor(entry);
    if (!c) return;
    voidCard(c);
    A.save();
    document
      .querySelectorAll('.gcmade[data-card="' + c.id + '"]')
      .forEach(p =>
        p.replaceChildren(
          h('b', null, 'Store credit ' + c.no + ' taken back: $0 on it now. '),
          "Don't give the number.",
        ),
      );
  };
  A.giftRefundBtn = entry => {
    if (!(+entry.amt > 0) || !A.viewOn('gift')) return null;
    const made = cards().find(c => c.link === entry.id);
    const say = c =>
      h(
        'p',
        { class: 'msg gcmade', 'data-card': c.id },
        (c.hist || []).some(x => x.void)
          ? h('b', null, 'Store credit ' + c.no + ' was taken back: $0 on it now.')
          : [
              h('b', null, 'Done. Store credit ' + c.no + ': ' + money(bal(c)) + '. '),
              'Give them the number ' + c.no + ' (on their receipt or a slip). ',
              isMgr() ? h('a', { href: '#/gift/' + c.id, onclick: () => (openMgr = c.id) }, 'Add their name ›') : null,
              slipRow(c),
            ],
      );
    if (made) return say(made);
    const box = h('div', { class: 'gcret' });
    box.append(
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            const c = make({
              id: 'rt-' + entry.id,
              kind: 'credit',
              amt: +entry.amt,
              from: 'return',
              link: entry.id,
              note: entry.note,
            });
            A.save();
            const res = box.closest('.awayres'),
              chk = box.closest('.away') && box.closest('.away').querySelector('.chkbtn');
            if (res) res.querySelectorAll('.retnow').forEach(x => x.remove());
            if (chk) chk.style.display = 'none';
            if (res) res.querySelectorAll('.retnext').forEach(x => (x.hidden = false)); // fixp4: Next return
            box.replaceChildren(say(c));
            toast('Made store credit ' + c.no + ' for ' + money(c.amt) + '.');
          },
        },
        'Make the store credit (' + money(+entry.amt) + ')',
      ),
    );
    return box;
  };

  // fixp4 (p10): the number goes home with them: a text (number and balance, no name) or a printed slip
  const slipSay = c => kindWord(c) + ' ' + c.no + ': ' + money(bal(c)) + ' to spend at ' + A.site().name + '.';
  function printSlip(c) {
    const w = window.open('', '_blank', 'width=380,height=480');
    if (!w) return toast('Allow pop-ups to print the slip');
    const d = w.document;
    d.title = kindWord(c) + ' ' + c.no;
    const st = d.createElement('style');
    st.textContent =
      'body{font:16px/1.4 sans-serif;margin:1.5em;text-align:center}b{font-size:1.6em;display:block;margin:.3em 0}';
    d.head.append(st);
    [
      ['p', A.site().name],
      ['p', kindWord(c)],
      ['b', c.no],
      ['p', money(bal(c)) + ' on it · ' + A.fmtDate(c.day)],
      ['p', 'Bring this number to spend it. Keep it safe: it works like cash.'],
    ].forEach(([t, x]) => {
      const e = d.createElement(t);
      e.textContent = x;
      d.body.append(e);
    });
    w.focus();
    setTimeout(() => {
      try {
        w.print();
      } catch (e) {}
    }, 250);
  }
  const slipRow = c =>
    h(
      'span',
      { class: 'row gcslip' },
      h('a', { class: 'btn ghost sm', href: 'sms:?&body=' + encodeURIComponent(slipSay(c)) }, 'Text it to them'),
      h('button', { class: 'btn ghost sm', type: 'button', onclick: () => printSlip(c) }, 'Print slip'),
    );
  A.giftSlipRow = slipRow;
  // fixp4 (p10): store credit given today (not taken back), for Pass on today's numbers
  A.giftCreditToday = () => {
    const L = cards().filter(c => c.kind === 'credit' && c.day === today() && !(c.hist || []).some(x => x.void));
    return { n: L.length, sum: r2(L.reduce((a, c) => a + (+c.amt || 0), 0)) };
  };
  // fixp5 (p13): store credit given from a day on (not taken back), for the note to the owner ("Add everything since")
  // fixp10 (p22, p24): Ask the app's "what do gift cards owe" and "store credit given in December": the list's own
  // totals (managers and the owner, like #/giftlist)
  A.giftOwedNow = () => {
    if (!isMgr()) return null;
    const L = cards(),
      old = L.filter(c => idle(c, today())),
      old3 = old.filter(c => lastDay(c) <= addDaysIso(today(), -365 * 3)),
      tot = x => ({ n: x.length, sum: r2(x.reduce((a, c) => a + bal(c), 0)) });
    // pass 10 merge: cards sold on the register (not numbered) are owed too, the same figure the Gift cards screen adds
    const o = Object.assign(owed(L), owedBy(L), { old: tot(old), old3: tot(old3) }),
      rg = A.giftRegOn ? A.giftRegOn(today()) : null,
      reg = rg && rg.sum > 0 ? r2(rg.sum) : 0;
    return Object.assign(o, { reg, sum: r2(o.sum + reg) });
  };
  A.giftCreditIn = mk => {
    if (!isMgr()) return null;
    const L = cards().filter(
        c =>
          c.kind === 'credit' &&
          String(c.day || '').slice(0, 7) === mk &&
          !removedLine(c) &&
          !(c.hist || []).some(x => x.void),
      ),
      tot = x => ({ n: x.length, sum: r2(x.reduce((a, c) => a + (+c.amt || 0), 0)) });
    return Object.assign(tot(L), { ret: tot(L.filter(c => c.from === 'return')) });
  };
  A.giftCreditSince = d =>
    cards().filter(c => c.kind === 'credit' && c.day >= d && c.day <= today() && !(c.hist || []).some(x => x.void));

  // The return was taken back (away.js Undo): what is left on its store credit comes off too. Returns what to say.
  A.giftTakeBack = entry => {
    const c = cards().find(x => x.id === 'rt-' + entry.id);
    if (!c || !(bal(c) > 0)) return '';
    voidCard(c);
    return ' Store credit ' + c.no + ' is $0 now.';
  };

  // ---------- the counter: #/gift and #/gift/<id> ----------
  const needPin = () => (RANK[S().tier] || 1) < RANK.manager;
  // A front desk step over the limit waits for a manager's or the owner's PIN, under the button.
  function okFirst(row, over, say, go) {
    if (!over || !needPin()) return go(null);
    if (!A.pinAsk) return toast('A manager or the owner has to do this one.');
    A.pinAsk(row, null, [h('b', null, say + ' '), 'A manager or the owner types their PIN here.'], 'Manager PIN', go);
  }
  function mainView(v) {
    fromOld(); // any login: store credit names leave the shared list
    const id = A.param && A.param();
    if (id === 'new') return mainView2(v, true);
    if (id && byId(id)) return cardView(v, byId(id));
    return mainView2(v, false);
  }
  function mainView2(v, sellOpen) {
    const d = D();
    v.append(
      head(
        A.site().name,
        'Gift card or store credit',
        'Look up a card to see what is on it and use it, or sell a new one.',
      ),
    );
    v.append(
      hint(
        (A.ownStock && A.ownStock()
          ? 'This app keeps the balances.'
          : "The register (Shopify) doesn't keep gift card balances, so this app does.") +
          ' Use the card here first, then ring the sale on the register.',
      ),
    );
    // lookup
    const q = h('input', {
      type: 'search',
      autocomplete: 'off',
      'aria-label': isMgr() ? 'Card number or name' : 'Card number',
      placeholder: isMgr() ? 'number or name' : 'type the number', // fixp6 (p14): not a real-looking number
      value: d.q,
      oninput: () => {
        d.q = q.value;
      },
      onkeydown: e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          show(true);
        }
      },
    });
    const res = h('div', { class: 'list gcfound' }); // fixp9 (p21): read out in short words (A.srSay below), not the whole list
    // fixp5 (p14): after Find (a tap, not a redraw) the answer comes into view and its heading gets the focus
    const show = go => {
      const f = find(
        cards().filter(c => !removedLine(c)),
        d.q,
        nameOf,
      );
      if (!d.q.trim()) return res.replaceChildren();
      const top = h(
        'h3',
        { class: 'small gcfoundh', tabindex: '-1' },
        f.length ? 'Found ' + Math.min(f.length, 12) + (f.length === 1 ? ' card' : ' cards') : 'Not found',
      );
      res.replaceChildren(
        top,
        ...(f.length
          ? f
              .slice(0, 12)
              .map(c =>
                h(
                  'a',
                  { class: 'item', href: '#/gift/' + c.id },
                  h('b', null, c.no + ' · ' + money(bal(c))),
                  h('span', { class: 'small' }, ' ' + kindWord(c) + (nameOf(c) ? ' · ' + nameOf(c) : '')),
                ),
              )
          : [
              h(
                'p',
                { class: 'small muted' },
                (isMgr()
                  ? 'No card with that number or name. '
                  : 'No card with that number. No number on it? A manager can look it up by name. ') +
                  (isMgr() && /[a-z]/i.test(d.q) && norm(d.q).length < 3
                    ? 'Type 3 letters or more of the name. '
                    : '') +
                  'A paper card? ' +
                  (isMgr() ? 'Type it in below.' : 'A manager types it in first.'),
              ),
            ]),
        // fixp8 (p17): two cards with one number (a gift card and a credit slip both #88): the number can't tell them apart
        f.length > 1 && new Set(f.map(c => noKey(c.no))).size === 1
          ? h('p', { class: 'small gcsameno' }, f.length + ' cards have this number: check the name or the kind.')
          : f.length > 1 && f.some(c => nameOf(c))
            ? h('p', { class: 'small' }, 'More than one card: check the number with them.')
            : '',
      );
      if (go === true && A.srSay)
        A.srSay(
          f.length === 1
            ? 'Found 1 card: ' + f[0].no + ', ' + money(bal(f[0])) + '.'
            : f.length
              ? top.textContent + '.'
              : 'Not found.',
        );
      if (go === true)
        setTimeout(() => {
          res.scrollIntoView({ block: 'center', behavior: 'smooth' });
          top.focus({ preventScroll: true });
        }, 30);
    };
    v.append(
      h(
        'div',
        { class: 'card gclook' },
        h('h2', null, 'Look up a card'),
        h(
          'label',
          { class: 'f' },
          isMgr() ? 'Card number or name' : 'Card number',
          h(
            'div',
            { class: 'row' },
            q,
            h('button', { class: 'btn', type: 'button', onclick: () => show(true) }, 'Find'),
          ),
        ),
        res,
      ),
    );
    if (d.q) show();
    v.append(sellBox(sellOpen || d.sell));
    if (canBoss())
      v.append(creditBox(), paperBox(A.param && A.param() === 'paper')); // security read: names only where this login can keep them
    else if (isMgr()) v.append(A.ownPhone('Type in an old paper card, give store credit, a free card or a name'));
    if (isMgr())
      v.append(
        h('p', { class: 'small' }, h('a', { href: '#/giftlist' }, 'Every card and what the store owes on them ›')),
      );
  }
  function sellBox(open) {
    const L = lim(),
      d = D();
    const amt = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'type amount' });
    const no = h('input', { type: 'text', autocomplete: 'off', placeholder: 'type the number' });
    const who = h('input', { type: 'text', autocomplete: 'off', placeholder: 'Optional' });
    const from = h(
      'select',
      null,
      h('option', { value: 'sold' }, 'Sold at the counter'),
      h('option', { value: 'free' }, 'Given free (prize or donation)'),
    );
    // fixp7 (p18): how the buyer paid, kept on the card, so Pass on today's numbers can name the gift card cash
    const paid = h(
      'select',
      null,
      h('option', { value: 'cash' }, 'Cash'),
      h('option', { value: 'card' }, 'Card'),
      h('option', { value: 'other' }, 'Other'),
    );
    const out = h('div', { 'aria-live': 'polite' });
    // fixp5 (p14): the register steps were only read out (the box closed on the redraw after the save). Now they stay
    // on the page in the green box, open, until Done.
    const soldBox = () => {
      const c = d.sold && byId(d.sold.id);
      if (!c || (c.hist || []).some(x => x.void)) return (d.sold = null);
      return h(
        'div',
        Object.assign({ class: 'msg gcsold' }, fresh(d.sold.at) ? { role: 'status' } : {}),
        h('b', null, (A.savedWord || String)('Saved: ' + c.no + ', ' + money(c.amt) + '.') + ' '), // fixp9 (p20): says when it waits for signal
        d.sold.made ? 'Write ' + c.no + ' on the card.' : '', // fixp8 (p17): only a number the app made
        c.from === 'free'
          ? ' Given free: nothing to ring up.'
          : h(
              'p',
              null,
              h('b', null, 'On the register: '),
              'add a custom item named "Gift card" for ' +
                money(c.amt) +
                ", with tax off (a gift card isn't taxed when sold). Take the money as usual.",
            ),
        boxBtns(
          d.sold.at,
          () => {
            voidCard(c);
            A.save();
            d.sold = null;
            out.replaceChildren(undoneLine('Undone: ' + c.no + ' not given. It stays in the history at $0.'));
          },
          e => {
            d.sold = null;
            d.sell = false;
            // fixp9 (p19): the form stayed open after Done (a redraw reopens what was open; #/gift/new opens it too)
            const det = e && e.currentTarget && e.currentTarget.closest('details');
            if (det) det.open = false;
            if (A.param && A.param() === 'new') location.hash = '#/gift';
            else A.route();
          },
          h('a', { href: '#/gift/' + c.id }, 'Open the card ›'),
          'Take back ' + c.no + '? It stays in the history at $0.',
        ),
      );
    };
    const btn = h('button', { class: 'btn', type: 'button' }, 'Save the card');
    btn.onclick = () => {
      out.querySelectorAll('.gcdup').forEach(x => x.remove()); // fixp9 (p20): an old "Not saved" never stacks with a new one
      const a = A.amt(amt.value);
      if (!(a > 0)) return toast('Type the amount on the card, like 25', { mood: 'thinking' });
      const typed = no.value.trim();
      // fixp7 (p18): the last card's green "Saved" box goes first, so it never sits under "Not saved"
      if (typed && cards().some(c => norm(c.no) === norm(typed))) {
        D().sold = null;
        // fixp8 (p18): one box (a toast here drew a second "Not saved" box by the button)
        return out.replaceChildren(
          h(
            'p',
            { class: 'msg err gcdup', role: 'alert' },
            'Not saved: ' + typed + ' is already on the list. Look it up above.',
          ),
        );
      }
      okFirst(btn.parentNode, a > L.add, 'Over ' + money(L.add) + ': a manager OKs a new card this big.', ok => {
        const c = make({ kind: 'gift', amt: a, no: typed, who: who.value, from: canBoss() ? from.value : 'sold', ok });
        if (c.from === 'sold') c.paid = paid.value;
        if (A.offline) A.offline.label('Gift card sold', c.no); // fixp9 (p20): the waiting list names it (number on a phone only)
        D().sold = { id: c.id, at: c.at, made: !typed };
        D().sell = true;
        A.save();
        amt.value = no.value = who.value = '';
        out.replaceChildren(soldBox() || '');
      });
    };
    if (d.sold) out.append(soldBox() || '');
    return h(
      'details',
      { class: 'card gcsell', open: open || d.sold ? '' : null, ontoggle: e => (D().sell = e.currentTarget.open) },
      h('summary', null, h('b', null, '+ Sell a new gift card')),
      h('label', { class: 'f' }, 'Amount ($)', amt),
      h('label', { class: 'f' }, 'Card number (printed on it). Leave empty for a new number.', no),
      h('label', { class: 'f' }, 'Name (optional)', who),
      isMgr()
        ? ''
        : h('p', { class: 'small muted' }, 'Managers and the owner see the name. Write the number on the card.'),
      canBoss() ? h('label', { class: 'f' }, 'How did they get it?', from) : '',
      h('label', { class: 'f gcpaid' }, 'Paid with', paid),
      h('div', { class: 'row' }, btn),
      rulesBox(),
      hint(
        'Over ' +
          money(L.add) +
          ' from the front desk, a manager types their PIN. The app keeps the balance; the register just sells a "Gift card" item.',
      ),
      out,
    );
  }
  // fixp3 (p08): managers and the owner give store credit right here: a box of books bought as a lot (price them
  // later), a return, or something else (say why). The name and phone go in the private area, like the rest.
  // fixp5 (p13): a manager gave $64.19 for a return here while the same refund waited for the owner. Now store credit for
  // a return runs the return flow's limit (A.refundLim, the owner's number): over it, nothing is given and it goes to the
  // owner like a refund. A refund still waiting for this customer can be closed by the credit ("Given as store credit").
  // Every credit given here by anyone but the owner goes on the owner's list (While you were away, away.js A.creditLog).
  function creditBox() {
    const d = D(),
      books = A.suits({ only: ['bookstore'] }),
      games = A.suits({ only: ['games'] }),
      amt = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'type amount' }),
      why = h(
        'select',
        null,
        // k12: a game store gave a prize as "Bought books as a lot". Each kind has its own reasons, and none is picked for it
        books ? h('option', { value: 'lot' }, 'Bought books as a lot') : h('option', { value: '' }, 'Pick why'),
        games ? [h('option', { value: 'prize' }, FROM.prize), h('option', { value: 'trade' }, FROM.trade)] : null,
        h('option', { value: 'return' }, 'Return'),
        h('option', { value: 'other' }, 'Other (say why)'),
      ),
      note = h('input', {
        type: 'text',
        autocomplete: 'off',
        maxlength: '200',
        placeholder: books
          ? 'Like: box of paperbacks'
          : games
            ? 'Like: first place, Friday tournament'
            : 'Like: wrong order, made it right',
      }),
      who = h('input', { type: 'text', autocomplete: 'off', placeholder: 'Optional' }),
      ph = h('input', { type: 'tel', autocomplete: 'off', placeholder: 'Optional' }),
      out = h('div', { 'aria-live': 'polite' }),
      waitBox = h('div', { class: 'gcwait' });
    const guard = () => !ownerNow() && !!A.refundLim;
    let wait = null,
      tick = null;
    // a refund for this customer still waiting for the owner (same phone, or the same amount sent today)
    // fixp10 (security read v453): only a phone match is pre-ticked as this customer's; the same amount alone is asked
    // ("waiting for someone else: is it this customer?"). An ask already answered is offered for closing too, and one
    // answered as given (or yes) refuses the credit unless "This is a different return" is ticked (A.creditWaiting).
    // fixp10 (p21): every matching ask is listed (two $42.50 asks, two lines; with a phone match, only phone matches),
    // and a manager or the owner sees whose it is (the name typed, or the note); ticking one unticks the others.
    const findWait = () => {
      const L = why.value === 'return' && A.creditWaiting ? A.creditWaiting(A.amt(amt.value), ph.value) : [];
      wait = L[0] || null;
      // two asks for this phone: neither is pre-ticked, so the right one is picked by hand
      const one = L.filter(x => x.ph && !x.gave).length === 1;
      tick = wait ? h('input', { type: 'checkbox', checked: !!(wait.ph && (wait.gave ? false : one)) }) : null;
      const $ = x => money(+x.amt),
        sent = x =>
          ' (sent ' +
          hm(x.sent) +
          (isMgr() && (custOf(x.id) || x.note) ? ', ' + String(custOf(x.id) || x.note).slice(0, 60) : '') +
          ')',
        saidOf = x => (x.said ? x.who + ' answered: "' + String(x.said).slice(0, 160) + '" ' : '');
      const row = (x, box) =>
        h(
          'label',
          { class: 'msg warn gcwaitline' + (x.ph ? '' : ' gcwaitother') },
          box,
          h(
            'span',
            null,
            h(
              'b',
              null,
              x.ph
                ? 'A ' +
                    $(x) +
                    ' refund for this customer ' +
                    (x.said ? 'was answered' : 'is waiting for the owner') +
                    sent(x) +
                    '. '
                : 'A refund of ' +
                    $(x) +
                    (x.said ? ' was answered for someone else' : ' is waiting for someone else') +
                    sent(x) +
                    ': is it this customer? ',
            ),
            saidOf(x),
            x.ph
              ? 'Give it as this store credit instead. That closes the refund request, so it is not given twice.'
              : 'Tick only if it is. That closes that refund request, so it is not given twice.',
          ),
        );
      const more = wait && !wait.gave ? L.filter(x => !x.gave && (x.ph || !wait.ph)) : []; // a phone match: only those
      const boxes = more.map((x, i) => (i ? h('input', { type: 'checkbox' }) : tick));
      boxes.forEach((b, i) =>
        b.addEventListener('change', () => {
          if (!b.checked) return;
          boxes.forEach(o => o !== b && (o.checked = false));
          wait = more[i];
          tick = b;
        }),
      );
      waitBox.replaceChildren(
        !wait
          ? ''
          : wait.gave
            ? h(
                'div',
                { class: 'msg err gcwaitgave' },
                h(
                  'b',
                  null,
                  (wait.ph
                    ? 'A ' + $(wait) + ' refund for this customer'
                    : 'A refund of ' + $(wait) + ' for someone else') +
                    ' was already answered' +
                    sent(wait) +
                    '. ',
                ),
                saidOf(wait),
                'The refund may be given already, so no store credit on top of it. ',
                h(
                  'label',
                  { class: 'gcwaitline gcdiff' },
                  tick,
                  h('span', null, 'This is a different return (not that ' + $(wait) + ' refund)'),
                ),
              )
            : h('div', null, ...more.map((x, i) => row(x, boxes[i]))),
      );
    };
    [amt, ph].forEach(x => x.addEventListener('input', findWait));
    why.addEventListener('change', findWait);
    const gaveBox = () => {
      const g = d.gave;
      if (!g) return null;
      if (g.asked)
        return h(
          'div',
          Object.assign({ class: 'msg warn gcasked' }, fresh(g.at) ? { role: 'status' } : {}),
          h('b', null, 'Over your ' + money(g.lim) + ' limit: not given. '),
          '✓ Sent to the owner at ' +
            hm(g.at) +
            ' (needed today). Say: "Let me check with the owner. They\'ll get back to you." If the owner says yes, they give it from their login.',
          boxBtns(g.at, null, () => {
            d.gave = null;
            A.route();
          }),
        );
      const c = byId(g.id);
      if (!c || (c.hist || []).some(x => x.void)) return (d.gave = null);
      return h(
        'div',
        Object.assign({ class: 'msg gcgave' }, fresh(g.at) ? { role: 'status' } : {}),
        h('b', null, 'Saved: store credit ' + c.no + ', ' + money(c.amt) + '. '),
        'Give them the number ' + c.no + ' (on their receipt or a slip). ',
        g.wait ? h('b', null, 'The waiting refund is closed: given as store credit ' + c.no + '. ') : null,
        g.log ? 'The owner sees it on their list. ' : null,
        slipRow(c),
        boxBtns(
          g.at,
          () => {
            voidCard(c);
            if (g.log && A.creditUndo) A.creditUndo(g.log);
            if (g.wait && A.creditClose) A.creditClose(g.wait, '', g.said);
            A.save();
            d.gave = null;
            out.replaceChildren(
              undoneLine('Undone: store credit ' + c.no + ' not given. It stays in the history at $0.'),
            );
          },
          () => {
            d.gave = null;
            A.route();
          },
          [
            c.from === 'lot' ? h('a', { href: '#/usedin' }, 'Price the books later ›') : null,
            c.from === 'lot' ? ' ' : null,
            h('a', { href: '#/gift/' + c.id }, 'Open it ›'),
          ],
          'Take back store credit ' + c.no + '? It stays in the history at $0.',
        ),
      );
    };
    const btn = h(
      'button',
      {
        class: 'btn',
        type: 'button',
        onclick: () => {
          const a = A.amt(amt.value),
            nt = note.value.trim(),
            isRet = why.value === 'return';
          if (!(a > 0)) return toast('Type the amount of store credit, like 30', { mood: 'thinking' });
          if (!why.value) return toast('Pick why first, so the history makes sense later.', { mood: 'thinking' });
          if (why.value === 'other' && !nt)
            return toast('Say why in the note, so the history makes sense later.', { mood: 'thinking' });
          // fixp10: an answered refund (given, or a yes) and no "different return" tick: refused, nothing given
          if (isRet && wait && wait.gave && !(tick && tick.checked))
            return toast(
              'Not given: the owner already answered a ' +
                money(+wait.amt) +
                ' refund. If this is a different return, tick "This is a different return" first.',
              { mood: 'thinking' },
            );
          const L = guard() ? A.refundLim() : 0,
            w = wait && !wait.gave && tick && tick.checked ? wait : null,
            at = new Date().toISOString();
          // over the limit (or no limit set): the return flow's path, nothing given
          if (guard() && isRet && (!L || a > L)) {
            const phone = ph.value.trim(),
              // fixp10 (p21) + security read v459: the typed name goes to the owner through the private customer area
              // (custmem gcc, keyed by the ask's log id), never into awayLog or the ask's words, which staff receive.
              cust = who.value.trim().slice(0, 80),
              e = A.creditLog(
                Object.assign({ amt: a, ok: false, lim: L, note: nt, sent: at }, phone ? { hasPh: true } : {}),
              ),
              q =
                'A customer wants a refund or return: ' +
                money(a) +
                ' store credit asked, over the ' +
                money(L) +
                ' limit. Not given yet.' +
                (nt ? ' Note: ' + nt : '') +
                (phone ? ' Customer phone on file.' : '') + // fixp12 (p21): the number goes to the private area below
                (w ? ' (Instead of the ' + money(+w.amt) + ' refund sent at ' + hm(w.sent) + '.)' : '');
            if ((cust || phone) && canKeep()) keepPriv(e.id, { n: cust, ph: phone });
            if (A.ownerAsk) {
              A.ownerAsk(q, true, false, { quiet: true });
              const k = A.knowMine && A.knowMine().find(x => x.q === ('TODAY: ' + q).slice(0, 1200));
              if (k) e.askId = k.id;
            }
            if (w && A.creditReplace)
              A.creditReplace(w.id, 'Replaced by the store credit ask for the same customer: answer that one.');
            A.save();
            d.gave = { asked: e.id, lim: L, at };
            out.replaceChildren(gaveBox());
            return;
          }
          const e = guard()
              ? A.creditLog(
                  Object.assign(
                    { amt: a, ok: true, note: 'Given on Gift cards' + (nt ? ': ' + nt : '') },
                    isRet
                      ? { lim: L }
                      : {
                          sit: 'other',
                          how: null,
                          res: null,
                          note: 'Store credit (' + FROM[why.value] + ')' + (nt ? ': ' + nt : ''),
                        },
                  ),
                )
              : null,
            c = make(
              Object.assign(
                { kind: 'credit', amt: a, who: who.value, from: why.value, note: nt },
                e ? Object.assign({ link: e.id }, isRet ? { id: 'rt-' + e.id } : {}) : {},
              ),
            );
          if (e) e.card = c.no;
          if (ph.value.trim()) keepPriv(c.id, { ph: ph.value });
          const said = w ? 'Given as store credit ' + c.no + ' instead, by ' + A.me() + '. Nothing more to do.' : '';
          if (w && A.creditClose) A.creditClose(w.id, c.no, said);
          d.gave = { id: c.id, at: c.at, log: e ? e.id : '', wait: w ? w.id : '', said };
          A.save();
          A.giftPre = null;
          amt.value = note.value = who.value = ph.value = '';
          findWait();
          out.replaceChildren(gaveBox() || '');
        },
      },
      'Give store credit',
    );
    // Jan 1 2027 (k11): "Give a prize" on an event (events.js) fills in who, why and which event; the amount is typed here
    const pre = A.giftPre && Date.now() - A.giftPre.at < 10 * 6e4 ? A.giftPre : null;
    // round 3 (k10): the second prize opened with the first one's "Saved" box still on it
    if (pre && !pre.seen) d.gave = null;
    if (d.gave) out.append(gaveBox() || '');
    if (pre) {
      if (![...why.options].some(o => o.value === pre.from))
        why.append(h('option', { value: pre.from }, FROM[pre.from]));
      why.value = pre.from;
      note.value = pre.note;
      who.value = pre.who;
      if (!pre.seen)
        setTimeout(() => {
          amt.closest('details').scrollIntoView({ block: 'start' });
          amt.focus({ preventScroll: true });
        }, 60);
      pre.seen = true;
    }
    return h(
      'details',
      { class: 'card gccredit', open: d.gave || pre ? '' : null },
      h('summary', null, h('b', null, '+ Give store credit')),
      pre
        ? h(
            'p',
            { class: 'small' },
            'A prize for ' + pre.t + '. Type the amount. ',
            h('a', { href: pre.back }, 'Back to the event ›'),
          )
        : '',
      h('label', { class: 'f' }, 'Amount ($)', amt),
      h('label', { class: 'f' }, 'Why', why),
      h('label', { class: 'f' }, 'Note', note),
      h('label', { class: 'f' }, 'Name (optional)', who),
      canKeep() ? h('label', { class: 'f' }, 'Phone (managers and the owner only)', ph) : '',
      guard() && A.refundLim()
        ? h(
            'p',
            { class: 'small gclim' },
            'A return over ' +
              money(A.refundLim()) +
              ' (your refund limit) goes to the owner first, like a refund.' +
              (books ? ' Books bought as a lot: the used-book buying rules, not the refund limit.' : ''), // fixp12 (p21)
          )
        : '',
      waitBox,
      h('div', { class: 'row' }, btn),
      hint('No money changes hands now. They spend it at the counter later, a bit at a time.'),
      out,
    );
  }
  // fixp7 (p17): "#088" was on the list and "88" was saved again (spent twice). The same number, written another way, is
  // refused with the card shown; the same name and amount (and date) asks first. A card undone or removed doesn't count.
  const shortName = n => {
    const w = String(n || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return w.length > 1 ? w[0] + ' ' + w[w.length - 1][0] + '.' : w[0] || '';
  };
  const letters = n =>
    String(n || '')
      .toLowerCase()
      .replace(/[^a-z]/g, '');
  const stillOn = () => cards().filter(c => !(c.hist || []).some(x => x.void) && !removedLine(c));
  const cardSay = c =>
    [(/^\d/.test(c.no) ? '#' : '') + c.no, shortName(nameOf(c)), money(bal(c)) + ' left'].filter(Boolean).join(' · ');
  function paperBox(open) {
    const no = h('input', { type: 'text', autocomplete: 'off', placeholder: 'If the paper has one' }),
      who = h('input', { type: 'text', autocomplete: 'off' }),
      amt = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'type amount' }),
      orig = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Optional' }),
      day = h('input', { type: 'date', max: today() }),
      exp = h('input', {
        type: 'text',
        autocomplete: 'off',
        maxlength: '40',
        placeholder: 'Optional, like "Dec 2027"',
      }),
      kind = h(
        'select',
        null,
        h('option', { value: 'gift' }, 'Gift card'),
        h('option', { value: 'credit' }, 'Store credit slip'),
      ),
      out = h('div', { class: 'gcpaperout', 'aria-live': 'polite' });
    const open1 = c => h('a', { href: '#/gift/' + c.id }, 'Open it ›');
    const save = force => {
      out.replaceChildren();
      const a = A.amt(amt.value),
        o = orig.value.trim() ? A.amt(orig.value) : 0;
      if (!(a > 0)) return toast('Type the amount left on the paper card.', { mood: 'thinking' });
      if (!who.value.trim() && !no.value.trim())
        return toast('Type the name or the number on it, so it can be found.', { mood: 'thinking' });
      if (orig.value.trim() && !(o >= a))
        return toast('The original amount is what the card started with: the same as or more than what is left.', {
          mood: 'thinking',
        });
      const k = noKey(no.value),
        same = k ? stillOn().filter(c => noKey(c.no) === k) : [],
        twin = same.find(c => c.kind === (kind.value === 'credit' ? 'credit' : 'gift'));
      if (twin)
        return out.replaceChildren(
          h(
            'p',
            { class: 'msg warn gcpaperdup', role: 'status' },
            h('b', null, 'Already on the list: ' + cardSay(twin) + '. '),
            'Not saved, so it can’t be spent twice. ',
            open1(twin),
          ),
        );
      if (!force) {
        const nm = letters(who.value),
          look =
            same[0] ||
            (nm &&
              stillOn().find(
                c =>
                  letters(nameOf(c)) === nm &&
                  (r2(c.amt) === r2(a) || bal(c) === r2(a)) &&
                  (!day.value || !c.day || c.day === day.value),
              ));
        if (look)
          return out.replaceChildren(
            h(
              'div',
              { class: 'msg warn gcpaperask', role: 'status' },
              h(
                'p',
                null,
                h('b', null, 'Looks like the same card as ' + cardSay(look) + '. Add anyway?'),
                ' ',
                open1(look),
              ),
              h(
                'div',
                { class: 'row' },
                h('button', { class: 'btn sm gcaddany', type: 'button', onclick: () => save(true) }, 'Add anyway'),
                h(
                  'button',
                  { class: 'btn quiet sm', type: 'button', onclick: () => out.replaceChildren() },
                  'No, don’t add',
                ),
              ),
            ),
          );
      }
      const c = make({
        kind: kind.value,
        amt: a,
        no: no.value,
        who: who.value,
        from: 'paper',
        day: day.value || today(),
      });
      if (o > a) c.orig = r2(o);
      if (exp.value.trim()) c.exp = exp.value.trim().slice(0, 40);
      c.nodate = !day.value; // fixp8 (p17): owed from its typing day, unless the owner says it was owed before
      A.save();
      // fixp8 (p17): "Write 88 on the paper card" only when the app made the number (88 is on it already)
      A.undoToast(
        'Typed in: ' +
          c.no +
          ', ' +
          money(c.amt) +
          '.' +
          (no.value.trim() ? '' : ' Write ' + c.no + ' on the paper card.'),
        () => {
          voidCard(c);
          A.save();
          A.route();
        },
        15000,
        null,
        { item: 'gc' + c.id },
      );
      A.route();
    };
    if (open)
      setTimeout(() => {
        const el = document.getElementById('gcpaper');
        if (el) el.scrollIntoView({ block: 'start' });
      }, 60);
    return h(
      'details',
      Object.assign({ class: 'card gcpaper', id: 'gcpaper' }, open ? { open: '' } : {}),
      h('summary', null, h('b', null, 'Type in an old paper card')),
      h('p', { class: 'small' }, "The app can't check paper cards: type what the paper says."),
      h('label', { class: 'f' }, 'Kind', kind),
      h('label', { class: 'f' }, 'Number on it', no),
      h('label', { class: 'f' }, 'Name on it', who),
      h('label', { class: 'f' }, 'Amount left ($)', amt),
      h('label', { class: 'f' }, 'Original amount ($)', orig),
      h('label', { class: 'f' }, 'Date on the card', day),
      h('label', { class: 'f' }, 'Expires (as written)', exp),
      h('p', { class: 'small muted' }, 'Gift card expiry rules differ by state: ask your accountant.'),
      out,
      h('button', { class: 'btn gcpapersave', type: 'button', onclick: () => save(false) }, 'Save the paper card'),
    );
  }
  // Two devices can use the same card. Get the newest balance first (4 seconds at most), and send the use right away.
  const live = () => !!(A.sb && !A.demo && A.sync && A.sync.pull);
  const unsure = () => live() && !!(A.offline && A.offline.queued());
  const newest = () =>
    !live() || unsure()
      ? Promise.resolve()
      : Promise.race([Promise.resolve(A.sync.pull()).catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
  const sendNow = () => {
    if (live())
      Promise.resolve(A.sync.push())
        .catch(() => {})
        .then(() => /^#\/gift\//.test(location.hash) && A.route());
  };
  // Why the database marked a card or a line (supabase/secure.sql gift_keep), for a manager or the owner
  const CHK = {
    ok: "Over the limit, and no manager's PIN was typed on that login.",
    over: 'More was used than was left. It may have been used on two devices at the same time.',
    kind: 'A paper or free card that did not come from a manager.',
    return: 'Store credit with no refund decision for that amount behind it, or over the refund limit.',
    visit: 'Store credit with no used-book visit for that amount behind it.',
    twice: 'Another card already has this number.',
    undo: 'An older use was put back on the card.',
    void: 'An older card was taken back to $0.',
  };
  function lookBox(list) {
    const L = [];
    list.forEach(c =>
      [c].concat(c.hist || []).forEach(x => {
        if (x.chk && !x.seen) L.push({ c, x });
      }),
    );
    if (!L.length) return null;
    return h(
      'div',
      { class: 'card gclookat' },
      h('h2', null, 'Worth a look (' + L.length + ')'),
      L.slice(0, 50).map(({ c, x }) =>
        h(
          'div',
          { class: 'item' },
          h('a', { href: '#/gift/' + c.id }, h('b', null, c.no + ' · ' + money(Math.abs(+x.amt || 0)))),
          h(
            'span',
            { class: 'small' },
            ' ' +
              [A.fmtDate(x.day || c.day), x.by, x.lg && x.lg !== x.by ? 'from the login "' + x.lg + '"' : '']
                .filter(Boolean)
                .join(' · '),
          ),
          h(
            'p',
            { class: 'small' },
            CHK[x.chk] || 'Check this one.',
            x.late
              ? ' It reached the store later, at ' + hm(x.late) + ' on ' + A.fmtDate(A.isoDay(new Date(x.late))) + '.'
              : '',
          ),
          !isOwner() && x.lg && x.lg === A.myName
            ? h('p', { class: 'small muted' }, 'It came from your login, so someone else looks at it.')
            : canBoss()
              ? h(
                  'button',
                  {
                    class: 'btn ghost sm',
                    type: 'button',
                    onclick: () => {
                      x.seen = A.me();
                      A.save();
                      A.route();
                    },
                  },
                  'I looked at it',
                )
              : '',
        ),
      ),
    );
  }
  // fixp4 (p10): Shopify POS has no checked steps for spending this app's cards, so the words say what is true and
  // send the rest to the owner (frontdesk.js RING.credit says the same)
  // fixp5 (p14): once the owner picks the way (#/giftlist, gift[site].set.reg), the clerk gets that one way
  const regWay = () => {
    const w = (((S().gift || {})[S().site] || {}).set || {}).reg;
    return w === 'discount' || w === 'payment' ? w : '';
  };
  // fixp11 (p25 #2): "does it expire? online? events? cash back?" had no answer at the counter. The owner's rules
  // (gift[site].set.rules), starter answers until saved: shown under Sell a new gift card and in Ask the app.
  const RULES = [
    [
      'exp',
      'Expires?',
      [
        ['never', 'Never expires'],
        ['5y', 'Expires 5 years after it was sold'],
      ],
    ],
    [
      'online',
      'Online?',
      [
        ['no', 'In the store only, not online'],
        ['yes', 'Works in the store and online'],
      ],
    ],
    [
      'events',
      'Events?',
      [
        ['yes', 'Works for store events'],
        ['no', 'Not for store events'],
      ],
    ],
    [
      'cash',
      'Cash back?',
      [
        ['no', 'No cash back for what is left'],
        ['small', 'Cash back when only a little is left'],
      ],
    ],
    [
      'ret',
      'Refunds?',
      [
        ['no', 'No refunds on a sold card'],
        ['yes', 'An unused card can be refunded'],
      ],
    ],
  ];
  const ASK = {
    exp: /\bexpir\w*/,
    online: /\bonline\b|\bweb ?site\b|\binternet\b/,
    events: /\bevents?\b|\bsign[- ]?ups?\b/,
    cash: /\bcash (back|out)\b|\bchange back\b/,
    ret: /\b(return|refund)\w*/,
  };
  const rulesOf = () => {
    const r = (((S().gift || {})[S().site] || {}).set || {}).rules || {};
    return { r, ok: !!r.ok, lines: RULES.map(([k, , o]) => (o.find(x => x[0] === r[k]) || o[0])[1]) };
  };
  // q: a question ("does it expire?"): only the lines it asks about (all when none match)
  A.giftRules = q => {
    const g = rulesOf(),
      hit = q ? RULES.map((x, i) => (ASK[x[0]].test(q) ? g.lines[i] : '')).filter(Boolean) : [];
    return Object.assign(g, { hit: hit.length ? hit : g.lines });
  };
  const rulesBox = () => {
    const g = rulesOf();
    return h(
      'p',
      { class: 'small gcrules' },
      h('b', null, 'Gift card rules: '),
      g.lines.join(' · ') + '.',
      g.ok ? '' : " (Starter rules: the owner hasn't checked them yet.)",
    );
  };
  // fixp8 (p17): the owner was told to "ask the owner": they get a link to where they pick
  const regSay = (c, use, more) => {
    const nm = '"' + (c.kind === 'credit' ? 'Store credit ' : 'Gift card ') + c.no + '"',
      w = regWay(),
      rest = more > 0 ? ', the rest (' + money(more) + ') in cash or card.' : '. Nothing more to take.';
    return [
      'ring the sale, take ' +
        money(use) +
        (w === 'discount'
          ? ' off as a custom discount named ' + nm + rest
          : w === 'payment'
            ? ' as a custom payment named ' + nm + rest
            : ' off as a custom discount or a payment named ' +
              nm +
              (ownerNow() ? ' (' : ' (ask the owner which way your register does it)' + rest)),
      !w && ownerNow()
        ? [h('a', { class: 'gcregpick', href: '#/giftlist/reg' }, 'Pick which way on Gift cards ›'), ')' + rest]
        : '',
    ];
  };
  // Ring up a sale's gift card step (frontdesk.js), once the owner picked; null keeps its own words
  A.giftRegStep = () =>
    !A.viewOn || !A.viewOn('gift')
      ? null
      : regWay() === 'discount'
        ? 'Take the card\'s part off as a custom discount named "Store credit SC-…" (or "Gift card GC-…").'
        : regWay() === 'payment'
          ? 'Take the card\'s part as a custom payment named "Store credit SC-…" (or "Gift card GC-…").'
          : null;
  function cardView(v, c) {
    const b = bal(c),
      L = lim(),
      d = D(),
      rm = removedLine(c);
    v.append(
      head(
        kindWord(c),
        c.no + ' · ' + money(b),
        (nameOf(c) ? nameOf(c) + ' · ' : '') +
          (c.from !== 'paper'
            ? 'started ' + money(c.amt) + ' on ' + A.fmtDate(c.day)
            : paperSay(c) +
              (undated(c) ? ' on ' + A.fmtDate(c.day) + ' (no date on it)' : ' · dated ' + A.fmtDate(c.day))),
      ),
      h(
        'p',
        { class: 'small' },
        cameFrom()
          ? h('a', { href: came }, '← ' + (BACK[came.slice(2).split('/')[0]] || 'Back'))
          : h('a', { href: '#/gift' }, '← Look up another card'),
      ),
    );
    if (isMgr() && c.from === 'lot')
      v.append(h('p', { class: 'small' }, h('a', { href: '#/usedin' }, 'Price the books later (Used books) ›')));
    if (d.undone && d.undone.id === c.id && !d.done && Date.now() - d.undone.at < 300000)
      v.append(undoneLine(d.undone.t, !fresh(new Date(d.undone.at).toISOString())));
    if (d.done && d.done.id === c.id) {
      const dn = d.done;
      v.append(
        h(
          'div',
          Object.assign({ class: 'msg gcdone' }, fresh(dn.at) ? { role: 'status' } : {}),
          h('b', null, 'Used ' + money(dn.use) + ' at ' + hm(dn.at) + '. Left on the card: ' + money(b) + '. '),
          h('b', null, 'On the register: '),
          regSay(c, dn.use, dn.more),
          ' ',
          h('a', { href: '#/ringup/credit' }, 'All the steps ›'),
          boxBtns(
            dn.at,
            () => {
              const c3 = byId(c.id) || c;
              if (D().done && D().done.at === dn.at) D().done = null;
              if ((c3.hist || []).some(x => x.undo === dn.line)) return A.route();
              c3.hist.push(line(dn.use, 'Undo of ' + money(dn.use) + ' at ' + hm(dn.at), { undo: dn.line }));
              D().undone = { id: c3.id, t: 'Undone: ' + money(dn.use) + ' put back on ' + c3.no + '.', at: Date.now() };
              A.save();
              A.route();
            },
            () => {
              D().done = null;
              A.route();
            },
            null,
            'Put ' + money(dn.use) + ' back on the card?',
          ),
        ),
      );
    }
    if (b < 0)
      v.append(
        h(
          'p',
          { class: 'card msg warn gcover' },
          h('b', null, 'More was used than this card had: ' + money(-b) + ' too much. '),
          'It was used somewhere else too. Is the customer still here? Collect ' +
            money(-b) +
            ' in cash or card. If not, tell a manager.',
        ),
      );
    else if (b > 0 && unsure())
      v.append(
        h(
          'p',
          { class: 'small gcoffline' },
          'No signal: this is what this device last saw. It can’t check if the card was used somewhere else since.',
        ),
      );
    if (rm)
      v.append(
        h(
          'p',
          { class: 'card msg gcremoved' },
          h('b', null, 'Removed: typed by mistake. '),
          'By ' + rm.by + ' on ' + A.fmtDate(rm.day) + '. It counts nowhere now; this page is kept as a record.',
        ),
      );
    else if (b <= 0)
      v.append(
        h('p', { class: 'card msg' }, h('b', null, 'Nothing left on this card. '), 'It stays on the list as a record.'),
      );
    else {
      const total = h('input', {
        type: 'text',
        inputmode: 'decimal',
        autocomplete: 'off',
        placeholder: 'type amount',
        value: d.total,
        'aria-describedby': 'gcsay',
      });
      const note = h('input', {
        type: 'text',
        autocomplete: 'off',
        maxlength: '200',
        placeholder: 'Optional',
        value: d.note,
      });
      const say = h('p', { id: 'gcsay', class: 'gcsay', 'aria-live': 'polite' });
      const btn = h('button', { class: 'btn', type: 'button', disabled: true }, 'Use');
      const redo = () => {
        d.total = total.value;
        d.note = note.value;
        const t = A.amt(total.value),
          u = useSay(bal(c), t);
        btn.disabled = !(u.use > 0);
        btn.textContent = u.use > 0 ? 'Use ' + money(u.use) : 'Use';
        say.replaceChildren(
          !(t > 0)
            ? ''
            : u.more > 0
              ? h(
                  'span',
                  null,
                  h('b', null, 'Collect ' + money(u.more) + ' more'),
                  ' (cash or card). The card pays ' + money(u.use) + ' and is then empty.',
                )
              : h('span', null, 'The card pays it all. ' + money(u.left) + ' stays on the card.'),
        );
      };
      total.oninput = redo;
      note.oninput = redo;
      let busy = false; // a second tap while the newest balance is on its way
      btn.onclick = () => {
        const u = useSay(bal(c), A.amt(total.value)),
          said = note.value.trim();
        if (!(u.use > 0) || busy) return;
        okFirst(btn.parentNode, u.use > L.use, 'Over ' + money(L.use) + ': a manager OKs a use this big.', async ok => {
          if (busy) return;
          busy = true;
          await newest();
          busy = false;
          const c2 = byId(c.id) || c,
            u2 = useSay(bal(c2), u.use + u.more);
          // used on another device since this page was drawn: say so before anything is written down
          if (u2.use < u.use) {
            toast(
              'This card was just used somewhere else. ' +
                money(Math.max(0, bal(c2))) +
                ' is left. Check it and tap Use again.',
              { mood: 'thinking' },
            );
            return A.route();
          }
          const ln = line(-u2.use, said, ok ? { ok } : null);
          c2.hist.push(ln);
          A.save();
          d.total = d.note = '';
          d.done = { id: c2.id, use: u2.use, more: u2.more, at: ln.at, line: ln.id };
          d.undone = null;
          sendNow();
          A.route();
        });
      };
      v.append(
        h(
          'div',
          { class: 'card gcuse' },
          h('h2', null, 'Use the card'),
          h('label', { class: 'f' }, "This sale's total, with tax ($)", total),
          say,
          h('label', { class: 'f' }, 'Note (optional)', note),
          h('div', { class: 'row' }, btn),
          hint(
            'Over ' +
              money(L.use) +
              ' from the front desk, a manager types their PIN. No manager here? Use ' +
              money(L.use) +
              ' now and the rest next time.',
          ),
        ),
      );
      redo();
    }
    if (canBoss() && !rm) v.append(mgrBox(c));
    else if (isMgr() && !rm) v.append(A.ownPhone('Change the name or fix the balance'));
    if (canBoss() && c.from === 'paper' && !rm && !(c.hist || []).some(x => (+x.amt < 0 && !x.fix) || x.void))
      v.append(mistakeRow(c));
    if (isMgr()) v.append(lookBox([c]) || '');
    v.append(
      h(
        'div',
        { class: 'card gchist' },
        h('h2', null, 'History'),
        // fixp3 (p08): every line on its own row, with its time and id (a use, its Undo and the same use again read as one)
        h(
          'ol',
          { class: 'small gchistlist' },
          // fixp8 (p17): a paper card's line is the day it was typed in; the date on the card is a note
          h(
            'li',
            { 'data-id': c.id },
            A.fmtDate(c.from === 'paper' && c.at ? localDay(c.at) : c.day) +
              ' · +' +
              money(c.amt) +
              ' · ' +
              (FROM[c.from] || c.from) +
              ' · ' +
              c.by +
              (c.ok ? ' (OK: ' + c.ok + ')' : '') +
              (c.from === 'paper'
                ? ' · ' +
                  paperSay(c) +
                  (undated(c) ? ' · no date on it' : ' · dated ' + A.fmtDate(c.day)) +
                  (c.owedFrom ? ' · counted as owed from ' + A.fmtDate(c.owedFrom) : '')
                : '') +
              (c.exp ? ' · expires (as written): ' + c.exp : '') +
              (c.note ? ' · ' + c.note : ''),
          ),
          (c.hist || []).map(x =>
            h(
              'li',
              { 'data-id': x.id },
              A.fmtDate(x.day) +
                (x.at ? ' ' + hm(x.at) : '') +
                ' · ' +
                (+x.amt < 0 ? '−' + money(-x.amt) : x.amt > 0 ? '+' + money(x.amt) : '') +
                ' · ' +
                x.by +
                (isMgr() && x.lg && x.lg !== x.by ? ' (login: ' + x.lg + ')' : '') +
                (x.ok ? ' (OK: ' + x.ok + ')' : '') +
                (x.note ? ' · ' + x.note : ''),
            ),
          ),
        ),
      ),
    );
  }
  // fixp7 (p17): what a paper card said when it was typed in
  const paperSay = c =>
    c.orig > c.amt
      ? 'started ' + money(c.orig) + ', ' + money(c.amt) + ' left when typed in'
      : money(c.amt) + ' when typed in';
  // fixp7 (p17): a paper card typed by mistake could only be zeroed and stayed on the list. With no use on it, a manager
  // or the owner takes it off: a line in its history (the card itself is kept, as the database keeps every card), off
  // the list and the owed total, listed under "Removed: typed by mistake". Undo puts it back.
  function mistakeRow(c) {
    return h(
      'p',
      { class: 'small gcmistakerow' },
      h(
        'button',
        {
          class: 'linkbtn gcmistake',
          type: 'button',
          onclick: () => {
            const ln = line(-Math.max(0, bal(c)), 'Removed: typed by mistake by ' + A.me(), { mistake: true });
            c.hist.push(ln);
            A.save();
            A.undoToast(
              'Removed ' + c.no + ': typed by mistake. It is off the list and the owed total.',
              () => {
                const c2 = byId(c.id) || c;
                if (c2.hist.some(x => x.unmistake === ln.id)) return;
                c2.hist.push(line(-ln.amt, 'Put back (not a mistake)', { unmistake: ln.id }));
                A.save();
                A.route();
              },
              15000,
              null,
              { item: 'gcrm' + c.id },
            );
            location.hash = cameFrom() || '#/giftlist';
          },
        },
        'Typed by mistake: remove',
      ),
      ' ',
      h('span', { class: 'muted' }, 'Only for a card never used. It stays in the history.'),
    );
  }
  // Managers and the owner: the name, a private phone for store credit, and a balance fix (kept as a line, with why).
  function mgrBox(c) {
    const who = h('input', { type: 'text', autocomplete: 'off', value: nameOf(c), 'aria-label': 'Name' });
    const ph = h('input', {
      type: 'tel',
      autocomplete: 'off',
      value: phoneOf(c.id),
      'aria-label': 'Phone (managers only)',
    });
    const fixTo = h('input', {
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      'aria-label': 'Correct balance ($)',
    });
    const why = h('input', { type: 'text', autocomplete: 'off', maxlength: '200', 'aria-label': 'Why' });
    const op = openMgr === c.id;
    openMgr = '';
    // fixp9 (p21): "Add their name ›" lands on the Name box, not the top of the page
    if (op)
      setTimeout(() => {
        if (!who.isConnected) return;
        who.scrollIntoView({ block: 'center' });
        who.focus({ preventScroll: true });
      }, 80);
    return h(
      'details',
      { class: 'card gcmgr', open: op ? '' : null },
      h('summary', null, 'Name, phone or a balance fix (managers)'),
      h('label', { class: 'f' }, 'Name', who),
      canKeep() ? h('label', { class: 'f' }, 'Phone (managers and the owner only)', ph) : '',
      h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            const n = who.value.trim().slice(0, 80),
              was = nameOf(c);
            if (n !== was) {
              if (c.kind === 'credit') {
                if (!canKeep()) return toast('Names on store credit are kept on manager and owner logins only.');
                keepPriv(c.id, { n });
                c.hist.push(line(0, 'Name changed')); // the name itself stays private
              } else {
                c.hist.push(line(0, 'Name: ' + (n || '(none)') + (was ? ' (was ' + was + ')' : '')));
                c.who = n;
              }
            }
            if (canKeep()) {
              keepPriv(c.id, { ph: ph.value });
            }
            A.save();
            toast('Saved: ' + c.no + (n ? ', ' + n : '') + '.');
            A.route();
          },
        },
        'Save name and phone',
      ),
      h('label', { class: 'f' }, 'Correct balance ($)', fixTo),
      h('label', { class: 'f' }, 'Why', why),
      h(
        'button',
        {
          class: 'btn sm ghost',
          type: 'button',
          onclick: () => {
            const a = A.amt(fixTo.value);
            if (!(a >= 0) || fixTo.value.trim() === '')
              return toast('Type what should be on the card, like 12.50', { mood: 'thinking' });
            if (!why.value.trim()) return toast('Say why, so the history makes sense later.', { mood: 'thinking' });
            const diff = r2(a - bal(c));
            if (!diff) return toast('That is already the balance.');
            c.hist.push(line(diff, 'Balance fixed: ' + why.value.trim(), { fix: true }));
            A.save();
            toast('Fixed: ' + c.no + ' now ' + money(bal(c)) + '. Kept in the history.');
            A.route();
          },
        },
        'Fix the balance',
      ),
    );
  }

  // fixp10 (p24): "Sold on the register (not numbered): $X", and the days it comes from in a fold (regOn's rule)
  function regLine(rg) {
    const day = d => A.fmtDate(d).replace(/, \d{4}$/, '');
    if (!(rg.sum > 0) && !rg.same.length) return null;
    return h(
      'div',
      { class: 'small gcreg' },
      rg.sum > 0
        ? h(
            'p',
            null,
            h('b', null, 'Sold on the register (not numbered): ' + money(rg.sum)),
            '. From "Gift cards sold" on Today\'s sales, less what unnumbered cards paid. ',
            h('a', { href: '#/sales' }, "Today's sales ›"),
          )
        : null,
      h(
        'details',
        null,
        h('summary', null, 'Which days ›'),
        h(
          'ul',
          null,
          rg.days.map(x =>
            h(
              'li',
              null,
              day(x.d) +
                ': ' +
                money(x.reg) +
                ' on the register' +
                (x.app > 0 ? ', ' + money(x.app) + ' of it on this list' : '') +
                ' → ' +
                money(x.s) +
                ' not numbered',
            ),
          ),
          rg.same.map(x =>
            h(
              'li',
              null,
              day(x.d) + ': ' + money(x.amt) + ' on the register is the cards on this list (counted once).',
            ),
          ),
        ),
        h(
          'p',
          { class: 'muted' },
          "A card on this list that starts on a day is taken as one of that day's register cards, so it counts once.",
        ),
      ),
    );
  }
  // ---------- managers and the owner: the whole list (#/giftlist, Money > Cash) ----------
  let listNo = false;
  function listView(v) {
    fromOld();
    // fixp7 (p17): oldest first, or by number (55, 88, 101: numbers as numbers); cards typed by mistake in their own fold
    const all = cards()
        .slice()
        .sort(listNo ? byNo : (a, b) => (a.day || '').localeCompare(b.day || '')),
      mis = all.filter(removedLine),
      open = all.filter(c => bal(c) > 0),
      gone = all.filter(c => bal(c) <= 0 && !removedLine(c)),
      o = owed(all),
      rg = A.giftRegOn(today()) || { sum: 0, days: [], same: [] }, // fixp10 (p24): sold on the register, no number
      old = open.filter(c => idle(c, today())),
      ts = A.taxState ? A.taxState() : {};
    v.append(head('Money · ' + A.site().name, 'Gift cards and store credit', null));
    // fixp8 (p17): #/giftlist/reg opens at "On the register, a card pays…"
    if (A.param && (A.param() === 'reg' || A.param() === 'rules'))
      setTimeout(() => {
        const el = document.querySelector(A.param() === 'rules' ? 'main .gcruleset' : 'main .gcregway');
        if (el) el.scrollIntoView({ block: 'center' });
      }, 60);
    const row = c =>
      h(
        'a',
        { class: 'item', href: '#/gift/' + c.id },
        h('b', null, c.no + ' · ' + money(bal(c))),
        h(
          'span',
          { class: 'small' },
          ' ' +
            [kindWord(c), nameOf(c), 'since ' + A.fmtDate(c.day), FROM[c.from] || c.from].filter(Boolean).join(' · '),
        ),
      );
    v.append(
      h(
        'div',
        { class: 'card gcowed' },
        h(
          'h2',
          null,
          'Owed on gift cards and store credit: ' +
            money(r2(o.sum + rg.sum)) +
            // fixp11 (p24): "(0 cards + register cards)" read oddly: "(sold on the register)" when the list has none
            (!o.n && rg.sum > 0
              ? ' (sold on the register)'
              : ' (' + o.n + (o.n === 1 ? ' card' : ' cards') + (rg.sum > 0 ? ' + register cards)' : ')')),
        ),
        regLine(rg),
        (() => {
          const ob = owedBy(all);
          return ob.gift.n && ob.credit.n
            ? h(
                'p',
                { class: 'gcsplit' },
                'Gift cards ' + money(ob.gift.sum) + ' · Store credit ' + money(ob.credit.sum),
              )
            : null;
        })(),
        h('p', { class: 'small' }, 'It is money you owe customers, not income, until they use it.'),
        // fixp7 (p17): typing in old paper cards was only on the lookup page
        canBoss()
          ? h('p', { class: 'small gcpaperlink' }, h('a', { href: '#/gift/paper' }, 'Type in an old paper card ›'))
          : null,
        // fixp4 (p09): the last month-end's figure, for the books
        (() => {
          const me = addDaysIso(today().slice(0, 8) + '01', -1),
            oe = A.giftOwedOn(me) || owedOn(all, me),
            // fixp13 (p28): the register's own Dec 31 balance typed on the year-end page (owner only), so this line
            // and that page agree: "$0.00" here read against "$1,240.00" there
            yp = me.slice(5) === '12-31' ? (((S().duties || {})[S().site] || {}).yrpack || {})[me.slice(0, 4)] : null,
            rb = yp && yp.reg != null && +yp.reg > 0 ? +yp.reg : 0;
          return h(
            'div',
            { class: 'small gcmonthend' },
            'Owed on ' +
              A.fmtDate(me).replace(/, \d{4}$/, '') +
              ': ' +
              money(r2(oe.sum + rb)) +
              (rb ? ' (with ' + money(rb) + " on your register's own cards, typed on the year-end page)" : '') +
              ' (for your books at month end).',
            A.giftLateAsk(me),
          );
        })(),
        h(
          'p',
          { class: 'small muted' },
          ts.wi
            ? "Rough guide: in Wisconsin a gift card isn't taxed when sold; sales tax is charged when it buys taxable things. Check with your accountant."
            : 'Sales tax on gift cards depends on your state. Check with your accountant.',
        ),
        open.length > 1
          ? h(
              'p',
              { class: 'small row gcsort', role: 'group', 'aria-label': 'Order' },
              [
                [false, 'Oldest first'],
                [true, 'By number'],
              ].map(([k, t]) =>
                h(
                  'button',
                  {
                    class: 'btn quiet sm',
                    type: 'button',
                    'aria-pressed': String(listNo === k),
                    onclick: () => {
                      listNo = k;
                      A.route();
                    },
                  },
                  (listNo === k ? '✓ ' : '') + t,
                ),
              ),
            )
          : null,
        open.length
          ? h('div', { class: 'list' }, open.map(row))
          : h(
              'p',
              { class: 'muted small' },
              (rg.sum > 0 ? 'No numbered cards owed.' : 'Nothing owed.') + ' New cards show here.',
            ),
      ),
    );
    {
      const lb = lookBox(all);
      if (lb) v.append(lb);
    }
    if (old.length)
      v.append(
        h(
          'div',
          { class: 'card gcold' },
          h('h2', null, 'Not used in 12 months or more (' + old.length + ')'),
          // fixp9 (p19): how much sits unused, from each card's last use (or the day it started)
          (() => {
            const sum = L => money(L.reduce((a, c) => a + bal(c), 0)) + ' (' + L.length + ')',
              old3 = old.filter(c => lastDay(c) <= addDaysIso(today(), -365 * 3));
            return h(
              'p',
              { class: 'gcage' },
              'Unused 1 year or more: ' + sum(old) + (old3.length ? ' · 3 years or more: ' + sum(old3) : ''),
            );
          })(),
          h('div', { class: 'list' }, old.map(row)),
          h(
            'p',
            { class: 'small muted' },
            "What to do with old unused balances depends on your state's rules. Ask your accountant about unclaimed property before you clear any.",
          ),
        ),
      );
    if (gone.length)
      v.append(
        h(
          'details',
          { class: 'card gcgone' },
          h('summary', null, 'Used up (' + gone.length + ')'),
          h('div', { class: 'list' }, gone.map(row)),
        ),
      );
    if (mis.length)
      v.append(
        h(
          'details',
          { class: 'card gcmis' },
          h('summary', null, 'Removed: typed by mistake (' + mis.length + ')'),
          h(
            'div',
            { class: 'list' },
            mis.map(c => {
              const x = removedLine(c);
              return h(
                'a',
                { class: 'item', href: '#/gift/' + c.id },
                h('b', null, c.no + ' · ' + money(c.amt)),
                h(
                  'span',
                  { class: 'small' },
                  ' ' + [nameOf(c), 'removed by ' + x.by + ', ' + A.fmtDate(x.day)].filter(Boolean).join(' · '),
                ),
              );
            }),
          ),
        ),
      );
    if (isOwner()) {
      const L = lim(),
        box = (k, val) =>
          h('input', {
            inputmode: 'decimal',
            value: String(val),
            style: 'width:6em',
            'aria-label': k === 'useMax' ? 'Use limit ($)' : 'New card limit ($)',
            onchange: e => {
              const a = A.amt(e.target.value);
              if (!(a > 0)) return toast('Type a dollar amount, like 50');
              G().set[k] = a;
              A.save();
              toast('Saved: ' + money(a) + '.');
            },
          });
      v.append(
        h(
          'div',
          { class: 'card gcset' },
          h('h2', null, 'When the front desk asks a manager'),
          h(
            'p',
            { class: 'small' },
            'A use over $ ',
            box('useMax', L.use),
            ' or a new card over $ ',
            box('newMax', L.add),
            " needs a manager's or your PIN.",
          ),
          // fixp5 (p14): how the register takes a card's part, picked once; staff then get that one way
          (() => {
            const w = regWay(),
              pick = (k, t) =>
                h(
                  'button',
                  {
                    class: 'btn ghost sm',
                    type: 'button',
                    'aria-pressed': String(w === k),
                    onclick: () => {
                      G().set.reg = k;
                      A.save();
                      toast(
                        'Saved: staff take it ' + (k === 'discount' ? 'as a custom discount.' : 'as a custom payment.'),
                      );
                      A.route();
                    },
                  },
                  (w === k ? '✓ ' : '') + t,
                );
            return h(
              'div',
              { class: 'gcregway' },
              h('h3', { class: 'small', id: 'gcregq' }, 'On the register, a card pays…'),
              h(
                'div',
                { class: 'row', role: 'group', 'aria-labelledby': 'gcregq' },
                pick('discount', 'As a custom discount'),
                pick('payment', 'As a custom payment'),
              ),
              h(
                'p',
                { class: 'small muted' },
                w ? 'Staff see only this way.' : 'Until you pick, staff are told to ask you which way.',
              ),
            );
          })(),
        ),
      );
      // fixp11 (p25 #2): the owner's gift card rules, starter answers until saved
      const rs = (G().set.rules = G().set.rules || {}),
        keep = t => {
          rs.ok = true;
          A.save();
          toast('Saved: ' + t + '.');
          A.route();
        };
      v.append(
        h(
          'div',
          { class: 'card gcruleset' },
          h('h2', null, 'Your gift card rules'),
          h(
            'p',
            { class: 'small muted' },
            "Staff see these when they sell a card, and Ask the app answers from them. Check your state's rules: some states set how long a card must last or make you give cash back when a little is left.",
          ),
          ...RULES.map(([k, t, o]) =>
            h(
              'label',
              { class: 'f' },
              t,
              h(
                'select',
                {
                  onchange: e => {
                    rs[k] = e.target.value;
                    keep(o.find(x => x[0] === rs[k])[1]);
                  },
                },
                ...o.map(([val, say]) =>
                  h('option', { value: val, selected: (rs[k] || o[0][0]) === val ? '' : null }, say),
                ),
              ),
            ),
          ),
          rs.ok
            ? h('p', { class: 'small' }, '✓ Staff see your rules.')
            : h(
                'div',
                { class: 'row' },
                h('span', { class: 'small' }, 'Starter rules until you save. '),
                h(
                  'button',
                  { class: 'btn ghost sm', type: 'button', onclick: () => keep('these rules') },
                  'These are right',
                ),
              ),
        ),
      );
    }
    v.append(
      h(
        'p',
        { class: 'small' },
        h('a', { href: '#/gift' }, 'Look up, use or sell a card ›'),
        ' · ',
        h(
          'button',
          {
            class: 'linkbtn',
            type: 'button',
            onclick: () =>
              download(
                'gift-cards-' + today() + '.csv',
                'text/csv',
                toCsv(
                  [['Number', 'Kind', 'Name', 'Started', 'Start amount', 'Balance', 'From']].concat(
                    all.map(c => [
                      c.no,
                      kindWord(c),
                      nameOf(c),
                      c.day,
                      c.amt,
                      bal(c),
                      removedLine(c) ? 'Typed by mistake (removed)' : FROM[c.from] || c.from,
                    ]),
                  ),
                ),
              ),
          },
          'Download the list',
        ),
      ),
    );
  }

  // Starts on wherever the front desk module is on.
  Object.values(A.D.BUSINESS_TYPES || {}).forEach(t => {
    if (t.modules && t.modules.includes('frontdesk') && !t.modules.includes('gift')) t.modules.push('gift');
  });
  A.register({
    id: 'gift',
    name: 'Gift cards and store credit',
    what: 'Look up a gift card or store credit by number or name, use part of it, sell new ones, type in old paper cards. The owner sees what the store owes on them.',
    tiers: ['staff', 'lead', 'manager', 'owner'],
    views: {
      gift: { t: 'Gift card or store credit', ic: '🎁', render: mainView, area: 'home', group: 'Run the shift' },
      giftlist: {
        t: 'Gift cards and store credit',
        ic: '🎁',
        render: listView,
        min: 'manager',
        area: 'money',
        group: 'Cash',
      },
    },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      // fixp5 (p14): the front desk finds cards by number only (names are manager-only), so the tip says so
      gift: 'Type the card number, tap Find, then type the sale total. The app says what the card pays and what to collect. Managers can also look a card up by name.',
    });
  // Learn: a short rough guide in the counter's cash lesson
  const B = window.SSBasicsData;
  if (B) {
    B.learnAt = Object.assign(B.learnAt || {}, { gift: ['drawer'], giftlist: ['drawer', 'cash'] });
    const les = B.lessons && B.lessons.drawer;
    // fixp5 (p13): the drawer lesson's one-line tip (bills on the drawer) is off-topic here: the strip names the lesson
    if (les) les.tipOff = [...new Set([...(les.tipOff || []), 'gift', 'giftlist'])];
    if (les && Array.isArray(les.deep) && !les.deep.some(x => /^Gift cards/.test(x.t)))
      les.deep.push({
        t: 'Gift cards and store credit (rough guide, not a rule)',
        p: [
          '1. Look the card up before you ring the sale. The app says what it pays and what to collect.',
          '2. A card can be used a bit at a time. Each use is kept with your name, so the balance is always right.',
          '3. Selling a card is not income yet: it is money the store owes until the card is used. Check the tax side with your accountant.',
          '4. A paper card? A manager types in what the paper says, once. Then it works like the others.',
        ],
      });
  }
})();
