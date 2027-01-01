// Bills and accounts (#/bills): every lender, card and vendor the store owes, on one screen, with the official place
// to log in and pay. Owners often aren't sure who even holds a card. That's the first thing this screen answers.
// Each account shows:
//   - who holds it (the issuer, e.g. the Amazon business card is a U.S. Bank card) and the official sign-in or pay page
//   - the balance, the minimum and the due date, read from the lender's emails when you paste them, or typed in
//   - AutoPay on or off, and a reminder a few days before it's due (on Today, and in your phone's calendar)
//   - "Pay on <site>": opens the lender's own page. You pay there.
//   - "I paid": logs it here, so the balance and the cash forecast stay true
//   - Pay the minimum or more? Interest saved and what it does to your cash (a Ripple panel)
// RULES (Christian's, every account): never store a password, never sign in for you, never pay without the owner's OK.
// Links are the lender's own pages. Live balances would come only through an official read-only bank link (Plaid) or
// the bank's own API, never from a saved login.
// Data lives in the private 'cashflow' area (store manager and owner only): cashflow[site].accounts. Each account with a
// due date also writes one line into the cash forecast's bills (id 'acct-<id>'), so "Can I pay my bills?" sees it.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, isoDay, addDays, uid } = A;
  const S = () => A.state();
  const MGR = ['manager', 'owner'];
  const isMgr = () => MGR.includes(S().tier);
  const today = () => isoDay(new Date());
  const days = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
  const whole = n =>
    (n < 0 ? '-$' : '$') +
    Math.abs(+n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const C = () => {
    const s = S();
    s.cashflow = s.cashflow || {};
    const c = (s.cashflow[S().site] = s.cashflow[S().site] || {});
    c.bills = c.bills || [];
    c.accounts = c.accounts || [];
    c.billNotes = c.billNotes || [];
    return c;
  };
  const KIND = {
    card: 'Credit card',
    credit: 'Vendor credit or invoices',
    vendor: 'Vendor on terms',
    loan: 'Loan or advance',
    utility: 'Utility',
    bank: 'Bank or credit union',
    other: 'Other',
  };
  const AUTOPAY = { on: 'AutoPay on', off: 'AutoPay off', '?': 'AutoPay: not sure' };

  // ---------- official pages (checked Dec 4 2026; links from the lenders' own emails and websites) ----------
  // Re-check these like the how-to guides: sites move their pages. `checked` shows on each account.
  const CHECKED = '2026-12-04';
  const PRESETS = {
    'usbank-amazon': {
      name: 'Amazon business card (U.S. Bank)',
      who: 'U.S. Bank',
      kind: 'card',
      every: 'month',
      match: /amazonbusinesscard\.usbank|prime business (world elite )?(mastercard|card)|u\.?s\.? bank amazon/i,
      login: 'https://onlinebanking.usbank.com/auth/login/',
      enroll: 'https://www.usbank.com/enroll',
      phone: '833-426-4690',
      phoneNote: 'Cardmember Service, 24 hours',
      how: [
        'Sign in with your BUSINESS login (not a personal one).',
        'Open the "Central Bill" account: that\'s the card\'s bill.',
        'Make a one-time payment, or turn on AutoPay for at least the minimum.',
      ],
      note: 'The Amazon Prime Business card moved from American Express to U.S. Bank in 2026. Old Amex AutoPay did not carry over: set it up again at U.S. Bank.',
    },
    'amazon-credit': {
      name: 'Amazon Business Credit Account',
      who: 'Amazon',
      kind: 'credit',
      every: 'once',
      match: /business credit account|pay by invoice|amazon invoice available/i,
      login: 'https://www.amazon.com/b2b/invoices',
      phone: '',
      how: [
        'On Amazon, open Account, then Your Invoices.',
        'Each order is its own invoice with its own due date. Pay one or several at once.',
      ],
      note: 'Formerly "Pay by Invoice". Separate from the Amazon credit card: a bill straight from Amazon.',
    },
    faire: {
      name: 'Faire (net 60 terms)',
      who: 'Faire',
      kind: 'vendor',
      every: 'once',
      match: /faire/i,
      login: 'https://www.faire.com/user/account/invoices/',
      alt: ['Payment methods', 'https://www.faire.com/retailer/settings/payment-methods'],
      phone: '',
      how: [
        'Open Invoices on Faire. Overdue ones are at the top.',
        'Pay now, or change the payment method if the bank charge failed.',
      ],
      note: 'Faire charges the payment method on file on each due date. If a charge fails, Faire pauses ordering until the overdue invoice is paid.',
    },
    creditunion: {
      name: 'Credit union',
      who: 'Credit union',
      kind: 'bank',
      every: '',
      match: /credit union/i,
      login: '',
      phone: '',
      how: [
        'Business accounts often have their own sign-in, separate from a personal one.',
        'Locked out, or need a reset? Call the number on your statement, or visit a branch with your ID.',
      ],
      note: '',
    },
    'shopify-capital': {
      name: 'Shopify Capital',
      who: 'Shopify',
      kind: 'loan',
      every: '',
      match: /shopify capital/i,
      login: 'https://admin.shopify.com/',
      phone: '',
      how: [
        'In Shopify admin: Finance, then Capital.',
        "Paid back automatically as a share of each day's sales. You can also pay extra there.",
      ],
      note: '',
      autopay: 'on',
    },
    utility: {
      name: 'City utility',
      who: 'City utility',
      kind: 'utility',
      every: 'month',
      match: /utility.*ebill|paymentservicenetwork/i,
      login: 'https://www.paymentservicenetwork.com/',
      phone: '',
      how: ["Open the eBill email's link, or sign in at Payment Service Network."],
      note: '',
    },
    other: { name: '', who: '', kind: 'other', every: 'month', match: null, login: '', phone: '', how: [], note: '' },
  };
  const preset = id => PRESETS[id] || PRESETS.other;
  // which starter an account belongs to; a credit union saved under its own name counts as the credit union
  const presetOf = a =>
    PRESETS[a.preset] ? a.preset : /credit union/i.test((a.name || '') + ' ' + (a.who || '')) ? 'creditunion' : 'other';
  // Wave 9 (zv330 #7): the named presets are starters for a Wisconsin bookstore. Any other store (another
  // kind, another state, or a store we set up) gets plain choices instead: a card, a loan, a supplier, a utility.
  const homeStore = () =>
    !(window.STUBE && window.STUBE.other) &&
    !!(A.words && A.words().isBook) &&
    !(A.taxState && A.taxState().wi === false);
  const GENERIC = [
    ['card', 'Credit card', 'e.g. Business credit card'],
    ['loan', 'Loan', 'e.g. Equipment loan'],
    ['vendor', 'Supplier bill (pay later)', 'e.g. Main supplier, net 30'],
    ['utility', 'Utility', 'e.g. Gas and electric'],
  ];
  // a link is only offered if it is a real web page (no javascript:, no data:)
  const safeUrl = u => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : '');

  // ---------- reading the lenders' emails ----------
  const flat = t =>
    String(t || '')
      .replace(/<style[^]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(td|tr|p|div|li|table)>/gi, ' \n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#39;|&#x27;/g, "'")
      .replace(/[\u034f\u200c\u200b]+/g, '')
      .replace(/[ \t\r]+/g, ' ');
  const one = t => flat(t).replace(/\s+/g, ' ').trim();
  const amt = s => {
    const m = /\$\s?([\d,]+\.\d\d)/.exec(s || '');
    return m ? +m[1].replace(/,/g, '') : null;
  };
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function dateIn(s, ref) {
    // "December 14, 2026", "Dec 2", "12/14/2026"
    let m = /\b([A-Z][a-z]{2,8})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/.exec(s || '');
    if (m && MON[m[1].slice(0, 3).toLowerCase()] != null)
      return isoDay(new Date(+m[3], MON[m[1].slice(0, 3).toLowerCase()], +m[2], 12));
    m = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(s || '');
    if (m) return m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
    m = /\b([A-Z][a-z]{2})\s+(\d{1,2})\b/.exec(s || '');
    if (m && MON[m[1].toLowerCase()] != null) {
      const r = new Date((ref || today()) + 'T12:00:00');
      let d = new Date(r.getFullYear(), MON[m[1].toLowerCase()], +m[2], 12);
      if (days(isoDay(d), isoDay(r)) > 200) d.setFullYear(d.getFullYear() + 1);
      if (days(isoDay(r), isoDay(d)) > 200) d.setFullYear(d.getFullYear() - 1);
      return isoDay(d);
    }
    return '';
  }
  // Each reader returns {acct:<preset id>, set:{...fields}, note:'what it means'} or {problem:{...}} for things that need you
  // but aren't a bill (a declined card on an order).
  function readBill(text, ref) {
    const t = one(text),
      out = [];
    // Faire: "Your invoices are due soon" / "invoices that are almost due" / overdue / ordering paused
    if (/faire/i.test(t) && /invoice/i.test(t)) {
      const soon =
        /Amount due in the next 7 days\s*\$?([\d,]+\.\d\d)/i.exec(t) ||
        /Total due \(\d+ invoices?\)\s*\$?([\d,]+\.\d\d)/i.exec(t);
      const over =
        /(?:overdue|past due)[^$]{0,80}\$\s?([\d,]+\.\d\d)|\$\s?([\d,]+\.\d\d)[^.]{0,40}(?:overdue|past due)/i.exec(t);
      const dues = [...t.matchAll(/Due (?:date )?([A-Z][a-z]{2,8}\.? \d{1,2}(?:, \d{4})?)/g)]
        .map(m => dateIn(m[1], ref))
        .filter(Boolean)
        .sort();
      const set = {};
      if (soon) set.dueSoon = +soon[1].replace(/,/g, '');
      if (over) set.pastDue = +(over[1] || over[2]).replace(/,/g, '');
      if (dues.length) set.due = dues.find(d => d >= (ref || today())) || dues[dues.length - 1];
      if (set.dueSoon != null && set.pastDue == null) set.min = set.dueSoon;
      if (set.pastDue != null) set.min = set.pastDue;
      const paused = /paus/i.test(t) && /order/i.test(t);
      if (paused) set.status = 'paused';
      else if (set.pastDue) set.status = 'past-due';
      const bank = /(Bank account|card) ending in (\d{4})/i.exec(t);
      if (bank)
        ((set.autopay = 'on'),
          (set.autopayNote = 'Charged to the ' + bank[1].toLowerCase() + ' on file on each due date'));
      if (Object.keys(set).length)
        out.push({
          acct: 'faire',
          set,
          note: set.pastDue
            ? whole(set.pastDue) + ' overdue' + (paused ? ": ordering paused until it's paid" : '')
            : 'Invoices due soon: ' + whole(set.dueSoon || 0),
        });
      return out;
    }
    // Amazon: "Amazon Invoice Available": invoice number and "Payment due by"
    if (/Invoice #\s*[A-Z0-9-]+/i.test(t) && /Payment due by/i.test(t)) {
      const inv = (/Invoice #\s*([A-Z0-9-]+)/i.exec(t) || [])[1],
        due = dateIn((/Payment due by\s*(.{0,24})/i.exec(t) || [])[1], ref);
      out.push({
        acct: 'amazon-credit',
        set: { due, invoice: inv },
        note: 'Invoice ' + inv + ' due ' + (due ? A.fmtDate(due) : '?') + '. The amount is on the invoice page.',
      });
      return out;
    }
    // Amazon: credit limit change on the Business Credit Account
    if (/Business Credit Account/i.test(t) && /purchasing limit/i.test(t)) {
      const lim = amt((/purchasing limit[^$]{0,80}(\$[\d,]+\.\d\d)/i.exec(t) || [])[1]);
      if (lim) out.push({ acct: 'amazon-credit', set: { limit: lim }, note: 'Purchasing limit ' + whole(lim) });
      return out;
    }
    // Amazon: "Payment Declined for 114-…": not a bill, but money that needs you
    if (/Payment declined/i.test(t) && /Order #\s*\d{3}-\d{7}-\d{7}/i.test(t)) {
      const ord = (/Order #\s*(\d{3}-\d{7}-\d{7})/i.exec(t) || [])[1],
        tot = amt((/Order Total\s*(\$[\d,]+\.\d\d)/i.exec(t) || [])[1]);
      const item = ((/\s([^()$|]{3,80}?)\s+\$[\d,.]+\s*\|\s*Qty/i.exec(t) || [])[1] || '').trim();
      out.push({
        problem: {
          key: 'amz-' + ord,
          t:
            'Amazon declined the card on order ' +
            ord +
            (tot ? ' (' + whole(tot) + ')' : '') +
            (item ? ': ' + item : ''),
          fix: 'Update the payment method on the order, or pay down the card so it goes through. Amazon retries on its own for a few days.',
          href: 'https://www.amazon.com/gp/your-account/order-details/?orderID=' + ord,
        },
      });
      return out;
    }
    // U.S. Bank: missed payment / past due
    if (/usbank|U\.S\. Bank/i.test(t) && /Past due/i.test(t)) {
      const pd = amt((/Past due:?\s*(\$[\d,]+\.\d\d)/i.exec(t) || [])[1]),
        dpd = +((/Days past due:?\s*(\d+)/i.exec(t) || [])[1] || 0);
      out.push({
        acct: 'usbank-amazon',
        set: { pastDue: pd, min: pd, status: 'past-due', due: today() },
        note:
          'Past due ' +
          (pd != null ? whole(pd) : '') +
          (dpd ? ', ' + dpd + ' days late' : '') +
          '. Pay at least this now to stop late fees.',
      });
      return out;
    }
    // A credit union: "Your statement is now available"
    if (/credit union/i.test(t) && /statement is now available/i.test(t)) {
      out.push({
        acct: 'creditunion',
        set: { statement: ref || today() },
        note: 'New statement ready' + (/Business/i.test(t) ? ' for the business account' : '') + '.',
      });
      return out;
    }
    // City utility eBill
    if (/eBill/i.test(t) && /utility/i.test(t)) {
      const due = dateIn((/Due Date:?\s*(.{0,24})/i.exec(t) || [])[1], ref),
        a = amt((/Amount Due:?\s*(\$[\d,]+\.\d\d)/i.exec(t) || [])[1]);
      out.push({
        acct: 'utility',
        set: Object.assign({}, due ? { due } : {}, a != null ? { min: a, balance: a } : {}),
        note: 'New utility bill' + (a != null ? ' ' + whole(a) : '') + (due ? ', due ' + A.fmtDate(due) : ''),
      });
      return out;
    }
    // Any card or loan statement: new balance, minimum payment, due date
    const bal = amt((/(?:New|Statement|Current) balance:?\s*(\$[\d,]+\.\d\d)/i.exec(t) || [])[1]);
    const min = amt((/Minimum (?:payment )?(?:due|amount)?:?\s*(\$[\d,]+\.\d\d)/i.exec(t) || [])[1]);
    const due = dateIn((/(?<!minimum )payment due(?: date| by)?:?\s*(.{0,24})/i.exec(t) || [])[1], ref);
    if (bal != null || min != null) {
      const p = Object.keys(PRESETS).find(k => PRESETS[k].match && PRESETS[k].match.test(t)) || 'other';
      out.push({
        acct: p,
        set: Object.assign({}, bal != null ? { balance: bal } : {}, min != null ? { min } : {}, due ? { due } : {}),
        note:
          'Statement: ' +
          [
            bal != null ? 'balance ' + whole(bal) : '',
            min != null ? 'minimum ' + whole(min) : '',
            due ? 'due ' + A.fmtDate(due) : '',
          ]
            .filter(Boolean)
            .join(', '),
      });
    }
    return out;
  }

  // ---------- accounts ----------
  const accounts = () => C().accounts;
  function findOrMake(pid) {
    let a = accounts().find(x => presetOf(x) === pid);
    if (!a) {
      const p = preset(pid);
      a = {
        id: uid(),
        preset: pid,
        name: p.name || 'New account',
        who: p.who,
        kind: p.kind,
        every: p.every,
        login: p.login,
        phone: p.phone,
        autopay: p.autopay || '?',
        remind: 5,
        history: [],
        made: today(),
      };
      accounts().push(a);
    }
    return a;
  }
  // What a person last saw and settled on this account: the numbers they typed, said "Use this" to, or had left after "I
  // paid this". An email that goes in by itself does not move it, so many small steps still add up to one question.
  const nums = a => ({ min: +a.min || 0, balance: +a.balance || 0, due: a.due || '' });
  const sureOf = a => (a.from === 'email' && a.sure) || nums(a);
  // yes: a person pressed "Use this"
  function apply(r, yes) {
    if (r.problem) {
      const c = C();
      if (!c.billNotes.some(n => n.key === r.problem.key))
        c.billNotes.push(Object.assign({ id: uid(), on: today() }, r.problem));
      return;
    }
    const a = findOrMake(r.acct),
      was = sureOf(a);
    Object.assign(a, r.set, { updated: today(), from: 'email' }); // a past-due flag stays until "I paid" clears it
    a.sure = yes ? nums(a) : { ...was, due: was.due >= today() ? was.due : a.due || '' }; // a new bill once that one is over
  }
  // Who may send what an email reader found: a U.S. Bank bill comes from U.S. Bank, not from anyone who writes its name.
  const SENDS = {
    'usbank-amazon': ['usbank.com'],
    'amazon-credit': ['amazon.com'],
    faire: ['faire.com'],
    creditunion: ['covantagecu.org', 'summitcreditunion.com', 'uwcu.org'], // the ones the mailbox function looks for
    'shopify-capital': ['shopify.com'],
    utility: ['paymentservicenetwork.com'],
  };
  const senders = r => (r.problem ? ['amazon.com'] : SENDS[r.acct] || Object.values(SENDS).flat());
  // What to ask about before an email's news goes in by itself: past due, an amount far above what a person last settled, a
  // bill that drops to nothing, or a due date moved later than a new month would. '' when it can just go in; otherwise what
  // is on file now, in words. A new statement after the last due date has passed is an everyday one.
  function askFirst(r) {
    if (r.problem) return '';
    const a = accounts().find(x => presetOf(x) === r.acct),
      s = r.set,
      last = a && (a.history || [])[0],
      sure = a ? sureOf(a) : nums({});
    const known = Math.max(sure.min, sure.balance, last ? +last.amt || 0 : 0);
    const big = [s.min, s.balance].some(v => +v >= (known ? known + Math.max(500, known) : 1000));
    const gone = !!a && ['min', 'balance'].some(k => s[k] != null && +s[k] < 1 && +a[k] >= 1);
    // an invoice is its own bill with its own date (the email has no amount), so only the far-off check fits it
    const late =
      !!s.due &&
      (s.due > addDays(today(), a && a.every === 'month' ? 50 : 75) ||
        (!s.invoice && sure.due >= today() && s.due > addDays(sure.due, 10)));
    if (!big && !gone && !late && !s.pastDue && s.status !== 'past-due' && s.status !== 'paused') return '';
    if (!a) return 'Not on your Bills list yet.';
    const bits = [
      a.min != null ? 'minimum ' + whole(+a.min) : '',
      a.balance != null ? 'balance ' + whole(+a.balance) : '',
      a.due ? 'due ' + A.fmtDate(a.due) : '',
    ].filter(Boolean);
    return a.name + ' on file now: ' + (bits.join(', ') || 'nothing due') + '.';
  }
  // the bill's own day of the month: a.dueDay (31) while a short month pinned a.due to its last day, else a.due's day
  const dueDayOf = a =>
    +a.dueDay > +a.due.slice(8, 10) && A.addMonths(a.due, 0, +a.dueDay) === a.due ? +a.dueDay : +a.due.slice(8, 10);
  // one line in the cash forecast per account with a due date
  function syncForecast() {
    const c = C(),
      keep = new Set();
    accounts().forEach(a => {
      // a utility bill's balance is what is due on the due date, even with no minimum typed
      const amt0 = +a.plan || +a.min || (a.kind === 'utility' ? +a.balance || 0 : 0);
      if (!a.due || !amt0) return;
      const id = 'acct-' + a.id;
      keep.add(id);
      let b = c.bills.find(x => x.id === id);
      if (!b) {
        b = { id };
        c.bills.push(b);
      }
      Object.assign(b, {
        t: a.name,
        amt: amt0,
        every: a.every === 'month' ? 'month' : 'once',
        next: a.due < today() ? today() : a.due,
        day: dueDayOf(a), // Dec 31 (r04): the 31st stays the 31st
        fromBills: true,
      });
    });
    c.bills = c.bills.filter(b => !String(b.id).startsWith('acct-') || keep.has(b.id));
  }
  const dueIn = a => (a.due ? days(today(), a.due) : null);
  function state(a) {
    if (a.status === 'paused') return { cls: 'short', t: 'Paused: pay to start ordering again' };
    if (a.status === 'past-due' || (a.due && dueIn(a) < 0 && (+a.min || 0) > 0)) return { cls: 'short', t: 'Past due' };
    if (a.due && dueIn(a) <= (+a.remind || 5))
      return {
        cls: 'thin',
        t: dueIn(a) === 0 ? 'Due today' : 'Due in ' + dueIn(a) + ' day' + (dueIn(a) === 1 ? '' : 's'),
      };
    return { cls: 'ok', t: a.due ? 'Due ' + A.fmtDate(a.due) : 'Nothing due on file' };
  }

  // ---------- pay the minimum, or more? (the hidden effects) ----------
  function payoff(bal, aprPct, pay) {
    // months and total interest, paying a fixed amount each month
    const r = (+aprPct || 0) / 100 / 12;
    let b = +bal || 0,
      m = 0,
      interest = 0;
    if (pay <= b * r) return { months: Infinity, interest: Infinity };
    while (b > 0.005 && m < 600) {
      const i = b * r;
      interest += i;
      b = b + i - pay;
      m++;
    }
    return { months: m, interest };
  }
  function payPanel(a) {
    const box = h('div', { class: 'card grid billripple' });
    if (!(+a.balance > 0)) {
      box.append(
        h('h3', null, 'Pay the minimum, or more?'),
        h(
          'p',
          { class: 'small muted' },
          "Add the balance (from the statement or the lender's site) to see what paying more saves.",
        ),
      );
      return box;
    }
    const bal = +a.balance,
      min = Math.max(+a.min || 0, Math.min(bal, Math.max(25, bal * 0.02)));
    const st = { pay: Math.min(bal, Math.max(min, +a.plan || Math.ceil(bal / 12 / 5) * 5)) }; // start at "paid off in about a year"
    const apr = h('input', {
      type: 'number',
      min: '0',
      max: '60',
      step: '0.01',
      value: a.apr != null ? a.apr : '',
      'aria-label': 'Interest rate (APR) %',
      placeholder: 'e.g. 27.49',
    });
    const r = h('input', {
      type: 'range',
      min: String(Math.floor(min)),
      max: String(Math.ceil(bal)),
      step: '5',
      value: String(Math.round(st.pay)),
      'aria-label': 'Payment each month, dollars',
    });
    const out = h('div');
    const draw = () => {
      const p = +r.value,
        rate = apr.value === '' ? 25 : +apr.value,
        atMin = payoff(bal, rate, min),
        atP = payoff(bal, rate, p);
      const low =
        typeof A.cashLowest === 'function' ? A.cashLowest(p, a.due && a.due > today() ? a.due : today()) : null;
      out.replaceChildren(
        h(
          'p',
          null,
          h('b', null, 'Paying ' + whole(p) + ' a month: '),
          isFinite(atP.months)
            ? 'paid off in ' +
                atP.months +
                ' month' +
                (atP.months === 1 ? '' : 's') +
                ', about ' +
                whole(atP.interest) +
                ' in interest.'
            : "that doesn't cover the interest; the balance would grow.",
        ),
        h(
          'p',
          null,
          h('b', null, 'Minimum only (' + whole(min) + '): '),
          isFinite(atMin.months)
            ? atMin.months + ' months, about ' + whole(atMin.interest) + ' in interest.'
            : 'never paid off at this rate.',
        ),
        isFinite(atP.interest) && isFinite(atMin.interest) && atMin.interest - atP.interest > 1
          ? h(
              'p',
              { class: 'cfbig' },
              'Paying more saves about ' + whole(atMin.interest - atP.interest) + ' in interest.',
            )
          : isFinite(atP.interest) && !isFinite(atMin.interest)
            ? h(
                'p',
                { class: 'cfbig' },
                'The minimum barely covers the interest, so it never pays the card off. ' + whole(p) + ' a month does.',
              )
            : '',
        low
          ? h(
              'p',
              { class: 'small' },
              'Your cash: the lowest point in the next 90 days would be ',
              h('b', null, whole(low.bal)),
              ' around ' + A.fmtDate(low.d) + '.',
              low.bal < 0 ? " That's short: pay less now, or plan more sales first." : '',
            )
          : h(
              'p',
              { class: 'small muted' },
              "Put today's bank balance in ",
              h('a', { href: '#/cashflow' }, 'Can I pay my bills?'),
              ' to see what this payment does to your cash.',
            ),
        h(
          'p',
          { class: 'small muted' },
          apr.value === '' ? 'Using 25% until you type the rate from the statement. ' : '',
          'The purchases were booked when you made them, so paying the card is not a new expense. The interest and any late fees are business write-offs: keep the statement as proof.',
        ),
      );
    };
    r.addEventListener('input', draw);
    apr.addEventListener('input', draw);
    apr.addEventListener('change', () => {
      a.apr = apr.value === '' ? null : +apr.value;
      A.save();
    });
    r.addEventListener('change', () => {
      a.plan = +r.value;
      syncForecast();
      A.save();
    });
    box.append(
      h('h3', null, 'Pay the minimum, or more?'),
      h('label', { class: 'f' }, 'Interest rate (APR, on the statement) %', apr),
      h('label', { class: 'f' }, 'Pay each month', r),
      out,
      h(
        'p',
        { class: 'small' },
        h('a', { href: '#/ripple/loan' }, 'See the full hidden effects of borrowing (Ripple effects)'),
        ' · ',
        h('a', { href: '#/cashflow' }, 'Cash forecast'),
      ),
    );
    draw();
    return box;
  }

  // ---------- one account ----------
  function card(a) {
    const p = preset(presetOf(a)),
      s = state(a),
      login = safeUrl(a.login),
      open = acctOpen.has(a.id);
    const go = login
      ? h(
          'a',
          { class: 'btn sm', href: login, target: '_blank', rel: 'noopener noreferrer' },
          'Sign in and pay on ' + (a.who || 'their site') + ' ↗',
        )
      : null;
    // Wave 4 (zv280): "I paid this" also logs the expense, ticked unless one that looks the same is already there
    // (same amount within $1, within 3 days). Card, loan and bank payments are not new expenses (wave 2).
    const noExp = a.kind === 'card' || a.kind === 'loan' || a.kind === 'bank';
    const expCat =
      a.cat ||
      { utility: 'Utilities', credit: 'Inventory purchases', vendor: 'Inventory purchases' }[a.kind] ||
      'Other';
    const sameExp = (x, d) =>
      (S().exp || []).find(
        e => e.site === S().site && Math.abs(+e.amt - x) <= 1 && e.date && Math.abs(days(e.date, d)) <= 3,
      );
    const alsoExp = noExp ? null : h('input', { type: 'checkbox', name: 'exp', checked: true });
    const expNote = h('span', { class: 'small muted' }),
      taxWhen = h('p', { class: 'small muted billtaxwhen' }, 'It counts for tax when you mark it paid.');
    const paid = h(
      'form',
      // zv278: the first tap with no amount did nothing and said nothing. No browser bubble: the app says what to do.
      { class: 'row billpaid', novalidate: true },
      h('input', {
        name: 'amt',
        type: 'number',
        inputmode: 'decimal',
        min: '0',
        step: '0.01',
        placeholder: 'Amount',
        'aria-label': 'Amount you paid',
      }),
      h('input', { name: 'd', type: 'date', value: today(), 'aria-label': 'Date paid' }),
      // w35 (a01): a real tick box row (it read as plain words), and when the bill counts for tax
      alsoExp ? h('label', { class: 'checkrow billexp' }, alsoExp, 'Also log it as an expense (' + expCat + ')') : null,
      alsoExp ? expNote : null,
      alsoExp ? taxWhen : null,
      h('button', { class: 'btn ghost sm', type: 'submit' }, 'I paid this'),
    );
    const checkSame = () => {
      if (!alsoExp) return;
      const f = new FormData(paid),
        x = +f.get('amt') || 0,
        m = x > 0 ? sameExp(x, f.get('d') || today()) : null;
      alsoExp.checked = !m;
      expNote.textContent = m
        ? 'Already in Expenses: ' + whole(m.amt) + ' on ' + A.fmtDate(m.date) + ', so it is not logged again.'
        : '';
    };
    paid.addEventListener('input', e => {
      if (e.target !== alsoExp) checkSame();
      if (alsoExp) taxWhen.hidden = !alsoExp.checked;
    });
    paid.addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(paid),
        x = +f.get('amt') || 0;
      if (!(x > 0)) {
        toast('Type the amount you paid first (numbers only, like 312.40), then tap I paid this.');
        paid.querySelector('input[name=amt]').focus();
        return;
      }
      a.history = a.history || [];
      const pd = f.get('d') || today(),
        rec = { d: pd, amt: x, by: A.me() },
        same = noExp ? null : sameExp(x, pd);
      let logged = false;
      if (alsoExp && alsoExp.checked) {
        const ex = {
          id: uid(),
          site: S().site,
          date: pd,
          cat: expCat,
          amt: x,
          payee: a.who || a.name,
          note: 'Paid ' + a.name,
          bill: a.id,
        };
        (S().exp = S().exp || []).push(ex);
        rec.exp = ex.id;
        logged = true;
      } else if (same) rec.exp = same.id; // the matching expense is this payment: never offered twice
      a.history.unshift(rec);
      if (a.balance != null) a.balance = Math.max(0, +a.balance - x);
      if (a.pastDue && x >= +a.pastDue) {
        a.pastDue = 0;
        if (a.status === 'past-due' || a.status === 'paused') a.status = '';
      }
      if (+a.min && x >= +a.min) {
        a.min = a.every === 'month' ? null : Math.max(0, +a.min - x);
        if (a.every === 'month' && a.due) {
          // Dec 31 (r04): Jan 31 -> Feb 28 -> Mar 31 (a.dueDay keeps the 31st while a short month pins it)
          a.dueDay = dueDayOf(a);
          a.due = A.addMonths(a.due, 1, a.dueDay);
        } else if (a.every !== 'month') a.due = a.min ? a.due : '';
      }
      a.sure = nums(a);
      syncForecast();
      acctOpen.add(a.id);
      A.save();
      toast(
        (logged ? 'Logged, and also logged as an expense ✓.' : 'Logged.') +
          ' The app never pays for you; this just keeps your numbers true.',
      );
      A.route();
    });
    const field = (k, label, type, extra) => {
      const i = h(
        'input',
        Object.assign(
          { type: type || 'number', step: '0.01', value: a[k] != null ? a[k] : '', 'aria-label': label },
          extra || {},
        ),
      );
      i.addEventListener('change', () => {
        a[k] =
          i.value === ''
            ? null
            : type === 'text' || type === 'url' || type === 'date' || type === 'tel'
              ? i.value.trim()
              : +i.value;
        a.updated = today();
        a.from = 'you';
        syncForecast();
        A.save();
        // Anchor 2 (a01): no redraw here. A redraw after each box moved the cursor, so the next box typed went into the
        // one before. "Save details" redraws the card.
      });
      return h('label', { class: 'f' }, label, i);
    };
    // a supplier on terms sends invoices: no minimum, limit or monthly plan (a01)
    const terms = a.kind === 'vendor' || a.kind === 'credit';
    // Dec 27 (a01): a supplier bill is one amount and a due date, in sight (not behind Change the details). The amount
    // is both what you owe them (balance: Weekly, Money) and the invoice due (min: past due); Net 15/30/60 fills the date.
    // Dec 27 (a01): the amount saves as you type ("Saved ✓"), takes "$642.80" or "1,200", and Net 30 keeps it.
    let owedBox = null,
      bitsEl = null;
    const owedSave = () => {
      if (!owedBox) return true;
      const v = A.amt(owedBox.value);
      if (Number.isNaN(v) || v < 0)
        return ((owedBox.nextElementSibling.textContent = 'Numbers only, like 642.80'), false);
      if (v === (a.balance != null ? a.balance : a.min != null ? a.min : null)) return true;
      a.balance = a.min = v;
      a.updated = today();
      a.from = 'you';
      syncForecast();
      A.save();
      owedSaid.add(a.id);
      owedBox.nextElementSibling.textContent = v == null ? 'Saved ✓' : 'Saved ' + A.money(v) + ' ✓';
      if (bitsEl) bitsEl.textContent = bitsOf();
      return true;
    };
    const owed = () => {
      // Dec 27 (a01): after Net 30 redraws, the box shows "862.40" (not "862.4") and "Saved $862.40 ✓" stays beside it
      const was = a.balance != null ? a.balance : a.min;
      owedBox = h('input', {
        type: 'text',
        inputmode: 'decimal',
        value: was != null ? (+was).toFixed(2) : '',
        'aria-label': 'Amount you owe them ($)',
      });
      owedBox.addEventListener('input', owedSave);
      owedBox.addEventListener('change', owedSave);
      return h(
        'label',
        { class: 'f' },
        'Amount you owe them ($)',
        owedBox,
        h(
          'span',
          { class: 'small muted owedsaid', 'aria-live': 'polite' },
          was != null && owedSaid.has(a.id) ? 'Saved ' + A.money(was) + ' ✓' : '',
        ),
      );
    };
    const net = n => () => {
      if (!owedSave()) return;
      a.due = addDays(today(), n);
      a.terms = n;
      syncForecast();
      A.save();
      // Dec 27 (a01): say what was saved, not only the day
      const amt = a.balance != null ? a.balance : a.min;
      toast(
        'Saved: ' +
          (amt != null ? A.money(amt) + ' to ' : '') +
          (a.name || 'this supplier') +
          ', due ' +
          A.fmtDate(a.due).replace(/, \d{4}$/, '') +
          ' (net ' +
          n +
          ').' +
          (amt != null ? '' : ' Type the amount you owe too.'),
      );
      A.route();
    };
    const termsBox = terms
      ? h(
          'div',
          { class: 'grid termsbox' },
          owed(),
          field('due', 'Due date', 'date'),
          h(
            'div',
            { class: 'row' },
            h('span', { class: 'small' }, 'Or terms from today:'),
            [15, 30, 60].map(n =>
              h(
                'button',
                { class: 'btn ' + (a.terms === n ? '' : 'ghost ') + 'sm', type: 'button', onclick: net(n) },
                'Net ' + n,
              ),
            ),
          ),
        )
      : null;
    const ap = h(
      'select',
      { 'aria-label': 'AutoPay' },
      Object.entries(AUTOPAY).map(([k, t]) => h('option', { value: k, selected: (a.autopay || '?') === k }, t)),
    );
    ap.addEventListener('change', () => {
      a.autopay = ap.value;
      A.save();
      A.route();
    });
    const ics = a.due
      ? {
          id: 'bill-' + a.id,
          date: a.due,
          time: '09:00',
          dur: 15,
          title: 'Pay ' + a.name + (a.min ? ' (' + whole(a.min) + ')' : ''),
          note: "Pay on the lender's own site: " + (login || ''),
          link: '#/bills',
        }
      : null;
    const remindOn = ics
      ? (() => {
          const d = addDays(a.due, -(+a.remind || 5));
          return Object.assign({}, ics, { date: d < today() ? today() : d });
        })()
      : null;
    // zv263: "I paid this" left no mark on the card. Show the last payment, and offer to log it as an expense once.
    const last = (a.history || [])[0];
    const logExp = () => {
      const cat = expCat;
      try {
        sessionStorage.setItem(
          'ss-exp-prefill',
          JSON.stringify({
            date: last.d,
            amt: last.amt,
            payee: a.who || a.name,
            cat,
            note: 'Paid ' + a.name,
            bill: a.id,
          }),
        );
      } catch (e) {}
      A.go('expenses');
    };
    const paidLine = last
      ? h(
          'p',
          { class: 'small billlast' },
          h('b', null, 'Paid ' + A.fmtDate(last.d) + ' ' + whole(last.amt) + ' ✓'),
          last.exp
            ? ' · logged as an expense'
            : noExp
              ? ' · not a new expense: the purchases counted when you made them.'
              : h('button', { class: 'linkbtn small', type: 'button', onclick: logExp }, ' Log it as an expense'),
        )
      : null;
    const bitsOf = () =>
      [
        a.balance != null ? ['Balance', whole(a.balance)] : null,
        a.min ? [terms ? 'Invoice' : 'Due now', whole(a.min)] : null,
        a.limit ? ['Limit', whole(a.limit)] : null,
      ]
        .filter(Boolean)
        .map(b => b[0] + ' ' + b[1])
        .join(' · ');
    // fixw42 (b01): Net 60 moves the card (bills sort by due date), and a redraw found "Change the details" by its place
    // in the list, so it closed under the next tap. Each card and its details are named by the account (data-part).
    const el = h(
      'details',
      { class: 'card billacct ' + s.cls, open, 'data-part': a.id ? 'acct-' + a.id : null },
      h(
        'summary',
        null,
        h(
          'span',
          { class: 'billname' },
          h('b', null, a.name),
          a.who && a.who !== a.name ? h('span', { class: 'small muted' }, ' · held by ' + a.who) : null,
        ),
        h('span', { class: 'billstate' }, (s.cls === 'short' ? '✕ ' : s.cls === 'thin' ? '! ' : '') + s.t),
        (bitsEl = h('span', { class: 'small' }, bitsOf())),
        last ? h('span', { class: 'small' }, 'Paid ' + A.fmtDate(last.d) + ' ' + whole(last.amt) + ' ✓') : null,
        h('span', { class: 'small muted' }, AUTOPAY[a.autopay || '?']),
      ),
      h(
        'div',
        { class: 'grid' },
        h(
          'div',
          { class: 'row' },
          go,
          a.phone
            ? h(
                'a',
                { class: 'btn ghost sm', href: 'tel:' + String(a.phone).replace(/[^\d+]/g, '') },
                'Call ' + a.phone,
              )
            : null,
          p.alt
            ? h(
                'a',
                { class: 'linkbtn', href: safeUrl(p.alt[1]), target: '_blank', rel: 'noopener noreferrer' },
                p.alt[0] + ' ↗',
              )
            : null,
          p.enroll
            ? h(
                'a',
                { class: 'linkbtn', href: safeUrl(p.enroll), target: '_blank', rel: 'noopener noreferrer' },
                'No login yet? Enroll ↗',
              )
            : null,
        ),
        p.how.length
          ? h(
              'ol',
              { class: 'small billhow' },
              p.how.map(x => h('li', null, x)),
            )
          : null,
        p.phoneNote && a.phone === p.phone
          ? h('p', { class: 'small muted' }, p.phone + ': ' + p.phoneNote + '.')
          : null,
        p.note ? h('p', { class: 'small' }, p.note) : null,
        a.autopayNote ? h('p', { class: 'small muted' }, a.autopayNote + '.') : null,
        a.invoice ? h('p', { class: 'small' }, 'Latest invoice: ' + a.invoice) : null,
        a.statement ? h('p', { class: 'small' }, 'Newest statement: ' + A.fmtDate(a.statement)) : null,
        h(
          'p',
          { class: 'small muted' },
          'You pay on their site; the app never stores a password or pays for you.' +
            (p.login ? ' Link checked ' + A.fmtDate(CHECKED) + '.' : ''),
        ),
        // w23 (a01): a supplier bill shows what you owe, the due date and Net first; on a new one "I paid this" is folded
        terms ? termsBox : null,
        paidLine,
        terms && !last
          ? h('details', { class: 'paidfold' }, h('summary', { class: 'small' }, 'I paid this ›'), paid)
          : paid,
        ics
          ? h(
              'div',
              { class: 'row small' },
              'Reminder ',
              (() => {
                const r = h('input', {
                  type: 'number',
                  min: '0',
                  max: '30',
                  value: a.remind != null ? a.remind : 5,
                  'aria-label': 'Days before the due date',
                  style: 'width:4em',
                });
                r.addEventListener('change', () => {
                  a.remind = +r.value || 0;
                  A.save();
                  A.route();
                });
                return r;
              })(),
              ' days before, on Today. ',
              A.toIcs
                ? h(
                    'button',
                    {
                      class: 'linkbtn',
                      type: 'button',
                      onclick: () =>
                        A.download(
                          'pay-' + a.name.replace(/[^\w]+/g, '-').slice(0, 30) + '.ics',
                          'text/calendar',
                          A.toIcs([remindOn]),
                        ),
                    },
                    'Add to my phone calendar',
                  )
                : null,
              A.gcalUrl
                ? h('a', { class: 'linkbtn', href: A.gcalUrl(remindOn), target: '_blank', rel: 'noopener' }, 'Google')
                : null,
            )
          : null,
        terms ? null : payPanel(a),
        h(
          'details',
          { 'data-part': a.id ? 'acctdet-' + a.id : null },
          h('summary', null, 'Change the details'),
          h(
            'div',
            { class: 'grid' },
            field('name', 'Name', 'text'),
            field('who', 'Who holds it (the bank or company)', 'text'),
            h(
              'label',
              { class: 'f' },
              'Kind',
              (() => {
                const k = h(
                  'select',
                  null,
                  Object.entries(KIND).map(([x, t]) => h('option', { value: x, selected: a.kind === x }, t)),
                );
                k.addEventListener('change', () => {
                  a.kind = k.value;
                  A.save();
                  A.route(); // the boxes below change with the kind
                });
                return k;
              })(),
            ),
            terms ? null : field('balance', 'Balance ($)'),
            terms ? null : field('min', 'Due now: minimum or invoice ($)'),
            terms ? null : field('due', 'Due date', 'date'),
            h(
              'label',
              { class: 'f' },
              'Bills come',
              (() => {
                const k = h(
                  'select',
                  null,
                  [
                    ['month', 'Every month'],
                    ['once', 'One at a time'],
                  ].map(([x, t]) => h('option', { value: x, selected: (a.every || 'once') === x }, t)),
                );
                k.addEventListener('change', () => {
                  a.every = k.value;
                  syncForecast();
                  A.save();
                });
                return k;
              })(),
            ),
            h('label', { class: 'f' }, 'AutoPay', ap),
            terms ? null : field('limit', 'Credit limit ($)'),
            field('login', 'Official sign-in or pay page (https://…)', 'url'),
            field('phone', 'Phone', 'tel'),
            h(
              'p',
              { class: 'small muted' },
              'No passwords here, ever. Your browser or a password manager keeps those.',
            ),
            h(
              'button',
              {
                class: 'btn sm',
                type: 'button',
                onclick: () => {
                  A.save();
                  toast('Saved. Each box also saves when you leave it.');
                  A.route();
                },
              },
              'Save details',
            ),
            h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                onclick: () => {
                  if (!confirm('Remove ' + a.name + ' from this list? (Nothing changes at the lender.)')) return;
                  C().accounts = accounts().filter(x => x !== a);
                  syncForecast();
                  A.save();
                  A.route();
                },
              },
              'Remove from this list',
            ),
          ),
        ),
        a.history && a.history.length
          ? h(
              'details',
              null,
              h('summary', null, 'Payments you logged (' + a.history.length + ')'),
              h(
                'ul',
                { class: 'small' },
                a.history
                  .slice(0, 12)
                  .map(x => h('li', null, A.fmtDate(x.d) + ' · ' + whole(x.amt) + (x.by ? ' · ' + x.by : ''))),
              ),
            )
          : null,
      ),
    );
    el.addEventListener('toggle', () => {
      if (el.open) acctOpen.add(a.id);
      else acctOpen.delete(a.id);
    });
    return el;
  }
  const acctOpen = new Set();
  const owedSaid = new Set(); // bills whose amount was saved here this visit

  // "+ Any other": a name, then the account (Change the details has the rest)
  function anyOther(c) {
    const f = h(
      'form',
      { class: 'row', hidden: true },
      h(
        'label',
        { class: 'f' },
        'Name of the account',
        h('input', {
          name: 'name',
          type: 'text',
          required: true,
          maxlength: '80',
          placeholder: 'e.g. Gas and electric',
        }),
      ),
      h('button', { class: 'btn sm', type: 'submit' }, 'Add it'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const name = String(f.elements.name.value || '').trim();
      if (!name) return toast('Type a name first.');
      const a = {
        id: uid(),
        preset: 'other',
        name,
        who: '',
        kind: f.dataset.kind || 'other',
        every: 'month',
        login: '',
        phone: '',
        autopay: '?',
        remind: 5,
        history: [],
        made: today(),
      };
      c.accounts.push(a);
      acctOpen.add(a.id);
      A.save();
      A.route();
    });
    return f;
  }

  // ---------- the screen ----------
  function view(v) {
    v.append(
      head(
        'Money',
        'Bills and accounts',
        "Every card, loan and vendor you owe, with the official place to sign in and pay, what's due and when, and whether AutoPay is on.",
      ),
    );
    if (!isMgr()) {
      v.append(A.needLevel('manager', 'Bills and accounts'));
      return;
    }
    const c = C();
    syncForecast();
    if (A.demo && !c.accounts.length && !c.demoSeeded) {
      c.demoSeeded = true;
      seedDemo();
    }
    const list = c.accounts.slice().sort((x, y) => {
      const o = { short: 0, thin: 1, ok: 2 };
      return o[state(x).cls] - o[state(y).cls] || String(x.due || '9').localeCompare(String(y.due || '9'));
    });
    const owe = list.filter(a => state(a).cls !== 'ok'),
      dueSum = list.filter(a => a.due && dueIn(a) <= 14).reduce((s, a) => s + (+a.plan || +a.min || 0), 0);
    v.append(
      h(
        'div',
        { class: 'card cfhead ' + (owe.some(a => state(a).cls === 'short') ? 'short' : owe.length ? 'thin' : 'ok') },
        h(
          'p',
          { class: 'cfbig' },
          !list.length
            ? 'Add the places you owe money, once.'
            : owe.some(a => state(a).cls === 'short')
              ? '✕ Something is past due.'
              : owe.length
                ? '! ' + owe.length + ' due soon.'
                : '✓ Nothing due in the next few days.',
        ),
        list.length
          ? h(
              'p',
              null,
              'Due in the next 2 weeks: ',
              h('b', null, whole(dueSum)),
              '. ',
              h('a', { href: '#/cashflow' }, 'Can I pay it all?'),
            )
          : null,
        // fixp15 (p34): the other way round, a school or library paying later
        A.viewOn('owed')
          ? h('p', { class: 'small' }, h('a', { href: '#/owed' }, 'Customers who owe the store: Owed to us ›'))
          : null,
      ),
    );
    // fixp1 (p04): after a takeover an empty list may only mean the last manager kept the bills on paper
    if (!list.length && A.takeoverNote) {
      const tn = A.takeoverNote('bills');
      if (tn) v.append(tn);
    }
    // things that need you but aren't a bill (a declined card)
    const notes = c.billNotes.filter(n => !n.done);
    if (notes.length)
      v.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'Payment problems'),
          h(
            'ul',
            { class: 'billnotes' },
            notes.map(n =>
              h(
                'li',
                null,
                h('p', null, h('b', null, n.t)),
                h('p', { class: 'small' }, n.fix),
                h(
                  'div',
                  { class: 'row' },
                  safeUrl(n.href)
                    ? h(
                        'a',
                        { class: 'linkbtn', href: safeUrl(n.href), target: '_blank', rel: 'noopener noreferrer' },
                        'Open it ↗',
                      )
                    : null,
                  h(
                    'button',
                    {
                      class: 'linkbtn',
                      type: 'button',
                      onclick: () => {
                        n.done = today();
                        A.save();
                        A.route();
                      },
                    },
                    'Sorted',
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    list.forEach(a => v.append(card(a)));

    // read an email
    const ta = h('textarea', {
      rows: '5',
      'aria-label': 'Paste the email from the bank, card or vendor',
      placeholder: 'Paste a statement, "payment due", "invoice available", "past due" or "payment declined" email here',
    });
    const res = h('div');
    const readIt = () => {
      const r = readBill(ta.value);
      res.replaceChildren();
      if (!r.length) {
        res.append(
          h(
            'p',
            { class: 'small' },
            'Nothing to read in that one. Type the numbers into the account instead, or add the account below.',
          ),
        );
        return;
      }
      res.append(
        h(
          'ul',
          { class: 'small' },
          r.map(x => h('li', null, x.problem ? x.problem.t : (preset(x.acct).name || 'Account') + ': ' + x.note)),
        ),
        h(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            onclick: () => {
              r.forEach(apply);
              syncForecast();
              A.save();
              toast('Added');
              ta.value = '';
              A.route();
            },
          },
          'Use this',
        ),
      );
    };
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Read a bill from your email'),
        h(
          'p',
          { class: 'small muted' },
          (homeStore()
            ? 'Reads U.S. Bank, Amazon, Faire, credit union and utility emails, and most card statements'
            : 'Reads most card, loan, supplier and utility emails') +
            ': balance, minimum, due date, past due, declined orders. Nothing leaves this device to read it.',
        ),
        ta,
        h('div', { class: 'row' }, h('button', { class: 'btn ghost sm', type: 'button', onclick: readIt }, 'Read it')),
        res,
      ),
    );

    // add an account
    const otherForm = anyOther(c);
    const have = new Set(c.accounts.map(presetOf));
    v.append(
      h(
        'div',
        { class: 'card grid' },
        h('h2', null, 'Add an account'),
        h(
          'p',
          { class: 'small muted' },
          homeStore()
            ? 'Pick one to start with its official sign-in page and phone number, or add any other.'
            : 'Pick what kind it is, then type its name.',
        ),
        h(
          'div',
          { class: 'row wrap' },
          homeStore()
            ? null
            : GENERIC.map(([kind, t, eg]) =>
                h(
                  'button',
                  {
                    class: 'btn ghost sm',
                    type: 'button',
                    onclick: () => {
                      otherForm.dataset.kind = kind;
                      otherForm.hidden = false;
                      otherForm.elements.name.placeholder = eg;
                      otherForm.elements.name.focus();
                    },
                  },
                  '+ ' + t,
                ),
              ),
          Object.entries(PRESETS)
            .filter(([k]) => k !== 'other' && !have.has(k) && homeStore())
            .map(([k, p]) =>
              h(
                'button',
                {
                  class: 'btn ghost sm',
                  type: 'button',
                  onclick: () => {
                    const a = findOrMake(k);
                    acctOpen.add(a.id);
                    A.save();
                    A.route();
                  },
                },
                '+ ' + p.name,
              ),
            ),
          h(
            'button',
            {
              class: 'btn ghost sm',
              type: 'button',
              'aria-expanded': 'false',
              onclick: e => {
                // zv263: ask the name first; nothing is saved until it has one
                e.currentTarget.setAttribute('aria-expanded', 'true');
                delete otherForm.dataset.kind;
                otherForm.hidden = false;
                otherForm.elements.name.focus();
              },
            },
            '+ Any other',
          ),
        ),
        otherForm,
      ),
    );
  }

  // w23 (a01): the bank-link option is for whoever set up the app (Finish setup > For whoever set up your app)
  (A.techNotes = A.techNotes || []).push({
    t: 'Live balances from the bank (option, not set up)',
    body: () =>
      h(
        'div',
        null,
        h(
          'p',
          { class: 'small' },
          "Instead of pasting emails, a read-only bank link could fill in each card's statement balance, minimum payment, due date, interest rate and whether it's overdue, every day. Plaid's \"Liabilities\" service does this: you sign in on the bank's own screen through Plaid, and the app only ever gets read-only numbers. It never sees your password and can't move money.",
        ),
        h(
          'ul',
          { class: 'small' },
          h(
            'li',
            null,
            'Costs: Plaid charges a monthly fee for each connected account, after approval for real (production) use.',
          ),
          h(
            'li',
            null,
            "Before paying for it, check that your bank and card show up in Plaid's list. Business cards and small credit unions are not always there.",
          ),
          h('li', null, 'Some banks also have their own developer APIs, mostly for larger business customers.'),
          h('li', null, 'Until then: paste the emails, or type the numbers once a month from the statement.'),
        ),
        h(
          'p',
          { class: 'small' },
          h(
            'a',
            { href: 'https://plaid.com/docs/liabilities/', target: '_blank', rel: 'noopener noreferrer' },
            'What Plaid Liabilities returns ↗',
          ),
        ),
      ),
  });

  function seedDemo() {
    // sample accounts for the demo store only
    const c = C(),
      t0 = today();
    c.accounts.push(
      {
        id: uid(),
        preset: 'other',
        name: 'Store credit card (sample)',
        who: 'Sample Bank',
        kind: 'card',
        every: 'month',
        login: '',
        phone: '',
        autopay: 'off',
        balance: 2140.55,
        min: 70,
        due: addDays(t0, 3),
        apr: 27.49,
        remind: 5,
        history: [],
      },
      {
        id: uid(),
        preset: 'faire',
        name: 'Faire (net 60 terms)',
        who: 'Faire',
        kind: 'vendor',
        every: 'once',
        login: PRESETS.faire.login,
        phone: '',
        autopay: 'on',
        min: 312.4,
        due: addDays(t0, 9),
        remind: 5,
        history: [],
      },
      {
        id: uid(),
        preset: 'other',
        name: 'Equipment loan (sample)',
        who: 'Sample Credit Union',
        kind: 'loan',
        every: 'month',
        login: '',
        phone: '',
        autopay: 'on',
        balance: 6200,
        min: 240,
        due: addDays(t0, 18),
        apr: 8.5,
        remind: 5,
        history: [],
      },
    );
    syncForecast();
    A.save(true);
  }

  // Expenses (inventory.js): the bill payment was logged as an expense, so the card says so instead of offering it again.
  A.billExpSaved = (pre, x) => {
    const a = accounts().find(b => b.id === pre.bill),
      p = a && (a.history || []).find(r => r.d === pre.date && +r.amt === +pre.amt && !r.exp);
    if (p) p.exp = x.id;
  };
  // w23 (a04): Expenses "Not paid yet, due on <date>" saves a supplier bill here (the shape of a new vendor account),
  // not an expense. x: {name, amt, due, cat, note}. "I paid this" later logs it in that category.
  A.billAdd = x => {
    const a = {
      id: uid(),
      preset: 'other',
      name: x.name,
      who: x.name,
      kind: 'vendor',
      every: 'once',
      login: '',
      phone: '',
      autopay: '?',
      balance: x.amt,
      min: x.amt,
      due: x.due,
      cat: x.cat,
      note: x.note || '',
      remind: 5,
      history: [],
      made: today(),
      // w37 (a04): the day the bill came (the expense form's date), shown as "Got Dec 28 · due Jan 7"
      got: x.got || today(),
      from: 'you',
    };
    accounts().push(a);
    syncForecast();
    A.save();
    return a;
  };
  // Money (daysales.js): what is due on these accounts in the next `n` days (or past due), soonest first.
  // The amount is the same one the cash forecast uses; a supplier on terms with only a balance owes that balance.
  A.billsOwed = n => {
    const lim = addDays(today(), n || 31);
    return (((S().cashflow || {})[S().site] || {}).accounts || [])
      .map(a => ({
        t: a.name || KIND[a.kind] || 'A bill',
        due: a.due,
        amt: +a.plan || +a.min || (['utility', 'vendor', 'credit'].includes(a.kind) ? +a.balance || 0 : 0),
      }))
      .filter(x => x.due && x.amt > 0 && x.due <= lim)
      .sort((x, y) => x.due.localeCompare(y.due));
  };
  window.SSBills = { readBill, payoff, PRESETS, safeUrl, syncForecast, apply, state, senders, askFirst };
  A.register({
    id: 'bills',
    name: 'Bills and accounts',
    what: "Every card, loan and vendor you owe: who holds it, the official place to sign in and pay, balance, minimum, due date, AutoPay and reminders. Reads lenders' emails. Never stores passwords or pays for you.",
    tiers: ['manager', 'owner'],
    views: {
      bills: {
        t: 'Bills and accounts',
        ic: '🧾',
        render: view,
        area: 'money',
        group: "How it's going",
        min: 'manager',
      },
    },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('bills')) t.modules.push('bills');
  });
  if (window.SSAreas)
    SSAreas.needs.push(() => {
      if (!isMgr()) return [];
      const c = (S().cashflow || {})[S().site];
      if (!c || !c.accounts) return [];
      const out = c.accounts
        .map(a => ({ a, s: state(a) }))
        .filter(x => x.s.cls !== 'ok')
        .map(x => ({
          t: x.a.name + ': ' + x.s.t.toLowerCase() + (x.a.min ? ', ' + whole(x.a.min) : ''),
          href: '#/bills',
          area: 'money',
        }));
      const n = (c.billNotes || []).filter(x => !x.done).length;
      if (n)
        out.push({
          t: n + ' payment problem' + (n > 1 ? 's' : '') + ' (declined card)',
          href: '#/bills',
          area: 'money',
        });
      return out;
    });
  // fixp5 (p13): nothing showed rent coming up when nobody had added it on Bills. A repeat bill is guessed from Expenses:
  // the same payee (or category) paid in 2 of the last 3 months within 3 days of the same day of the month. Only a guess,
  // and only for the next 7 days; anything already on Bills with a due date, payroll and stock orders are left out.
  const SKIPCAT = ['Payroll', 'Payroll taxes', 'Inventory purchases', 'Food and ingredients', 'Owner draw or personal'];
  A.usualBills = () => {
    const t0 = today(),
      k0 = t0.slice(0, 7),
      mk = i => isoDay(new Date(+k0.slice(0, 4), +k0.slice(5, 7) - 1 + i, 1, 12)).slice(0, 7),
      last3 = [mk(-1), mk(-2), mk(-3)],
      day = x => +x.date.slice(8, 10),
      key = x => String(x.payee || (SKIPCAT.includes(x.cat) ? '' : x.cat) || '').trim(),
      known = accounts()
        .filter(a => a.due)
        .map(a => String(a.who || a.name).toLowerCase()),
      groups = {};
    const lc = v =>
        String(v || '')
          .trim()
          .toLowerCase(),
      mine = (S().exp || []).filter(x => x.site === S().site && x.date && +x.amt > 0 && !x.notStore);
    mine.filter(key).forEach(x => (groups[key(x).toLowerCase()] = groups[key(x).toLowerCase()] || []).push(x));
    const out = [],
      repeat = g =>
        !!groups[g] && new Set(groups[g].map(x => x.date.slice(0, 7)).filter(m => last3.includes(m))).size >= 2;
    Object.entries(groups).forEach(([k, L]) => {
      if (known.includes(k)) return;
      const old = L.filter(x => last3.includes(x.date.slice(0, 7)));
      let best = null;
      old.forEach(x => {
        const n = new Set(old.filter(y => Math.abs(day(y) - day(x)) <= 3).map(y => y.date.slice(0, 7))).size;
        if (n >= 2 && (!best || n > best.n)) best = { d: day(x), n };
      });
      if (!best) return;
      const on = m =>
        m + '-' + String(Math.min(best.d, new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate())).padStart(2, '0');
      // fixp6 (p13): rent logged this month under another payee ("Pine St Properties") still left "Rent around Jan 1".
      // An expense with the same payee, or the same category (unless another repeat payee's), dated that month, in the
      // 10 days before the day, or covering that month, counts as paid.
      const cats = new Set(L.map(x => x.cat).filter(c => c && c !== 'Other' && !SKIPCAT.includes(c))),
        pays = new Set(L.map(x => lc(x.payee)).filter(Boolean));
      const paidFor = d =>
        mine.some(
          x =>
            (pays.has(lc(x.payee)) || (cats.has(x.cat) && !(lc(x.payee) !== k && repeat(lc(x.payee))))) &&
            (x.date.slice(0, 7) === d.slice(0, 7) ||
              x.covers === d.slice(0, 7) ||
              (x.date >= addDays(d, -10) && x.date <= d)),
        );
      let due = on(k0) < addDays(t0, -3) ? on(mk(1)) : on(k0);
      if (paidFor(due)) due = due.slice(0, 7) === k0 ? on(mk(1)) : '';
      if (!due || paidFor(due) || due > addDays(t0, 7)) return;
      const last = L.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
      out.push({ name: key(last), due, last: +last.amt, cat: last.cat || '', payee: last.payee || '' });
    });
    return out.sort((a, b) => a.due.localeCompare(b.due));
  };
  if (A.addScreenTips)
    A.addScreenTips({
      bills:
        "Each account has the lender's own sign-in page. Paste their emails to fill in what's due. You always pay on their site.",
    });
})();
