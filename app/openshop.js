// Opening a bookstore (#/openshop, feature 5, the owner OK'd the list Dec 31). For a ground-up new owner: one ordered
// path from idea to the first 90 days, 8 stages of 4-7 steps. A step is either done on a screen the app already has
// (link, and it ticks itself when that screen's data shows it is done) or a plain how-to with a tick box. Each stage has
// a short "When not to" line (the owner's counter-rule). Lessons and screens are linked, never rewritten here.
// Also: a startup budget card (boxes only: we found no solid study of what a new bookstore costs, so no dollar ranges;
// the reserve goal comes from the app's own cash lesson), and "Stage 3 of 8 · 11 of 40 steps" on Today while the store
// is opening (no sales yet, or "We're not open yet" in Quick start / here: S().tax.notOpen, the existing answer).
// Data: S().bizplan[site].open = {tick:{step id: day}, bud:{line: amount}, mo: monthly costs, hide: true}. 'bizplan' is
// an owner-only area (sync.js OWNER_ONLY + PRIVATE): managers and staff never receive it. No new area, no SQL.
// Words: SSApp.words() so a cafe or gift shop reads right; the bookstore lines come first (used books, distributors,
// book club).
(function () {
  // ---------- pure parts (tests/openshop-f5-test.js) ----------
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  // Budget lines. `book`: label for a bookstore; `o`: label for any other kind. Reserve is its own line.
  const BUD = [
    ['stock', 'Opening stock (books, new and used)', 'Opening stock'],
    ['fixtures', 'Shelves, tables and fixtures'],
    ['pos', 'Register hardware (POS, card reader, barcode scanner)'],
    ['deposit', 'Rent deposit and first month'],
    ['build', 'Build-out and repairs (paint, lights, wiring)'],
    ['signs', 'Signs (outside and in)'],
    ['ins', 'Insurance (first payment)'],
    ['legal', 'Legal, permits and fees'],
    ['other', 'Other (website, opening event, bags, supplies)'],
    ['reserve', 'Reserve: cash kept back for slow months'],
  ];
  const budget = b => {
    b = b || {};
    const num = k => (isFinite(+b[k]) && b[k] !== '' && b[k] != null ? +b[k] : 0);
    const total = r2(BUD.reduce((a, [k]) => a + num(k), 0)),
      reserve = num('reserve'),
      mo = num('mo');
    return {
      total,
      start: r2(total - reserve),
      reserve,
      months: mo > 0 ? Math.round((reserve / mo) * 10) / 10 : null,
      filled: BUD.filter(([k]) => num(k) > 0).length,
    };
  };
  // Where the path stands: the first stage with a step left, how many steps are done, and the next step.
  const progress = (stages, isDone) => {
    let all = 0,
      done = 0,
      stage = 0,
      next = null;
    stages.forEach((st, i) =>
      st.steps.forEach(s => {
        all++;
        if (isDone(s)) done++;
        else if (!next) {
          next = s;
          stage = i + 1;
        }
      }),
    );
    return { stage: stage || stages.length, of: stages.length, done, all, next };
  };
  // fixp4 (p11): "Can I afford it?" Savings minus what it takes to open is what's left for slow months. Monthly costs
  // plus the owner's own pay: how many months that covers with no sales, and the sales a week that cover both at the
  // gross margin typed. Nulls until the boxes it needs are filled.
  const afford = x => {
    x = x || {};
    const n = k => (isFinite(+x[k]) && x[k] !== '' && x[k] != null ? +x[k] : null);
    const save = n('save'),
      open = n('open') || 0,
      mo = n('mo'),
      pay = n('pay') || 0,
      m = n('margin'),
      burn = (mo || 0) + pay,
      left = save == null ? null : r2(save - open);
    return {
      left,
      burn: r2(burn),
      months:
        left != null && left > 0 && burn > 0
          ? Math.floor((left / burn) * 10) / 10
          : left != null && burn > 0
            ? 0
            : null,
      week: burn > 0 && m > 0 && m < 100 ? Math.ceil(burn / (m / 100) / 4.33) : null,
    };
  };
  const api = { BUD, budget, progress, afford };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }

  const A = window.SSApp;
  if (!A) return;
  const { h, toast } = A;
  const S = () => A.state();
  const site = () => S().site;
  const today = () => A.isoDay(new Date());
  const W = () => (A.words ? A.words() : { isBook: true, things: 'books', thing: 'book' });
  const isOwner = () => S().tier === 'owner';
  // The owner's own record, inside the owner-only 'bizplan' area. Read-only lookups never create it.
  const peek = () => ((S().bizplan || {})[site()] || {}).open || {};
  const OP = () => {
    const s = S();
    s.bizplan = s.bizplan || {};
    const m = (s.bizplan[site()] = s.bizplan[site()] || {});
    const o = (m.open = m.open || {});
    o.tick = o.tick || {};
    o.bud = o.bud || {};
    return o;
  };

  // ---------- what the app can see ----------
  const gov = id => () => ['done', 'have', 'na'].includes((((S().govpath || {}).done || {})[id] || {}).st);
  const lesson = id => () => {
    try {
      const g = A.basicsProgress && A.basicsProgress(id);
      return !!(g && g.total && g.done >= g.total);
    } catch (e) {
      return false;
    }
  };
  const guide = id => () => {
    try {
      const g = A.guideProgress && A.guideProgress(id);
      return !!(g && g.total && g.done >= g.total);
    } catch (e) {
      return false;
    }
  };
  const ho = k => () => !!(A.handbook && A.handbook.filled && A.handbook.filled(k));
  const answers = o => Object.values(o || {}).filter(x => String(x == null ? '' : x).trim()).length;
  const AUTO = {
    decided: () => (S().decisions || []).some(x => x.site === site()),
    building: () =>
      answers(((S().building || {})[site()] || {}).ticks) + answers(((S().building || {})[site()] || {}).sys) > 0,
    space: () => ((S().spaces || {})[site()] || []).length > 0,
    budget: () => budget(peek().bud).filled >= 3,
    bizplan: () => answers(((S().bizplan || {})[site()] || {}).f) >= 3,
    loanready: () => answers(((S().loanready || {})[site()] || {}).plan) >= 3,
    firststock: () => !!(A.firststock && A.firststock.started()),
    register: () => !!(A.registerPicked && A.registerPicked()),
    team: () =>
      (((S().shifts || {}).team || {})[site()] || []).some(p => p.tier !== 'owner' && !/\(sample\)/.test(p.n)),
    lists: () => !!((S().shifts || {}).lists || {})[site()],
    event: () => (S().events || []).some(x => x.site === site()),
    afford: () => {
      const o = peek();
      return o.save != null && +o.mo > 0;
    },
  };

  // ---------- the path ----------
  // s(id, title, how, href, auto). how: one plain line (a how-to for tick-only steps). book: bookstore only; o: the
  // title for any other kind. href '' = a how-to with a tick box.
  // Jan 1 2027: no permit or resale form to get in a state with no sales tax (facts.js NO_SALES)
  const noneHere = id => ['permit', 'resale'].includes(id) && !!A.noSalesTax && A.noSalesTax();
  const s = (id, t, how, href, auto, x) =>
    noneHere(id) ? null : Object.assign({ id, t, how, href: href || '', auto }, x || {});
  function stages() {
    const w = W(),
      book = !!w.isBook,
      kind = ((S().setup || {})[site()] || {}).type || 'bookstore';
    const list = [
      {
        t: 'Is it for you?',
        not: "When not to: don't quit your job or sign anything before you know the sales you need each week.",
        steps: [
          s(
            'what',
            'Read what it takes to run one',
            'A normal day, the money and what trips new owners, on one page.',
            '#/whatittakes/' + (A.D.BUSINESS_TYPES[kind] ? kind : 'bookstore'),
            null,
            { visit: true },
          ),
          s(
            'hours',
            'Count the hours',
            'Most small stores open 6 days a week. Write who covers the days you are sick or away.',
          ),
          s(
            'moneypic',
            'Can I afford it?',
            'Your savings, opening costs, monthly costs and your own pay. The app turns them into months covered and the sales you need each week.',
            '#/openshop/afford',
            AUTO.afford,
          ),
          s(
            'margin',
            'See how prices and margins work',
            'A $20 ' + w.thing + ' might leave you $8. This shows where the rest goes.',
            '#/ripple/price',
          ),
          s(
            'decide',
            'Plan the decision to open',
            'Opening costs, monthly costs and your pay: the sales you need, and what is deducted when.',
            '#/decide/open',
            AUTO.decided,
          ),
          s(
            'talk',
            book ? 'Talk to two bookstore owners, or work a week in one' : 'Talk to two owners of a store like yours',
            'Ask what surprised them in year one. Most say the hours.',
          ),
        ],
      },
      {
        t: 'Where',
        not: "When not to: don't sign a lease before you know your numbers (stage 1) and the zoning says yes.",
        steps: [
          s(
            'lease',
            'Learn the lease words before you look',
            'Gross, triple net, CAM: what each one costs you.',
            '#/lesson/property',
            lesson('property'),
          ),
          s(
            'zoning',
            'Check the zoning allows a store there',
            'One call or email to the city. The step says who to ask.',
            '#/govpath',
            gov('zoning'),
          ),
          s(
            'building',
            'Your building: what it needs',
            'Heat, roof, exits, restroom: what to check before you sign.',
            '#/building',
            AUTO.building,
          ),
          s(
            'space',
            'Sketch your space',
            'Where the counter, shelves and events go, before you buy fixtures.',
            '#/space',
            AUTO.space,
          ),
          s(
            'permits',
            'Ask about build-out and sign permits',
            'The city may want a permit for remodeling or a sign.',
            '#/govpath',
            gov('signpermit'),
          ),
        ],
      },
      {
        t: 'Papers',
        not: "When not to: don't pay a service to file free forms. Each form's real price is on the government page.",
        steps: [
          s(
            'structure',
            'Pick your business structure (LLC or sole owner)',
            'It decides your taxes and what is at risk.',
            '#/lesson/structure',
            () => lesson('structure')() || gov('llc')(),
          ),
          s(
            'ein',
            'Get your EIN (federal tax number)',
            'Free from the IRS, about 10 minutes online.',
            '#/govpath',
            gov('ein'),
          ),
          s('permit', "Get your seller's permit", 'It lets you collect sales tax.', '#/govpath', gov('permit')),
          s(
            'resale',
            'Fill in a resale certificate for each vendor',
            "So you don't pay sales tax on stock you resell.",
            '#/papers/s211', // fixp5 (p11): the papers kit has every state's form; Start or register may not
            gov('s211'),
          ),
          book
            ? s(
                'used',
                'Used books: check the secondhand dealer rule',
                'Some towns want a license to buy used goods from the public.',
                '#/govpath',
                gov('secondhand'),
              )
            : null,
          s(
            'papers',
            'Gather your business papers',
            'EIN letter and resale certificate in one place; storefront photos once you have a space. Vendors ask for them.',
            '#/papers',
          ),
        ],
      },
      {
        t: 'Money',
        not: "When not to: don't borrow for everything, and never count the reserve as stock money.",
        steps: [
          s(
            'budget',
            'Fill in your startup budget',
            'The budget card below. Three lines or more ticks this.',
            '#/openshop/budget',
            AUTO.budget,
          ),
          s(
            'cash',
            'Learn cash flow and a safety cushion',
            'Profitable stores still close when the cash runs out.',
            '#/lesson/cash',
            lesson('cash'),
          ),
          s(
            'bank',
            'Open a business bank account',
            "Keep the store's money apart from yours. Bring your EIN letter and your LLC papers.",
          ),
          s(
            'plan',
            'Write the business plan',
            'The app teaches each part while you fill it in.',
            '#/bizplan',
            AUTO.bizplan,
          ),
          s(
            'loan',
            'Get loan-ready (only if you borrow)',
            'What a lender checks, and your answers in one package.',
            '#/loanready',
            AUTO.loanready,
          ),
          s(
            'grants',
            'Look for grants and local loans',
            'Small towns often set money aside for new downtown stores.',
            '#/opps',
          ),
        ],
      },
      {
        t: 'Vendors',
        not: "When not to: don't buy all your stock on terms. Net 30 comes due before most opening stock sells.",
        steps: [
          s(
            'vb',
            'Learn how vendor accounts work',
            'Terms, minimums, discounts and returns, in plain words.',
            '#/vendorbasics',
          ),
          book
            ? s(
                'wholesale',
                'Open a wholesaler account',
                "One account for many publishers and small orders. Most stores use a national book wholesaler (Bookazine has a guide here). The booksellers' association is an option: members share vendor tips.",
                '#/guide/bookazine',
                guide('bookazine'),
              )
            : s(
                'wholesale',
                'Open your first wholesale account',
                'Each guide says where to click and what they ask for.',
                '#/guides',
              ),
          book
            ? s(
                'publisher',
                'Open your first publisher account',
                'Better discount, with a minimum. Penguin Random House is a common first one.',
                '#/guide/prh',
                guide('prh'),
              )
            : null,
          s(
            'faire',
            'Open a Faire account for gifts',
            'Small makers, small first orders, terms at checkout.',
            '#/guide/faire',
            guide('faire'),
          ),
          book
            ? s(
                'usedsrc',
                'Plan where used books come from',
                'Buying from the public: what to take and what to offer.',
                '#/lesson/buyused',
                lesson('buyused'),
              )
            : null,
          s(
            'vendors',
            'Add your vendors in the app',
            'Tick the ones you use and how each takes orders.',
            '#/handover/vendors',
            ho('vendors'),
          ),
        ],
      },
      {
        t: 'First stock',
        not: "When not to: don't take a vendor's starter list without checking it line by line.",
        steps: [
          s(
            'choose',
            'Choose what to sell first',
            'Compare a few lines, then test one.',
            '#/firststock',
            AUTO.firststock,
          ),
          s(
            'test',
            'Test one line before the big order',
            'A small order, sold to real customers, tells you more than a guess.',
            '#/firststock',
          ),
          book
            ? s('mix', 'Decide your book mix', 'New, used, kids, local: how much shelf each one gets.', '#/bookmix')
            : null,
          s(
            'order',
            'Size the opening order and keep money back',
            'Order wide first, then deeper once something sells. Keep about 30% of your stock money back for reorders (rough guide: no study sets that number).',
          ),
          s('keep', 'List what should always be on the shelf', 'The app tells you when one runs low.', '#/keepstock'),
        ],
      },
      {
        t: 'Set up the store',
        not: "When not to: don't hire before you know your busy hours. Run the first weeks yourself if you can.",
        steps: [
          s(
            'reg',
            'Pick your register',
            'Shopify POS or another: the app follows your pick.',
            '#/register',
            AUTO.register,
          ),
          s(
            'fixtures',
            'Shelves, fixtures and signs',
            'Walk the store as a customer: can you see the counter and the ' +
              (book ? 'new releases' : 'best sellers') +
              ' from the door?',
          ),
          s(
            'insure',
            'Insurance before the doors open',
            'Stock, fixtures and a customer who slips. The landlord will ask.',
            '#/lesson/insurance',
            lesson('insurance'),
          ),
          s('team', 'Add your team (if you hire)', 'Each person gets a PIN for the store tablet.', '#/team', AUTO.team),
          s(
            'lists',
            'Write your opening and closing checklists',
            'Your team taps through these every day.',
            '#/checklists',
            AUTO.lists,
          ),
          s(
            'tablet',
            'Set up the cash drawer and store tablet',
            'Open the app on the counter tablet and tap Store mode.',
            '#/kiosk',
          ),
        ],
      },
      {
        t: 'Opening week and the first 90 days',
        not: "When not to: don't judge the store by opening week. Judge it by weeks 6 to 12.",
        steps: [
          s('soft', 'Soft open a few days before the big day', 'Friends and neighbors first. Fix what they trip on.'),
          s(
            'event',
            'Plan an opening event',
            'Small towns show up for a ribbon cutting and cookies.',
            '#/events',
            AUTO.event,
          ),
          book
            ? s(
                'club',
                'Start your first book club',
                'One night a month. A book club copy sold ahead is a regular.',
                '#/events',
              )
            : s('club', 'Plan one regular event', 'The same night each month, so people can plan on it.', '#/events'),
          s('post', "Tell the town you're open", 'A photo of the front door is enough.', '#/socialhub'),
          s(
            'weekly',
            'Each week: read the weekly summary',
            'Sales, costs and what is left over, every Monday.',
            '#/week',
          ),
          s(
            'day90',
            'Day 90: check cash against your plan',
            'What came in, what went out, and how many months the cushion has left.',
            '#/cashflow',
          ),
        ],
      },
    ];
    // A step whose screen is off for this store stays as a plain tick (no dead link).
    list.forEach(st => {
      st.steps = st.steps.filter(Boolean).map(x => {
        const v = (x.href.match(/^#\/([a-z]+)/) || [])[1];
        return v && v !== 'openshop' && !(A.VIEWS[v] && A.viewOn(v)) ? Object.assign({}, x, { href: '' }) : x;
      });
    });
    return list;
  }
  const autoOn = x => {
    try {
      return !!(x.auto && x.auto());
    } catch (e) {
      return false;
    }
  };
  const isDone = x => !!(peek().tick || {})[x.id] || autoOn(x);
  const where = () => progress(stages(), isDone);

  // ---------- opening mode (Today) ----------
  const anySales = () => {
    try {
      if (A.daySales && A.daySales.typed && A.daySales.typed('1900-01-01', '9999-12-31', 'all').some(x => x.net > 0))
        return true;
    } catch (e) {}
    if (A.demo) return true; // the demo is a running store
    const t = S().tax || {};
    if (t.opened && t.opened <= today()) return true; // an opening day the owner typed
    if (((S().setup || {})[site()] || {}).openNow) return true; // "Open now" in Quick start, with no day
    try {
      if (localStorage.getItem('stube-shopify-connected') === site()) return true; // Shopify sends sales (start.js)
    } catch (e) {}
    const reg = (((S().register || {}).sites || {})[site()] || {}).sales || [];
    return !!reg.length || !!(S().sales && Object.keys(S().sales).length);
  };
  const notOpen = () => !!(A.books && A.books.notOpenYet && A.books.notOpenYet());
  const notSelling = () => notOpen() || !anySales();
  const opening = () => isOwner() && A.viewOn('openshop') && !peek().hide && notSelling();
  // "a bookstore" only once the kind is picked: a new store with no kind yet counts as one in the words
  const kindSet = () => A.demo || !!(A.D.BUSINESS_TYPES || {})[((S().setup || {})[site()] || {}).type];
  const title = () => (W().isBook && kindSet() ? 'Opening a bookstore' : 'Opening your store');
  // The day they plan to open (Quick start, or here): S().tax.planOpen, only while not open. Taxes never read it.
  const planLine = () => {
    const d = (S().tax || {}).planOpen;
    if (!d || !notOpen()) return null;
    const n = Math.round((new Date(d + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 864e5);
    if (n > 1)
      return h('p', { class: 'os-plan' }, h('b', null, 'Opening in ' + n + ' days'), ' (' + A.fmtDate(d) + ')');
    if (n === 1) return h('p', { class: 'os-plan' }, h('b', null, 'Opening tomorrow'));
    return h(
      'p',
      { class: 'os-plan' },
      n ? 'You planned to open on ' + A.fmtDate(d) + '. ' : h('b', null, 'Opening day is today. '),
      h(
        'a',
        {
          href: '#/start',
          onclick: () => {
            const st = (S().setup[site()] = S().setup[site()] || {});
            st.quick = Object.assign(st.quick || {}, { step: 0 });
            A.save();
          },
        },
        'Open now, or a new day? ›',
      ),
    );
  };
  A.openShopCard = first => {
    if (!opening()) return null;
    const p = where();
    if (!p.next) return null;
    return h(
      'div',
      { class: 'card openshop-today' },
      first ? h('span', { class: 'eyebrow' }, 'Start here') : null, // fixp5 (p11): the one Start here while not open
      h('h2', null, title()),
      planLine(),
      h('p', null, h('b', null, 'Stage ' + p.stage + ' of ' + p.of + ' · ' + p.done + ' of ' + p.all + ' steps')),
      h('p', null, 'Next: ' + p.next.t),
      h(
        'div',
        { class: 'row' },
        h('a', { class: 'btn', href: '#/openshop' }, 'Keep going ›'),
        // a store already running is told these are opening steps only until it says so (one tap, same answer as Quick start)
        notOpen()
          ? null
          : h(
              'button',
              {
                class: 'btn ghost',
                type: 'button',
                onclick: () => {
                  const st = (S().setup[site()] = S().setup[site()] || {});
                  st.openNow = true;
                  A.save();
                  A.route();
                  A.undoToast('Good: no more opening steps on Today.', () => {
                    delete st.openNow;
                    A.save();
                    A.route();
                  });
                },
              },
              "We're already open",
            ),
        h(
          'button',
          {
            class: 'linkbtn',
            type: 'button',
            onclick: () => {
              OP().hide = true;
              A.save();
              toast('Hidden from Today. It stays under Settings > ' + title() + '.');
              A.route();
            },
          },
          'Hide from Today',
        ),
      ),
    );
  };

  // ---------- #/openshop ----------
  function stepRow(x) {
    const o = peek(),
      auto = autoOn(x),
      on = auto || !!(o.tick || {})[x.id];
    const box = h('input', {
      type: 'checkbox',
      checked: on,
      disabled: auto || null,
      'aria-label': x.t,
      onchange: e => {
        const t = OP().tick;
        if (e.target.checked) t[x.id] = today();
        else delete t[x.id];
        A.save();
        A.route();
      },
    });
    return h(
      'li',
      { class: 'os-step' + (on ? ' done' : '') },
      h(
        'div',
        { class: 'row' },
        box,
        x.href
          ? h(
              'a',
              {
                href: x.href,
                // fixp4 (p11): a reading step ticks itself once it was opened from here
                onclick: x.visit && !on ? () => ((OP().tick[x.id] = today()), A.save()) : null,
              },
              x.t + ' ›',
            )
          : h('b', null, x.t),
        auto ? h('span', { class: 'chip calm' }, 'Done in the app') : null,
      ),
      h('p', { class: 'small muted' }, x.how),
    );
  }

  function budgetCard() {
    const w = W(),
      o = peek(),
      b = o.bud || {};
    const out = h('div', { class: 'os-budtot', 'aria-live': 'polite' });
    const say = () => {
      const x = budget(Object.assign({}, OP().bud, { mo: OP().mo }));
      out.replaceChildren(
        h(
          'p',
          null,
          h('b', null, 'Total: ' + A.money(x.total)),
          x.reserve ? ' (' + A.money(x.start) + ' to open, ' + A.money(x.reserve) + ' kept back)' : '',
        ),
        x.months != null
          ? h(
              'p',
              null,
              // fixp5 (p11): the reserve line alone, costs only ("Can I afford it?" counts all savings left and your pay)
              'The reserve line alone covers about ' +
                x.months +
                ' month' +
                (x.months === 1 ? '' : 's') +
                ' of costs, not counting your pay.' +
                (x.months < 3 ? ' A common goal is 3.' : ''),
            )
          : h('p', { class: 'small muted' }, 'Type your monthly costs to see how many months the reserve covers.'),
      );
    };
    const box = (k, label, val, set) =>
      h(
        'label',
        { class: 'f' },
        label,
        h('input', {
          type: 'text',
          inputmode: 'decimal',
          class: k === 'mo' ? 'os-mo' : null,
          value: val == null ? '' : String(val),
          'aria-label': label + ' ($)',
          oninput: e => {
            const n = A.amt(e.target.value);
            if (n === null || (isFinite(n) && n >= 0)) {
              set(n === null ? undefined : n);
              if (k === 'mo')
                document.querySelectorAll('input.os-mo').forEach(el => el !== e.target && (el.value = e.target.value));
              say();
              if (aff) aff();
            }
          },
          onchange: () => A.save(),
        }),
      );
    const lines = BUD.map(([k, bk, other]) =>
      box(k, k === 'stock' && !w.isBook ? other + ' (' + w.things + ')' : bk, b[k], n => {
        if (n === undefined) delete OP().bud[k];
        else OP().bud[k] = n;
      }),
    );
    const mo = box('mo', 'Monthly costs once open (rent, pay, bills)', o.mo, n => {
      if (n === undefined) delete OP().mo;
      else OP().mo = n;
    });
    const card = h(
      'div',
      { class: 'card', id: 'os-budget' },
      h('h2', null, 'Startup budget'),
      h(
        'p',
        { class: 'small muted' },
        'Type what each line costs you: a quote, a price you found, or your best guess. We found no solid study of what a new ' +
          (w.isBook ? 'bookstore' : 'store') +
          ' costs, so the app gives no dollar ranges here.',
      ),
      h('div', { class: 'os-budlines' }, lines, mo),
      out,
      h(
        'p',
        { class: 'small muted' },
        "Reserve: the app's cash lesson says a common goal is 3 months of fixed costs (6 if sales swing a lot). ",
        h('a', { href: '#/lesson/cash' }, 'Cash flow and a safety cushion ›'),
      ),
    );
    say();
    budSay = say;
    return card;
  }

  // fixp4 (p11): "Can I afford it?" Savings (owner only: 'bizplan' never leaves the owner's devices), the budget's
  // opening costs and the same monthly costs box as the budget, plus the owner's own pay and a gross margin.
  let aff = null,
    budSay = null; // each card's redraw, so a box in one updates the other
  const bookMargin = () => (W().isBook ? 46.6 : null); // ABA ABACUS-18 typical independent bookstore (backroom-data.js)
  function affordCard() {
    const o = peek(),
      out = h('div', { class: 'os-afftot', 'aria-live': 'polite' });
    const nums = () => {
      const x = OP();
      return afford({
        save: x.save,
        open: budget(x.bud).start,
        mo: x.mo,
        pay: x.pay,
        margin: x.margin != null ? x.margin : bookMargin(),
      });
    };
    const say = () => {
      const x = nums(),
        b = budget(OP().bud);
      out.replaceChildren(
        x.left == null
          ? h('p', { class: 'small muted' }, 'Type your savings to see what is left after opening.')
          : x.left < 0
            ? h(
                'p',
                null,
                h('b', null, 'Short by ' + A.money(-x.left)),
                ": your savings don't cover the " + A.money(b.start) + ' to open (startup budget below).',
              )
            : h(
                'p',
                null,
                h('b', null, A.money(x.left) + ' left after opening'),
                ' (' +
                  A.money(b.start) +
                  ' to open, from the startup budget below' +
                  (b.filled ? '' : ': still empty') +
                  ').',
              ),
        x.months != null
          ? h(
              'p',
              null,
              'All of it covers about ' +
                x.months +
                ' month' +
                (x.months === 1 ? '' : 's') +
                ' of costs and your pay (' +
                A.money(x.burn) +
                ' a month) if sales covered nothing.' +
                (x.months < 3 ? ' A common goal is 3.' : ''),
            )
          : h('p', { class: 'small muted' }, 'Type your monthly costs to see how many months that covers.'),
        x.week != null
          ? h(
              'p',
              null,
              h('b', null, 'Break-even: about ' + A.money(x.week) + ' in sales a week'),
              ' covers your costs and your pay (before tax on your pay).',
            )
          : '',
      );
    };
    const box = (label, val, set, cls) =>
      h(
        'label',
        { class: 'f' },
        label,
        h('input', {
          type: 'text',
          inputmode: 'decimal',
          class: cls || null,
          value: val == null ? '' : String(val),
          'aria-label': label,
          oninput: e => {
            const n = A.amt(e.target.value);
            if (n === null || (isFinite(n) && n >= 0)) {
              set(n === null ? undefined : n);
              if (cls)
                document.querySelectorAll('input.' + cls).forEach(el => el !== e.target && (el.value = e.target.value));
              say();
              if (cls && budSay) budSay();
            }
          },
          onchange: () => A.save(),
        }),
      );
    const put = k => n => {
      if (n === undefined) delete OP()[k];
      else OP()[k] = n;
    };
    const bm = bookMargin();
    const card = h(
      'div',
      { class: 'card', id: 'os-afford' },
      h('h2', null, 'Can I afford it?'),
      h('div', { class: 'os-budlines' }, [
        box('Savings you can put in ($)', o.save, put('save')),
        box('Monthly costs once open (rent, pay, bills) ($)', o.mo, put('mo'), 'os-mo'),
        box('Pay for yourself each month ($)', o.pay, put('pay')),
        box('Gross margin (%)', o.margin != null ? o.margin : bm, put('margin')),
      ]),
      bm
        ? h(
            'p',
            { class: 'small muted' },
            '46.6% is the typical independent bookstore margin (ABA, 2018 data). Type your own if you know it.',
          )
        : h('p', { class: 'small muted' }, 'Margin: sales minus what the goods cost you, as a share of sales.'),
      out,
      h('p', { class: 'small muted' }, 'Rough guide for planning. Owner only.'),
    );
    say();
    aff = say;
    return card;
  }

  function view(v) {
    const w = W(),
      st = stages(),
      p = progress(st, isDone),
      o = peek();
    v.append(
      A.head(
        'Opening a store',
        title(),
        'From the idea to your first 90 days, in order. Each step opens the screen that does it, or says how, with a tick box.',
      ),
    );
    v.append(
      h(
        'div',
        { class: 'card' },
        h(
          'p',
          null,
          h(
            'b',
            null,
            p.next
              ? 'Stage ' + p.stage + ' of ' + p.of + ' · ' + p.done + ' of ' + p.all + ' steps'
              : 'All ' + p.all + ' steps done',
          ),
        ),
        planLine(),
        p.next ? h('p', null, 'Next: ', p.next.href ? h('a', { href: p.next.href }, p.next.t + ' ›') : p.next.t) : null,
        h(
          'div',
          {
            class: 'gp-bar',
            role: 'progressbar',
            'aria-valuemin': '0',
            'aria-valuemax': String(p.all),
            'aria-valuenow': String(p.done),
            'aria-label': 'Steps done',
          },
          h('span', { style: 'width:' + Math.round((100 * p.done) / Math.max(1, p.all)) + '%' }),
        ),
        notOpenRow(),
        h(
          'label',
          { class: 'small' },
          h('input', {
            type: 'checkbox',
            checked: !o.hide,
            onchange: e => {
              if (e.target.checked) delete OP().hide;
              else OP().hide = true;
              A.save();
            },
          }),
          ' Show my next step on Today until the first sale',
        ),
        h('p', { class: 'small muted' }, 'Owner only: managers and staff never see this page or your budget.'),
      ),
    );
    // fixp4 (p11): the stages someone opened stay open when they come back (this device, per person)
    const OPEN = A.personKey ? A.personKey('ss-os-open:' + site()) : 'ss-os-open:' + site();
    let opened = null;
    try {
      opened = JSON.parse(localStorage.getItem(OPEN) || 'null');
    } catch (e) {}
    st.forEach((x, i) => {
      const left = x.steps.filter(y => !isDone(y)).length;
      const d = h(
        'details',
        {
          class: 'card os-stage',
          open: (opened ? opened.includes(i) : i + 1 === p.stage && p.next) ? true : null,
        },
        h(
          'summary',
          null,
          h('b', null, i + 1 + '. ' + x.t),
          h(
            'span',
            { class: 'small muted' },
            ' · ' + (x.steps.length - left) + ' of ' + x.steps.length + (left ? '' : ' ✓'),
          ),
        ),
        h('ul', { class: 'os-steps' }, x.steps.map(stepRow)),
        h('p', { class: 'small os-not' }, x.not),
      );
      // a tap on the heading only (a redraw's own open/close must not count as a choice)
      d.querySelector('summary').addEventListener('click', () =>
        setTimeout(() => {
          const now = [...v.querySelectorAll('details.os-stage')]
            .map((el, j) => (el.open ? j : -1))
            .filter(j => j >= 0);
          try {
            localStorage.setItem(OPEN, JSON.stringify(now));
          } catch (e) {}
        }, 0),
      );
      v.append(d);
    });
    v.append(affordCard(), budgetCard());
    v.append(
      h(
        'p',
        { class: 'small' },
        'Every lesson in one place: ',
        h('a', { href: '#/basics' }, 'How business works ›'),
        w.isBook
          ? null
          : h(
              'span',
              { class: 'muted' },
              ' These steps are general. What your kind of store needs is under What it takes.',
            ),
      ),
    );
    if (A.param() === 'budget' || A.param() === 'afford')
      setTimeout(() => {
        const el = document.getElementById('os-' + A.param());
        if (el) el.scrollIntoView({ block: 'start' });
      }, 0);
  }
  // "We're not open yet": the same answer Quick start keeps (S().tax.notOpen), so taxes count from the first sale.
  function notOpenRow() {
    const t = S().tax || {};
    if (t.opened && !notOpen()) return h('p', { class: 'small muted' }, 'Opened on ' + A.fmtDate(t.opened) + '.');
    if (anySales() && !notOpen() && !A.demo) return null; // the demo can try it
    return h(
      'label',
      { class: 'small' },
      h('input', {
        type: 'checkbox',
        checked: notOpen(),
        onchange: e => {
          const s = S();
          s.tax = s.tax || {};
          if (e.target.checked) s.tax.notOpen = today();
          else delete s.tax.notOpen;
          A.save();
        },
      }),
      " We're not open yet (taxes count from the first sale)",
    );
  }

  A.register({
    id: 'openshop',
    name: 'Opening your store',
    what: 'Owner only. Every step from the idea to the first 90 days, in order, with a startup budget.',
    tiers: ['owner'],
    views: {
      openshop: {
        t: 'Opening a bookstore',
        ic: '🗝️',
        render: view,
        min: 'owner',
        area: 'settings',
        group: 'This store',
      },
    },
  });
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => {
    if (t.modules && !t.modules.includes('openshop')) t.modules.push('openshop');
    if (t.base !== 'bookstore' && !t.usesIsbn)
      t.titles = Object.assign({}, t.titles, { openshop: 'Opening your store' });
  });
  const B = window.SSBasicsData;
  if (B) B.learnAt = Object.assign(B.learnAt || {}, { openshop: ['cash', 'property', 'structure', 'insurance'] });
  // fixp5 (p11): a reading step opened anywhere (not only from the path) ticks itself, owner only, while not open
  const tick = id => {
    if (!isOwner() || !notSelling() || (peek().tick || {})[id]) return;
    OP().tick[id] = today();
    A.save();
  };
  A.openShop = { stages, where, opening, notSelling, budget, afford, tick, data: () => peek() };
})();
