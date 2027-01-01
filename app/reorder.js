// Reorder as it sells, and manga test buys. Christian, Dec 5 2026: "we need to order and restock inventory as it is
// purchased", "I need this for the manga, to be a reorder or inventory ... for experimental or exploratory purchasing",
// "we probably will always want in the first 1 or 2 of manga, especially if we have the rest". He chose "Build it all".
//   Auto-refill : whenever Shopify's stock comes in (every sync), each title is checked against Keep in stock. What's
//                 below its number goes on the running order list (#/tobuy) under the right vendor, minus anything
//                 already on order (the order-log guard) or already on the list. No AI: the store's numbers and rules.
//   Manga 1 & 2 : a manga series with any later volume on the shelf and vol 1 or 2 at zero gets that volume reordered.
//   Test buys   : a monthly budget for trying new series (vol 1s, from What will sell). Each buy is a test with a
//                 scorecard: after N weeks, sold through -> keep it in stock and add the next volumes; slow -> stop.
//   Sending     : one tap per vendor where the vendor allows it. Email purchase order (from the owner's own email app),
//                 Amazon Business through its Ordering API once Amazon approves the app (Amazon charges the payment
//                 method on the store's Amazon Business account; this app never sees a card), PRH paste file now and
//                 PRH EDI once set up. Faire has no ordering API for stores, so Faire stays a list.
(function () {
  'use strict';
  // ---------- pure rules (tests/reorder-test.js runs these in Node) ----------
  const norm = t =>
    String(t || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const seriesOf = t =>
    String(t || '')
      .replace(/\s*\((manga|light novel|novel|ln)\)\s*/gi, ' ')
      .replace(/\s*[:,-]?\s*\b(vol(ume)?\.?|#|no\.?)\s*\d+.*$/i, '')
      .replace(/\s+\d{1,3}\s*$/, '')
      .replace(/\s+\b(HC|GN|TP)\b.*$/, '')
      .trim();
  function volOf(t) {
    const s = String(t || '');
    const m =
      /\bvol(?:ume)?s?\.?\s*(\d{1,3})\b/i.exec(s) ||
      /(?:,|#|\bno\.?)\s*(\d{1,3})\b/i.exec(s) ||
      /\s(\d{1,3})(?:\s*\((?:manga|light novel)\))?\s*$/i.exec(s);
    return m ? +m[1] : null;
  }
  const isManga = it =>
    /manga|graphic|comic/i.test(it.cat || '') ||
    /\(manga\)/i.test(it.t || '') ||
    /^97(81974|81421|8159116|81975|81632|81646|81626|81638|81642|81645|81648|81506)/.test(String(it.isbn || ''));
  // inv: [{isbn, t, have, cat, cond, vendor}]; targetFor(title) -> {keep} | null; onOrder(item) -> copies already coming;
  // queued(item) -> copies already on the running list. Returns lines to add: {isbn, title, qty, why}.
  function refillNeeds(inv, o) {
    o = o || {};
    const out = [],
      seen = new Set();
    const onOrder = o.onOrder || (() => 0),
      queued = o.queued || (() => 0),
      targetFor = o.targetFor || (() => null);
    const push = (it, want, why) => {
      const k = it.isbn || norm(it.t);
      if (seen.has(k)) return;
      const extra = Math.max(0, want - onOrder(it) - queued(it));
      if (extra > 0) {
        seen.add(k);
        out.push({ isbn: it.isbn || '', title: it.t, qty: extra, why, series: seriesOf(it.t) });
      }
    };
    const newOnes = (inv || []).filter(it => it && it.t && (it.cond || 'new') === 'new');
    // 1. keep-in-stock numbers
    newOnes.forEach(it => {
      const t = targetFor(it.t);
      if (t && t.keep > 0 && (+it.have || 0) < t.keep)
        push(
          it,
          t.keep - Math.max(0, +it.have || 0),
          'Below keep-in-stock (' + Math.max(0, +it.have || 0) + ' of ' + t.keep + ')',
        );
    });
    // 2. manga: vol 1 and 2 always, when a later volume is on the shelf
    if (o.manga12 !== false) {
      const by = new Map();
      newOnes.filter(isManga).forEach(it => {
        const v = volOf(it.t);
        if (v == null) return;
        const k = norm(seriesOf(it.t));
        if (!by.has(k)) by.set(k, []);
        by.get(k).push(Object.assign({ v }, it));
      });
      by.forEach((list, k) => {
        const later = list.filter(x => x.v >= 3 && (+x.have || 0) > 0);
        if (!later.length) return;
        [1, 2].forEach(n => {
          const it = list.find(x => x.v === n);
          if (it && (+it.have || 0) <= 0) {
            const t = targetFor(it.t);
            push(
              it,
              Math.max(1, t && t.keep ? t.keep : 1),
              (() => {
                const vs = later
                  .map(x => x.v)
                  .sort((a, b) => a - b)
                  .slice(0, 3);
                return (
                  'Manga rule: vol ' +
                  n +
                  ' at 0 while vol' +
                  (vs.length > 1 ? 's ' : ' ') +
                  vs.join(', ') +
                  (vs.length > 1 ? ' are' : ' is') +
                  ' on the shelf'
                );
              })(),
            );
          } else if (!it && o.missing12 !== false)
            out.push({
              isbn: '',
              title: seriesOf(list[0].t) + ', Vol. ' + n,
              qty: 1,
              why: 'Manga rule: vol ' + n + ' is not in Shopify at all while later volumes are (find the ISBN)',
              series: seriesOf(list[0].t),
              noIsbn: true,
            });
        });
      });
    }
    return out;
  }
  // a test buy after its weeks: sold through (sold / bought >= sell) -> keep; not -> stop. Before then: early read.
  function scoreTest(t, have, today, o) {
    o = o || {};
    const weeks = o.weeks || 6,
      sell = o.sell || 0.5;
    if (!t.placedOn) return { state: 'waiting', text: 'Not ordered yet' };
    const days = Math.round((new Date(today + 'T12:00:00') - new Date(t.placedOn + 'T12:00:00')) / 864e5);
    if (have == null) return { state: 'unknown', days, text: 'Not in Shopify yet: check it in when it arrives' };
    const bought = Math.max(1, +t.qty || 1),
      sold = Math.max(0, Math.min(bought, bought - (+have || 0))),
      rate = sold / bought;
    if (days < weeks * 7)
      return {
        state: 'running',
        days,
        sold,
        bought,
        rate,
        text: sold + ' of ' + bought + ' sold after ' + days + ' days (decide at ' + weeks + ' weeks)',
      };
    return {
      state: rate >= sell ? 'keep' : 'stop',
      days,
      sold,
      bought,
      rate,
      text:
        sold +
        ' of ' +
        bought +
        ' sold in ' +
        days +
        ' days: ' +
        (rate >= sell
          ? 'it sells. Keep it in stock and add the next volumes.'
          : 'slow. Stop here; mark down or keep the copy.'),
    };
  }
  function budgetLeft(tests, budget, month) {
    const spent = (tests || [])
      .filter(t => t.placedOn && t.placedOn.slice(0, 7) === month)
      .reduce((a, t) => a + (+t.cost || 0) * (+t.qty || 1), 0);
    return { spent: Math.round(spent * 100) / 100, left: Math.round((budget - spent) * 100) / 100 };
  }
  // Amazon Business Ordering API body (docs.business.amazon.com "Placing an order"). Books: the ASIN is the ISBN-10.
  function amazonOrderBody(o) {
    return {
      externalId: o.id,
      lineItems: o.lines.map((l, i) => ({
        externalId: o.id + '-' + (i + 1),
        quantity: l.qty,
        attributes: [
          {
            attributeType: 'SelectedProductReference',
            productReference: { productReferenceType: 'ProductIdentifier', id: l.asin },
          },
        ],
        expectations: l.price
          ? [{ expectationType: 'ExpectedUnitPrice', amount: { currencyCode: 'USD', amount: +l.price } }]
          : [],
      })),
      attributes: [
        { attributeType: 'PurchaseOrderNumber', purchaseOrderNumber: String(o.po || o.id).slice(0, 30) },
        { attributeType: 'BuyerReference', userReference: { userReferenceType: 'UserEmail', emailAddress: o.buyer } },
        {
          attributeType: 'BuyingGroupReference',
          groupReference: { groupReferenceType: 'GroupIdentity', identifier: o.group },
        },
        { attributeType: 'Region', region: 'US' },
        {
          attributeType: 'SelectedPaymentMethodReference',
          paymentMethodReference: { paymentMethodReferenceType: 'StoredPaymentMethod' },
        },
      ].concat(o.trial ? [{ attributeType: 'TrialMode' }] : []),
      expectations: [],
    };
  }
  // Amazon's add-to-cart link (the old Associates add-to-cart form; checked live Dec 20 2026: it sends a signed-out
  // shopper to sign in, then to /associates/addtocart). Amazon asks the shopper to confirm before anything goes in the
  // cart, and nothing is bought until they check out themselves. Long lists split into several links.
  function amazonCartLinks(lines, per) {
    per = per || 25;
    const ok = (lines || [])
      .map(l => ({
        asin: String(l.asin || '')
          .toUpperCase()
          .replace(/[^0-9A-Z]/g, ''),
        qty: Math.max(1, Math.min(99, Math.round(+l.qty || 1))),
      }))
      .filter(l => /^[0-9A-Z]{10}$/.test(l.asin));
    const out = [];
    for (let i = 0; i < ok.length; i += per)
      out.push(
        'https://www.amazon.com/gp/aws/cart/add.html?' +
          ok
            .slice(i, i + per)
            .map((l, n) => 'ASIN.' + (n + 1) + '=' + l.asin + '&Quantity.' + (n + 1) + '=' + l.qty)
            .join('&'),
      );
    return out;
  }
  // A plain purchase order for email: what to send a vendor that takes orders by email.
  function poText(o) {
    return (
      'Purchase order ' +
      o.po +
      ' from ' +
      o.store +
      (o.account ? ' (account ' + o.account + ')' : '') +
      '\n\n' +
      o.lines.map(l => l.qty + ' x ' + (l.isbn || '') + '  ' + l.title).join('\n') +
      '\n\n' +
      'Please ship to the store address on our account' +
      (o.terms ? ', ' + o.terms : '') +
      '. New copies only, no remainders.\nThank you!'
    );
  }
  const api = {
    refillNeeds,
    scoreTest,
    budgetLeft,
    amazonOrderBody,
    amazonCartLinks,
    poText,
    seriesOf,
    volOf,
    isManga,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  window.SSReorder = api;

  // ---------- in the app ----------
  const A = window.SSApp;
  if (!A) return;
  const { h, toast, money, isoDay, uid } = A;
  const S = () => A.state();
  const RANK = { staff: 1, lead: 2, manager: 3, owner: 4 };
  const isMgr = () => (RANK[S().tier] || 0) >= 3;
  const site = () => S().site;
  const today = () => isoDay(new Date());
  const U = () => window.SSListOrder && SSListOrder.ui;
  const conf = () => {
    const st = U().set();
    st.auto = st.auto || { on: true, manga12: true };
    st.explore = st.explore || { budget: 100, weeks: 6, sell: 0.5 };
    return st;
  };
  function T() {
    const m = S().listorders[site()];
    m.tests = m.tests || [];
    return m.tests;
  }
  const inv = () => {
    const x = (S().inv && S().inv[site()]) || [];
    return Array.isArray(x) ? x : [];
  };
  const haveOf = isbn => {
    const it = inv().find(x => String(x.isbn || '').replace(/-/g, '') === isbn);
    return it ? +it.have || 0 : null;
  };

  // ---------- auto-refill ----------
  let lastRun = 0;
  function refill(force) {
    if (!U() || !isMgr()) return 0;
    const st = conf();
    if (!st.auto.on && !force) return 0;
    if (!force && Date.now() - lastRun < 60000) return 0;
    lastRun = Date.now();
    const K = window.SSKeep,
      LO = window.SSListOrder,
      q = U().Q();
    const open = q.filter(x => !x.placed && !x.gone);
    const lines = refillNeeds(inv(), {
      manga12: st.auto.manga12 !== false,
      targetFor: t => (K && K.targetFor ? K.targetFor(t) : null),
      onOrder: it =>
        K && K.alreadyFor ? K.alreadyFor({ code: it.isbn, title: it.t }).reduce((a, l) => a + (+l.qty || 0), 0) : 0,
      queued: it =>
        open
          .filter(x => !x.auto && ((it.isbn && x.isbn === it.isbn) || (!it.isbn && norm(x.title) === norm(it.t))))
          .reduce((a, x) => a + (+x.qty || 1), 0),
    });
    let added = 0,
      changed = 0;
    lines.forEach(l => {
      const have = open.find(
        x => x.auto && ((l.isbn && x.isbn === l.isbn) || (!l.isbn && norm(x.title) === norm(l.title))),
      );
      if (have) {
        if (have.qty !== l.qty || have.note !== l.why) {
          have.qty = l.qty;
          have.note = l.why;
          changed++;
        }
        return;
      }
      q.push({
        id: uid(),
        at: today(),
        auto: true,
        isbn: l.isbn,
        title: l.title,
        qty: l.qty,
        ch: LO.preferred(l.isbn, '', st),
        src: 'Auto refill',
        status: l.noIsbn ? 'Find the ISBN' : 'Order',
        note: l.why,
        cost: null,
      });
      added++;
    });
    // an auto line no longer needed (it sold-out line got restocked, or someone ordered it elsewhere) leaves quietly
    open
      .filter(
        x => x.auto && !lines.some(l => (l.isbn && x.isbn === l.isbn) || (!l.isbn && norm(x.title) === norm(l.title))),
      )
      .forEach(x => {
        x.gone = true;
        changed++;
      });
    // Wave 11 (zv344 #5): a check that found nothing changes nothing, so it makes no new undo copy
    if (added || changed) {
      st.auto.last = new Date().toISOString();
      st.auto.lastAdded = added;
      A.save();
    }
    return added;
  }
  A.reorderRefill = refill;

  // ---------- on the running order list ----------
  A.tobuyTop = A.tobuyTop || [];
  A.tobuyTop.push(v => {
    if (!isMgr()) return;
    const st = conf();
    const n = refill();
    const on = h('input', { type: 'checkbox', checked: !!st.auto.on });
    on.addEventListener('change', () => {
      st.auto.on = on.checked;
      A.save();
      A.route();
    });
    const m12 = h('input', { type: 'checkbox', checked: st.auto.manga12 !== false });
    m12.addEventListener('change', () => {
      st.auto.manga12 = m12.checked;
      A.save();
      A.route();
    });
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Refill as it sells'),
        h(
          'p',
          { class: 'small' },
          st.auto.on
            ? 'On. ' +
                // p5 (p12): a store without Shopify refills from its own Inventory counts
                (A.usesShopify && !A.usesShopify()
                  ? 'Every time your Inventory counts change'
                  : "Every time Shopify's stock comes in") +
                ', anything below its Keep in stock number is added below (lines marked Auto refill), minus copies already on order.' +
                (lastRun || st.auto.last
                  ? ' Last check ' + A.fmtTime(lastRun || st.auto.last) + (n ? ': ' + n + ' new.' : '.')
                  : '')
            : 'Off. Turn it on to add sold-down titles here by themselves.',
        ),
        h('label', { class: 'checkrow' }, on, 'Refill from Keep in stock'),
        h('label', { class: 'checkrow' }, m12, 'Manga: always reorder vol 1 and 2 when later volumes are on the shelf'),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn quiet sm',
              type: 'button',
              onclick: () => {
                const k = refill(true);
                toast(k ? k + ' added' : 'Nothing new to add');
                A.route();
              },
            },
            'Check now',
          ),
          h('a', { class: 'btn quiet sm', href: '#/keepstock' }, 'Keep in stock numbers'),
          h('a', { class: 'btn quiet sm', href: '#/testbuys' }, '🧪 Manga test buys'),
        ),
        h(
          'p',
          { class: 'small muted' },
          "It runs whenever a manager or owner has the app open (the stock syncs every 15 minutes). Nothing is ordered until you place each vendor's batch.",
        ),
      ),
    );
    v.append(setupCard());
  });

  // send buttons per vendor
  A.tobuyGroup = A.tobuyGroup || [];
  A.tobuyGroup.push((card, gr, blockers) => {
    if (!isMgr()) return;
    const items = gr.items.filter(i => i.isbn),
      store = A.site().name;
    const vend = ((S().people && S().people.vendors && S().people.vendors[site()]) || []).find(x =>
      U().chan(gr.ch).t.toLowerCase().startsWith(String(x.name).toLowerCase().slice(0, 8)),
    );
    const row = h('div', { class: 'row' });
    if (gr.ch !== 'amazon' && gr.ch !== 'ebay' && gr.ch !== 'abebooks' && gr.ch !== 'faire') {
      const po = 'PO-' + today().replace(/-/g, '') + '-' + gr.ch.toUpperCase();
      const body = poText({ po, store, lines: gr.items.map(i => ({ qty: i.qty, isbn: i.isbn, title: i.title })) });
      const to = vend && vend.email ? vend.email : '';
      row.append(
        h(
          'a',
          {
            class: 'btn ghost sm',
            href:
              'mailto:' +
              encodeURIComponent(to) +
              '?subject=' +
              encodeURIComponent('Order ' + po + ' from ' + store) +
              '&body=' +
              encodeURIComponent(body),
          },
          to ? '✉️ Email this order to ' + to : "✉️ Email this order (add the vendor's email under Vendors)",
        ),
      );
    }
    if (gr.ch === 'amazon') {
      // Works today, no approval: the link fills the owner's own Amazon cart; they check out and pay on Amazon themselves.
      const links = amazonCartLinks(
        items.map(i => ({ asin: window.SSListOrder.isbn10(i.isbn) || i.isbn, qty: i.qty })),
      );
      links.forEach((url, n) =>
        row.append(
          h(
            'a',
            { class: 'btn sm', href: url, target: '_blank', rel: 'noopener' },
            '🛒 Fill my Amazon cart' + (links.length > 1 ? ' (part ' + (n + 1) + ' of ' + links.length + ')' : ''),
          ),
        ),
      );
      if (links.length)
        row.append(
          h(
            'span',
            { class: 'small muted' },
            'Opens Amazon with these books in your cart. Check prices, then place the order there and type its order number below.',
          ),
        );
      const go = h(
        'button',
        {
          class: 'btn ghost sm',
          type: 'button',
          disabled: blockers.length || !items.length ? true : null,
          onclick: () => amazonSend(gr, items, go, false),
        },
        '⚡ One-tap order (once Amazon approves)',
      );
      const trial = h(
        'button',
        {
          class: 'linkbtn small',
          type: 'button',
          disabled: !items.length ? true : null,
          onclick: () => amazonSend(gr, items, trial, true),
        },
        'Trial run (no order)',
      );
      row.append(go, trial);
    }
    if (row.children.length) card.append(row);
  });
  let amazonTry = {}; // an order whose answer never came back
  async function amazonSend(gr, items, btn, trial) {
    if (A.demo || !A.sb)
      return toast(
        'Amazon ordering works in the live app once Amazon approves it. See "Hands-free ordering setup" above.',
      );
    if (
      !trial &&
      !confirm(
        'Place this order on Amazon Business now? Amazon charges the payment method on your Amazon Business account.',
      )
    )
      return;
    btn.disabled = true;
    // The same press again after a lost answer keeps its number, so Amazon can tell it is the same order
    const what = items.map(i => i.isbn + 'x' + i.qty).join(','),
      id = (!trial && amazonTry.what === what && amazonTry.id) || 'stube-' + Date.now().toString(36);
    const lines = items.map(i => ({
      asin: window.SSListOrder.isbn10(i.isbn) || i.isbn,
      qty: i.qty,
      price: i.cost || null,
      title: i.title,
    }));
    const { data, error } = await A.sb.functions.invoke('amazon-business-order', { body: { id, lines, trial } });
    btn.disabled = false;
    if (error && A.netFail(error)) {
      if (!trial) amazonTry = { what, id };
      return toast(
        trial || navigator.onLine === false
          ? 'No connection, so nothing was ordered. Your list is still here. Order on Amazon from another phone, or try again when you’re back online.'
          : 'No answer came back. Look at Your Orders on Amazon before you press this again: the order may have gone in.',
      );
    }
    if (!trial) amazonTry = {};
    if (error || !data || data.error) {
      const msg = (data && data.error) || (error && error.message) || 'failed';
      return toast(
        msg === 'not-configured'
          ? 'Not set up yet: Amazon has to approve the app first (see Hands-free ordering setup).'
          : 'Amazon said: ' + msg,
      );
    }
    if (trial)
      return toast('Trial run passed: Amazon would accept this order' + (data.note ? ' (' + data.note + ')' : ''));
    U().placeBatch(
      'amazon',
      gr.items.filter(i => i.isbn),
      data.orderId || id,
    );
  }
  function setupCard() {
    return h(
      'details',
      { class: 'card soft' },
      h('summary', null, 'Hands-free ordering setup (Amazon Business, PRH, direct accounts)'),
      h('h3', null, 'Amazon now: fill your cart'),
      h(
        'p',
        { class: 'small' },
        'Each Amazon batch on the list has a "Fill my Amazon cart" button. It opens Amazon (signed in as you) with those books in your cart. You check prices, place the order on Amazon yourself, then type the order number here and tap "I placed this order". No password is stored and no robot touches your account.',
      ),
      // The developer part (Amazon's API role, Supabase keys) is for whoever set up the app: owners only, folded (zv258, zv259)
      S().tier !== 'owner'
        ? null
        : (A.devFold || (x => x))(
            h(
              'div',
              null,
              h('h3', null, 'Amazon Business later: one tap'),
              h(
                'ol',
                { class: 'small' },
                h(
                  'li',
                  null,
                  "Apply as a developer in Amazon Business's Solution Provider Portal and ask for the AmazonBusinessOrderPlacement role. Amazon reviews each request and doesn't publish how long it takes.",
                ),
                h(
                  'li',
                  null,
                  'In your Amazon Business account: make a group, turn on a purchasing system for it (that gives the group ID), set order safeguards (price limits) and the payment method Amazon should charge, and add yourself as a buyer.',
                ),
                h(
                  'li',
                  null,
                  "Approve the app on your Amazon account (Login with Amazon). The store's Supabase gets AMAZON_LWA_CLIENT_ID, AMAZON_LWA_CLIENT_SECRET, AMAZON_REFRESH_TOKEN, AMAZON_GROUP_ID and AMAZON_BUYER_EMAIL.",
                ),
                h(
                  'li',
                  null,
                  'Do a "Trial run" on the Amazon group above. When it passes, switch the purchasing system from test to active.',
                ),
              ),
              h(
                'p',
                { class: 'small muted' },
                'Amazon charges the payment method on your Amazon Business account. This app never sees or keeps a card number. Source: ',
                h(
                  'a',
                  {
                    href: 'https://docs.business.amazon.com/docs/ordering-api-overview',
                    target: '_blank',
                    rel: 'noopener',
                  },
                  'Amazon Business Ordering API',
                ),
              ),
            ),
            'Amazon Business one-tap ordering (owner only)',
          ),
      h('h3', null, 'Penguin Random House'),
      h(
        'p',
        { class: 'small' },
        'Now: copy the paste file into PRH Self-Service. One tap later: PRH takes orders by EDI. Email edisupport@randomhouse.com with your account name and number, your SAN (buy one from Bowker for each location), your store system and contact. Orders then bill on your PRH terms. ',
        h(
          'a',
          { href: 'https://www.penguinrandomhouse.biz/vendors/edi/bookstore.html', target: '_blank', rel: 'noopener' },
          'PRH EDI page',
        ),
      ),
      h('h3', null, 'Simon & Schuster, Hachette, Scholastic, Bookazine'),
      h(
        'p',
        { class: 'small' },
        'Once each account opens: tick it open under Your ordering rules (Order a customer\'s list), add their order email under Vendors, and each batch becomes one "Email this order" tap from your own email.',
      ),
      h('h3', null, 'Faire'),
      h(
        'p',
        { class: 'small' },
        "Faire's API is for brands, not stores, so Faire orders stay a list you place on faire.com.",
      ),
    );
  }

  // ---------- manga test buys (#/testbuys) ----------
  function testView(v) {
    const st = conf(),
      ex = st.explore,
      month = today().slice(0, 7),
      b = budgetLeft(T(), +ex.budget || 0, month);
    v.append(
      A.head(
        'Ordering · ' + A.site().name,
        'Manga test buys',
        'A set amount each month for trying new series. Each buy is a test: after a few weeks the scorecard says keep it (and add the next volumes) or stop.',
      ),
    );
    // sync tests with the running list: a placed test line starts its clock
    const q = U().Q();
    T().forEach(t => {
      const it = q.find(x => x.test === t.id);
      if (it && it.placed && !t.placedOn) {
        t.placedOn = it.on;
        t.ref = it.ref;
      }
    });
    const bIn = h('input', {
      type: 'number',
      min: '0',
      step: '10',
      value: String(ex.budget),
      style: 'max-width:7rem',
      'aria-label': 'Monthly budget',
    });
    bIn.addEventListener('change', () => {
      ex.budget = +bIn.value || 0;
      A.save();
      A.route();
    });
    const wIn = h('input', {
      type: 'number',
      min: '1',
      max: '26',
      value: String(ex.weeks),
      style: 'max-width:5rem',
      'aria-label': 'Weeks',
    });
    wIn.addEventListener('change', () => {
      ex.weeks = +wIn.value || 6;
      A.save();
      A.route();
    });
    const sIn = h('input', {
      type: 'number',
      min: '10',
      max: '100',
      step: '5',
      value: String(Math.round(ex.sell * 100)),
      style: 'max-width:5rem',
      'aria-label': 'Sell-through to keep',
    });
    sIn.addEventListener('change', () => {
      ex.sell = (+sIn.value || 50) / 100;
      A.save();
      A.route();
    });
    v.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'This month: ' + money(b.spent) + ' of ' + money(+ex.budget || 0) + ' spent'),
        h(
          'p',
          { class: 'small' },
          b.left > 0
            ? money(b.left) + ' left for new tries.'
            : 'Budget used. New tries wait for next month (or raise it).',
        ),
        isMgr()
          ? h(
              'div',
              { class: 'row' },
              h('label', { class: 'f' }, 'Monthly budget ($)', bIn),
              h('label', { class: 'f' }, 'Decide after (weeks)', wIn),
              h('label', { class: 'f' }, 'Keep if this much sold (%)', sIn),
            )
          : null,
      ),
    );
    // suggestions
    const TR = window.SSTrends,
      K = window.SSKeep;
    let rows = [];
    try {
      rows = TR && TR.current ? TR.current().rows : [];
    } catch (e) {}
    const tried = new Set(T().map(t => norm(t.series)));
    const fresh = rows
      .filter(
        r =>
          !tried.has(norm(r.series)) &&
          !(K && K.targetFor && K.targetFor(r.series + ' Vol. 1')) &&
          !inv().some(it => norm(seriesOf(it.t)) === norm(r.series)),
      )
      .slice(0, 8);
    const sug = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Worth a try'),
      h(
        'p',
        { class: 'small muted' },
        'New-to-the-store series from What will sell (outside charts, anime, customer asks), not on your shelf or Keep in stock list yet.',
      ),
    );
    if (!fresh.length)
      sug.append(
        h('p', null, 'Nothing new to suggest right now. ', h('a', { href: '#/trends' }, 'Open What will sell'), '.'),
      );
    fresh.forEach(r => {
      const isb = h('input', {
        type: 'text',
        inputmode: 'numeric',
        placeholder: 'Vol 1 ISBN',
        maxlength: '17',
        style: 'max-width:10rem',
        'aria-label': 'Vol 1 ISBN for ' + r.series,
      });
      const qty = h('input', {
        type: 'number',
        min: '1',
        max: '10',
        value: '2',
        style: 'max-width:4rem',
        'aria-label': 'Copies',
      });
      const cost = h('input', {
        type: 'number',
        min: '0',
        step: '0.01',
        placeholder: 'cost each',
        style: 'max-width:7rem',
        'aria-label': 'Cost each',
      });
      sug.append(
        h(
          'div',
          { class: 'item' },
          h(
            'div',
            { class: 'row' },
            h('b', null, r.series),
            h(
              'span',
              { class: 'chip ' + (r.conf === 'high' ? 'calm' : r.conf === 'low' ? 'grey' : 'amber') },
              r.conf + ' confidence',
            ),
          ),
          h(
            'span',
            { class: 'small muted' },
            (r.why || [])
              .slice(0, 2)
              .map(w => (typeof w === 'string' ? w : w.t || ''))
              .join(' · '),
          ),
          isMgr()
            ? h(
                'div',
                { class: 'row' },
                isb,
                qty,
                cost,
                h(
                  'button',
                  {
                    class: 'btn sm',
                    type: 'button',
                    onclick: () => addTest(r.series, isb.value, +qty.value || 1, +cost.value || null, b),
                  },
                  'Try it',
                ),
              )
            : null,
        ),
      );
    });
    const own = h(
      'form',
      { class: 'row' },
      h('input', { type: 'text', name: 's', placeholder: 'Series name', maxlength: '80', 'aria-label': 'Series' }),
      h('input', { type: 'text', name: 'i', placeholder: 'Vol 1 ISBN', maxlength: '17', 'aria-label': 'ISBN' }),
      h('input', { type: 'number', name: 'q', min: '1', value: '2', style: 'max-width:4rem', 'aria-label': 'Copies' }),
      h('input', {
        type: 'number',
        name: 'c',
        step: '0.01',
        placeholder: 'cost each',
        style: 'max-width:7rem',
        'aria-label': 'Cost',
      }),
      h('button', { class: 'btn sm', type: 'submit' }, 'Try it'),
    );
    own.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(own);
      if (!String(d.get('s')).trim()) return toast('Type the series');
      addTest(String(d.get('s')).trim(), String(d.get('i') || ''), +d.get('q') || 1, +d.get('c') || null, b);
    });
    if (isMgr()) sug.append(h('h3', null, 'Or your own pick'), own);
    v.append(sug);
    // scorecard
    const card = h('div', { class: 'card' }, h('h2', null, 'Scorecard'));
    if (!T().length) card.append(h('p', { class: 'muted' }, 'No tests yet.'));
    T()
      .slice()
      .reverse()
      .forEach(t => {
        const sc = t.done
          ? { state: t.done, text: t.done === 'keep' ? 'Kept: on Keep in stock' : 'Stopped' }
          : scoreTest(t, t.isbn ? haveOf(t.isbn) : null, today(), ex);
        const tools = h('div', { class: 'row' });
        if (!t.done && isMgr() && (sc.state === 'keep' || sc.state === 'running' || sc.state === 'stop')) {
          tools.append(
            h(
              'button',
              { class: 'btn sm' + (sc.state === 'keep' ? '' : ' quiet'), type: 'button', onclick: () => keepIt(t) },
              'Keep it (vol 1 at 2, next vols at 1)',
            ),
            h(
              'button',
              {
                class: 'btn quiet sm',
                type: 'button',
                onclick: () => {
                  t.done = 'stop';
                  A.save();
                  A.route();
                },
              },
              'Stop',
            ),
          );
        }
        card.append(
          h(
            'div',
            { class: 'item' },
            h(
              'div',
              { class: 'row' },
              h('b', null, t.series),
              h(
                'span',
                { class: 'chip ' + ({ keep: 'calm', stop: 'red', running: 'amber' }[sc.state] || 'grey') },
                { keep: 'Sells', stop: 'Slow', running: 'Running', waiting: 'Not ordered', unknown: 'Not checked in' }[
                  sc.state
                ] || sc.state,
              ),
            ),
            h(
              'span',
              { class: 'small' },
              (t.qty || 1) +
                ' × ' +
                (t.isbn || 'no ISBN yet') +
                (t.cost ? ' at ' + money(t.cost) : '') +
                (t.placedOn ? ' · ordered ' + A.fmtDate(t.placedOn) : ' · on the running list') +
                ' · ' +
                sc.text,
            ),
            tools,
          ),
        );
      });
    v.append(card);
  }
  function addTest(series, isbnRaw, qty, cost, b) {
    const LO = window.SSListOrder,
      isbn = LO.isbn13(isbnRaw) || '';
    if (
      cost &&
      b.left < cost * qty &&
      !confirm("This goes past this month's test budget (" + money(b.left) + ' left). Add it anyway?')
    )
      return;
    const t = { id: uid(), series, isbn, qty, cost, at: today() };
    T().push(t);
    U()
      .Q()
      .push({
        id: uid(),
        at: today(),
        test: t.id,
        isbn,
        title: series + ', Vol. 1',
        qty,
        ch: LO.preferred(isbn, '', conf()),
        src: 'Test buy',
        status: isbn ? 'Order' : 'Find the ISBN',
        note: 'Manga test: decide after ' + conf().explore.weeks + ' weeks',
        cost,
      });
    A.save();
    toast(series + ' added to the running order list as a test');
    A.route();
  }
  function keepIt(t) {
    const s = S();
    s.keep = s.keep || [];
    if (!s.keep.some(r => r.site === site() && norm(r.series) === norm(t.series)))
      s.keep.push({
        id: uid(),
        site: site(),
        series: t.series,
        v1: 2,
        other: 1,
        tier: 'Carry',
        why: 'Test buy sold through (' + A.fmtDate(t.placedOn || t.at) + ')',
        through: '',
        reviewed: today(),
        by: A.me(),
      });
    t.done = 'keep';
    A.save();
    refill(true);
    toast(t.series + " is on Keep in stock. Next volumes go on the running list as they're found in Shopify.");
    A.route();
  }

  A.register({
    id: 'testbuys',
    name: 'Manga test buys',
    what: 'A monthly budget for trying new manga series, with a keep-or-stop scorecard.',
    tiers: ['manager', 'owner'],
    views: {
      testbuys: { t: 'Manga test buys', ic: '🧪', render: testView, area: 'stock', group: 'Ordering', min: 'manager' },
    },
  });
  if (A.addScreenTips)
    A.addScreenTips({
      testbuys:
        'Set a monthly amount for trying new series. Each try waits on the running order list; after the weeks you set, the scorecard says keep it or stop.',
    });
  // run the refill when the app opens and after each stock sync
  setTimeout(() => {
    try {
      refill();
    } catch (e) {}
  }, 4000);
  document.addEventListener('ss-sync', () => {
    try {
      refill();
    } catch (e) {}
  }); // sync.js fires this after each save or pick-up
  if (window.SSAreas && SSAreas.needs)
    SSAreas.needs.push(() => {
      if (!isMgr() || !U()) return [];
      const n = U()
        .Q()
        .filter(x => x.auto && !x.placed && !x.gone).length;
      return n
        ? [
            {
              t: n + ' title' + (n === 1 ? '' : 's') + ' sold below Keep in stock: on the running order list',
              href: '#/tobuy',
              area: 'stock',
            },
          ]
        : [];
    });
})();
