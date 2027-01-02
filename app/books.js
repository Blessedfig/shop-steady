// Tax year and write-offs (OWNER ONLY): the store's books for one tax year, tied to Shopify sales.
//   Tax year   : sales from Shopify month by month (typed or imported for months before the sync started),
//                cost of goods sold the way the tax return figures it (inventory at the start of the year
//                + inventory bought - inventory at the end), every other expense on its Schedule C line,
//                equipment depreciation, mileage and home office, estimated profit and what to set aside for tax.
//                Building and property costs, monthly burn rate, and this year's limits (Section 179, the
//                $2,500 de minimis rule, home office, meals, 1099s).
//   Purchases  : every purchase of the year with how it counts (now, half, through cost of goods, over years,
//                or not at all), what counts this year and roughly how much tax that saves. The owner can change any.
//   Equipment  : shelving, computers, vehicles, building work: Section 179, bonus or regular depreciation,
//                with the Wisconsin figure next to the federal one (Wisconsin does not allow bonus depreciation).
// Data lives in owner-only tables (supabase/books.sql); in the demo it stays on this device.
// These are estimates to take to the accountant, not tax advice. Rates and limits are set per year below.
(function () {
  const A = window.SSApp;
  if (!A) return;
  const { h, head, toast, money, download, toCsv, isoDay, uid } = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner' && (A.demo || A.myRole === 'owner');
  const local = () => A.demo || !A.sb;

  // ---------- categories: more for the building, utilities and upkeep (added to the shared Expenses list) ----------
  const MORE = [
    'Property taxes',
    'Mortgage interest',
    'Building repairs and upkeep',
    'Cleaning and janitorial',
    'Equipment or furniture',
    'Building improvements',
    'Contract labor',
    'Bank fees',
    'Dues and memberships',
    'Donations (charity)',
    'Loan payment (principal)',
    'Owner draw or personal',
  ];
  MORE.forEach(c => {
    if (!A.D.EXP_CATS.includes(c))
      A.D.EXP_CATS.splice(
        A.D.EXP_CATS.indexOf('Other') < 0 ? A.D.EXP_CATS.length : A.D.EXP_CATS.indexOf('Other'),
        0,
        c,
      );
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('books')) t.modules.push('books');
  });

  // how: full (counts this year), half (meals), cogs (through cost of goods sold), asset (depreciated: Equipment list),
  //      none (not deductible), check (counts in full but often needs splitting). line: Schedule C line. qb: usual QuickBooks account.
  const RULES = {
    'Inventory purchases': {
      how: 'cogs',
      line: 'Part III 36',
      qb: 'Inventory Asset',
      // wave 10 (zv337 #3): Money and the weekly summary are cash: they take stock the week it is paid
      why: 'For tax, stock you resell counts when it sells (cost of goods sold). Money and the weekly summary count it the week you pay.',
    },
    // Wave 10 (zv334): food kinds log the food and drink they make and sell here; it is cost of goods, like stock
    'Food and ingredients': {
      how: 'cogs',
      line: 'Part III 36',
      qb: 'Cost of Goods Sold',
      why: 'Food and drink you make and sell. It counts through cost of goods sold, less food still on hand at year end.',
    },
    Supplies: {
      how: 'full',
      line: '22',
      qb: 'Supplies & Materials',
      why: 'Used up running the store. Counts the year you buy it.',
    },
    'Shipping and postage': {
      how: 'full',
      line: '27a',
      qb: 'Shipping & Postage',
      why: 'Mailing to customers counts now. Freight on stock you bought can go into cost of goods instead.',
    },
    'Rent or mortgage': {
      how: 'check',
      line: '20b',
      qb: 'Rent & Lease',
      why: 'Rent counts in full. A mortgage payment does not: only the interest counts, and the building is depreciated. If this is a mortgage, change it to the interest part.',
    },
    Utilities: {
      how: 'full',
      line: '25',
      qb: 'Utilities',
      why: 'Heat, electric, water, trash for the store. If part of the building is your home, only the business part counts.',
    },
    'Phone and internet': {
      how: 'full',
      line: '25',
      qb: 'Utilities:Phone & Internet',
      why: 'The store line counts in full. A personal phone counts only for its business-use share.',
    },
    Payroll: {
      how: 'full',
      line: '26',
      qb: 'Payroll Expenses:Wages',
      why: 'Wages for employees. What you take out as owner is a draw, not a wage.',
    },
    'Payroll taxes': {
      how: 'full',
      line: '23',
      qb: 'Payroll Expenses:Taxes',
      why: 'Your employer share of Social Security, Medicare and unemployment taxes.',
    },
    Insurance: {
      how: 'full',
      line: '15',
      qb: 'Insurance',
      why: 'Business, liability and building insurance. Health insurance goes on your personal return instead.',
    },
    'Licenses and permits': {
      how: 'full',
      line: '23',
      qb: 'Taxes & Licenses',
      why: "Seller's permit, local licenses and fees.",
    },
    'Card processing fees': { how: 'full', line: '10', qb: 'Merchant Fees', why: 'Shopify Payments and card fees.' },
    'Software and subscriptions': {
      how: 'full',
      line: '18',
      qb: 'Software & Subscriptions',
      why: 'Shopify plan, apps, this app and other software you rent.',
    },
    'Marketing and events': {
      how: 'full',
      line: '8',
      qb: 'Advertising & Marketing',
      why: 'Ads, signs, flyers, events that promote the store.',
    },
    'Meals (business)': {
      how: 'half',
      line: '24b',
      qb: 'Meals',
      why: 'Business meals usually count at 50%. Note who and the business reason.',
    },
    Travel: {
      how: 'full',
      line: '24a',
      qb: 'Travel',
      why: 'Overnight business trips: lodging, airfare, book fairs and trade shows.',
    },
    'Vehicle (actual costs)': {
      how: 'check',
      line: '9',
      qb: 'Car & Truck',
      why: 'Only if you use actual costs for this vehicle. If you use the mileage rate, gas and repairs do not count (parking and tolls still do).',
    },
    'Professional fees': {
      how: 'full',
      line: '17',
      qb: 'Legal & Professional Fees',
      why: 'Accountant, lawyer, bookkeeper.',
    },
    'Education and training': {
      how: 'full',
      line: '27a',
      qb: 'Training',
      why: 'Courses and training for running this business.',
    },
    Repairs: {
      how: 'full',
      line: '21',
      qb: 'Repairs & Maintenance',
      why: 'Keeping equipment working. A big job that makes something better or last much longer may have to be depreciated instead.',
    },
    'Property taxes': {
      how: 'full',
      line: '23',
      qb: 'Taxes & Licenses:Property Tax',
      why: 'Real estate and personal property taxes on business property.',
    },
    'Mortgage interest': {
      how: 'full',
      line: '16a',
      qb: 'Interest Paid:Mortgage',
      why: "Interest on the building's mortgage. The principal part of the payment does not count.",
    },
    'Building repairs and upkeep': {
      how: 'full',
      line: '21',
      qb: 'Repairs & Maintenance:Building',
      why: 'Fixing and maintaining the building: patching, painting, plumbing, snow removal. Improvements (new roof, remodel) go under Building improvements.',
    },
    'Cleaning and janitorial': {
      how: 'full',
      line: '27a',
      qb: 'Janitorial',
      why: 'Cleaning service and cleaning supplies.',
    },
    'Equipment or furniture': {
      how: 'asset',
      line: '13',
      qb: 'Furniture & Equipment',
      why: '$2,500 or less per item can count now (de minimis rule). More than that goes on the Equipment list: Section 179, bonus or depreciation.',
    },
    'Building improvements': {
      how: 'asset',
      line: '13',
      qb: 'Building Improvements',
      why: 'Improvements are depreciated, often over 15 or 39 years, or taken now with Section 179 or bonus where allowed. Add it on the Equipment list.',
    },
    'Contract labor': {
      how: 'full',
      line: '11',
      qb: 'Contract Labor',
      why: 'People you pay who are not employees. You may owe them a 1099-NEC (see Limits).',
    },
    'Bank fees': { how: 'full', line: '27a', qb: 'Bank Charges', why: 'Business account fees.' },
    'Dues and memberships': {
      how: 'full',
      line: '27a',
      qb: 'Dues & Subscriptions',
      why: 'Trade groups (bookseller associations), chamber of commerce.',
    },
    'Donations (charity)': {
      how: 'none',
      line: 'Personal',
      qb: 'Charitable Contributions',
      why: 'For a one-owner LLC, charity gifts go on your personal return (Schedule A), not the business. Kept here so the accountant sees them.',
    },
    'Loan payment (principal)': {
      how: 'none',
      line: '—',
      qb: 'Loan Payable',
      why: 'Paying back a loan does not count. The interest part does (log it as interest).',
    },
    'Owner draw or personal': {
      how: 'none',
      line: '—',
      qb: "Owner's Draw",
      why: 'Money you take out for yourself is not a business expense.',
    },
    Other: { how: 'full', line: '27a', qb: 'Other Business Expenses', why: 'Check with your accountant what this is.' },
  };
  const rule = c => RULES[c] || RULES.Other;
  const HOW = {
    full: 'Counts this year',
    half: 'Half counts (meals)',
    cogs: 'Through cost of goods sold',
    asset: 'Equipment: over years',
    none: 'Not deductible',
    check: 'Counts, check it',
    custom: 'My own amount',
  };
  const LINES = {
    8: 'Advertising',
    9: 'Car and truck',
    10: 'Commissions and fees',
    11: 'Contract labor',
    13: 'Depreciation and Section 179',
    15: 'Insurance',
    '16a': 'Mortgage interest',
    '16b': 'Other interest (loans, Shopify Capital fee)',
    17: 'Legal and professional',
    18: 'Office expense',
    '20b': 'Rent (other business property)',
    21: 'Repairs and maintenance',
    22: 'Supplies',
    23: 'Taxes and licenses',
    '24a': 'Travel',
    '24b': 'Meals (50%)',
    25: 'Utilities',
    26: 'Wages',
    '27a': 'Other expenses',
    30: 'Home office',
  };
  const LINE_ORDER = [
    '8',
    '9',
    '10',
    '11',
    '13',
    '15',
    '16a',
    '16b',
    '17',
    '18',
    '20b',
    '21',
    '22',
    '23',
    '24a',
    '24b',
    '25',
    '26',
    '27a',
    '30',
  ];
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const BUILDING = [
    'Rent or mortgage',
    'Mortgage interest',
    'Property taxes',
    'Utilities',
    'Phone and internet',
    'Insurance',
    'Building repairs and upkeep',
    'Repairs',
    'Cleaning and janitorial',
  ];

  // ---------- yearly figures (check them every January) ----------
  const YEARLY = {
    2024: { mile: 0.67, s179: 1220000, s179out: 3050000, nec: 600 },
    2025: { mile: 0.7, s179: 2500000, s179out: 4000000, nec: 600 },
    // The IRS raised the 2026 rate mid-year: 72.5 cents to June 30, 76 cents from July 1 (irs.gov standard mileage rates).
    2026: { mile: 0.725, mileLater: ['07-01', 0.76], s179: 2560000, s179out: 4090000, nec: 2000 },
    // Rev. Proc. 2026-35; mileage Notice 2027-02 (irs.gov/pub/irs-drop/n-27-02.pdf), read Jan 1, 2027; 1099: Publication 15 (2027).
    2027: { mile: 0.765, s179: 2640000, s179out: 4230000, nec: 2100 },
  };
  const yr = y =>
    YEARLY[y] ||
    YEARLY[
      Math.max(
        ...Object.keys(YEARLY)
          .map(Number)
          .filter(k => k <= y),
      )
    ] ||
    YEARLY[2026];
  const DEMIN = 2500,
    WI_NEC = 600;

  // ---------- depreciation ----------
  const T5 = [20, 32, 19.2, 11.52, 11.52, 5.76],
    T7 = [14.29, 24.49, 17.49, 12.49, 8.93, 8.92, 8.93, 4.46],
    T15 = [5, 9.5, 8.55, 7.7, 6.93, 6.23, 5.9, 5.9, 5.91, 5.9, 5.91, 5.9, 5.91, 5.9, 5.91, 2.95];
  const CLASSES = {
    furniture: {
      l: 'Shelving, fixtures, furniture, signs, store equipment',
      life: '7 years',
      t: T7,
      s179: true,
      bonus: true,
    },
    computer: { l: 'Computers, register and POS hardware, printers', life: '5 years', t: T5, s179: true, bonus: true },
    vehicle: {
      l: 'Car, van or truck',
      life: '5 years',
      t: T5,
      s179: true,
      bonus: true,
      warn: 'Used for business more than half the time to use Section 179 or bonus. Cars have yearly dollar caps; trucks and SUVs over 6,000 lb differ. Ask your accountant.',
    },
    improvement: {
      l: 'Inside improvements to the store (lighting, flooring, interior walls, built-ins)',
      life: '15 years',
      t: T15,
      s179: true,
      bonus: true,
    },
    systems: {
      l: 'Roof, heating and cooling, fire alarm or security system on the store building',
      life: '39 years',
      sl: 39,
      s179: true,
      bonus: false,
    },
    building: { l: 'The building itself or a structural change', life: '39 years', sl: 39, s179: false, bonus: false },
    software: {
      l: 'Software bought outright (not a subscription)',
      life: '3 years',
      sw: true,
      s179: true,
      bonus: true,
    },
    land: { l: 'Land (never depreciated)', life: 'not depreciated', none: true },
  };
  const METHODS = {
    deminimis: 'Count it now: $2,500 or less (de minimis)',
    s179: 'Section 179: count it all the first year',
    bonus: 'Bonus depreciation: count it all the first year',
    macrs: 'Regular depreciation over its life',
  };
  const yOf = d => +String(d || '').slice(0, 4),
    mOf = d => +String(d || '').slice(5, 7) || 1;
  function bonusRate(a) {
    const acq = a.bought || a.in_service;
    if (acq > '2025-01-19') return 1;
    const y = yOf(a.in_service);
    return y <= 2022 ? 1 : { 2023: 0.8, 2024: 0.6, 2025: 0.4, 2026: 0.2 }[y] || 0;
  }
  function regular(basis, a, y) {
    // the year's regular depreciation on basis (half-year convention; buildings mid-month)
    const c = CLASSES[a.class] || CLASSES.furniture,
      k = y - yOf(a.in_service);
    if (k < 0 || c.none || basis <= 0) return 0;
    if (c.t) return (basis * (c.t[k] || 0)) / 100;
    if (c.sl) {
      const first = (12 - mOf(a.in_service) + 0.5) / 12 / c.sl,
        before = k === 0 ? 0 : first + (k - 1) / c.sl;
      return Math.max(0, Math.min(k === 0 ? first : 1 / c.sl, 1 - before)) * basis;
    }
    if (c.sw) {
      const first = (13 - mOf(a.in_service)) / 36,
        before = k === 0 ? 0 : first + ((k - 1) * 12) / 36;
      return Math.max(0, Math.min(k === 0 ? first : 12 / 36, 1 - before)) * basis;
    }
    return 0;
  }
  // {fed, wi, note, used179, bonus}
  function depFor(a, y) {
    const c = CLASSES[a.class] || CLASSES.furniture,
      basis = ((+a.cost || 0) * (+a.business_pct || 0)) / 100,
      first = y === yOf(a.in_service);
    const out = { fed: 0, wi: 0, note: '', used179: 0, basis };
    if (c.none || y < yOf(a.in_service) || (a.sold_on && yOf(a.sold_on) < y)) return out;
    let m = a.method;
    if (m === 'deminimis' && +a.cost > DEMIN) {
      out.note = 'Over $2,500, so the de minimis rule does not fit. Shown as regular depreciation.';
      m = 'macrs';
    }
    if ((m === 's179' || m === 'bonus') && a.class === 'vehicle' && +a.business_pct <= 50) {
      out.note = 'Business use is 50% or less, so only regular depreciation is allowed.';
      m = 'macrs';
    }
    if (m === 's179' && !c.s179) {
      out.note = 'Section 179 does not apply to this kind of property. Shown as regular depreciation.';
      m = 'macrs';
    }
    if (m === 'bonus' && !c.bonus) {
      out.note = 'Bonus depreciation does not apply to this kind of property. Shown as regular depreciation.';
      m = 'macrs';
    }
    if (m === 'deminimis' || m === 's179') {
      out.fed = out.wi = first ? basis : 0;
      if (m === 's179' && first) out.used179 = basis;
      return out;
    }
    if (m === 'bonus') {
      const r = bonusRate(a),
        b = basis * r,
        rest = basis - b;
      out.fed = (first ? b : 0) + regular(rest, a, y);
      out.wi = regular(basis, a, y);
      if (first)
        out.note =
          (r < 1 ? Math.round(r * 100) + '% bonus (bought before Jan 20, 2025). ' : '') +
          (A.taxState().wi
            ? 'Wisconsin does not allow bonus depreciation, so its figure is regular depreciation.'
            : 'The second figure is without bonus depreciation. Some states do not allow it; check yours.');
      return out;
    }
    out.fed = out.wi = regular(basis, a, y);
    return out;
  }

  // ---------- loans and advances ----------
  const LOAN_KINDS = {
    capital: 'Shopify Capital or another advance with one fixed fee',
    loan: 'Bank or SBA loan (interest rate)',
    line: 'Line of credit',
    card: 'Business credit card balance',
    owner: 'Your own money put into the business',
  };
  // Splits every payment into fee or interest (deductible when paid) and principal (not deductible).
  function loanMath(loan, pays) {
    const ps = pays.filter(p => p.loan_id === loan.id).sort((a, b) => a.paid_on.localeCompare(b.paid_on)),
      amt = +loan.amount || 0,
      fee = +loan.fee || 0;
    let bal = amt,
      feeLeft = fee,
      last = loan.started,
      paidSoFar = 0;
    const rows = [];
    ps.forEach(p => {
      const pay = +p.amount || 0;
      let int;
      if (loan.kind === 'owner') int = 0;
      else if (p.interest != null && p.interest !== '') int = Math.min(pay, +p.interest);
      else if (loan.kind === 'capital') {
        paidSoFar += pay;
        int = paidSoFar >= amt + fee - 0.005 ? feeLeft : Math.min(feeLeft, amt + fee ? (pay * fee) / (amt + fee) : 0);
      } else {
        const days = Math.max(0, (new Date(p.paid_on) - new Date(last)) / 864e5);
        int = Math.min(pay, (((Math.max(0, bal) * (+loan.rate || 0)) / 100) * days) / 365);
      }
      int = Math.round(int * 100) / 100;
      if (loan.kind === 'capital') feeLeft = Math.max(0, Math.round((feeLeft - int) * 100) / 100);
      const prin = Math.round((pay - int) * 100) / 100;
      bal = Math.round((bal - prin) * 100) / 100;
      last = p.paid_on;
      rows.push({ p, pay, int, prin, bal, est: p.interest == null || p.interest === '' });
    });
    const owed = loan.kind === 'capital' ? Math.max(0, bal + feeLeft) : Math.max(0, bal);
    const year = y => {
      const r = rows.filter(x => x.p.paid_on.startsWith(String(y)));
      return {
        paid: r.reduce((a, x) => a + x.pay, 0),
        int: r.reduce((a, x) => a + x.int, 0),
        prin: r.reduce((a, x) => a + x.prin, 0),
        n: r.length,
      };
    };
    return { rows, owed, principalLeft: Math.max(0, bal), feeLeft, year, ded: loan.kind !== 'owner' };
  }

  // ---------- storage: owner-only tables, or this device in the demo ----------
  const L = () => {
    const s = S();
    s.booksLocal = s.booksLocal || { years: {}, assets: [], inv: [] };
    return s.booksLocal;
  };
  const DB = {
    async year(y) {
      if (local()) return JSON.parse(JSON.stringify(L().years[y] || {}));
      const r = await A.sb.from('books_years').select('data').eq('year', y).maybeSingle();
      if (r.error) throw r.error;
      return (r.data && r.data.data) || {};
    },
    async saveYear(y, data) {
      if (local()) {
        L().years[y] = data;
        A.save(true);
        return;
      }
      const r = await A.sb.from('books_years').upsert({ year: y, data, updated_at: new Date().toISOString() });
      if (r.error) throw r.error;
    },
    async assets() {
      if (local()) return L().assets.slice();
      const r = await A.sb.from('books_assets').select('*').order('in_service');
      if (r.error) throw r.error;
      return r.data || [];
    },
    async saveAsset(a) {
      if (local()) {
        const l = L().assets,
          i = l.findIndex(x => x.id === a.id);
        if (i < 0) l.push(Object.assign({ id: uid() }, a));
        else l[i] = a;
        A.save(true);
        return;
      }
      const r = a.id
        ? await A.sb.from('books_assets').update(a).eq('id', a.id)
        : await A.sb.from('books_assets').insert(a);
      if (r.error) throw r.error;
    },
    async delAsset(id) {
      if (local()) {
        L().assets = L().assets.filter(x => x.id !== id);
        A.save(true);
        return;
      }
      const r = await A.sb.from('books_assets').delete().eq('id', id);
      if (r.error) throw r.error;
    },
    async inv() {
      if (local())
        return L()
          .inv.slice()
          .sort((a, b) => b.as_of.localeCompare(a.as_of));
      const r = await A.sb.from('books_inventory').select('*').order('as_of', { ascending: false }).limit(400);
      if (r.error) throw r.error;
      return r.data || [];
    },
    async snapshot() {
      if (local())
        throw new Error(
          'Recording the stock value needs Shopify connected (not the demo). Type a counted value instead.',
        );
      const r = await A.sb.rpc('books_snapshot', { p_note: null });
      if (r.error) throw r.error;
      return r.data;
    },
    async addCount(as_of, value, note) {
      if (local()) {
        L().inv.push({ id: uid(), as_of, kind: 'count', units: 0, value_cost: value, no_cost: 0, note });
        A.save(true);
        return;
      }
      const r = await A.sb.from('books_inventory').insert({ as_of, kind: 'count', value_cost: value, note });
      if (r.error) throw r.error;
    },
    async loans() {
      if (local()) return { loans: L().loans || [], pays: L().pays || [] };
      const a = await A.sb.from('books_loans').select('*').order('started'),
        b = await A.sb.from('books_loan_payments').select('*').order('paid_on');
      if (a.error) throw a.error;
      if (b.error) throw b.error;
      return { loans: a.data || [], pays: b.data || [] };
    },
    async saveLoan(x) {
      if (local()) {
        const l = (L().loans = L().loans || []),
          i = l.findIndex(o => o.id === x.id);
        if (i < 0) l.push(Object.assign({ id: uid() }, x));
        else l[i] = x;
        A.save(true);
        return;
      }
      const r = x.id
        ? await A.sb.from('books_loans').update(x).eq('id', x.id)
        : await A.sb.from('books_loans').insert(x);
      if (r.error) throw r.error;
    },
    async delLoan(id) {
      if (local()) {
        L().loans = (L().loans || []).filter(o => o.id !== id);
        L().pays = (L().pays || []).filter(p => p.loan_id !== id);
        A.save(true);
        return;
      }
      const r = await A.sb.from('books_loans').delete().eq('id', id);
      if (r.error) throw r.error;
    },
    async addPays(rows) {
      if (local()) {
        L().pays = (L().pays || []).concat(rows.map(r => Object.assign({ id: uid() }, r)));
        A.save(true);
        return;
      }
      const r = await A.sb.from('books_loan_payments').insert(rows);
      if (r.error) throw r.error;
    },
    async delPay(id) {
      if (local()) {
        L().pays = (L().pays || []).filter(p => p.id !== id);
        A.save(true);
        return;
      }
      const r = await A.sb.from('books_loan_payments').delete().eq('id', id);
      if (r.error) throw r.error;
    },
    async sales(y) {
      // Demo: made-up monthly sales (shell.js demoSales) so the tax year reads like a real store. Signed in with no server: none.
      // A demo told "no Shopify" in Quick start has none either, so the typed days are the only sales.
      if (A.demo && A.daySales && !A.daySales.demoShop()) return [];
      if (A.demo)
        return Array.from({ length: 12 }, (_, i) => {
          const m = y + '-' + String(i + 1).padStart(2, '0'),
            nx = i === 11 ? y + 1 + '-01' : y + '-' + String(i + 2).padStart(2, '0');
          const x = A.demoSales(m + '-01', nx + '-01');
          return x.net
            ? { month: m, net: x.net, cost: x.cogs, net_with_cost: x.net, lines_no_cost: 0, first_day: y + '-01-01' }
            : null;
        }).filter(Boolean);
      if (local()) return [];
      const r = await A.sb.rpc('books_sales_year', { p_year: y });
      if (r.error) throw r.error;
      return r.data || [];
    },
  };

  // ---------- the year's numbers ----------
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // w23 (a02): a year picked on an earlier visit no longer sticks (December 2026 went into 2025). Tax year opens on this
  // year unless a year was picked since the app opened: booksYearAt = {y, at} marks who picked it and when. A year set
  // by another screen's link (no mark, or a new value) counts as just picked.
  // Dec 27 (a02): "since the app opened" is this browser tab, so a reload keeps the year picked (sessionStorage).
  let SESSION = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  try {
    SESSION = sessionStorage.getItem('ss-books-session') || SESSION;
    sessionStorage.setItem('ss-books-session', SESSION);
  } catch (e) {}
  // No pick yet: a store that opened last year, with last year's months still empty, opens on last year (lastFirst)
  let dfltYear = null;
  const curYear = () => {
    const s = S(),
      now = dfltYear || new Date().getFullYear(),
      at = s.booksYearAt;
    if (!s.booksYear) return now;
    if (at && at.y === +s.booksYear && at.at !== SESSION) return now;
    if (!at || at.y !== +s.booksYear) {
      s.booksYearAt = { y: +s.booksYear, at: SESSION };
      A.save(true);
    }
    return +s.booksYear;
  };
  // a year saved before this mark existed is from an earlier visit
  try {
    const s0 = S();
    if (s0 && s0.booksYear && !s0.booksYearAt) s0.booksYearAt = { y: +s0.booksYear, at: 'before' };
  } catch (e) {
    /* state not ready */
  }
  // Dec 27 (a02): only places the owner made; a saved pick of one nobody made reads as all
  const live = () => (A.liveSites ? A.liveSites() : A.D.SITES);
  const siteSel = () => {
    const b = S().booksSite || 'all';
    return b === 'all' || live().some(x => x.id === b) ? b : 'all';
  };
  // w32 (a07): an expense marked not the store's (personal or another business) counts nowhere
  const counted = x => x.status !== 'pending' && x.status !== 'no' && !x.notStore;
  // Dec 27 (a05): "All locations" leaves out a place nobody made (the year-end summary and Money agree with the store)
  const inSiteOf = (x, site) => !x.notStore && (site === 'all' ? !(A.siteGone && A.siteGone(x.site)) : x.site === site);
  // Dec 27 anchor 15 (a03, a04): the month an expense is for: "This covers" (x.covers, "2027-01"), else the month paid.
  // Month views (Money, Tax year's months, the Weekly summary) use it; year totals stay cash basis (the day paid).
  const covK = x => (/^\d{4}-\d\d$/.test(x.covers || '') ? x.covers : String(x.date || '').slice(0, 7));
  // "January rent, paid Dec 26: counts in January's month view; on your tax return it counts when paid (2026)."
  const covSay = x => {
    const mo = new Date(covK(x) + '-15T12:00:00').toLocaleString('en-US', { month: 'long' });
    return (
      mo +
      ' ' +
      (x.cat === 'Rent or mortgage' ? 'rent' : String(x.cat || 'bill').toLowerCase()) +
      ', paid ' +
      A.fmtDate(x.date).replace(/, \d{4}$/, '') +
      ': counts in ' +
      mo +
      "'s month view; on your tax return it counts when paid (" +
      x.date.slice(0, 4) +
      ').'
    );
  };
  // the bills paid in one month for another that touch year y (paid in it, or for one of its months)
  const covMoved = (y, site) =>
    (S().exp || []).filter(
      x =>
        x.date &&
        counted(x) &&
        inSiteOf(x, site) &&
        covK(x) !== x.date.slice(0, 7) &&
        (x.date.startsWith(y + '-') || covK(x).startsWith(y + '-')),
    );
  const WO = {
    promo: 'promo',
    sponsor: 'promo',
    raffle: 'promo',
    giveaway: 'promo',
    charity: 'charity',
    donated: 'charity',
    damaged: 'loss',
    stolen: 'loss',
    expired: 'loss',
    used: 'loss',
    discount: 'sales',
    giftcard: 'giftcard',
  };

  // Older expenses have no id: key them by what they are, so a change to one never touches another.
  const key = x => x.id || 'k:' + [x.date, x.site, x.cat, (+x.amt || 0).toFixed(2), x.note || ''].join('|');
  function treat(x, Y) {
    // how one expense counts this year
    const r = rule(x.cat),
      o = (Y.over || {})[key(x)],
      amt = +x.amt || 0;
    if (Y.linked && Y.linked[key(x)])
      return { how: 'asset', line: '13', ded: 0, note: 'On the Equipment list: it counts there.', rule: r };
    const ml =
      x.cat === 'Meals (business)' && x.meal && !(o && o.how && o.how !== 'auto')
        ? (A.MEALS || []).find(m => m.k === x.meal)
        : null;
    if (ml)
      return {
        how: ml.share === 1 ? 'full' : ml.share ? 'half' : 'none',
        line: ml.share ? ml.line : '—',
        ded: amt * ml.share,
        note: ml.t + '.',
        rule: r,
      };
    let how = o && o.how && o.how !== 'auto' ? o.how : r.how,
      line = r.line,
      note = '';
    if (how === 'asset' && amt <= DEMIN && !(o && o.how === 'asset')) {
      how = 'full';
      line = '22';
      note = '$2,500 or less: counted now under the de minimis rule.';
    } else if (how === 'asset') {
      note =
        Y.linked && Y.linked[key(x)]
          ? 'On the Equipment list.'
          : 'Over $2,500: add it to the Equipment list so it counts.';
    }
    if (
      r.how === 'full' &&
      amt > DEMIN &&
      ['Supplies', 'Repairs', 'Building repairs and upkeep', 'Other'].includes(x.cat) &&
      !o
    )
      note = 'Over $2,500: if this improved or replaced something big, it may belong on the Equipment list.';
    const ded =
      how === 'full' || how === 'check'
        ? amt
        : how === 'half'
          ? amt / 2
          : how === 'custom'
            ? Math.min(amt, +o.amt || 0)
            : 0;
    if (how === 'custom') line = o.line || line;
    return { how, line: how === 'half' ? '24b' : line, ded, note, rule: r };
  }

  // Typed monthly sales belong to one location (Y.salesTypedBy[site][month]); "All locations" adds them up, so a
  // month typed once is never counted in every store. Older years kept one list with no location (Y.salesTyped): it
  // counts as the first location's. skip: locations left out (they typed days that month on Today's sales).
  const firstSite = () => (A.D.SITES[0] || {}).id || 'main';
  // key: 'salesTypedBy' (sales), 'stockTypedBy' (stock bought, wave 7 zv308 F1) or 'taxTypedBy' (sales tax, zv308 F2)
  function typedBy(Y, key) {
    key = key || 'salesTypedBy';
    const by = {};
    Object.entries(Y[key] || {}).forEach(([s, o]) => (by[s] = Object.assign({}, o)));
    if (key === 'salesTypedBy' && Y.salesTyped)
      by[firstSite()] = Object.assign({}, Y.salesTyped, by[firstSite()] || {});
    return by;
  }
  function typedFor(Y, k, site, skip, key) {
    const by = typedBy(Y, key);
    let t = null;
    (site === 'all' ? Object.keys(by).filter(s => !(A.siteGone && A.siteGone(s))) : [site]).forEach(s => {
      const v = (by[s] || {})[k];
      if (v != null && !(skip && skip.has(s))) t = (t || 0) + +v;
    });
    return t;
  }
  // Wave 8 (zv319 #1): stock bought typed for month k on Tax year that is not already in Expenses (Inventory purchases),
  // so Money counts the grid and the bills once each. The same rule as stockExtra below.
  function gridStock(Y, k, site) {
    const t = typedFor(Y, k, site, null, 'stockTypedBy');
    if (t == null) return 0;
    const inv = (S().exp || [])
      .filter(x => x.date && x.date.startsWith(k) && counted(x) && inSiteOf(x, site))
      .filter(x => rule(x.cat).how === 'cogs')
      .reduce((a, x) => a + (+x.amt || 0), 0);
    return Math.max(0, Math.round((t - inv) * 100) / 100);
  }
  // Wave 9 (zv328 #2): rent, payroll and other bills typed by the month on Tax year, for months before the app. Each
  // kind counts only for a month with nothing of that kind logged in Expenses (and, for payroll, no pay from the time
  // clock or Schedule where the caller knows it), so nothing counts twice. [key, label, Schedule C line, logged?]
  const PAYCATS = ['Payroll', 'Payroll taxes'];
  const COSTS = [
    ['rentTypedBy', 'Rent', '20b', x => rule(x.cat).line === '20b'],
    ['payTypedBy', 'Payroll', '26', x => PAYCATS.includes(x.cat)],
    [
      'billsTypedBy',
      'Other bills',
      '27a',
      x =>
        rule(x.cat).how !== 'cogs' &&
        rule(x.cat).line !== '20b' &&
        !PAYCATS.includes(x.cat) &&
        x.cat !== 'Owner draw or personal',
    ],
  ];
  // {rentTypedBy: {typed, logged, counts}, ...} for month k. spent: that month's counted expenses (all stores picked).
  function monthCosts(Y, k, site, spent, payKnown) {
    const out = {};
    COSTS.forEach(([key, , , is]) => {
      const typed = typedFor(Y, k, site, null, key),
        logged = Math.round(spent.filter(is).reduce((a, x) => a + (+x.amt || 0), 0) * 100) / 100,
        busy = logged > 0 || (key === 'payTypedBy' && payKnown);
      out[key] = { typed, logged, counts: typed != null && !busy ? +typed : 0 };
    });
    return out;
  }
  // The typed costs that count for month k on Money (payKnown: pay already counted from the time clock or Schedule).
  function gridCosts(Y, k, site, payKnown) {
    const spent = (S().exp || []).filter(x => x.date && covK(x) === k && counted(x) && inSiteOf(x, site));
    const c = monthCosts(Y, k, site, spent, payKnown);
    return Math.round(COSTS.reduce((a, [key]) => a + c[key].counts, 0) * 100) / 100;
  }
  // fixw36 (a02): what rent, payroll and stock bought usually come to a month, for Money's "Not counting … yet" line.
  // The last 3 months before k (Expenses by the month each covers, else the month typed on Tax year), averaged over
  // the months that have that kind; none of them: the same month last year. {rent, pay, stock} (0 = not known).
  async function usualCosts(site, k) {
    const kinds = [
      ['rent', x => rule(x.cat).line === '20b', 'rentTypedBy'],
      ['pay', x => PAYCATS.includes(x.cat), 'payTypedBy'],
      ['stock', x => rule(x.cat).how === 'cogs', 'stockTypedBy'],
    ];
    const mk = (y, m) => isoDay(new Date(y, m, 1, 12)).slice(0, 7),
      y0 = +k.slice(0, 4),
      m0 = +k.slice(5, 7) - 1,
      ex = (S().exp || []).filter(x => x.date && counted(x) && inSiteOf(x, site)),
      Ys = {},
      yr = async y => (Ys[y] = Ys[y] || (await DB.year(y).catch(() => ({})))),
      one = async (is, tkey) => {
        const got = l => l.filter(v => v > 0),
          at = async m => {
            const logged = ex.filter(x => covK(x) === m && is(x)).reduce((a, x) => a + (+x.amt || 0), 0);
            return logged > 0 ? logged : +typedFor(await yr(+m.slice(0, 4)), m, site, null, tkey) || 0;
          };
        let l = got(await Promise.all([1, 2, 3].map(i => at(mk(y0, m0 - i)))));
        if (!l.length) l = got([await at(mk(y0 - 1, m0))]);
        return l.length ? Math.round(l.reduce((a, v) => a + v, 0) / l.length) : 0;
      };
    const out = {};
    for (const [key, is, tkey] of kinds) out[key] = await one(is, tkey);
    return out;
  }
  // Days typed and a bigger month total typed too: the days count, and a single one could hide a whole month's sales without
  // a word (stress test, Dec 24). Tax year says so, and the owner can choose the month total instead.
  const monthWins = (Y, site, k) => !!(Y.monthWins || {})[site + '|' + k] && typedFor(Y, k, site) != null;
  // Saves typed months (k -> amount, '' clears) for one location, moving an old list without a location along.
  function setTyped(Y, site, got, key) {
    key = key || 'salesTypedBy';
    const by = typedBy(Y, key);
    by[site] = by[site] || {};
    Object.entries(got).forEach(([k, v]) => {
      if (v === '' || v == null) delete by[site][k];
      else by[site][k] = +v;
    });
    Y[key] = by;
    if (key === 'salesTypedBy') delete Y.salesTyped;
  }
  // Sales tax for a typed month (wave 7, zv308 F2): the box typed next to it, else the store's rate on the month's
  // sales (typed sales are before sales tax), marked est. Stores with days typed that month are left out (skip): the
  // days carry their own tax.
  function monthTax(Y, k, site, skip) {
    const sales = typedBy(Y),
      tax = typedBy(Y, 'taxTypedBy');
    let amt = 0,
      est = false,
      unknown = false,
      any = false;
    (site === 'all' ? Object.keys(sales).filter(s => !(A.siteGone && A.siteGone(s))) : [site]).forEach(s => {
      const v = (sales[s] || {})[k];
      if (v == null || (skip && skip.has(s))) return;
      any = true;
      const t = (tax[s] || {})[k];
      if (t != null) amt += +t;
      else {
        const pct = A.daySales && A.daySales.storeTaxPct ? A.daySales.storeTaxPct(s) : 5.5;
        // wave 8 (council r125 B): outside Wisconsin with no rate typed, the app can't tell; it never uses 5.5%
        if (pct == null) unknown = true;
        else {
          amt += (+v * pct) / 100;
          est = true;
        }
      }
    });
    return any ? { amt: Math.round(amt * 100) / 100, est, unknown } : null;
  }
  // Typed months' sales tax for all stores, kept from the last time a year was added up (Money and Today read it).
  // Dec 27 (a05): with a store given, that store's own months only (each store files its own sales tax)
  const taxMemo = {},
    taxMemoBy = {};
  const typedTax = (k, site) =>
    (site ? ((taxMemoBy[k.slice(0, 4)] || {})[site] || {})[k] : (taxMemo[k.slice(0, 4)] || {})[k]) || null;
  // Dec 27 (a02): whether a month had any sales in (all stores), from the same add-up; null = that year not added up yet
  const salesMemo = {};
  const monthHadSales = k => (salesMemo[k.slice(0, 4)] ? !!salesMemo[k.slice(0, 4)][k] : null);
  // Days whose month the owner counts by its typed total: their own tax must not count a second time.
  const winMemo = {};
  const monthCounts = (site, k) => !!(winMemo[k.slice(0, 4)] || {})[site + '|' + k];
  // A shop that resells goods with stock bought under 10% of sales: the supplier costs are missing, so profit (and
  // the tax on it) is far too high. Not when the owner typed their own Dec 31 profit on Year-end plan.
  function cogsLow(c) {
    if (!c) return false;
    const P = (c.Y || {}).plan || {},
      resale = !(A.btype && A.btype().base === 'services'),
      own = P.mode === 'typed' && P.profitTyped != null && P.profitTyped !== '';
    return resale && !own && c.salesTotal > 0 && c.cogs < c.salesTotal * 0.1;
  }
  // No Dec 31 stock count yet: every dollar of stock bought counts as a cost, so profit and its tax look too low
  const stockAll = c => !cogsLow(c) && c.cogsSrc === 'purchases' && c.purchases > 0;
  // ... unless the sales would usually have used up more stock than was bought: then profit looks too high, not too low.
  // The usual item costs (the Close card's estimate), or 0 when they are not above what was bought.
  const stockUnder = c => {
    if (!String(openedFor(c.y) || '').startsWith(String(c.y))) return 0; // its first year only: no stock from before
    const g = A.cogsGuess ? A.cogsGuess(c.salesTotal) : null;
    return g && g.amt > c.purchases ? g.amt : 0;
  };
  // Supplier costs missing: the item costs Money guesses for a month with no stock bought (daysales.js itemGuess), for the
  // year, so "income tax to put aside" is one figure on every screen. null: costs are in, or no checked margin.
  function costGuess(c) {
    if (!cogsLow(c) || !A.daySales || !A.daySales.itemGuess) return null;
    const g = A.daySales.itemGuess(c.y + '-01-01', c.y + 1 + '-01-01', c.site === 'all' ? '' : c.site, c.salesTotal);
    return g && g.amt > c.cogs ? g : null;
  }
  // Pay for hours brought in from an old system, between two days (bringin.js A.bringPay), less the months whose
  // payroll is typed on Tax year. Async: the month boxes live with the year.
  async function oldPay(from, end, site) {
    if (!A.bringPay || !A.bringPay(from, end, site)) return null;
    const Ys = {};
    for (let y = +from.slice(0, 4); y <= +end.slice(0, 4); y++) Ys[y] = await DB.year(y).catch(() => ({}));
    return A.bringPay(from, end, site, k => (typedBy(Ys[k.slice(0, 4)] || {}, 'payTypedBy')[site] || {})[k] != null);
  }
  const SUPPLIERS = "Can't tell yet: add what you paid suppliers";
  // w15 (a01): a supplier bill on Bills and accounts not paid yet is named (the books count stock when it is paid)
  const unpaidSup = () =>
    Object.values(S().cashflow || {})
      .flatMap(x => (x && x.accounts) || [])
      .filter(a => a.kind === 'vendor' && (+a.balance || +a.min) > 0);
  // w24 (a04): with a supplier bill logged but not paid, "add what you paid suppliers" read as "you forgot it"
  function supSay() {
    const n = unpaidSup().length;
    return n
      ? "Can't tell yet: " +
          n +
          (n > 1 ? ' supplier bills not paid yet: they count' : ' supplier bill not paid yet: counts') +
          ' when paid'
      : SUPPLIERS;
  }
  function termsSay() {
    const l = unpaidSup();
    if (!l.length) return '';
    const one = l.length === 1;
    return (
      ' Your ' +
      l.map(a => usd(+a.balance || +a.min) + ' ' + (a.name || 'supplier')).join(' and ') +
      (one ? ' bill counts once you mark it paid' : ' bills count once you mark them paid') +
      ' on Bills.'
    );
  }
  // Wave 10 (zv331 #2, zv335 #5; council r127 E): what exactly is missing behind SUPPLIERS, and where to fix it.
  function supWhat(c) {
    const sup = c.rows.filter(r => r.x.cat === 'Supplies').reduce((a, r) => a + +r.x.amt, 0);
    if (c.cogsSrc === 'books')
      return {
        t:
          'Stock sold works out to ' +
          usd(c.cogs) +
          ' (Jan 1 stock ' +
          usd(c.beg.v) +
          ' + stock bought ' +
          usd(c.purchases) +
          ' - ' +
          (c.end.soFar ? 'latest stock count ' : 'Dec 31 stock ') +
          usd(c.end.v) +
          '), under a tenth of your sales. Check the stock counts (what the stock cost you) and stock bought.',
        a: 'Check them on Tax year ›',
        href: '#/books',
      };
    if (!(c.purchases > 0))
      return {
        t:
          'No stock bought is logged for ' +
          c.y +
          '.' +
          (sup > 0
            ? ' ' + usd(sup) + ' is logged as Supplies: if that was stock you resell, change it to Inventory purchases.'
            : '') +
          termsSay(),
        a: 'Add stock bought ›',
        href: '#/expenses',
      };
    return {
      t:
        'Stock bought logged: ' +
        usd(c.purchases) +
        ', under a tenth of your ' +
        usd(c.salesTotal) +
        ' sales. Add the rest of what you paid suppliers.' +
        termsSay(),
      a: 'Add stock bought ›',
      href: '#/expenses',
    };
  }

  // One tax rate for the whole app (wave 4, zv280: Hire someone said 29%, Tax year 28%). Not typed on Tax year: the
  // rate the Ripple calculators work out from the owner's brackets (lib/ripple.js; about 29% at 12% federal, 5.3%
  // Wisconsin, self-employment and QBI). A rate typed here is used by the calculators too (ripple.js).
  function defaultRate() {
    const R = window.Ripple;
    if (!R || !R.taxRate) return 0.29;
    const st = Object.assign({}, R.DEFAULTS, S().ripple || {}, { combined: null });
    return Math.round(R.taxRate(R.forState ? R.forState(st) : st).all * 100) / 100;
  }
  // Dec 27 anchor 15 (a01, a02): one sentence on what is in the rate. Ohio's income tax is not in the worked-out rate
  // until its rate is typed (lib/ripple.js), so the line said "together" on one screen and "not counted" on another.
  function rateSay(rate) {
    const pc = Math.round(rate * 100) + '%',
      R = window.Ripple,
      ts = A.taxState ? A.taxState() : {};
    if (Math.abs(rate - defaultRate()) > 1e-4 || !R || !R.taxRate) return 'Your rate: ' + pc + ' (you typed it).';
    const st = R.forState(Object.assign({}, R.DEFAULTS, S().ripple || {}, { combined: null })),
      t = R.taxRate(st),
      who = ts.wi || ts.picked ? ts.label : 'your state',
      parts = ['federal'].concat(t.se > 0 ? ['self-employment'] : [], t.wi > 0 ? [who] : []);
    return (
      'We guessed ' +
      pc +
      ' (' +
      parts.join(' + ') +
      (t.wi > 0
        ? ''
        : ts.noIncome
          ? '; ' + who + ' has no state income tax'
          : '; ' + who + ' income tax not counted until you type its rate') +
      ').'
    );
  }
  // "Change it ›": Tax year, with the rate box open
  function toRate(e) {
    if (e && e.preventDefault) e.preventDefault();
    const f = document.querySelector('main details.taxratefold');
    if (f) {
      f.open = true;
      return f.scrollIntoView({ block: 'start' });
    }
    A.booksRate = true;
    location.hash = '#/books';
  }
  // over: boxes as if saved (w31: Get loan-ready asks before a stock count changes last year's profit)
  async function compute(y, site, over) {
    site = site || siteSel();
    const inSite = x => inSiteOf(x, site);
    const Y = Object.assign(await DB.year(y), over || {}),
      assets = await DB.assets(),
      inv = await DB.inv();
    let LN = { loans: [], pays: [] },
      loanErr = '';
    try {
      LN = await DB.loans();
    } catch (e) {
      loanErr = e.message || String(e);
    }
    const loans = LN.loans.map(l => Object.assign({ l }, loanMath(l, LN.pays)));
    let sales = [];
    let salesErr = '';
    try {
      sales = await DB.sales(y);
    } catch (e) {
      salesErr = e.message || String(e);
    }
    // Two or more places: Shopify's sales and stock value cover all of them, so they count once, at the first place
    // (A.shopHere). Elsewhere: what was typed for that place, and a line that says so.
    const shopIn = A.shopHere(site),
      shopAway = !shopIn && sales.length > 0,
      invHere = shopIn ? inv : [],
      // A stock count, typed or Shopify's, has no place on it: it covers the store, so it counts once, at the first place too
      stockAway =
        !shopIn && (inv.length || Y.begInv != null || Y.endInv != null)
          ? { v: 0, src: 'the store’s stock counts once, at ' + A.shopName(), away: true }
          : null;
    if (!shopIn) sales = [];
    const ys = String(y),
      rate = Y.rate != null ? +Y.rate : defaultRate();
    const exp = (S().exp || []).filter(x => x.date && x.date.startsWith(ys) && counted(x) && inSite(x));
    Y.linked = {};
    assets.forEach(a => {
      if (a.exp_id) Y.linked[a.exp_id] = a.id;
    });
    const rows = exp.map(x => Object.assign({ x }, treat(x, Y)));
    // sales by month: days typed on Today's sales (daysales.js) that Shopify doesn't have, added to synced; with no such
    // days, a month's own typed/imported total wins over synced (synced may start mid-year)
    const byM = {};
    sales.forEach(r => (byM[r.month] = r));
    const firstM = sales.length ? sales[0].month : null;
    const months = MONTHS.map((n, i) => {
      const k = ys + '-' + String(i + 1).padStart(2, '0'),
        s = byM[k],
        typed = typedFor(Y, k, site);
      // typed days count only before Shopify's first synced day, so no day is counted twice
      const cut = s ? (s.first_day > k + '-01' ? s.first_day : k + '-01') : null,
        days = A.daySales ? A.daySales.typed(k + '-01', k + '-32', site).filter(x => !cut || x.d < cut) : [],
        dayNet = Math.round(days.reduce((a, x) => a + x.net, 0) * 100) / 100,
        daysCount = days.filter(x => !monthWins(Y, x.site, k)), // the owner may have said the month total counts instead
        dayTax = daysCount.reduce((a, x) => a + (+x.tax || 0), 0);
      const spent = exp.filter(x => x.date.startsWith(k)),
        invBuy = spent.filter(x => rule(x.cat).how === 'cogs').reduce((a, x) => a + +x.amt, 0),
        stockTyped = typedFor(Y, k, site, null, 'stockTypedBy'),
        daySites = new Set(daysCount.map(x => x.site));
      const draws = spent.filter(x => x.cat === 'Owner draw or personal').reduce((a, x) => a + +x.amt, 0);
      // anchor 15 (a03, a04): a bill marked "This covers" counts in that month here (rent paid Dec 26 for January)
      const covered = (S().exp || []).filter(x => x.date && covK(x) === k && counted(x) && inSite(x)),
        other = covered
          .filter(x => rule(x.cat).how !== 'cogs' && x.cat !== 'Owner draw or personal')
          .reduce((a, x) => a + +x.amt, 0);
      // Wave 12 (a05): staff pay from the time clock, the same figure as Money (A.daySales.monthPay), so a month
      // with clock-ins and no pay in Expenses still counts its pay (and employer taxes)
      const last = A.addDays(k.slice(0, 7) + '-28', 4).slice(0, 8) + '01',
        tday = isoDay(new Date()),
        end = A.addDays(last, -1) < tday ? A.addDays(last, -1) : tday,
        pay =
          k + '-01' <= tday && A.daySales && A.daySales.monthPay ? A.daySales.monthPay(k + '-01', end, site).cost : 0;
      // wave 9 (zv328 #2): rent, payroll and other bills typed for the month (years before the app). Each counts only
      // when nothing of its kind is logged that month (payroll: and no pay from the time clock), so nothing counts twice.
      const costs = monthCosts(Y, k, site, covered, pay > 0);
      const loanPaid = LN.pays
        .filter(p => p.paid_on.startsWith(k) && (LN.loans.find(l => l.id === p.loan_id) || {}).kind !== 'owner')
        .reduce((a, p) => a + +p.amount, 0);
      return {
        k,
        n,
        loanPaid,
        synced: s ? +s.net : null,
        partial: s && k === firstM && s.first_day > k + '-01' ? s.first_day : null,
        typed: typed != null ? +typed : null,
        // stock bought typed as the month's total (wave 7, zv308 F1); bills in Expenses count toward it
        stockTyped,
        stockExtra: stockTyped != null ? Math.max(0, stockTyped - invBuy) : 0,
        tax: monthTax(Y, k, site, daySites),
        daySites,
        days: days.length ? { n: days.length, net: dayNet, tax: dayTax } : null,
        // with days typed in one store, another store's typed month still adds in (All locations)
        // Typed days replace the month's typed total for that store (zv278), unless the owner said the month total counts.
        sales: days.length
          ? (s ? +s.net : 0) + daysCount.reduce((a, x) => a + x.net, 0) + (typedFor(Y, k, site, daySites) || 0)
          : typed != null
            ? +typed
            : s
              ? +s.net
              : null,
        cost: s ? +s.cost : 0,
        netWithCost: s ? +s.net_with_cost : 0,
        noCost: s ? s.lines_no_cost : 0,
        invBuy,
        other,
        costs,
        pay,
        draws,
      };
    });
    // Sales tax typed on Today's sales (wave 4, zv285: Tax year never showed it), and whether Shopify is there at all,
    // so a store with no Shopify isn't told Shopify does things for it (zv280).
    const salesTaxTyped =
        Math.round(months.reduce((a, m) => a + ((m.days && m.days.tax) || 0) + (m.tax ? m.tax.amt : 0), 0) * 100) / 100,
      taxEst = months.some(m => m.tax && m.tax.est),
      taxUnknown = months.some(m => m.tax && m.tax.unknown),
      shopOn = A.daySales ? await A.daySales.shopOn() : true;
    // Wave 10 (zv333 #7): months before the store opened are not missing; they had no sales to type.
    const opened = openedFor(y),
      openK = opened ? opened.slice(0, 7) : '',
      preOpen = months.filter(m => m.k < openK).length;
    const salesTotal = months.reduce((a, m) => a + (m.sales || 0), 0),
      monthsMissing = months.filter(
        m => !shopAway && !notOpenYet() && m.sales == null && m.k <= isoDay(new Date()).slice(0, 7) && m.k >= openK,
      );
    // inventory: Dec 31 of last year and this year (a count beats the automatic Shopify value)
    const near = d => {
      const at = invHere.filter(r => r.as_of === d);
      return at.find(r => r.kind === 'count') || at.find(r => r.kind === 'owner') || at[0] || null;
    };
    const begSnap = near(y - 1 + '-12-31'),
      endSnap = near(y + '-12-31'),
      latest = invHere.find(r => r.as_of.startsWith(ys)) || null;
    // w32 (a02): Jan 1 is last year's Dec 31 when that was typed on last year's page
    const prevEnd = Y.begInv != null ? null : (await DB.year(y - 1).catch(() => ({}))).endInv;
    const beg =
      stockAway ||
      (Y.begInv != null
        ? { v: +Y.begInv, src: 'you typed it' }
        : prevEnd != null && prevEnd !== ''
          ? { v: +prevEnd, src: 'from your Dec 31, ' + (y - 1) + ' count', prev: true }
          : begSnap
            ? {
                v: +begSnap.value_cost,
                src: begSnap.kind === 'count' ? 'your Dec 31 count' : 'Shopify value on Dec 31',
              }
            : // w18 (a02): opened this year, so there was no stock on Jan 1 (the owner can still type one).
              // openedFor(0) also knows a year typed in Business details with no day.
              (opened || openedFor(0) || '').startsWith(ys)
              ? {
                  v: 0,
                  src: notOpenYet()
                    ? '0 (not open yet)'
                    : '0 (opened ' + (opened ? A.fmtDate(opened) : 'in ' + y) + ')',
                  opened: true,
                }
              : null);
    const end =
      stockAway ||
      (Y.endInv != null
        ? { v: +Y.endInv, src: 'you typed it' }
        : endSnap
          ? { v: +endSnap.value_cost, src: endSnap.kind === 'count' ? 'your Dec 31 count' : 'Shopify value on Dec 31' }
          : latest
            ? { v: +latest.value_cost, src: 'latest value (' + A.fmtDate(latest.as_of) + '), so far', soFar: true }
            : null);
    const wo = (S().writeoffs || []).filter(x => x.date && x.date.startsWith(ys) && counted(x) && inSite(x));
    const woCost = g => wo.filter(x => WO[x.why] === g).reduce((a, x) => a + (x.qty || 1) * (+x.cost || 0), 0);
    const promo = woCost('promo'),
      charity = woCost('charity'),
      loss = woCost('loss');
    // Donated stock stays in cost of goods sold (it is simply not on the shelf at year end). For a one-owner LLC that
    // saves more than moving it to Schedule A: it also lowers self-employment tax, and Schedule A helps only if you
    // itemize. There is no second deduction for it. Accountant to confirm.
    const stockTyped = months.reduce((a, m) => a + m.stockExtra, 0),
      purchases = rows.filter(r => r.how === 'cogs').reduce((a, r) => a + +r.x.amt, 0) + stockTyped - promo;
    if (site === 'all') {
      taxMemo[ys] = {};
      months.forEach(m => m.tax && (taxMemo[ys][m.k] = m.tax));
      taxMemoBy[ys] = Object.fromEntries(
        A.D.SITES.map(x => [
          x.id,
          Object.fromEntries(months.map(m => [m.k, monthTax(Y, m.k, x.id, m.daySites)]).filter(e => e[1])),
        ]),
      );
      salesMemo[ys] = Object.fromEntries(months.map(m => [m.k, m.sales != null]));
      winMemo[ys] = Object.fromEntries(
        Object.keys(Y.monthWins || {})
          .filter(x => monthWins(Y, ...x.split('|')))
          .map(x => [x, true]),
      );
    }
    const shopCogs = months.reduce((a, m) => a + m.cost, 0),
      shopCovered = months.reduce((a, m) => a + m.netWithCost, 0),
      shopSynced = months.reduce((a, m) => a + (m.synced || 0), 0);
    let cogs, cogsSrc;
    // not open yet: nothing has sold, so none of the stock bought is a cost yet (it is all still on the shelf)
    if (notOpenYet() && !salesTotal && Y.endInv == null && !(beg && beg.v > 0)) {
      cogs = 0;
      cogsSrc = 'unsold';
    } else if (beg && end) {
      cogs = beg.v + purchases - end.v;
      cogsSrc = 'books';
    } else if (shopCovered > 0) {
      cogs = shopCogs * (salesTotal && shopCovered ? salesTotal / shopCovered : 1);
      cogsSrc = 'shopify';
    } else {
      cogs = purchases;
      cogsSrc = 'purchases';
    }
    // equipment
    const dep = assets.map(a => Object.assign({ a }, depFor(a, y)));
    const depFed = dep.reduce((s, d) => s + (d.a.method === 'deminimis' && d.fed && !d.note ? 0 : d.fed), 0),
      demin = dep.reduce((s, d) => s + (d.a.method === 'deminimis' && !d.note ? d.fed : 0), 0);
    const depWi = dep.reduce((s, d) => s + d.wi, 0),
      used179 = dep.reduce((s, d) => s + d.used179, 0);
    // mileage and home office (from Tax records)
    const t = S().tax || {},
      trips = (S().trips || []).filter(x => x.date && x.date.startsWith(ys) && x.status === 'ok' && inSite(x)),
      miles = trips.reduce((a, x) => a + +x.mi, 0);
    const mile = A.mileValue(trips),
      sq = +((t.office || {}).sqft || 0),
      office = Math.min(sq, 300) * 5;
    // Schedule C lines
    const lines = {};
    const add = (l, v) => {
      if (v) lines[l] = (lines[l] || 0) + v;
    };
    rows.forEach(r => {
      if (r.ded && r.line !== 'Personal' && r.line !== '—') add(r.line, r.ded);
    });
    COSTS.forEach(([key, , line]) =>
      add(
        line,
        months.reduce((a, m) => a + m.costs[key].counts, 0),
      ),
    );
    // pay from the time clock: wages on line 26, the employer taxes on it on line 23
    const clockPay = months.reduce((a, m) => a + m.pay, 0),
      clockWages = Math.round((clockPay / (1 + A.PAYROLL_TAX)) * 100) / 100;
    add('26', clockWages);
    add('23', Math.round((clockPay - clockWages) * 100) / 100);
    // pay for hours brought in, not logged yet: in the tax estimate (planProfit), never in the year's own lines
    let oldCost = 0;
    for (const x of site === 'all' ? A.D.SITES.filter(x => !(A.siteGone && A.siteGone(x.id))).map(x => x.id) : [site]) {
      const o = await oldPay(ys + '-01-01', ys + '-12-31', x);
      if (o) oldCost += o.cost;
    }
    const loanInt = loans.filter(x => x.ded).reduce((a, x) => a + x.year(y).int, 0),
      loanPrin = loans.filter(x => x.ded).reduce((a, x) => a + x.year(y).prin, 0);
    const capitalIn = loans.filter(x => x.l.started.startsWith(ys)).reduce((a, x) => a + +x.l.amount, 0);
    add('16b', loanInt);
    add('8', promo);
    add('9', mile);
    add('13', depFed);
    add('22', demin);
    add('30', office);
    const deductions = Object.values(lines).reduce((a, v) => a + v, 0);
    const profit = salesTotal - cogs - deductions;
    const vehicleBoth = miles > 0 && rows.some(r => r.x.cat === 'Vehicle (actual costs)' && r.ded > 0);
    return {
      y,
      site,
      Y,
      rate,
      exp,
      rows,
      months,
      salesTotal,
      salesTaxTyped,
      clockPay,
      oldCost,
      taxEst,
      taxUnknown,
      stockTyped,
      shopOn,
      monthsMissing,
      preOpen,
      salesErr,
      shopAway,
      shopSynced,
      beg,
      end,
      purchases,
      promo,
      charity,
      loss,
      cogs,
      cogsSrc,
      shopCogs,
      shopCovered,
      loans,
      loanInt,
      loanPrin,
      capitalIn,
      loanErr,
      assets,
      dep,
      depFed,
      depWi,
      used179,
      demin,
      miles,
      mile,
      sq,
      office,
      lines,
      deductions,
      profit,
      wo,
      inv,
      vehicleBoth,
    };
  }

  // ---------- small helpers ----------
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 + '%' : '—');
  const card = (title, ...kids) => h('div', { class: 'card' }, h('h2', null, title), ...kids);
  const stat = (v, l, cls) => h('div', { class: 'stat' + (cls ? ' ' + cls : '') }, h('b', null, v), h('span', null, l));
  // w18 (a02): a wide table that doesn't fit says so above it, naming the columns out of sight
  function sideHint(wrap, cols) {
    const hint = h(
      'p',
      { class: 'small muted sidehint', hidden: true },
      'Scroll the table sideways for ' + cols + ' ›',
    );
    const look = () => {
      hint.hidden =
        !(wrap.scrollWidth > wrap.clientWidth + 2) || wrap.scrollLeft + wrap.clientWidth >= wrap.scrollWidth - 2;
    };
    wrap.addEventListener('scroll', look);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(look).observe(wrap);
    else setTimeout(look, 0);
    return h('div', null, hint, wrap);
  }
  const tbl = (heads, body) =>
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
            heads.map(x => h('th', null, x)),
          ),
        ),
        h('tbody', null, body),
      ),
    );
  const NOTADVICE = h(
    'p',
    { class: 'small muted' },
    'Estimates from what is logged in the app, to take to your accountant. Not tax advice. Your accountant decides the final numbers.',
  );
  function controls() {
    const now = new Date().getFullYear(),
      years = [now + 1, now, now - 1, now - 2].filter(y => y <= now);
    return h(
      'div',
      { class: 'row' },
      h(
        'label',
        { class: 'f' },
        'Tax year',
        h(
          'select',
          {
            class: 'bkyear',
            onchange: e => {
              S().booksYear = +e.target.value;
              S().booksYearAt = { y: +e.target.value, at: SESSION }; // kept for this tab, after a reload too
              A.save(true);
              A.route();
            },
          },
          years.map(y => h('option', { value: String(y), selected: y === curYear() }, String(y))),
        ),
      ),
      h(
        'label',
        { class: 'f', hidden: live().length < 2 },
        'Location',
        h(
          'select',
          {
            onchange: e => {
              S().booksSite = e.target.value;
              A.save(true);
              A.route();
            },
          },
          h('option', { value: 'all', selected: siteSel() === 'all' }, 'All locations'),
          live().map(s => h('option', { value: s.id, selected: siteSel() === s.id }, A.setupOf(s.id).name)),
        ),
      ),
      // fixp13 (p28): only the year shown (2026 warned of 3 expenses dated 2027)
      A.strayLine
        ? A.strayLine(siteSel() === 'all' ? '' : "(not in this store's totals until moved)", String(curYear()))
        : null,
      h(
        'nav',
        { class: 'row small' },
        h('a', { href: '#/books' }, 'Tax year'),
        h('a', { href: '#/purchases' }, 'Each purchase'),
        h('a', { href: '#/equipment' }, 'Equipment'),
        h('a', { href: '#/loans' }, 'Loans and capital'),
        h('a', { href: '#/yearend' }, 'Year-end plan'),
        h('a', { href: '#/household' }, 'Household money'),
        h('a', { href: '#/taxsum' }, 'Tax records'),
      ),
    );
  }
  // w30 (a02): months of year y with sales saved (typed month, typed days or synced), and whether any came from a sync
  let yearSaved = {};
  async function savedMonths(y) {
    const Y = await DB.year(y),
      shop = (await DB.sales(y).catch(() => [])) || [];
    let n = 0,
      synced = false;
    for (let m = 1; m <= 12; m++) {
      const k = y + '-' + String(m).padStart(2, '0');
      const days = A.daySales ? A.daySales.typed(k + '-01', k + '-32', 'all') : [];
      const sh = shop.some(x => x.month === k && +x.net);
      if (typedFor(Y, k, 'all') != null || days.length || sh) n++;
      if (sh && typedFor(Y, k, 'all') == null && !days.length) synced = true;
    }
    return { n, synced };
  }
  async function lastFirst() {
    const s = S(),
      now = new Date().getFullYear(),
      o = openedFor(now) || '';
    dfltYear = null;
    yearSaved = {};
    try {
      for (const y of [now, now - 1, now - 2]) yearSaved[y] = await savedMonths(y);
    } catch (e) {
      yearSaved = {};
    }
    if (s.booksYear && s.booksYearAt && s.booksYearAt.at === SESSION) return;
    // w30 (a02): nothing saved for this year yet: open on the latest year that has sales saved
    if (yearSaved[now] && !yearSaved[now].n) {
      const y = [now - 1, now - 2].find(x => yearSaved[x] && yearSaved[x].n);
      if (y) {
        dfltYear = y;
        return;
      }
    }
    if (!o.startsWith(String(now - 1))) return;
    try {
      const Y = await DB.year(now - 1),
        shop = (await DB.sales(now - 1).catch(() => [])) || [];
      for (let m = +o.slice(5, 7); m <= 12; m++) {
        const k = now - 1 + '-' + String(m).padStart(2, '0');
        const days = A.daySales ? A.daySales.typed(k + '-01', k + '-32', 'all') : [];
        if (typedFor(Y, k, 'all') == null && !days.length && !shop.some(x => x.month === k && +x.net)) {
          dfltYear = now - 1;
          return;
        }
      }
    } catch (e) {
      /* this year, as before */
    }
  }
  // w30 (a02): the year shown has under 3 months of sales and another year has more: say that one is saved, with a link
  function otherYear(y) {
    const here = (yearSaved[y] || {}).n || 0,
      o = Object.keys(yearSaved)
        .map(Number)
        .filter(x => x !== +y && yearSaved[x].n > here && here < 3)
        .sort((a, b) => b - a)[0];
    if (!o) return null;
    const n = yearSaved[o].n;
    return h(
      'p',
      { class: 'small msg bkother' },
      'Your ' +
        o +
        ' is saved: ' +
        n +
        (n === 1 ? ' month' : ' months') +
        (yearSaved[o].synced ? ' of sales. ' : ' typed. '),
      h(
        'button',
        {
          type: 'button',
          class: 'linkbtn',
          onclick: () => {
            S().booksYear = o;
            S().booksYearAt = { y: o, at: SESSION };
            A.save(true);
            A.route();
          },
        },
        'Show ' + o + ' ›',
      ),
    );
  }
  async function guarded(v, title, lede, body) {
    v.append(head('Owner only', title, lede));
    if (!isOwner()) {
      v.append(A.needLevel('owner', 'The books'));
      return;
    }
    await lastFirst();
    v.append(controls());
    const box = h('div', { class: 'grid' }, h('p', { class: 'muted' }, 'Adding it up…'));
    v.append(box);
    try {
      const c = await compute(curYear());
      box.replaceChildren();
      await body(box, c);
      box.append(NOTADVICE);
    } catch (e) {
      box.replaceChildren(
        card(
          'Could not load the books',
          h('p', null, String(e.message || e)),
          /books_|relation|function/.test(e.message || '')
            ? h(
                'p',
                { class: 'small' },
                'Run supabase/books.sql once in the Supabase SQL editor (owner).',
                A.sqlLinks('books.sql'),
              )
            : null,
        ),
      );
    }
  }
  // Saves the year; on a failure it says why and redraws from the server copy. True when saved.
  async function saveY(c, f) {
    f(c.Y);
    delete c.Y.linked;
    try {
      await DB.saveYear(c.y, c.Y);
    } catch (e) {
      toast('Could not save: ' + ((e && e.message) || e));
      A.route();
      return false;
    }
    A.route();
    return true;
  }

  // ---------- Tax year ----------
  // w33 (a02): the shelf value box right in the "profit shows low" warning; Save keeps it on the year as below
  function shelfNow(c, name) {
    const i = keepDraft(
        c.y + name,
        h('input', {
          type: 'text',
          inputmode: 'decimal',
          name,
          'aria-label': name === 'beg' ? 'Inventory Jan 1, at cost ($)' : 'Inventory Dec 31, at cost ($)',
          placeholder: '$',
          style: 'max-width:9rem',
        }),
      ),
      save = async e => {
        e.preventDefault();
        const v = A.amt(i.value);
        if (i.value.trim() === '' || Number.isNaN(v) || v < 0) return toast('Type a dollar amount, like 18000');
        delete invDraft[c.y + name];
        if (await saveY(c, Y => (Y[name === 'beg' ? 'begInv' : 'endInv'] = v)))
          toast('Saved: shelf value ' + money(v) + ' ✓');
      };
    return h(
      'form',
      { class: 'row shelfnow', onsubmit: save },
      i,
      h('button', { class: 'btn sm', type: 'submit' }, 'Save'),
    );
  }
  function overview(box, c) {
    // zv297 #7 (council r124 A4): one set-aside figure. All stores: the same as Money and the tax headline.
    const y = c.y,
      set = Math.max(0, c.site === 'all' ? planProfit(c).profit : c.profit) * c.rate,
      // payments are for all stores: only taken off the all-stores (or only store) figure
      paidY = c.Y && (c.site === 'all' || live().length < 2) ? taxPaid(c) : 0;
    const noSales = !c.months.some(m => m.sales != null);
    // Dec 17 owner round (council r4): with no shelf value, every dollar of stock bought counts as a cost, so the
    // headline profit is too low. Say so next to the numbers and lead to the box that fixes it. The math is unchanged.
    // Wave 7 (zv308 F1): stock bought under a tenth of sales means the supplier costs are missing, so profit is far
    // too HIGH, not low: no tax bill until they are in.
    const low = cogsLow(c),
      noShelf = !low && c.cogsSrc === 'purchases' && c.purchases > 0,
      under = noShelf && stockUnder(c) > 0;
    const needJan = noShelf && c.end && !c.beg,
      box1 = needJan ? 'beg' : 'end';
    const shelfNote = low
      ? h(
          'p',
          { class: 'msg err cogslow' },
          h('b', null, 'Your supplier costs are missing, so profit shows far too high. '),
          h('a', { href: '#/books', onclick: toStock }, 'Add stock bought by month ›'),
          h(
            'span',
            { class: 'small' },
            ' Stock bought is ' +
              money(c.cogs) +
              ', under a tenth of your sales. Type what you paid suppliers each month in the Stock bought boxes below, or log each bill in Expenses. Until then the app holds back the tax bill.',
          ),
        )
      : noShelf
        ? h(
            'p',
            { class: 'msg err noshelf' },
            h(
              'b',
              null,
              needJan
                ? 'Now type the Jan 1 shelf value (0 if you opened this year) '
                : 'Type a rough Dec 31 shelf value (what the stock left cost you) ',
            ),
            // w33 (a02): the box itself sits by the warning (the same number as Cost of goods sold's box)
            shelfNow(c, box1),
            h(
              'span',
              { class: 'small', style: 'display:block' },
              stockSay(c.cogsSrc) +
                (under
                  ? ' Until then the stock you bought counts as the cost, and it is less than a typical store would have sold on these sales, so profit may show high.'
                  : ' Until then every dollar of stock you bought this year counts as a cost, even what is still on the shelf, so profit and the tax to set aside show low.'),
            ),
          )
        : null;
    const pastC = h('div', { class: 'card taxpastyr', hidden: '' });
    box.append(
      card(
        y + ' at a glance',
        partnerNote(),
        shelfNote,
        taxHeadFor(c, undefined, undefined, pastC),
        noSales
          ? h(
              'p',
              { class: 'msg' },
              c.shopAway ? A.shopElse() + ' ' : '',
              'No sales are in the app for ' +
                y +
                ' yet, so "profit" below is only your costs, shown as a loss. Connect Shopify, or type your sales on Today\'s sales (or import them below), and it becomes real. ',
              h('a', { href: '#/books', onclick: toMonths }, 'Type it here ›'),
            )
          : c.profit < 0 && !noShelf
            ? h(
                'p',
                { class: 'small muted' },
                'The year shows a loss so far, so write-offs only lower tax on other income, or carry to later years. Ask your accountant.',
              )
            : null,
        h(
          'div',
          { class: 'grid g3' },
          stat(money(c.salesTotal), 'Sales (before sales tax)'),
          stat(
            money(c.cogs),
            low
              ? 'Stock bought (suppliers missing)'
              : noShelf
                ? 'Stock bought (no shelf count yet)'
                : 'Cost of goods sold',
            low ? 'warnc' : '',
          ),
          // fixp12 (p28 #4): Tax records splits wages out of its "Other write-offs"; this one has them in, and says so
          stat(money(c.deductions), 'Other write-offs (with wages)'),
          stat(
            money(c.profit),
            low
              ? 'Estimated profit (too high until you add stock bought)'
              : noShelf
                ? under
                  ? 'Estimated profit (until you add shelf value)'
                  : 'Estimated profit (low until you add shelf value)'
                : 'Estimated profit',
            noShelf || low ? '' : c.profit >= 0 ? 'good' : 'warnc',
          ),
          // zv287: no tax to save on a loss (the Year-end plan says 0¢ per $1 then too)
          // fixp11 (p24): it is the other write-offs at the rate; stock bought lowers the tax too, through profit
          stat(
            money(c.profit < 0 ? 0 : c.deductions * c.rate),
            'Tax the write-offs save (about ' +
              Math.round(c.rate * 1000) / 10 +
              '% of Other write-offs (with wages); stock bought is not in it)',
          ),
          // fixw38 (a02): a year the owner said is filed and settled shows as settled here too, as on Money
          filedYes(c.y) && c.y < new Date().getFullYear()
            ? stat('Settled', 'Income tax for ' + c.y + ': filed and settled (you said so)', 'good')
            : stat(
                low ? "Can't tell yet" : money(paidY >= 1 ? Math.max(0, set - paidY) : set),
                // w34 (a02): a payment recorded brings it down ("Paid $3,000 · Still to pay $21,110.80")
                (noShelf && !under
                  ? 'Set aside for tax (likely low until you add shelf value)'
                  : 'Set aside for tax (about)') +
                  (paidY >= 1 && !low ? ': Paid ' + money(paidY) + ' · Still to pay' : '') +
                  // w14 (a05): Money's set-aside adds sales tax and takes off payments; this is the income tax part
                  // Anchor 12 (a05): the time span, like Money's sum and the weekly share
                  (partners() ? ', income tax for all the owners together, all of ' : ', income tax only, all of ') +
                  c.y +
                  // the payment line above is for all stores; say so when this is one store's share
                  (c.site !== 'all' && live().length > 1 ? ', this store only' : ''),
              ),
        ),
        h(
          'p',
          { class: 'small' },
          h('a', { href: '#/yearend' }, 'Year-end plan'),
          // fixp11 (p24): a past year can't be changed by moves before Dec 31 any more
          c.y < new Date().getFullYear()
            ? ': what ' + c.y + "'s income tax comes to from these numbers."
            : ': what you will owe at this pace, a monthly savings goal for the IRS, and which moves before Dec 31 really pay off.',
        ),
        c.oldCost > 0 && !low
          ? h(
              'p',
              { class: 'small oldpay' },
              'The tax estimate also takes off about ' +
                money(Math.round(c.oldCost)).replace(/\.00$/, '') +
                ' for the hours you brought in (pay and payroll taxes). It joins the year’s numbers once you log what you paid. ',
              h('a', { href: '#/expenses' }, 'Add what you paid ›'),
            )
          : null,
        c.monthsMissing.length
          ? h(
              'p',
              { class: 'small' },
              '⚠ No sales yet for ' + c.monthsMissing.map(m => m.n).join(', ') + '. ',
              h('a', { href: '#/books', onclick: toMonths }, 'Type it here ›'),
            )
          : null,
        c.shopAway && !noSales ? h('p', { class: 'small shopaway' }, A.shopElse()) : null,
        c.salesErr ? h('p', { class: 'small' }, '⚠ Shopify sales could not be read: ' + c.salesErr) : null,
        // Dec 27 (a02): the rate and the due days fold under the numbers, so Sales by month comes right after
        h(
          'details',
          { class: 'small taxratefold', open: A.booksRate ? '' : null },
          h('summary', null, 'Tax rate and due days ›'),
          h(
            'p',
            { class: 'small muted' },
            (A.payroll && A.payroll.mode() === 'salary'
              ? 'Tax figures use ' +
                Math.round(c.rate * 100) +
                '% for ' +
                A.taxState().fedTax +
                ' income tax on the profit after your salary (you are paid through payroll, so no self-employment tax).'
              : rateSay(c.rate)) + ' Ask your accountant for your own rate and change it here:',
          ),
          h(
            'form',
            {
              class: 'row',
              onsubmit: async e => {
                e.preventDefault();
                const r = +new FormData(e.target).get('r');
                if (!(r >= 0 && r <= 60)) return toast('Use a percent between 0 and 60');
                if (await saveY(c, Y => (Y.rate = r / 100))) toast('Saved');
              },
            },
            h(
              'label',
              { class: 'f' },
              'Combined tax rate (%)',
              h('input', {
                type: 'number',
                name: 'r',
                min: '0',
                max: '60',
                step: '0.5',
                value: String(Math.round(c.rate * 1000) / 10),
              }),
            ),
            h('button', { class: 'btn sm', type: 'submit' }, 'Save'),
          ),
          h(
            'p',
            { class: 'small muted' },
            // Anchor 11 (a02): the real due days (a weekend moves to Monday), the same as the table
            'Estimated tax payments for ' +
              y +
              ' are due ' +
              orJoin(taxDates(y).slice(0, 3).map(dayOf)).replace(' or ', ' and ') +
              ', and ' +
              dayOf(taxDates(y)[3]) +
              (A.taxState().noIncome ? ', ' + A.taxState().fedAnd + '.' : ' (' + A.taxState().fedAnd + ').'),
          ),
        ),
      ),
    );
    return pastC;
  }
  // zv287 F3: a typed month was lost. Each box saves on its own, one after another, onto a fresh copy of the year, so a
  // quick second edit never writes over the first. The box says "Saved" or "Not saved, try again". The page redraws
  // once all saves are done, and not while you are typing in a box.
  let monthQ = Promise.resolve(),
    monthBusy = 0;
  const monthSaid = {},
    monthLast = {},
    monthWait = {};
  // w31 (a02): each box saves about 0.4 s after the typing stops, not only on leaving it (a number typed last, then a
  // reload, was lost). A half-typed "$" waits for more.
  function typeMonth(c, site, k, el, key) {
    const id = c.y + site + k + (key && key !== 'salesTypedBy' ? key : '');
    pending[id] = { y: c.y, site, k, v: el.value, note: el.nextElementSibling };
    if (key) pending[id].key = key;
    stash();
    clearTimeout(monthWait[id]);
    monthWait[id] = setTimeout(() => {
      if (!el.isConnected || Number.isNaN(A.amt(el.value))) return;
      saveMonth(c, site, k, el.value, el.nextElementSibling, key);
    }, 400);
  }
  window.addEventListener('beforeunload', e => {
    if (monthBusy) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  function saveMonth(c, site, k, v, note, key) {
    const id = c.y + site + k + (key && key !== 'salesTypedBy' ? key : ''),
      say = (t, cls) => {
        monthSaid[id] = { t, at: Date.now() };
        if (note) {
          note.textContent = t;
          note.style.color = cls;
        }
      };
    clearTimeout(monthWait[id]);
    // Dec 27 (a02): "31,200" and "$31,200" are fine; letters are not saved
    const raw = v;
    v = A.amt(v);
    if (Number.isNaN(v)) return say('Numbers only, like 31200', 'var(--red)');
    // w31 (a02): a box saves as it is typed; leaving it then does not save the same number again
    const was = monthLast[id];
    if (was && was.v === v && Date.now() - was.at < 10e3) {
      if (pending[id] && pending[id].v === raw) {
        delete pending[id];
        stash();
      }
      return;
    }
    monthLast[id] = { v, at: Date.now() };
    monthBusy++;
    say('Saving…', 'var(--muted)');
    const run = monthQ.then(async () => {
      const Y = await DB.year(c.y);
      setTyped(Y, site, { [k]: v }, key);
      delete Y.linked;
      await DB.saveYear(c.y, Y);
      setTyped(c.Y, site, { [k]: v }, key);
    });
    monthQ = run.catch(() => {});
    run
      .then(
        () => {
          if (pending[id] && pending[id].v === raw) {
            delete pending[id];
            stash();
          }
          say('✓ Saved', 'var(--pine)');
        },
        () => {
          delete monthLast[id];
          say('Not saved, try again', 'var(--red)');
        },
      )
      .then(() => {
        if (--monthBusy) return;
        // wait a moment, so a Tab to the next box has landed before we look where you are typing
        const redraw = () => {
          if (monthBusy || !location.hash.startsWith('#/books')) return;
          const a = document.activeElement;
          if (a && a.matches && a.matches('#salesbymonth input')) {
            a.addEventListener('blur', () => setTimeout(redraw, 300), { once: true });
            liveNet(c.y).catch(() => {});
          } else A.route();
        };
        setTimeout(redraw, 300);
      });
  }
  // zv297 #4: a month typed just before the app was closed was lost (a box saves when you leave it, and closing the
  // app doesn't leave it). A box typed in and not saved yet is kept on this device, saved when the page is hidden or
  // closed, and saved again the next time the app opens if that did not finish.
  const PEND = 'ssMonthPending',
    pending = {};
  const stash = () => {
    try {
      localStorage.setItem(
        PEND,
        JSON.stringify(pending, (k, v) => (k === 'note' ? undefined : v)),
      );
    } catch (e) {}
  };
  function flushMonths() {
    Object.values(pending).forEach(x =>
      saveMonth({ y: x.y, Y: {} }, x.site, x.k, x.v, x.note && x.note.isConnected ? x.note : null, x.key),
    );
  }
  const hideFlush = () => {
    if (!Object.keys(pending).length) return;
    stash();
    flushMonths();
  };
  window.addEventListener('pagehide', hideFlush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hideFlush();
  });
  // Wave 8 (zv320 #3): with a real sign-in the owner's level comes a moment after the app opens, so the check
  // waits for it (up to a minute) instead of giving up and leaving the box empty.
  A.afterAll(() => {
    let left = {};
    try {
      left = JSON.parse(localStorage.getItem(PEND) || '{}') || {};
    } catch (e) {}
    if (!Object.keys(left).length) return;
    Object.assign(pending, left);
    let tries = 0;
    const go = () => {
      if (isOwner()) return flushMonths();
      if ((A.myRole && !A.demo) || ++tries > 60) return;
      setTimeout(go, 1000);
    };
    go();
  });
  // "Type it here" and "Type your sales by month" land on the month table (zv297 #6).
  // toStock: the same, at the first empty "Stock bought" box (wave 7, zv308 F1).
  // y: the year to land on (Dec 27, a02: links from Money for a year other than the one on Tax year)
  function toMonths(e, box, y) {
    if (e && e.preventDefault) e.preventDefault();
    box = box || 'Sales typed for';
    // anchor 19 (a02): the year asked for stays picked this session (Tax year may open on another year with data)
    if (y && (+y !== curYear() || +S().booksYear !== +y)) {
      S().booksYear = +y;
      S().booksYearAt = { y: +y, at: SESSION };
      A.save(true);
      A.booksJump = box;
      shortY = +y; // w36 (a02): a short page, the month table first
      if (location.hash === '#/books') A.route();
      else location.hash = '#/books';
      return;
    }
    const go = () => {
      const t = document.getElementById('salesbymonth');
      if (!t) return false;
      t.scrollIntoView({ block: 'start' });
      const all = [...t.querySelectorAll('input[aria-label^="' + box + '"]')],
        b = all.find(x => !x.value) || (all.length === 1 ? all[0] : null); // anchor 19: one month's box, typed or not
      if (b) b.focus({ preventScroll: true });
      return true;
    };
    if (go()) return;
    A.booksJump = box;
    shortY = curYear();
    location.hash = '#/books';
  }
  // w36 (a02): "Type them in" links land on a short Tax year page: the month table first, the rest one tap away.
  // It stays short on redraws until "Show the rest" or leaving the page.
  let shortY = null;
  window.addEventListener('hashchange', () => {
    if (!/^#\/books\/?$/.test(location.hash)) shortY = null;
  });
  // w33 (a02): Money's "Add sales by month" opened this year's page with the boxes far down. It lands on the month
  // boxes of the last full year with sales in the app; with none, last year for a store open before this year.
  async function toGrid(e) {
    if (e && e.preventDefault) e.preventDefault();
    const now = new Date().getFullYear(),
      op = openedFor(now),
      from = Math.max(now - 3, op ? +op.slice(0, 4) : now - 3);
    let y = 0;
    for (let k = now - 1; k >= from && !y; k--) {
      const c = await compute(k, 'all').catch(() => null);
      if (c && c.salesTotal > 0) y = k;
    }
    toMonths(null, null, y || (op && +op.slice(0, 4) < now ? now - 1 : now));
  }
  const toStock = e => toMonths(e, 'Stock bought for');
  // w37 (a02): a store open before this year with nothing in for last year gets "Type 2025 by month" on Money and in
  // Today's setup steps (#/books/months: just the month boxes). null: last year not added up yet (ask nothing).
  const lastYearAsk = () => {
    const y = new Date().getFullYear() - 1,
      o = openedFor(y);
    if (!o || +o.slice(0, 4) > y) return false;
    if (A.daySales && A.daySales.typed(y + '-01-01', y + 1 + '-01-01', 'all').length) return false;
    const seen = monthHadSales(y + '-01');
    return seen == null ? null : !Object.keys(salesMemo[y] || {}).some(k => salesMemo[y][k]);
  };
  // fixw35 (a05): one sentence for how stock bought counts, the same words on Money, the Weekly summary and Tax year.
  // src: compute()'s cogsSrc ('books': both shelf values; 'shopify': item costs; else every purchase counts)
  const stockSay = src =>
    src === 'unsold'
      ? 'Money and the Weekly summary count stock the day you paid for it. Tax year counts it when it sells, and nothing has sold yet.'
      : src === 'books' || src === 'shopify'
        ? 'Money and the Weekly summary count stock the day you paid for it. Tax year counts it when it sells' +
          (src === 'books'
            ? ': what you bought, less what the stock left on Dec 31 cost you.'
            : ", from Shopify's item costs.")
        : 'Money, the Weekly summary and Tax year all count stock the day you paid for it, until you count your stock on Dec 31 (what it cost you) on Tax year.';
  // wave 10: to the Jan 1 / Dec 31 shelf value boxes on Tax year
  function toShelf(e) {
    const near = document.querySelector('main .shelfnow input'),
      b = near || document.querySelector('main input[name="beg"]'),
      el = b && !b.value ? b : document.querySelector('main input[name="end"]') || b;
    if (!el) return void (A.booksShelf = true); // anchor 19: from Money, land on the boxes once Tax year is drawn
    if (e && e.preventDefault) e.preventDefault();
    el.scrollIntoView({ block: 'center' });
    el.focus();
  }
  // fixw39 (a04): "about $0 by Jan 15. Too high while supplier costs are missing." A $0 figure says why instead
  const roughSay = d =>
    d.rough == null
      ? ''
      : d.rough < 1
        ? 'Rough, from sales minus logged costs: $0' +
          (d.pastYear ? ' for ' + d.y : ' by ' + A.fmtDate(d.date)) +
          (d.roughLoss
            ? '. Your costs so far, rent included, are more than your sales.'
            : '. What you paid covers it so far.')
        : 'Rough, from sales minus logged costs: about ' +
          usd(d.rough) +
          (d.pastYear ? ' for ' + d.y : ' by ' + A.fmtDate(d.date)) +
          '. ' +
          (d.guess
            ? 'It guesses your item costs (' + d.guess.say + ') until you add what you paid suppliers.'
            : 'Too high while supplier costs are missing.');
  function whichCounts(c, site, m, own) {
    const days = A.daySales
      .typed(m.k + '-01', m.k + '-32', site)
      .filter(x => x.site === site)
      .reduce((a, x) => a + x.net, 0);
    const on = monthWins(c.Y, site, m.k);
    if (own == null || (+own <= days && !on)) return null;
    const pick = async () => {
      const Y = await DB.year(c.y);
      Y.monthWins = Object.assign({}, Y.monthWins, { [site + '|' + m.k]: !on });
      delete Y.linked;
      await DB.saveYear(c.y, Y);
      toast(on ? 'The typed days count for ' + m.n + ' now.' : 'The month total counts for ' + m.n + ' now.');
      A.route();
    };
    return h(
      'div',
      { class: 'small whichcounts' },
      on
        ? 'The month total you typed counts: ' + money(own) + '. '
        : 'You also typed ' + money(own) + ' for the whole month. Only the typed days count now. ',
      h(
        'button',
        {
          class: 'linkbtn small',
          type: 'button',
          onclick: () => pick().catch(e => toast('Not saved: ' + A.plain(e.message))),
        },
        on ? 'Count the days instead' : 'Count the month total',
      ),
    );
  }
  // Cash left for a month on Tax year: sales less stock, bills, typed costs, pay and loan payments (null: no sales)
  const netOf = m =>
    m.sales == null
      ? null
      : m.sales -
        m.invBuy -
        m.stockExtra -
        m.other -
        COSTS.reduce((a, [key]) => a + m.costs[key].counts, 0) -
        m.pay -
        m.loanPaid;
  // Dec 27 (a02): while you type down the table the redraw waits, so Cash left showed old figures (— or $0.00) until a
  // reload. It is refigured after each save, in place.
  // w31 (a02): the Total row too, so no save has to draw the table again while you type down it
  async function liveNet(y) {
    const t = document.getElementById('salesbymonth');
    if (!t) return;
    const c = await compute(y);
    c.months.forEach(m => {
      const n = netOf(m),
        td = t.querySelector('td.bknet[data-k="' + m.k + '"]');
      if (td) td.replaceChildren(n == null ? '—' : h('b', null, money(n)));
    });
    const tot = yearTot(c);
    t.querySelectorAll('tr.bktotal td[data-tot]').forEach(td =>
      td.replaceChildren(h('b', null, money(tot[td.dataset.tot] || 0))),
    );
  }
  // Typed sales are for one store. With more than one and "All locations" picked, the boxes are for this store
  // (zv297 #6: they were hidden until a store was picked); the store can be changed above the table, and the
  // Typed column says what all stores add up to, so one month is never counted in every store.
  function typeFor(c) {
    const all = siteSel() === 'all',
      ask = all && live().length > 1,
      typeSite = all ? (A.D.SITES.some(x => x.id === S().site) ? S().site : firstSite()) : siteSel();
    return { ask, typeSite, mine: typedBy(c.Y)[typeSite] || {} };
  }
  // Each column of Sales by month added up for the year (Dec 27, a02)
  function yearTot(c) {
    const { ask, typeSite, mine } = typeFor(c),
      tot = {},
      add = (k, v) => (tot[k] = (tot[k] || 0) + v);
    c.months.forEach(m => {
      const own = ask ? mine[m.k] : m.typed,
        ownTax = (typedBy(c.Y, 'taxTypedBy')[typeSite] || {})[m.k];
      add('synced', m.synced || 0);
      add('typed', m.days ? m.days.net : own != null ? +own : 0);
      add('stock', m.invBuy + m.stockExtra);
      add('tax', m.tax ? (ownTax != null ? +ownTax : m.tax.amt) : m.days && m.days.tax ? m.days.tax : 0);
      add('loan', m.loanPaid);
      add('net', netOf(m) || 0);
      COSTS.forEach(([key]) => {
        const x = m.costs[key];
        add(key, x.logged + x.counts + (key === 'payTypedBy' ? m.pay : 0));
      });
    });
    return tot;
  }
  // fixw38 (a02): one plain line that the sales boxes are before sales tax, with the store's own rate
  function beforeTaxLine(site) {
    const pct = A.daySales && A.daySales.storeTaxPct ? A.daySales.storeTaxPct(site) : null;
    if (!(pct > 0)) return h('p', { class: 'small bkbefore' }, 'Sales here = before sales tax.');
    const rung = Math.round(10000 * (1 + pct / 100));
    return h(
      'p',
      { class: 'small bkbefore' },
      'Sales here = before sales tax (e.g. ' +
        money(rung).replace(/\.00$/, '') +
        ' rung up incl. ' +
        pct +
        '% tax = $10,000 here).',
    );
  }
  function monthly(box, c) {
    const { ask, typeSite, mine } = typeFor(c);
    const ys = String(c.y),
      opened = openedFor(c.y),
      tot = yearTot(c),
      rows = c.months.map((m, i) => {
        const own = ask ? mine[m.k] : m.typed,
          id = c.y + typeSite + m.k;
        const inp = h('input', {
          type: 'text',
          inputmode: 'decimal',
          'aria-label': 'Sales typed for ' + m.n,
          value: pending[id] ? pending[id].v : own != null ? String(own) : '',
          placeholder: m.synced != null ? m.synced.toFixed(2) : '',
          style: 'width:6.5rem;min-width:6.5rem',
          oninput: e => typeMonth(c, typeSite, m.k, e.target),
          onchange: e => saveMonth(c, typeSite, m.k, e.target.value, e.target.nextElementSibling),
        });
        const said = monthSaid[c.y + typeSite + m.k],
          note = h(
            'span',
            { class: 'small monthsave', 'aria-live': 'polite', style: 'display:block;min-height:1.6em' },
            said && Date.now() - said.at < 120000 ? said.t : '',
          );
        if (said) note.style.color = said.t === '✓ Saved' ? 'var(--pine)' : 'var(--red)';
        // Wave 7 (zv308 F1, F2): stock bought and sales tax typed for the month, the same way as its sales
        const box2 = (key, label, val, ph) => {
          const id2 = id + key,
            said2 = monthSaid[id2],
            n2 = h(
              'span',
              { class: 'small monthsave', 'aria-live': 'polite', style: 'display:block;min-height:1.6em' },
              said2 && Date.now() - said2.at < 120000 ? said2.t : '',
            );
          if (said2) n2.style.color = said2.t === '✓ Saved' ? 'var(--pine)' : 'var(--red)';
          return [
            h('input', {
              type: 'text',
              inputmode: 'decimal',
              'aria-label': label + ' ' + m.n,
              value: pending[id2] ? pending[id2].v : val != null ? String(val) : '',
              placeholder: ph || '',
              style: 'width:6.5rem;min-width:6.5rem',
              oninput: e => typeMonth(c, typeSite, m.k, e.target, key),
              onchange: e => saveMonth(c, typeSite, m.k, e.target.value, e.target.nextElementSibling, key),
            }),
            n2,
          ];
        };
        const ownStock = (typedBy(c.Y, 'stockTypedBy')[typeSite] || {})[m.k],
          ownTax = (typedBy(c.Y, 'taxTypedBy')[typeSite] || {})[m.k],
          hasTyped = own != null && !m.days;
        const net = netOf(m);
        // Dec 27 (a02): a month before the store opened, with nothing in it, is not typed in
        const empty =
          m.sales == null &&
          !m.invBuy &&
          !m.pay &&
          !m.loanPaid &&
          ownStock == null &&
          ownTax == null &&
          COSTS.every(([key]) => m.costs[key].typed == null && !m.costs[key].logged);
        if (opened && m.k < opened.slice(0, 7) && empty)
          return h(
            'tr',
            { class: 'bkpre' },
            h('td', null, m.n),
            h('td', { colspan: '9', class: 'small muted' }, 'Before you opened'),
          );
        // wave 9 (zv328 #2): rent, payroll and other bills typed by the month; a blank one says "not entered"
        const costBox = ([key, label]) => {
          const x = m.costs[key],
            mineC = (typedBy(c.Y, key)[typeSite] || {})[m.k],
            clock = key === 'payTypedBy' && m.pay > 0;
          // fixw38 (a02): an empty month copies last month's Rent, Payroll or Other bills in one tap
          const pm = c.months[i - 1],
            px = pm && pm.costs[key],
            prevV = pm ? ((typedBy(c.Y, key)[typeSite] || {})[pm.k] ?? (px && px.logged) ?? null) : null,
            cell = box2(key, label + ' for', mineC, x.logged || clock ? '' : 'not entered'),
            same =
              prevV > 0 && mineC == null && !x.logged && !clock
                ? h(
                    'button',
                    {
                      type: 'button',
                      class: 'linkbtn small bksame',
                      'aria-label': 'Same ' + label + ' as last month for ' + m.n,
                      onclick: e => {
                        cell[0].value = String(+prevV);
                        saveMonth(c, typeSite, m.k, String(+prevV), cell[1], key);
                        e.target.remove();
                      },
                    },
                    'Same as last month',
                  )
                : null;
          return h(
            'td',
            null,
            cell,
            same,
            // wave 12 (a05): the same pay from the time clock as Money, so the month's pay is never left out
            clock
              ? h(
                  'div',
                  { class: 'small muted' },
                  h('a', { href: '#/timesheets' }, 'Time clock: about ' + money(m.pay)),
                  mineC != null ? ', so the box is not counted' : '',
                  // Dec 27 (a05): an open clock-in from an earlier day counts 0 h until it is fixed
                  A.missedText && A.missedText(m.k + '-01', m.k + '-31')
                    ? '. ' + A.missedText(m.k + '-01', m.k + '-31')
                    : '',
                )
              : null,
            x.logged
              ? h(
                  'div',
                  { class: 'small muted' },
                  h('a', { href: '#/expenses' }, 'In Expenses: ' + money(x.logged)),
                  x.typed != null ? ', so the box is not counted' : '',
                )
              : null,
          );
        };
        return h(
          'tr',
          null,
          h('td', null, m.n),
          h(
            'td',
            null,
            m.synced != null ? money(m.synced) : '—',
            m.partial ? h('div', { class: 'small muted' }, 'from ' + A.fmtDate(m.partial)) : null,
          ),
          h(
            'td',
            null,
            m.days
              ? [
                  h('a', { href: '#/sales' }, money(m.days.net)),
                  h(
                    'div',
                    { class: 'small muted' },
                    m.days.n +
                      (m.days.n === 1 ? ' day' : ' days') +
                      (A.registerKind && A.registerKind() === 'none' ? ' rung up or typed' : ' typed') +
                      (m.synced != null ? ', added to synced' : ''),
                  ),
                  whichCounts(c, typeSite, m, mine[m.k]),
                ]
              : [
                  inp,
                  note,
                  ask && m.typed != null && m.typed !== own
                    ? h('div', { class: 'small muted' }, 'All stores: ' + money(m.typed))
                    : null,
                ],
          ),
          h(
            'td',
            null,
            box2('stockTypedBy', 'Stock bought for', ownStock, m.invBuy ? m.invBuy.toFixed(2) : ''),
            m.invBuy ? h('div', { class: 'small muted' }, 'In Expenses: ' + money(m.invBuy)) : null,
          ),
          h(
            'td',
            null,
            // Dec 27 (a02): the box and its hint line are always there, so a save never moves the next box
            !m.days || hasTyped || ownTax != null
              ? [
                  box2('taxTypedBy', 'Sales tax for', ownTax, m.tax && m.tax.est ? m.tax.amt.toFixed(2) : ''),
                  h(
                    'div',
                    { class: 'small muted', style: 'min-height:1.6em;white-space:nowrap' },
                    m.tax && m.tax.est && ownTax == null
                      ? 'About ' + money(m.tax.amt)
                      : m.tax && m.tax.unknown && ownTax == null
                        ? 'No rate: type it'
                        : '',
                  ),
                ]
              : m.days.tax
                ? money(m.days.tax)
                : '—',
          ),
          ...COSTS.map(costBox),
          // wave 8 (zv320 #7): loan payments are not typed here; they come from Loans and capital
          h('td', null, h('a', { href: '#/loans', title: 'Add these in Loans and capital' }, money(m.loanPaid))),
          h('td', { class: 'bknet', 'data-k': m.k }, net == null ? '—' : h('b', null, money(net))),
        );
      });
    const fi = h('input', { type: 'file', accept: '.csv,text/csv', 'aria-label': 'Shopify sales report CSV' });
    fi.addEventListener('change', async () => {
      const f = fi.files[0];
      if (!f) return;
      try {
        const got = shopifyMonths(await f.text(), ys);
        const n = Object.keys(got).length;
        if (!n) throw new Error('No ' + ys + ' months with a Net sales column found in that file.');
        if (
          await saveY(c, Y => {
            setTyped(Y, typeSite, got);
          })
        )
          toast(n + ' months imported');
      } catch (e) {
        toast(e.message);
      }
    });
    // Wave 8 (zv320 #1): the year sits in the heading, so last year's months never go into this year by mistake.
    // Dec 27 (a02): one year picker on the page (the Tax year box at the top); the heading names the year and links to it
    const yearPick = h(
      'a',
      {
        href: '#/books',
        class: 'small bkyearlink',
        onclick: e => {
          const el = document.querySelector('main select.bkyear');
          if (!el) return;
          e.preventDefault();
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        },
      },
      'Change year ›',
    );
    // w33 (a02): the "why" words fold under the table, so the boxes come right after the year
    const whyShop = h(
      'p',
      { class: 'small muted' },
      c.shopOn
        ? 'Synced: Shopify sales after discounts, before sales tax, since the sync started. Typed: your own number for a month, used instead of Synced. Days typed on Today\'s sales add up here by themselves (they count only for days Shopify does not have). For months before the sync, or to match Shopify exactly with returns, use Shopify Analytics > Reports > "Sales over time" by month, export it, and import it here.'
        : "Days typed on Today's sales add up here by themselves. Typed: a whole month's sales (before sales tax) from your register or pad, for months with no days typed. It is used first.",
    );
    const cd = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Sales by month for ' + c.y),
      otherYear(c.y),
      // anchor 19 (a01): "Not open yet" in Quick start: no opening day is made up
      notOpenYet() && c.y >= new Date().getFullYear()
        ? h('p', { class: 'small msg bknotopen' }, 'Not open yet. The count for the year starts on your first sale.')
        : null,
      // w33 (a02): the year in big type right above the boxes, with Change year next to it
      h(
        'p',
        { class: 'bkbigyear' },
        h('b', { style: 'font-size:1.8rem;line-height:1.1;margin-right:.5rem' }, String(c.y)),
        yearPick,
      ),
      h('p', { class: 'small' }, 'Check the year first. These boxes are for ' + c.y + '.'),
      beforeTaxLine(typeSite),
      ask
        ? h(
            'label',
            { class: 'f' },
            'The boxes are for this store',
            h(
              'select',
              {
                onchange: e => {
                  if (!e.target.value) return;
                  S().booksSite = e.target.value;
                  A.save(true);
                  A.route();
                },
              },
              live().map(x =>
                h('option', { value: x.id, selected: x.id === typeSite ? '' : null }, A.setupOf(x.id).name),
              ),
            ),
          )
        : null,
      sideHint(
        tbl(
          [
            'Month',
            'Synced',
            'Typed (used first)', // anchor 19 (a03): "wins" was jargon
            'Stock bought',
            'Sales tax',
            'Rent',
            'Payroll',
            'Other bills',
            'Loan payments',
            ask ? 'Cash left, all stores' : 'Cash left',
          ],
          // Dec 27 (a02): each column added up for the year, under the months
          rows.concat(
            h(
              'tr',
              { class: 'bktotal' },
              h('th', { scope: 'row' }, 'Total ' + c.y),
              ...['synced', 'typed', 'stock', 'tax', ...COSTS.map(([key]) => key), 'loan', 'net'].map(k =>
                h('td', { 'data-tot': k }, h('b', null, money(tot[k] || 0))),
              ),
            ),
          ),
        ),
        'Loan payments and Cash left',
      ),
      // w30 (a02): a past year's months typed: its sales tax may still need a payment answer (Money's question)
      c.y < +isoDay(new Date()).slice(0, 4) && A.daySales && A.daySales.yrAsk && A.daySales.yrAsk(c.y)
        ? h(
            'p',
            { class: 'small bkstask' },
            h(
              'a',
              { href: '#/money/stbefore' },
              'Did you pay sales tax for ' +
                ({ month: 'these months', year: 'this year', half: 'these half-years' }[A.daySales.stFreq()] ||
                  'these quarters') +
                '? ›',
            ),
          )
        : null,
      // Anchor 2 (a05): Money shows one store, so its "Left" differs by the other stores' spending
      ask
        ? h(
            'p',
            { class: 'small muted leftscope' },
            'Cash left adds up all stores. Money shows one store. ',
            h(
              'button',
              {
                class: 'linkbtn small',
                type: 'button',
                onclick: () => {
                  S().booksSite = typeSite;
                  A.save(true);
                  A.route();
                },
              },
              'Show ' + A.setupOf(typeSite).name + ' only',
            ),
          )
        : null,
      // w33 (a02): what each column means, folded under the boxes
      h(
        'details',
        { class: 'small bkwhy' },
        h('summary', null, 'Why? ›'),
        whyShop,
        h(
          'p',
          { class: 'small muted' },
          // anchor 19 (a04): a café or restaurant buys food it cooks, not things to resell
          'Stock bought: what you paid suppliers that month for ' +
            (A.words && A.words().kind === 'food' ? 'food you cook and sell' : 'things you resell') +
            '. Bills already in Expenses count toward it. Sales tax: what you collected that month. Left empty, the app uses your store\'s rate ("About $…"), or says "No rate" until you set one on Money.',
        ),
        h(
          'p',
          { class: 'small muted monthwhere' },
          'Rent, Payroll and Other bills: type a month total for months before you used the app. A month with that kind of bill in ',
          h('a', { href: '#/expenses' }, 'Expenses'),
          ' (or, for payroll, pay from the time clock) counts those instead, so nothing counts twice. A blank box is "not entered", not $0. Loan payments are not typed here: log them in ',
          h('a', { href: '#/loans' }, 'Loans and capital'),
          '. Tap a number to go there.',
        ),
        h(
          'p',
          { class: 'small muted' },
          'Sales tax you collect is not your income: ' +
            (c.shopOn
              ? 'Shopify keeps it out of these numbers'
              : "it is kept out of these numbers (Today's sales takes it off)") +
            ', and you pay it to ' +
            (A.taxState().wi ? 'the Wisconsin Department of Revenue' : "your state's tax department") +
            '. Shipping you charge customers is income; add it if it is not in your ' +
            (c.shopOn ? 'Net sales.' : 'sales.'),
        ),
      ),
      ...covMoved(c.y, c.site)
        .slice(0, 3)
        .map(x => h('p', { class: 'small covnote' }, covSay(x))),
      ask || !c.shopOn
        ? null
        : h('div', { class: 'row' }, h('label', { class: 'f' }, 'Import Shopify "Sales over time" (.csv)', fi)),
      c.salesTaxTyped
        ? h(
            'p',
            null,
            h('b', null, 'Sales tax collected ' + c.y + ': ' + money(c.salesTaxTyped)),
            (c.taxEst ? ' (some months worked out at your rate)' : '') +
              (c.taxUnknown ? ' Some months have no sales tax and no rate to work it out, so this is too low.' : '') +
              ". It is the state's money: keep it aside and pay it when due.",
          )
        : null,
    );
    cd.id = 'salesbymonth';
    box.append(cd);
    if (A.booksRate) {
      A.booksRate = false;
      setTimeout(() => toRate(), 300);
    }
    if (A.booksShelf) {
      A.booksShelf = false;
      setTimeout(() => toShelf(), 300);
    }
    if (A.booksJump) {
      const b = A.booksJump === 'months' ? null : A.booksJump;
      A.booksJump = null;
      setTimeout(() => toMonths(null, b), 0);
    }
  }
  function shopifyMonths(text, ys) {
    const rows = text
      .replace(/^\ufeff/, '')
      .split(/\r?\n/)
      .filter(Boolean)
      .map(l => {
        const out = [];
        let cell = '',
          q = false;
        for (let i = 0; i < l.length; i++) {
          const ch = l[i];
          if (q) {
            if (ch === '"') {
              if (l[i + 1] === '"') {
                cell += '"';
                i++;
              } else q = false;
            } else cell += ch;
          } else if (ch === '"') q = true;
          else if (ch === ',') {
            out.push(cell);
            cell = '';
          } else cell += ch;
        }
        out.push(cell);
        return out;
      });
    if (rows.length < 2) return {};
    const hd = rows[0].map(x => x.trim().toLowerCase()),
      iD = hd.findIndex(x => /^(month|day|date)$/.test(x) || /^(month|day|date)\b/.test(x)),
      iN = hd.findIndex(x => /net sales/.test(x));
    if (iD < 0 || iN < 0) return {};
    const out = {},
      MN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    rows.slice(1).forEach(r => {
      const d = String(r[iD] || '').trim(),
        n = parseFloat(String(r[iN] || '').replace(/[$,]/g, ''));
      if (isNaN(n)) return;
      let k = (d.match(/^(\d{4})-(\d{2})/) || [])[0];
      if (!k) {
        const m = d.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/);
        if (m && MN[m[1].toLowerCase()]) k = m[2] + '-' + String(MN[m[1].toLowerCase()]).padStart(2, '0');
      }
      if (!k) {
        const m = d.match(/^(\d{1,2})\/\d{1,2}\/(\d{4})/);
        if (m) k = m[2] + '-' + m[1].padStart(2, '0');
      }
      if (k && k.startsWith(ys)) out[k] = Math.round(((out[k] || 0) + n) * 100) / 100;
    });
    return out;
  }

  // Wave 10 (zv333 #9): inventory numbers typed but not saved yet, kept across a redraw of the screen (a sync or the
  // year's numbers arriving), so Save keeps what was typed. Cleared once saved.
  const invDraft = {};
  const keepDraft = (key, el) => {
    if (invDraft[key] != null) el.value = invDraft[key];
    el.addEventListener('input', () => (invDraft[key] = el.value));
    return el;
  };
  function cogsCard(box, c) {
    const y = c.y;
    const inp = (name, val, label) =>
      h(
        'label',
        { class: 'f' },
        label,
        keepDraft(
          y + name,
          h('input', { type: 'number', name, step: '0.01', min: '0', value: val != null ? String(val) : '' }),
        ),
      );
    const f = h(
      'form',
      {
        class: 'row',
        onsubmit: async e => {
          e.preventDefault();
          const d = new FormData(f),
            b = d.get('beg'),
            en = d.get('end');
          if (
            await saveY(c, Y => {
              Y.begInv = b === '' ? null : +b;
              Y.endInv = en === '' ? null : +en;
              delete invDraft[y + 'beg'];
              delete invDraft[y + 'end'];
            })
          )
            toast('Saved');
        },
      },
      inp(
        'beg',
        c.Y.begInv,
        'Inventory Jan 1' +
          (c.beg && c.beg.opened ? ': ' + c.beg.src : c.shopOn ? ' (blank = automatic)' : ', at cost'),
      ),
      inp('end', c.Y.endInv, 'Inventory Dec 31' + (c.shopOn ? ' (blank = automatic)' : ', at cost (your count)')),
      h('button', { class: 'btn sm', type: 'submit' }, 'Save'),
    );
    const row = (l, v, note) =>
      h(
        'tr',
        null,
        h('td', null, l),
        h('td', null, v == null ? '—' : money(v)),
        h('td', { class: 'small muted' }, note || ''),
      );
    box.append(
      card(
        'Cost of goods sold (inventory)',
        h(
          'p',
          { class: 'small muted' },
          (A.words && !A.words().isBook ? 'Products' : 'Books') +
            ' and other stock you resell are not written off when you buy them. They count when they sell. The tax return figures it as: inventory at the start of the year, plus what you bought, minus what is left at the end.',
        ),
        tbl(
          ['', y, 'Where it comes from'],
          [
            row(
              'Inventory Jan 1',
              c.beg && c.beg.v,
              c.beg
                ? c.beg.prev
                  ? [
                      c.beg.src + ' · ',
                      h(
                        'button',
                        {
                          class: 'linkbtn small begchange',
                          type: 'button',
                          onclick: () => {
                            const i = document.querySelector('main input[name="beg"]');
                            if (i) (i.scrollIntoView({ block: 'center' }), i.focus());
                          },
                        },
                        'Change',
                      ),
                    ]
                  : c.beg.src
                : c.shopOn
                  ? "Not recorded yet. Type last Dec 31's value, or it fills itself from now on."
                  : "Not recorded yet. Type last Dec 31's stock count at cost.",
            ),
            row(
              '+ Inventory bought',
              c.purchases,
              // w23 (a02): with no inventory expenses, "Expenses marked … plus $165,000 more" misread: say where it is from
              (c.stockTyped && c.purchases + (c.promo || 0) - c.stockTyped < 0.005
                ? 'Typed as Stock bought by month (Sales by month)'
                : 'Expenses marked Inventory purchases' +
                  (A.words().kind === 'food' ? ' or Food and ingredients' : '') +
                  ' (Receiving adds these)' +
                  (c.stockTyped ? ', plus ' + money(c.stockTyped) + ' more typed as Stock bought by month' : '')) +
                (c.promo
                  ? ', minus ' +
                    money(c.promo) +
                    ' of stock given away to promote the store (counted as advertising instead)'
                  : ''),
            ),
            row(
              '− Inventory Dec 31',
              c.end && c.end.v,
              c.end
                ? c.end.src
                : c.shopOn
                  ? 'Recorded automatically on Dec 31 from Shopify'
                  : 'Not recorded yet. Count the stock around Dec 31 and type the total at cost below.',
            ),
            h(
              'tr',
              null,
              h('td', null, h('b', null, '= Cost of goods sold')),
              h('td', null, h('b', null, money(c.cogs))),
              h(
                'td',
                { class: 'small muted' },
                c.cogsSrc === 'books'
                  ? c.end.soFar
                    ? 'So far: the year is not over'
                    : 'Schedule C, Part III, line 42'
                  : c.cogsSrc === 'unsold'
                    ? 'Nothing has sold yet. Stock you bought counts when it sells.'
                    : c.cogsSrc === 'shopify'
                      ? 'Estimate from Shopify costs of what sold, until both inventory values are in'
                      : 'Only purchases so far: add the inventory values',
              ),
            ),
          ],
        ),
        c.shopCovered
          ? h(
              'p',
              { class: 'small muted' },
              'Check: Shopify says the items sold since the sync started cost ' +
                money(c.shopCogs) +
                ' (margin ' +
                pct(c.shopCovered - c.shopCogs, c.shopCovered) +
                ' on lines that have a cost). A big gap from the line above usually means purchases not logged, missing costs in Shopify, or stock lost.',
            )
          : null,
        c.loss
          ? h(
              'p',
              { class: 'small muted' },
              'Damaged, stolen or expired stock this year: ' +
                money(c.loss) +
                ' at cost. It is already inside cost of goods sold (it is not on the shelf at the end), so it is not counted twice.',
            )
          : null,
        f,
        h(
          'div',
          { class: 'row' },
          !c.shopOn
            ? null
            : h(
                'button',
                {
                  class: 'btn ghost sm',
                  type: 'button',
                  onclick: async () => {
                    try {
                      const r = await DB.snapshot();
                      toast(
                        'Recorded: ' +
                          money(+r.value_cost) +
                          ' at cost' +
                          (r.no_cost ? ' (' + r.no_cost + ' items have no cost)' : ''),
                      );
                      A.route();
                    } catch (e) {
                      toast(e.message || String(e));
                    }
                  },
                },
                'Record stock value now (from Shopify)',
              ),
          h('a', { class: 'btn ghost sm', href: '#/count' }, 'Do a physical count'),
        ),
        h('details', null, h('summary', null, 'Type a counted value'), countForm(c)),
        h(
          'p',
          { class: 'small muted' },
          c.shopOn
            ? 'The app records the stock value from Shopify at the end of every month by itself. A physical count around Dec 31 is best: type its total at cost here and it is used instead.'
            : 'With no Shopify, nothing records the stock by itself. 1. Count the shelves around Dec 31. 2. Add up the cost of what you counted. 3. Type that total here.',
        ),
      ),
    );
  }
  // w23 (a02): one stock figure for the year end. A count dated Dec 31 goes into the Inventory Dec 31 box above (the
  // two boxes disagreed); a count on another day is kept as the latest value until Dec 31 has one.
  function countForm(c) {
    const end = c.y + '-12-31';
    const f = h(
      'form',
      { class: 'row' },
      h(
        'label',
        { class: 'f' },
        'Date',
        keepDraft('countD', h('input', { type: 'date', name: 'd', value: curYear() + '-12-31', required: true })),
      ),
      h(
        'label',
        { class: 'f' },
        'Total at cost ($)',
        keepDraft('countV', h('input', { type: 'number', name: 'v', step: '0.01', min: '0', required: true })),
      ),
      h('button', { class: 'btn sm', type: 'submit' }, 'Save count'),
      h(
        'p',
        { class: 'small muted invone' },
        c.Y.endInv != null
          ? 'Inventory Dec 31 is ' + money(+c.Y.endInv) + ' (the box above). A Dec 31 count here replaces it.'
          : 'A Dec 31 count fills the Inventory Dec 31 box above. A count on another day is kept as the latest value.',
      ),
    );
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const d = new FormData(f);
      if (String(d.get('d')) === end) {
        const v = +d.get('v');
        if (await saveY(c, Y => (Y.endInv = v))) {
          delete invDraft.countD;
          delete invDraft.countV;
          delete invDraft[c.y + 'end'];
          toast('Saved as Inventory Dec 31, ' + c.y + ' (the box above)');
        }
        return;
      }
      try {
        await DB.addCount(String(d.get('d')), +d.get('v'), 'Physical count');
        delete invDraft.countD;
        delete invDraft.countV;
        toast('Count saved');
        A.route();
      } catch (err) {
        toast(err.message);
      }
    });
    return f;
  }

  // An LLC with two or more owners is taxed as a partnership: it files Form 1065 and pays no income tax itself; each
  // owner reports their share on their own return (irs.gov "Limited liability company" and "Partnerships", Jan 1, 2027).
  // No owner's share is stored, so the tax is never split here, only named as all the owners' together.
  const partners = () => {
    try {
      return !!(window.SSDuties && window.SSDuties.ctx().multi);
    } catch (e) {
      return false;
    }
  };
  const partnerNote = () =>
    partners()
      ? h(
          'p',
          { class: 'msg small partnernote' },
          h('b', null, 'Two or more owners: '),
          'the business files Form 1065 and pays no income tax itself. Each owner reports their share of the profit on their own return and pays their own tax. Income tax figures here are for all the owners together, at one rate, so yours is only your share. ',
          h(
            'a',
            { href: 'https://www.irs.gov/businesses/partnerships', target: '_blank', rel: 'noopener' },
            'IRS: Partnerships ›',
          ),
        )
      : null;
  function linesCard(box, c) {
    const many = partners();
    const order = LINE_ORDER,
      rows = order
        .filter(l => c.lines[l])
        .map(l =>
          h(
            'tr',
            null,
            many ? null : h('td', null, l),
            h('td', null, LINES[l]),
            h('td', null, money(c.lines[l])),
            many ? null : h('td', null, money(c.lines[l] * c.rate)),
          ),
        );
    box.append(
      card(
        many ? 'Write-offs by kind (for Form 1065)' : 'Write-offs by tax line (Schedule C)',
        rows.length
          ? tbl(
              many ? ['What', 'Counts'] : ['Line', 'What', 'Counts', 'Saves about'],
              rows.concat([
                h(
                  'tr',
                  null,
                  many ? null : h('td', null, ''),
                  h('td', null, h('b', null, 'Total')),
                  h('td', null, h('b', null, money(c.deductions))),
                  many ? null : h('td', null, h('b', null, money(c.deductions * c.rate))),
                ),
              ]),
            )
          : h('p', { class: 'muted' }, 'Nothing logged for ' + c.y + ' yet.'),
        h(
          'ul',
          { class: 'small muted' },
          c.loanInt
            ? h(
                'li',
                null,
                (many ? 'Interest: ' : 'Line 16b: ') +
                  money(c.loanInt) +
                  ' of loan interest and Shopify Capital fees paid this year. The ' +
                  money(c.loanPrin) +
                  ' of principal paid back does not count. ',
                h('a', { href: '#/loans' }, 'Loans'),
              )
            : null,
          c.mile
            ? h(
                'li',
                null,
                (many ? 'Vehicle costs include ' : 'Line 9 includes ') +
                  c.miles.toFixed(1) +
                  ' business miles at ' +
                  A.mileRateText(c.y) +
                  ' (' +
                  A.mileRateSays(c.y) +
                  ').',
              )
            : null,
          c.office
            ? h(
                'li',
                null,
                (many ? 'H' : 'Line 30: h') + 'ome office, simplified method, ' + Math.min(c.sq, 300) + ' sq ft × $5.',
              )
            : null,
          c.promo
            ? h(
                'li',
                null,
                (many ? 'Advertising includes ' : 'Line 8 includes ') +
                  money(c.promo) +
                  ' of stock given away to promote the store (at cost).',
              )
            : null,
          c.charity
            ? h(
                'li',
                null,
                money(c.charity) +
                  " of stock went to charities. Stock you bought this year and gave away stays in cost of goods sold, with no separate charity gift. Stock you already had on Jan 1 is different: take it out of your starting inventory. It may count only as a personal charity gift, at its cost or its value, whichever is less. You can't count it both ways. Keep the charity's letter for gifts of $250 or more. Tell your accountant which is which.",
              )
            : null,
          h(
            'li',
            null,
            many
              ? 'Owner draws and personal spending never count. Your accountant puts these on the lines of Form 1065.'
              : 'Your own pay (owner draws) and personal spending never count. If the LLC has more than one owner or is taxed as an S corporation, the lines differ; your accountant maps them.',
          ),
        ),
        c.vehicleBoth
          ? h(
              'p',
              { class: 'small' },
              '⚠ You have both mileage and actual vehicle costs. For one vehicle you use one or the other, not both.',
            )
          : null,
      ),
    );
  }
  function building(box, c) {
    const by = {};
    c.exp.filter(x => BUILDING.includes(x.cat)).forEach(x => (by[x.cat] = (by[x.cat] || 0) + +x.amt));
    // w15 (a02): rent typed by month on this screen counts here too, as it does in the profit
    const rentT = c.months.reduce((a, m) => a + m.costs.rentTypedBy.counts, 0);
    if (rentT) by['Rent or mortgage'] = (by['Rent or mortgage'] || 0) + rentT;
    const bdep = c.dep
      .filter(d => ['building', 'systems', 'improvement'].includes(d.a.class))
      .reduce((a, d) => a + d.fed, 0);
    // Anchor 11 (a02): per month is per month open, not the year / 12 (rent is paid for the whole first month)
    const total = Object.values(by).reduce((a, v) => a + v, 0) + bdep,
      monthsIn = monthsOpen(c.y, true),
      part = monthsIn < (c.y < new Date().getFullYear() ? 12 : new Date().getMonth() + 1);
    // Rent and utilities come every month: with only December typed, $1,850 is $1,850 a month, not $370 over five
    const typedMs = k => {
        if (!['Rent or mortgage', 'Utilities'].includes(k)) return 0;
        const ms = new Set(c.exp.filter(x => x.cat === k && +x.amt > 0).map(covK));
        if (k === 'Rent or mortgage') c.months.forEach(m => m.costs.rentTypedBy.counts > 0 && ms.add(m.k));
        return ms.size && ms.size < monthsIn ? ms.size : 0;
      },
      perMo = (k, v) => v / (typedMs(k) || monthsIn),
      totalMo = Object.entries(by).reduce((a, [k, v]) => a + perMo(k, v), 0) + bdep / monthsIn;
    const rows = Object.entries(by)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) =>
        h(
          'tr',
          null,
          h('td', null, k),
          h('td', null, money(v)),
          h('td', null, money(perMo(k, v))),
          h(
            'td',
            { class: 'small muted' },
            (typedMs(k) ? 'Only ' + typedMs(k) + (typedMs(k) === 1 ? ' month' : ' months') + ' typed. ' : '') +
              (rule(k).how === 'check' ? 'Check: ' + rule(k).why : ''),
          ),
        ),
      );
    if (bdep)
      rows.push(
        h(
          'tr',
          null,
          h('td', null, 'Building and improvement depreciation'),
          h('td', null, money(bdep)),
          h('td', null, money(bdep / monthsIn)),
          h('td', { class: 'small muted' }, 'From the Equipment list'),
        ),
      );
    box.append(
      card(
        'Building, property, utilities and upkeep',
        rows.length
          ? tbl(
              ['', c.y + ' so far', part ? 'Per month (' + monthsIn + ' months open)' : 'Per month', ''],
              rows.concat([
                h(
                  'tr',
                  null,
                  h('td', null, h('b', null, 'Total')),
                  h('td', null, h('b', null, money(total))),
                  h('td', null, h('b', null, money(totalMo))),
                  h('td', null, ''),
                ),
              ]),
            )
          : h(
              'p',
              { class: 'muted' },
              'No building costs logged for ' +
                c.y +
                ' yet. Log rent or mortgage interest, property taxes, utilities, insurance, repairs and upkeep in Expenses.',
            ),
        h(
          'ul',
          { class: 'small muted' },
          h(
            'li',
            null,
            'Repairs and upkeep count now. Improvements (new roof, remodel, new heating) go on the Equipment list.',
          ),
          h(
            'li',
            null,
            "If you own the building: mortgage interest and property taxes count, the payment's principal does not, and the building is depreciated over 39 years (not the land).",
          ),
          h(
            'li',
            null,
            'If part of the building is your home or a separate rental (like upstairs rooms), split utilities and upkeep by the share each part uses, or pick that location above.',
          ),
        ),
      ),
    );
  }
  function burn(box, c) {
    const now = isoDay(new Date()).slice(0, 7),
      // w15 (a02): the same month totals the profit uses: stock and bills typed by month count with Expenses
      typedC = m => COSTS.reduce((a, [key]) => a + m.costs[key].counts, 0),
      done = c.months
        .filter(m => m.k < now && (m.sales != null || m.invBuy || m.other || m.loanPaid || m.stockExtra || typedC(m)))
        .slice(-3);
    if (!done.length) {
      box.append(
        card(
          'Monthly burn rate',
          h(
            'p',
            { class: 'muted' },
            'Once a full month of ' + c.y + ' has sales and expenses, the burn rate shows here.',
          ),
        ),
      );
      return;
    }
    const avg = f => done.reduce((a, m) => a + f(m), 0) / done.length;
    const sales = avg(m => m.sales || 0),
      stock = avg(m => m.invBuy + (m.stockExtra || 0)),
      other = avg(m => m.other + m.pay + typedC(m)),
      draws = avg(m => m.draws),
      debt = avg(m => m.loanPaid);
    const margin = c.shopCovered ? (c.shopCovered - c.shopCogs) / c.shopCovered : null,
      fixed = other;
    // fixp13 (p28): owner draws are left out of the burn: one $24,000 December draw read as losing $3,801 a month
    const left = sales - stock - other - debt,
      drawSum = done.reduce((a, m) => a + (m.draws || 0), 0);
    const cashIn = c.Y.cash != null ? +c.Y.cash : null;
    box.append(
      card(
        'Monthly burn rate',
        h(
          'p',
          { class: 'small muted' },
          'Average of ' +
            done.map(m => m.n).join(', ') +
            '.' +
            (drawSum >= 0.01
              ? ' Owner draws in those months: ' + money(drawSum) + ' (left out: you pick when to take them).'
              : ''),
        ),
        h(
          'div',
          { class: 'grid g3' },
          stat(money(other), 'Running costs per month (rent, utilities, pay, everything but stock)'),
          stat(money(stock), 'Stock bought per month'),
          debt ? stat(money(debt), 'Loan and Shopify Capital payments per month') : null,
          stat(money(sales), 'Sales per month'),
          stat(
            money(left),
            'Cash left per month' + (draws ? ', before owner draws' : ''),
            left >= 0 ? 'good' : 'warnc',
          ),
          margin != null
            ? stat(
                money(fixed / Math.max(margin, 0.01)),
                'Sales needed to break even (at ' + pct(margin, 1) + ' margin)',
              )
            : null,
          cashIn != null && left < 0
            ? stat(
                (cashIn / -left).toFixed(1) + ' months',
                'Until ' + money(cashIn) + ' runs out at this rate',
                'warnc',
              )
            : null,
        ),
        h(
          'form',
          {
            class: 'row',
            onsubmit: async e => {
              e.preventDefault();
              const v = new FormData(e.target).get('c');
              if (await saveY(c, Y => (Y.cash = v === '' ? null : +v))) toast('Saved');
            },
          },
          h(
            'label',
            { class: 'f' },
            'Cash in the business account now (optional, for runway)',
            h('input', {
              type: 'number',
              name: 'c',
              step: '0.01',
              min: '0',
              value: cashIn != null ? String(cashIn) : '',
            }),
          ),
          h('button', { class: 'btn sm', type: 'submit' }, 'Save'),
        ),
      ),
    );
  }
  // fixp12 (p28 #2): who needs a 1099-NEC for year y ([payee, amount] lists), for Tax year and Year-end for your accountant
  function nec1099(y) {
    const L = yr(y),
      ys = String(y);
    const payees = {};
    (S().exp || [])
      .filter(
        x =>
          x.date &&
          x.date.startsWith(ys) &&
          counted(x) &&
          [
            'Contract labor',
            'Professional fees',
            'Repairs',
            'Building repairs and upkeep',
            'Cleaning and janitorial',
          ].includes(x.cat) &&
          /card/i.test(x.pay || '') === false,
      )
      .forEach(x => {
        const p = (x.payee || x.note || '').trim();
        if (p) payees[p] = (payees[p] || 0) + +x.amt;
      });
    return {
      fed: Object.entries(payees).filter(([, v]) => v >= L.nec),
      wi: Object.entries(payees).filter(([, v]) => v >= WI_NEC && v < L.nec),
    };
  }
  function limits(box, c) {
    const y = c.y,
      L = yr(y),
      { fed, wi } = nec1099(y);
    const big = c.rows.filter(r => r.note && /add it to the Equipment list/.test(r.note)).length;
    const row = (what, lim, you) =>
      h('tr', null, h('td', null, what), h('td', null, lim), h('td', { class: 'small' }, you || ''));
    box.append(
      card(
        y + ' limits and rules',
        tbl(
          ['Rule', 'Limit for ' + y, 'You'],
          [
            row(
              'De minimis rule (count small equipment now)',
              '$2,500 per item or invoice',
              big
                ? '⚠ ' + big + ' purchase' + (big > 1 ? 's' : '') + ' over $2,500 not on the Equipment list yet'
                : 'Your accountant attaches the yearly election to the return',
            ),
            row(
              'Section 179 (count equipment all at once)',
              usd(L.s179) +
                ', shrinking after ' +
                usd(L.s179out) +
                ' of equipment bought; cannot be more than business profit',
              money(c.used179) +
                ' used' +
                (c.used179 > Math.max(0, c.profit + c.used179)
                  ? " ⚠ more than this year's profit: the extra carries forward"
                  : ''),
            ),
            row(
              'Bonus depreciation',
              A.taxState().wi
                ? '100% for things bought after Jan 19, 2025. Wisconsin does not allow it'
                : '100% for things bought after Jan 19, 2025. Some states do not allow it; check yours',
              c.depFed !== c.depWi
                ? (A.taxState().wi ? 'Wisconsin depreciation' : 'Without bonus, depreciation') +
                    ' differs by ' +
                    money(c.depFed - c.depWi) +
                    ' this year'
                : '',
            ),
            row('Business meals', '50%', ''),
            row('Gifts to customers or others', '$25 per person per year', ''),
            row(
              'Home office (simplified)',
              '$5 per sq ft, up to 300 sq ft ($1,500)',
              c.sq ? money(c.office) + ' at ' + c.sq + ' sq ft' : 'Not set (Tax records summary)',
            ),
            row(
              'Mileage rate',
              A.mileRateText(y) + ' a mile',
              c.miles ? c.miles.toFixed(1) + ' miles = ' + money(c.mile) : '',
            ),
            row(
              '1099-NEC to people you paid (not by card)',
              'Federal: ' +
                usd(L.nec) +
                (A.taxState().wi
                  ? ' or more · Wisconsin: $600 or more'
                  : " or more. Your state may want one for less: check your state's tax site."),
              (fed.length
                ? fed.length + (A.taxState().wi ? ' need a federal and Wisconsin 1099' : ' need a federal 1099')
                : '') +
                (wi.length && A.taxState().wi
                  ? (fed.length ? '; ' : '') + wi.length + ' need a Wisconsin one only'
                  : '') || 'None found in Expenses',
            ),
            row(
              'W-2s for employees',
              new Date(y + 1, 0, 31).getDay() % 6
                ? 'Due Jan 31, ' + (y + 1)
                : 'Due Feb ' + (new Date(y + 1, 0, 31).getDay() ? 2 : 1) + ', ' + (y + 1) + ' (Jan 31 is on a weekend)',
              '',
            ),
          ],
        ),
        fed.length || wi.length
          ? h(
              'ul',
              { class: 'small' },
              fed.concat(wi).map(([p, v]) => h('li', null, p + ': ' + money(v))),
            )
          : null,
        h(
          'p',
          { class: 'small muted' },
          'Limits change every year. These were checked in November 2026 (IRS' +
            (A.taxState().wi ? ' and Wisconsin Department of Revenue' : '') +
            '). 1099 list: guessed from Expenses paid by check, cash or account; ask each one for a W-9.',
        ),
      ),
    );
  }
  // Dec 27 (a07): one month for the accountant, from the same figures as Tax year (compute): sales, sales tax, spending
  // by category, pay, then each expense the way the purchases file lists it. Money > Last month has the button.
  // fixw34 (a07): an accountant file names only this store: the legal name from Business details, else the store's
  // name (all stores: each store's name). Never the app's name, which read like another business.
  const CSV_NOTE = 'Estimates from this app (not a filed return). Not tax advice.';
  async function csvName(site) {
    const z = A.bizDetails ? await A.bizDetails().catch(() => null) : null;
    if (z && String(z.legal_name || '').trim()) return String(z.legal_name).trim();
    if (site !== 'all') return A.setupOf(site).name || '';
    return live()
      .map(x => A.setupOf(x.id).name)
      .filter(Boolean)
      .join(' + ');
  }
  async function monthCsv(k, site) {
    site = site || S().site;
    const who = await csvName(site);
    const c = await compute(+k.slice(0, 4), site),
      m = c.months.find(x => x.k === k);
    if (!m) return toast('Nothing for that month.');
    const daily = await dailyRows(c, k);
    const rows = c.rows.filter(r => r.x.date.startsWith(k)),
      cats = {};
    rows.forEach(r => {
      const x = (cats[r.x.cat] = cats[r.x.cat] || { amt: 0, line: r.line });
      x.amt += +r.x.amt;
    });
    const f = n => (+n || 0).toFixed(2),
      tax = ((m.days && m.days.tax) || 0) + (m.tax ? m.tax.amt : 0),
      end = A.addDays(A.addDays(k + '-01', 32).slice(0, 8) + '01', -1),
      gc = site === S().site && A.giftOwedOn ? A.giftOwedOn(end) : null;
    download(
      'month-' + k + '-' + site + '.csv',
      'text/csv',
      toCsv([
        [m.n + ' ' + k.slice(0, 4), who, CSV_NOTE],
        [],
        ['Section', 'What', 'Amount', 'Note'],
        [
          'Sales',
          'Sales after discounts, before sales tax',
          m.sales == null ? '' : f(m.sales),
          m.sales == null ? 'No sales in for this month' : '',
        ],
        [
          'Sales tax',
          'Collected',
          f(tax),
          c.shopOn ? 'Typed or rung up here. Shopify sales tax is in its own report.' : '',
        ],
        ...Object.keys(cats)
          .sort()
          .map(cat => ['Spending', cat, f(cats[cat].amt), 'Schedule C line ' + cats[cat].line]),
        ...(m.stockExtra ? [['Spending', 'Stock bought (typed for the month)', f(m.stockExtra), '']] : []),
        ...COSTS.filter(([key]) => m.costs[key].counts).map(([key, label]) => [
          'Spending',
          label + ' (typed for the month)',
          f(m.costs[key].counts),
          '',
        ]),
        ['Pay', 'From the time clock, with employer taxes', f(m.pay), 'Only pay not already under Spending'],
        // fixp4 (p09): gift cards and store credit still owed at month end (a debt, not income)
        ...(gc
          ? [
              [
                'Owed',
                'Gift cards and store credit on ' + end,
                f(gc.sum),
                gc.n +
                  ' with money left' +
                  // fixp10 (p24): cards sold on the register (no number) are in the total, and on their own line
                  (gc.reg && gc.reg.sum > 0 ? ' + ' + f(gc.reg.sum) + ' sold on the register' : '') +
                  '; owed, not income',
              ],
              ...(gc.reg && gc.reg.sum > 0
                ? [['Owed', 'of it: sold on the register (not numbered)', f(gc.reg.sum), "From Today's sales"]]
                : []),
            ]
          : []),
        [],
        ['Date', 'Paid to', 'Category', 'Amount', 'Schedule C line', 'Note'],
        ...rows.map(r => [r.x.date, r.x.payee || '', r.x.cat, f(r.x.amt), r.line, r.x.note || '']),
        // Jan 2027 (hal 048): the month's page says this file has every line, so the days and refunds are here too
        ...(daily.length ? [[], DAILY_HEAD, ...daily] : []),
      ]),
    );
    return true;
  }
  // Jan 2027 (hal 048): every day's sales in rows a person or an accountant can read. The sales column adds up to the same
  // total as Money and Tax year (c = compute's answer): what a month has beyond its days gets one line of its own.
  const DAILY_HEAD = [
    'Date',
    'Store',
    'Sales before tax',
    'Sales tax',
    'Refunds',
    'Gift cards sold',
    'Cash',
    'Card',
    'Taken in',
    'Note',
  ];
  async function dailyRows(c, only) {
    const Y = await DB.year(c.y),
      cents = n => Math.round((+n || 0) * 100) / 100,
      f = n => (n == null || n === '' ? '' : cents(n).toFixed(2)),
      nameOf = s => (A.setupOf(s) || {}).name || s,
      here = A.shopHere(c.site),
      shopSite = here ? (c.site === 'all' ? ((A.D.SITES || [])[0] || {}).id || S().site : c.site) : '',
      shop = {},
      out = [];
    const ms = c.months.filter(m => !only || m.k === only);
    if (here && ms.some(m => m.synced != null)) {
      const from = ms[0].k + '-01',
        to = A.addDays(ms[ms.length - 1].k + '-01', 32).slice(0, 8) + '01';
      if (A.demo)
        for (let d = from; d < to; d = A.addDays(d, 1)) {
          const n = A.demoSales(d, A.addDays(d, 1)).net;
          if (n) shop[d] = n;
        }
      else if (A.sb)
        for (let i = 0; i < 200; i++) {
          const r = await A.sb
            .from('shopify_order_lines')
            .select('line_id,day,net')
            .gte('day', from)
            .lt('day', to)
            .eq('cancelled', false)
            .order('line_id')
            .range(i * 1000, i * 1000 + 999);
          if (r.error) break; // the month's own line below still makes the total right
          (r.data || []).forEach(
            x => (shop[String(x.day).slice(0, 10)] = (shop[String(x.day).slice(0, 10)] || 0) + +x.net),
          );
          if ((r.data || []).length < 1000) break;
        }
    }
    const shuts = s =>
      Object.assign({}, ((S().duties || {})[s] || {}).shut || {}, ((S().shifts || {}).closed || {})[s] || {});
    const sites = c.site === 'all' ? (A.D.SITES || []).map(x => x.id) : [c.site];
    for (const m of ms) {
      const list = A.daySales.typed(m.k + '-01', m.k + '-32', c.site),
        rows = [],
        firstShop = Object.keys(shop)
          .filter(d => d.startsWith(m.k))
          .sort()[0];
      let got = 0;
      Object.keys(shop)
        .filter(d => d.startsWith(m.k) && m.synced != null)
        .forEach(d => {
          got += cents(shop[d]);
          rows.push([
            d,
            nameOf(shopSite),
            f(shop[d]),
            '',
            '',
            '',
            '',
            '',
            '',
            'From Shopify. Its sales tax and cash are in Shopify’s own reports',
          ]);
        });
      // the same rule as compute above: a typed day counts only before Shopify's first day of that month
      list.forEach(x => {
        const over = m.synced != null && firstShop && x.d >= firstShop,
          month = !over && monthWins(Y, x.site, m.k),
          n = over || month ? null : x.net;
        got += n || 0;
        rows.push([
          x.d,
          nameOf(x.site),
          f(n),
          f(x.tax || 0),
          f(x.refunds || 0),
          f(x.gcSold || 0),
          f(x.cash),
          f(x.card),
          f(x.total || 0),
          over
            ? 'Not counted: Shopify has this day'
            : month
              ? 'Not counted: the month’s typed total is used'
              : x.rung
                ? 'Rung up here'
                : x.closedNoSales
                  ? 'Closed, no sales'
                  : '',
        ]);
      });
      sites.forEach(s =>
        Object.entries(shuts(s)).forEach(([d, why]) => {
          if (why && d.startsWith(m.k) && !rows.some(r => r[0] === d && r[1] === nameOf(s)))
            rows.push([
              d,
              nameOf(s),
              '0.00',
              '',
              '',
              '',
              '',
              '',
              '',
              'Closed' + (typeof why === 'string' ? ': ' + why : ''),
            ]);
        }),
      );
      rows.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
      const rest = m.sales == null ? 0 : cents(m.sales - got);
      if (rest)
        rows.push([
          m.k,
          '',
          f(rest),
          m.tax ? f(m.tax.amt) : '',
          '',
          '',
          '',
          '',
          '',
          'The rest of the month, not kept day by day' + (m.typed != null ? ' (typed as a month total)' : ''),
        ]);
      out.push(...rows);
    }
    return out;
  }
  async function dailyCsv(list) {
    const rows = [];
    for (const c of list) rows.push(...(await dailyRows(c)));
    const sum = Math.round(rows.reduce((a, r) => a + (+r[2] || 0), 0) * 100) / 100;
    return rows.length
      ? toCsv([
          DAILY_HEAD,
          ...rows,
          [
            'Total',
            '',
            sum.toFixed(2),
            '',
            '',
            '',
            '',
            '',
            '',
            'Sales before tax = taken in, less refunds, sales tax and gift cards sold',
          ],
        ])
      : '';
  }
  // The full download: every year with sales in it, all stores. '' when there is nothing, or for anyone but the owner.
  async function dailyAll() {
    if (!isOwner()) return '';
    const now = new Date().getFullYear(),
      firsts = A.daySales.typed('1900-01-01', '2999-01-01', 'all').map(x => +x.d.slice(0, 4)),
      site = (A.D.SITES || []).length > 1 ? 'all' : S().site,
      list = [];
    for (let y = Math.max(2000, Math.min(now - 3, ...firsts)); y <= now; y++) list.push(await compute(y, site));
    return dailyCsv(list);
  }
  // fixp12 (p28 #2): the four year files as functions, so Year-end for your accountant can put them in one zip
  function yearFiles(c) {
    const y = c.y,
      name = siteSel() === 'all' ? 'all' : siteSel();
    const summary = async () =>
      download(
        'tax-year-' + y + '-' + name + '.csv',
        'text/csv',
        toCsv([
          ['Tax year ' + y, await csvName(siteSel()), CSV_NOTE],
          [],
          ['Section', 'Line', 'Amount', 'Note'],
          [
            'Income',
            '1',
            c.salesTotal.toFixed(2),
            (c.shopOn ? 'Shopify sales after discounts, before sales tax' : 'Sales after discounts, before sales tax') +
              (c.monthsMissing.length ? '; missing: ' + c.monthsMissing.map(m => m.n).join(' ') : ''),
          ],
          [
            'Cost of goods sold',
            '35',
            c.beg ? c.beg.v.toFixed(2) : '',
            'Inventory at start: ' + (c.beg ? c.beg.src : 'missing'),
          ],
          ['Cost of goods sold', '36', c.purchases.toFixed(2), 'Purchases less stock given away'],
          [
            'Cost of goods sold',
            '41',
            c.end ? c.end.v.toFixed(2) : '',
            'Inventory at end: ' + (c.end ? c.end.src : 'missing'),
          ],
          [
            'Cost of goods sold',
            '42',
            c.cogs.toFixed(2),
            {
              books: 'Start + purchases - end',
              shopify: 'Estimate from Shopify item costs',
              purchases: 'Purchases only (inventory values missing)',
              unsold: 'Not open yet: nothing has sold, so stock bought is not a cost yet',
            }[c.cogsSrc],
          ],
          ...LINE_ORDER.filter(l => c.lines[l]).map(l => ['Expenses', l, c.lines[l].toFixed(2), LINES[l]]),
          [
            'Loans',
            '16b',
            c.loanInt.toFixed(2),
            'Interest and advance fees paid (principal paid back: ' + c.loanPrin.toFixed(2) + ', not deductible)',
          ],
          ['Loans', '', c.capitalIn.toFixed(2), 'New loans, advances and owner money in this year (not income)'],
          ['Expenses', '28', c.deductions.toFixed(2), 'Total expenses'],
          ['Profit', '31', c.profit.toFixed(2), 'Estimate'],
          [
            'Cost of goods sold',
            'in 42',
            c.charity.toFixed(2),
            'Stock donated to charities at cost: kept in cost of goods sold, not deducted again on Schedule A (please confirm)',
          ],
          [
            'Personal return',
            'Sch. A',
            c.exp
              .filter(x => x.cat === 'Donations (charity)')
              .reduce((a, x) => a + +x.amt, 0)
              .toFixed(2),
            'Cash donations',
          ],
          [
            'Depreciation',
            'Form 4562',
            c.depFed.toFixed(2),
            'Federal (incl. Section 179 ' + c.used179.toFixed(2) + ')',
          ],
          A.taxState().wi
            ? ['Depreciation', 'Wisconsin', c.depWi.toFixed(2), 'Wisconsin (no bonus depreciation)']
            : ['Depreciation', 'No bonus', c.depWi.toFixed(2), 'Without bonus depreciation (some states)'],
          [
            'Inventory loss',
            'in 42',
            c.loss.toFixed(2),
            'Damaged, stolen or expired stock at cost (already in cost of goods sold)',
          ],
        ]),
      );
    const detail = () =>
      download(
        'purchases-' + y + '-' + name + '.csv',
        'text/csv',
        toCsv([
          [
            'Date',
            'Location',
            'Paid to',
            'Category',
            'Amount',
            'How it counts',
            'Counts this year',
            'Schedule C line',
            'QuickBooks account',
            'Note',
            'Receipt photo',
          ],
          ...c.rows.map(r => [
            r.x.date,
            A.setupOf(r.x.site).name,
            r.x.payee || '',
            r.x.cat,
            (+r.x.amt).toFixed(2),
            HOW[r.how],
            r.ded.toFixed(2),
            r.line,
            r.rule.qb,
            (r.x.note || '') + (r.note ? ' · ' + r.note : ''),
            r.x.receipt ? 'yes' : '',
          ]),
        ]),
      );
    const assets = () =>
      download(
        'equipment-' + y + '.csv',
        'text/csv',
        toCsv([
          [
            'Item',
            'Kind',
            'Bought',
            'In service',
            'Cost',
            'Business %',
            'Method',
            'Federal ' + y,
            (A.taxState().wi ? 'Wisconsin ' : 'Without bonus ') + y,
            'Note',
          ],
          ...c.dep.map(d => [
            d.a.name,
            (CLASSES[d.a.class] || {}).l,
            d.a.bought || '',
            d.a.in_service,
            (+d.a.cost).toFixed(2),
            d.a.business_pct,
            METHODS[d.a.method],
            d.fed.toFixed(2),
            d.wi.toFixed(2),
            d.note,
          ]),
        ]),
      );
    // QuickBooks Online journal import: one year-end entry for depreciation.
    const je = () => {
      const amt = c.depFed;
      if (amt <= 0) return toast('No depreciation to post for ' + y);
      download(
        'quickbooks-journal-' + y + '.csv',
        'text/csv',
        toCsv([
          ['Journal No', 'Journal Date', 'Account Name', 'Debits', 'Credits', 'Description'],
          [
            'DEP-' + y,
            y + '-12-31',
            'Depreciation Expense',
            amt.toFixed(2),
            '',
            'Depreciation and Section 179 for ' + y + ' (estimate from this app; accountant to confirm)',
          ],
          [
            'DEP-' + y,
            y + '-12-31',
            'Accumulated Depreciation',
            '',
            amt.toFixed(2),
            'Depreciation and Section 179 for ' + y,
          ],
        ]),
      );
    };
    return { summary, detail, assets, je };
  }
  function exportsCard(box, c) {
    const { summary, detail, assets, je } = yearFiles(c);
    box.append(
      card(
        'For your accountant and QuickBooks',
        h(
          'p',
          { class: 'small muted' },
          (partners()
            ? 'The files name Schedule C lines, as for one owner; your accountant maps them to Form 1065. '
            : '') +
            "The summary lists each Schedule C line with where it came from. The purchases file has every expense with its tax line and the usual QuickBooks account name. The journal file posts the year's depreciation in QuickBooks Online (Settings > Import data > Journal entries).",
        ),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn', type: 'button', onclick: summary }, 'Year summary (.csv)'),
          h('button', { class: 'btn ghost', type: 'button', onclick: detail }, 'Every purchase (.csv)'),
          h('button', { class: 'btn ghost', type: 'button', onclick: assets }, 'Equipment and depreciation (.csv)'),
          h('button', { class: 'btn ghost', type: 'button', onclick: je }, 'QuickBooks depreciation entry (.csv)'),
        ),
        A.guide ? A.guide('quickbooks', 'How to bring this into QuickBooks') : null,
        // fixp12 (p28 #2): the checklist of what is done and missing, and all of these in one zip
        A.viewOn && A.viewOn('yearpack')
          ? h('p', null, h('a', { href: '#/yearpack' }, 'Year-end for your accountant: what is missing, and one zip ›'))
          : null,
      ),
    );
  }
  // ---------- hidden effects of a decision, in place (app/ripple.js) ----------
  function rippleCard(box, title, kind, values) {
    if (!A.ripplePanel) return;
    const pane = h('div');
    box.append(card(title, pane));
    A.ripplePanel(pane, kind, values, null, 'Move the sliders');
  }
  async function yearView(v) {
    await guarded(
      v,
      'Tax year and write-offs',
      'Sales from your POS, what the stock you sold cost you (cost of goods sold), every write-off on its tax line, and what to set aside. Pick the year above.',
      (box, c) => {
        // w37 (a02): "Type last year by month" (#/books/months) opens just the month boxes, the reading under "Why?"
        if (A.param() === 'months') {
          box.append(h('p', { class: 'muted' }, 'Opening the month boxes…'));
          toGrid();
          return;
        }
        if (shortY === c.y) {
          monthly(box, c);
          box.append(
            h(
              'p',
              { class: 'booksrest' },
              h(
                'button',
                {
                  class: 'btn ghost',
                  type: 'button',
                  onclick: () => {
                    shortY = null;
                    A.route();
                  },
                },
                'Show the rest of ' + c.y + ': tax, stock and write-offs ›',
              ),
            ),
          );
          return;
        }
        // the year before's estimated tax card goes under Sales by month (Dec 27, a02)
        const pastC = overview(box, c);
        monthly(box, c);
        // fixp12 (p27): the year's sales by department with a margin per department, when the split was typed
        // fixp13 (p27): a past year with no split says so and takes year totals (daysales.js deptYearCard)
        const dc = A.daySales && A.daySales.deptYearCard && A.daySales.deptYearCard(c.y, c.site);
        if (dc) box.append(dc);
        box.append(pastC);
        cogsCard(box, c);
        linesCard(box, c);
        building(box, c);
        burn(box, c);
        limits(box, c);
        // fixp13 (p28): not for a year that is over (2026 on Jan 1 2027 said "Write it all off this year")
        if (c.y >= new Date().getFullYear())
          rippleCard(box, 'Spending before December 31 to save tax?', 'purchase', { price: 2000, saves: 0 });
        exportsCard(box, c);
      },
    );
  }

  // ---------- Each purchase ----------
  async function purchasesView(v) {
    await guarded(
      v,
      'Each purchase and how it counts',
      'Every expense this year: whether it is written off now, half, through cost of goods sold, over several years, or not at all. Change any line that is wrong.',
      (box, c) => {
        const pick = S().booksHow || 'all',
          sorted = c.rows
            .slice()
            .sort((a, b) => b.x.date.localeCompare(a.x.date))
            .filter(r => pick === 'all' || r.how === pick || (pick === 'flag' && r.note));
        const tot = how => c.rows.filter(r => r.how === how).reduce((a, r) => a + +r.x.amt, 0);
        box.append(
          h(
            'div',
            { class: 'grid g3' },
            stat(money(c.rows.reduce((a, r) => a + r.ded, 0)), 'Counts this year'),
            stat(money(tot('cogs')), 'Stock: counts when it sells'),
            stat(money(c.rows.reduce((a, r) => a + r.ded, 0) * c.rate), 'Tax saved, about'),
          ),
        );
        box.append(
          h(
            'label',
            { class: 'f' },
            'Show',
            h(
              'select',
              {
                onchange: e => {
                  S().booksHow = e.target.value;
                  A.save(true);
                  A.route();
                },
              },
              [['all', 'Everything'], ['flag', 'Needs a look'], ...Object.entries(HOW)].map(([k, l]) =>
                h('option', { value: k, selected: k === pick }, l),
              ),
            ),
          ),
        );
        const list = h(
          'div',
          { class: 'list' },
          sorted.slice(0, 300).map(r => {
            const x = r.x,
              k = key(x),
              o = (c.Y.over || {})[k] || {};
            const sel = h(
              'select',
              {
                'aria-label': 'How it counts',
                onchange: async e => {
                  const how = e.target.value;
                  await saveY(c, Y => {
                    Y.over = Y.over || {};
                    if (how === 'auto') delete Y.over[k];
                    else Y.over[k] = how === 'custom' ? { how, amt: +x.amt || 0 } : { how };
                  });
                },
              },
              h('option', { value: 'auto', selected: !o.how }, 'Automatic: ' + HOW[rule(x.cat).how]),
              Object.entries(HOW).map(([k, l]) => h('option', { value: k, selected: o.how === k }, l)),
            );
            return h(
              'div',
              { class: 'item' },
              h('b', null, money(+x.amt) + ' · ' + (x.payee || x.note || x.cat)),
              h('span', { class: 'small' }, A.fmtDate(x.date) + ' · ' + x.cat + ' · ' + A.setupOf(x.site).name),
              h(
                'span',
                { class: 'small' },
                h('b', null, HOW[r.how]),
                r.ded
                  ? ': ' + money(r.ded) + ' counts on line ' + r.line + ', saves about ' + money(r.ded * c.rate)
                  : r.how === 'cogs'
                    ? ': counts as it sells'
                    : '',
              ),
              h('span', { class: 'small muted' }, r.note || r.rule.why),
              h(
                'div',
                { class: 'row' },
                sel,
                o.how === 'custom'
                  ? h(
                      'label',
                      { class: 'f' },
                      'Part that counts ($)',
                      h('input', {
                        type: 'number',
                        step: '0.01',
                        min: '0',
                        max: String(+x.amt || 0),
                        value: String(o.amt != null ? o.amt : ''),
                        onchange: async e => {
                          const v = Math.min(+x.amt || 0, Math.max(0, +e.target.value || 0));
                          await saveY(c, Y => {
                            Y.over = Y.over || {};
                            Y.over[k] = { how: 'custom', amt: v };
                          });
                        },
                      }),
                    )
                  : null,
                r.how === 'asset' && !(c.Y.linked || {})[k]
                  ? h('a', { class: 'btn sm', href: '#/equipment/' + encodeURIComponent(k) }, 'Add to Equipment')
                  : null,
              ),
            );
          }),
        );
        box.append(
          card(
            sorted.length + ' purchase' + (sorted.length === 1 ? '' : 's'),
            sorted.length
              ? list
              : h('p', { class: 'muted' }, 'Nothing here. Expenses and receipts logged in the app show up here.'),
            sorted.length > 300
              ? h('p', { class: 'small muted' }, 'Showing the newest 300. The download on Tax year has them all.')
              : null,
          ),
        );
      },
    );
  }
  // ---------- Equipment ----------
  async function equipmentView(v) {
    await guarded(
      v,
      'Equipment, fixtures and building work',
      'Things that last more than a year: shelving, computers, a vehicle, a new roof. They count over several years, or all at once with Section 179 or bonus depreciation.',
      async (box, c) => {
        const from = A.param() ? (S().exp || []).find(x => key(x) === A.param()) : null,
          edit = from ? null : c.assets.find(a => a.id === S().booksEdit);
        const a0 =
          edit ||
          (from
            ? {
                name: from.note || from.payee || from.cat,
                vendor: from.payee || '',
                bought: from.date,
                in_service: from.date,
                cost: +from.amt,
                business_pct: 100,
                class: from.cat === 'Building improvements' ? 'improvement' : 'furniture',
                method: 's179',
                exp_id: key(from),
                site: from.site,
              }
            : {
                name: '',
                vendor: '',
                bought: '',
                in_service: isoDay(new Date()),
                cost: '',
                business_pct: 100,
                class: 'furniture',
                method: 's179',
                site: S().site,
              });
        const f = h(
          'form',
          { class: 'grid' },
          h(
            'label',
            { class: 'f' },
            'What it is',
            h('input', { type: 'text', name: 'name', maxlength: '160', required: true, value: a0.name }),
          ),
          h(
            'label',
            { class: 'f' },
            'Kind',
            h(
              'select',
              { name: 'class' },
              Object.entries(CLASSES).map(([k, x]) =>
                h('option', { value: k, selected: a0.class === k }, x.l + ' (' + x.life + ')'),
              ),
            ),
          ),
          h(
            'div',
            { class: 'row' },
            h(
              'label',
              { class: 'f' },
              'Cost ($)',
              h('input', {
                type: 'number',
                name: 'cost',
                step: '0.01',
                min: '0',
                required: true,
                value: String(a0.cost),
              }),
            ),
            h(
              'label',
              { class: 'f' },
              'Business use (%)',
              h('input', {
                type: 'number',
                name: 'pct',
                min: '0',
                max: '100',
                step: '1',
                required: true,
                value: String(a0.business_pct),
              }),
            ),
          ),
          h(
            'div',
            { class: 'row' },
            h('label', { class: 'f' }, 'Bought', h('input', { type: 'date', name: 'bought', value: a0.bought || '' })),
            h(
              'label',
              { class: 'f' },
              'Put to use (in service)',
              h('input', { type: 'date', name: 'ins', required: true, value: a0.in_service }),
            ),
          ),
          h(
            'label',
            { class: 'f' },
            'How to count it',
            h(
              'select',
              { name: 'method' },
              Object.entries(METHODS).map(([k, l]) => h('option', { value: k, selected: a0.method === k }, l)),
            ),
          ),
          h(
            'label',
            { class: 'f' },
            'From (store or contractor)',
            h('input', { type: 'text', name: 'vendor', maxlength: '100', value: a0.vendor || '' }),
          ),
          h(
            'label',
            { class: 'f' },
            'Sold or thrown out (date, if any)',
            h('input', { type: 'date', name: 'sold', value: a0.sold_on || '' }),
          ),
          h(
            'p',
            { class: 'small muted' },
            'Section 179 or bonus usually gives the biggest write-off now; regular depreciation spreads it out, which can be better if you expect higher profits later. Your accountant picks on the return; this is a starting point.',
          ),
          h(
            'div',
            { class: 'row' },
            h('button', { class: 'btn', type: 'submit' }, edit ? 'Save changes' : 'Add'),
            edit
              ? h(
                  'button',
                  {
                    class: 'btn quiet',
                    type: 'button',
                    onclick: () => {
                      S().booksEdit = null;
                      A.route();
                    },
                  },
                  'Cancel',
                )
              : null,
          ),
        );
        f.addEventListener('submit', async e => {
          e.preventDefault();
          const go = f.querySelector('button[type=submit]');
          if (go && go.disabled) return; // a double tap saved the same equipment twice
          if (go) go.disabled = true;
          const d = new FormData(f);
          const a = {
            name: String(d.get('name')).trim(),
            class: String(d.get('class')),
            cost: +d.get('cost'),
            business_pct: +d.get('pct'),
            bought: String(d.get('bought')) || null,
            in_service: String(d.get('ins')),
            method: String(d.get('method')),
            vendor: String(d.get('vendor') || '').trim() || null,
            sold_on: String(d.get('sold')) || null,
            exp_id: a0.exp_id || null,
            site: a0.site || S().site,
          };
          if (edit) a.id = edit.id;
          try {
            await DB.saveAsset(a);
            if (from)
              await saveY(c, Y => {
                Y.over = Y.over || {};
                Y.over[key(from)] = { how: 'asset' };
              });
            S().booksEdit = null;
            toast('Saved');
            if (from) A.go('equipment');
            else A.route();
          } catch (err) {
            if (go) go.disabled = false;
            toast(err.message || String(err));
          }
        });
        box.append(
          card(
            edit ? 'Change ' + edit.name : from ? 'Add this purchase to Equipment' : 'Add equipment or building work',
            f,
          ),
        );
        rippleCard(box, 'What it really costs', 'purchase', {
          price: +a0.cost || 1200,
          biz: +a0.business_pct || 100,
          life: { computer: 5, vehicle: 5, improvement: 15, systems: 39, building: 39, software: 3 }[a0.class] || 7,
        });
        const rows = c.dep.map(d =>
          h(
            'tr',
            null,
            h('td', null, h('b', null, d.a.name), h('div', { class: 'small muted' }, (CLASSES[d.a.class] || {}).l)),
            h('td', null, A.fmtDate(d.a.in_service)),
            h('td', null, money(+d.a.cost) + (+d.a.business_pct < 100 ? ' · ' + d.a.business_pct + '%' : '')),
            h('td', { class: 'small' }, METHODS[d.a.method]),
            h('td', null, money(d.fed)),
            h('td', null, money(d.wi)),
            h('td', { class: 'small muted' }, d.note || ''),
            h(
              'td',
              null,
              h(
                'button',
                {
                  class: 'btn quiet sm',
                  type: 'button',
                  onclick: () => {
                    S().booksEdit = d.a.id;
                    A.save(true);
                    A.go('equipment');
                  },
                },
                'Change',
              ),
              h(
                'button',
                {
                  class: 'btn quiet sm',
                  type: 'button',
                  onclick: async () => {
                    if (S().booksDel !== d.a.id) {
                      S().booksDel = d.a.id;
                      toast('Tap Remove again to remove ' + d.a.name);
                      return;
                    }
                    S().booksDel = null;
                    await DB.delAsset(d.a.id);
                    A.route();
                  },
                },
                'Remove',
              ),
            ),
          ),
        );
        box.append(
          card(
            'Equipment list · ' + c.y,
            rows.length
              ? tbl(
                  [
                    'Item',
                    'In service',
                    'Cost',
                    'Method',
                    'Federal ' + c.y,
                    (A.taxState().wi ? 'Wisconsin ' : 'Without bonus ') + c.y,
                    '',
                    '',
                  ],
                  rows,
                )
              : h(
                  'p',
                  { class: 'muted' },
                  'Nothing yet. Add shelving, computers, the register, a vehicle or building work.',
                ),
            h(
              'p',
              { class: 'small' },
              'This year: federal ' +
                money(c.depFed) +
                (A.taxState().wi ? ' · Wisconsin ' : ' · without bonus ') +
                money(c.depWi) +
                ' · Section 179 used ' +
                money(c.used179) +
                ' of ' +
                usd(yr(c.y).s179),
            ),
            h(
              'p',
              { class: 'small muted' },
              "Regular depreciation uses the half-year convention (the building uses mid-month). If more than 40% of a year's equipment went into service in Oct to Dec, a different rule (mid-quarter) applies; your accountant will adjust.",
            ),
          ),
        );
      },
    );
  }

  // ---------- Loans and capital ----------
  async function loansView(v) {
    await guarded(
      v,
      'Loans, Shopify Capital and money put in',
      'What you borrowed, what you have paid back, and which part of each payment is a write-off. The fee or interest counts as you pay it; paying back what you borrowed does not.',
      async (box, c) => {
        if (c.loanErr)
          box.append(
            card(
              'Loans are not set up yet',
              h('p', null, c.loanErr),
              h(
                'p',
                { class: 'small' },
                'Run supabase/books.sql again in the Supabase SQL editor.',
                A.sqlLinks('books.sql'),
              ),
            ),
          );
        const y = c.y;
        box.append(
          h(
            'div',
            { class: 'grid g3' },
            stat(money(c.loanInt), 'Fees and interest paid in ' + y + ' (write-off)', 'good'),
            stat(money(c.loanInt * c.rate), 'Tax that saves, about'),
            stat(money(c.loanPrin), 'Principal paid back (not a write-off)'),
            stat(
              money(c.loans.filter(x => x.l.kind !== 'owner').reduce((a, x) => a + x.owed, 0)),
              'Still owed, all loans',
            ),
            stat(money(c.capitalIn), 'New money in during ' + y + ' (not income)'),
          ),
        );
        c.loans.forEach(x => {
          const l = x.l,
            yy = x.year(y),
            kindCap = l.kind === 'capital';
          const pf = h(
            'form',
            { class: 'row' },
            h(
              'label',
              { class: 'f' },
              'Paid on',
              h('input', { type: 'date', name: 'd', required: true, value: isoDay(new Date()) }),
            ),
            h(
              'label',
              { class: 'f' },
              'Amount ($)',
              h('input', { type: 'number', name: 'a', step: '0.01', min: '0', required: true }),
            ),
            l.kind === 'owner'
              ? null
              : h(
                  'label',
                  { class: 'f' },
                  'Fee or interest part ($, blank = work it out)',
                  h('input', { type: 'number', name: 'i', step: '0.01', min: '0' }),
                ),
            h('button', { class: 'btn sm', type: 'submit' }, 'Add payment'),
          );
          pf.addEventListener('submit', async e => {
            e.preventDefault();
            const d = new FormData(pf),
              i = d.get('i');
            try {
              await DB.addPays([
                {
                  loan_id: l.id,
                  paid_on: String(d.get('d')),
                  amount: +d.get('a'),
                  interest: i == null || i === '' ? null : +i,
                },
              ]);
              toast('Payment added');
              A.route();
            } catch (err) {
              toast(err.message);
            }
          });
          const fi = h('input', {
            type: 'file',
            accept: '.csv,text/csv',
            'aria-label': 'Payments file for ' + l.lender,
          });
          fi.addEventListener('change', async () => {
            const f = fi.files[0];
            if (!f) return;
            try {
              const rows = payCsv(await f.text());
              if (!rows.length) throw new Error('No rows with a date and an amount found.');
              await DB.addPays(rows.map(r => Object.assign({ loan_id: l.id }, r)));
              toast(rows.length + ' payments added');
              A.route();
            } catch (err) {
              toast(err.message);
            }
          });
          const list = x.rows
            .slice()
            .reverse()
            .slice(0, 60)
            .map(r =>
              h(
                'tr',
                null,
                h('td', null, A.fmtDate(r.p.paid_on)),
                h('td', null, money(r.pay)),
                h('td', null, money(r.int) + (r.est && l.kind !== 'owner' ? ' (est.)' : '')),
                h('td', null, money(r.prin)),
                h(
                  'td',
                  null,
                  h(
                    'button',
                    {
                      class: 'btn quiet sm',
                      type: 'button',
                      onclick: async () => {
                        await DB.delPay(r.p.id);
                        A.route();
                      },
                    },
                    'Remove',
                  ),
                ),
              ),
            );
          box.append(
            card(
              l.lender + ' · ' + LOAN_KINDS[l.kind],
              h(
                'p',
                { class: 'small muted' },
                'Started ' +
                  A.fmtDate(l.started) +
                  ' · ' +
                  money(+l.amount) +
                  (kindCap
                    ? ' + ' +
                      money(+l.fee) +
                      ' fee = ' +
                      money(+l.amount + +l.fee) +
                      ' to pay back' +
                      (l.holdback ? ', ' + l.holdback + '% of daily sales' : '')
                    : +l.rate
                      ? ' at ' + l.rate + '% a year'
                      : '') +
                  (l.use_for ? ' · for ' + l.use_for : ''),
              ),
              l.kind === 'owner'
                ? h(
                    'p',
                    null,
                    'Money you put in is not income and not a write-off. Paying yourself back is not a write-off either.',
                  )
                : h(
                    'p',
                    null,
                    y + ': paid ' + money(yy.paid) + ' in ' + yy.n + ' payment' + (yy.n === 1 ? '' : 's') + ' · ',
                    h('b', null, money(yy.int) + ' fee or interest counts'),
                    ' (saves about ' +
                      money(yy.int * c.rate) +
                      ') · ' +
                      money(yy.prin) +
                      ' principal does not · ' +
                      money(x.owed) +
                      ' left to pay',
                  ),
              kindCap
                ? h(
                    'p',
                    { class: 'small muted' },
                    'The fee is fixed, so each payment carries the same share of it: ' +
                      (+l.amount + +l.fee ? ((100 * l.fee) / (+l.amount + +l.fee)).toFixed(1) : 0) +
                      '% of every dollar paid back. Fee still to come: ' +
                      money(x.feeLeft) +
                      '.',
                  )
                : null,
              list.length
                ? tbl(['Paid', 'Amount', 'Fee/interest', 'Principal', ''], list)
                : h('p', { class: 'muted small' }, 'No payments yet.'),
              pf,
              h(
                'div',
                { class: 'row' },
                h('label', { class: 'f' }, 'Or import payments (.csv with a date and an amount column)', fi),
              ),
              h(
                'div',
                { class: 'row' },
                h(
                  'button',
                  {
                    class: 'btn quiet sm',
                    type: 'button',
                    onclick: async () => {
                      if (S().booksDelLoan !== l.id) {
                        S().booksDelLoan = l.id;
                        toast('Tap again to remove ' + l.lender + ' and its payments');
                        return;
                      }
                      await DB.delLoan(l.id);
                      A.route();
                    },
                  },
                  'Remove this loan',
                ),
              ),
            ),
          );
        });
        const f = h(
          'form',
          { id: 'loan-add', class: 'grid' },
          h(
            'label',
            { class: 'f' },
            'Kind',
            h(
              'select',
              { name: 'kind' },
              Object.entries(LOAN_KINDS).map(([k, t]) => h('option', { value: k }, t)),
            ),
          ),
          h(
            'label',
            { class: 'f' },
            'From',
            h('input', {
              type: 'text',
              name: 'lender',
              maxlength: '120',
              required: true,
              placeholder: 'Shopify Capital, bank name, yourself',
            }),
          ),
          h(
            'div',
            { class: 'row' },
            h('label', { class: 'f' }, 'Date received', h('input', { type: 'date', name: 'started', required: true })),
            h(
              'label',
              { class: 'f' },
              'Amount received ($)',
              h('input', { type: 'number', name: 'amount', step: '0.01', min: '0', required: true }),
            ),
          ),
          h(
            'div',
            { class: 'row' },
            h(
              'label',
              { class: 'f' },
              'Fixed fee ($, Shopify Capital)',
              h('input', { type: 'number', name: 'fee', step: '0.01', min: '0' }),
            ),
            h(
              'label',
              { class: 'f' },
              'Interest rate (% a year, loans)',
              h('input', { type: 'number', name: 'rate', step: '0.001', min: '0', max: '100' }),
            ),
            h(
              'label',
              { class: 'f' },
              'Share of daily sales (%)',
              h('input', { type: 'number', name: 'hold', step: '0.01', min: '0', max: '100' }),
            ),
          ),
          h(
            'label',
            { class: 'f' },
            'What it paid for (optional)',
            h('input', { type: 'text', name: 'use', maxlength: '120', placeholder: 'Holiday stock, shelving, roof' }),
          ),
          h(
            'p',
            { class: 'small muted' },
            "Shopify Capital: Shopify admin > Finance > Capital shows each offer's amount, fee and payment history.",
          ),
          h('button', { class: 'btn', type: 'submit' }, 'Add'),
        );
        f.addEventListener('submit', async e => {
          e.preventDefault();
          const d = new FormData(f);
          try {
            await DB.saveLoan({
              kind: String(d.get('kind')),
              lender: String(d.get('lender')).trim(),
              started: String(d.get('started')),
              amount: +d.get('amount'),
              fee: +d.get('fee') || 0,
              rate: +d.get('rate') || 0,
              holdback: d.get('hold') ? +d.get('hold') : null,
              use_for: String(d.get('use') || '').trim() || null,
            });
            toast('Added');
            A.route();
          } catch (err) {
            toast(err.message);
          }
        });
        const lastLoan = c.loans
          .map(x => x.l)
          .filter(l => l.kind !== 'owner')
          .sort((a, b) => String(b.started).localeCompare(String(a.started)))[0];
        rippleCard(
          box,
          lastLoan ? 'What ' + lastLoan.lender + ' really costs' : 'What a loan really costs',
          'loan',
          lastLoan ? { amount: +lastLoan.amount, fee: +lastLoan.fee || 0, hold: +lastLoan.holdback || 0 } : {},
        );
        box.append(card('Add a loan, advance or money you put in', f));
        box.append(
          card(
            'How it counts',
            h(
              'ul',
              { class: 'small' },
              h(
                'li',
                null,
                'Money you borrow is not income, and paying it back is not a write-off. Only the fee or interest counts, in the year you pay it (Schedule C line 16b).',
              ),
              h(
                'li',
                null,
                'Shopify Capital: the fixed fee is spread over the payments, so the write-off grows as Shopify takes its share of your sales. This is the common way to count it; your accountant confirms.',
              ),
              h(
                'li',
                null,
                'What the money bought counts on its own: stock through cost of goods sold, equipment on the Equipment list.',
              ),
              h(
                'li',
                null,
                'Credit card interest on business purchases counts; the purchases themselves are logged in Expenses.',
              ),
            ),
          ),
        );
      },
    );
  }
  function payCsv(text) {
    const rows = text
      .replace(/^\ufeff/, '')
      .split(/\r?\n/)
      .filter(Boolean)
      .map(l => {
        const out = [];
        let cell = '',
          q = false;
        for (let i = 0; i < l.length; i++) {
          const ch = l[i];
          if (q) {
            if (ch === '"') {
              if (l[i + 1] === '"') {
                cell += '"';
                i++;
              } else q = false;
            } else cell += ch;
          } else if (ch === '"') q = true;
          else if (ch === ',') {
            out.push(cell);
            cell = '';
          } else cell += ch;
        }
        out.push(cell);
        return out;
      });
    if (rows.length < 2) return [];
    const hd = rows[0].map(x => x.trim().toLowerCase()),
      iD = hd.findIndex(x => /date|day/.test(x)),
      iA = hd.findIndex((x, i) => i !== iD && /amount|payment|paid|remit/.test(x)),
      iI = hd.findIndex(x => /fee|interest/.test(x));
    if (iD < 0 || iA < 0) return [];
    const num = v => {
      const n = parseFloat(String(v || '').replace(/[$,()]/g, ''));
      return isNaN(n) ? null : Math.abs(n);
    };
    return rows
      .slice(1)
      .map(r => {
        const d = String(r[iD] || '').trim();
        let iso = (d.match(/^\d{4}-\d{2}-\d{2}/) || [])[0];
        if (!iso) {
          const m = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
          if (m) iso = m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
        }
        if (!iso) {
          const t = new Date(d);
          if (!isNaN(t)) iso = isoDay(t);
        }
        return { paid_on: iso, amount: num(r[iA]), interest: iI >= 0 ? num(r[iI]) : null };
      })
      .filter(r => r.paid_on && r.amount);
  }

  A.register({
    id: 'books',
    name: 'Tax year and write-offs',
    what: 'Owner only. Yearly books tied to Shopify: sales by month, cost of goods sold, each purchase on its tax line with an estimate of what it saves, equipment depreciation, building costs, burn rate, limits, and files for the accountant and QuickBooks.',
    tiers: ['owner'],
    views: {
      books: {
        t: 'Tax year',
        ic: '🧮',
        // wave 10 (zv333 #9): return the drawing, so a redraw puts typed numbers back once the boxes exist
        render: v => yearView(v),
        min: 'owner',
      },
      purchases: {
        t: 'Each purchase',
        ic: '🧾',
        render: v => purchasesView(v),
        min: 'owner',
        hidden: true,
      },
      equipment: {
        t: 'Equipment',
        ic: '🪑',
        render: v => equipmentView(v),
        min: 'owner',
        hidden: true,
      },
      loans: {
        t: 'Loans and capital',
        ic: '🏦',
        render: v => loansView(v),
        min: 'owner',
        hidden: true,
      },
    },
  });
  A.ownerHooks.push(v => {
    if (!isOwner()) return;
    const c0 = h(
      'div',
      { class: 'card' },
      h('h2', null, 'Tax year ' + new Date().getFullYear()),
      h('p', { class: 'small muted' }, 'Adding it up…'),
    );
    v.append(c0);
    compute(new Date().getFullYear(), 'all')
      .then(c => {
        c0.lastChild.remove();
        // Dec 10 check run: with no sales in the app (Shopify not connected), "profit" was just costs with a minus sign.
        // Wave 10 (zv333 #7): an empty new year with last year in the books says so, with a way to it
        if (!c.months.some(m => m.sales != null))
          return compute(c.y - 1, 'all')
            .catch(() => null)
            .then(p => {
              if (p && p.salesTotal > 0)
                return c0.append(
                  h(
                    'p',
                    null,
                    'No ' + c.y + ' sales yet; ' + p.y + ' has ' + money(p.salesTotal) + '. ',
                    h(
                      'a',
                      {
                        href: '#/books',
                        onclick: () => {
                          S().booksYear = p.y;
                          delete S().booksYearAt;
                          A.save(true);
                        },
                      },
                      'Open ' + p.y,
                    ),
                    ' · ',
                    // Dec 27 (a02): with months already gone by, the month boxes, not the one-day form
                    new Date().getMonth() > 0 || c.y < new Date().getFullYear()
                      ? h('a', { href: '#/books', onclick: e => toMonths(e, null, c.y) }, 'Type ' + c.y + ' sales')
                      : h('a', { href: '#/sales' }, 'Type ' + c.y + ' sales'),
                  ),
                );
              c0.append(
                h(
                  'p',
                  null,
                  'No sales are in the app yet, so there is no profit to show. Costs written off so far: ' +
                    money(c.deductions + c.cogs) +
                    '. ',
                  h('a', { href: '#/shopify' }, 'Connect Shopify'),
                  ' and sales fill in by themselves, or ',
                  h('a', { href: '#/sales' }, 'type your sales instead'),
                  '.',
                ),
              );
            });
        // Wave 8 (zv318 #4): the same answer as Money's set-aside, never "can't tell yet" above and a figure here
        const low = cogsLow(c);
        c0.append(
          h(
            'p',
            null,
            low
              ? 'Profit and the tax to set aside: ' + supSay().replace(/^C/, 'c') + '. '
              : 'Profit so far about ' +
                  money(c.profit) +
                  ' · write-offs ' +
                  money(c.deductions + c.cogs) +
                  ' (estimate, not tax advice). ',
            h('a', { href: '#/books' }, 'Open'),
          ),
          stockAll(c)
            ? h(
                'p',
                { class: 'small msg warn stocklow' },
                stockUnder(c)
                  ? 'This takes off the ' +
                      money(c.purchases) +
                      ' of stock you bought, not what sold. A typical store would have sold about ' +
                      money(stockUnder(c)) +
                      " of stock on these sales, so real profit may be lower (that is the lower profit on last month's Close card). A stock count settles it. "
                  : 'Profit and income tax here are likely too low. All the stock you bought counts as a cost until the app knows what is still on your shelves. ',
                h('a', { href: '#/books', onclick: toShelf }, 'Type what it cost you ›'),
              )
            : '',
        );
        // w14 (a05): the set-aside here is Money's one sum, in the same parts
        if (!low && A.daySales && A.daySales.taxOwed)
          A.daySales
            .taxOwed()
            .then(o =>
              c0.append(h('div', { class: 'sacopy' }, o.known && !o.st.unknown ? A.daySales.owedParts(o) : '')),
            )
            .catch(() => {});
      })
      .catch(() => {
        c0.lastChild.remove();
        c0.append(
          h(
            'p',
            { class: 'small muted' },
            'Run supabase/books.sql to turn on the tax year. ',
            h('a', { href: '#/books' }, 'Open'),
            A.sqlLinks('books.sql'),
          ),
        );
      });
  });
  // One mileage rate per year for every screen and export (owner round, Dec 17: Tax year said 72.5 cents, the mileage log
  // 70 cents, for the same miles). The IRS table above, unless the owner typed their own rate for that year on the log.
  // A year can have two IRS rates (2026 did), so a trip is priced by its own date: pass a date, or a year for its first rate.
  // A saved rate equal to one of the IRS rates for that year is not "your own": it must not flatten the two halves.
  const ownMile = y => {
    const t = S().tax || {},
      r = yr(+y),
      own = +t.rateYear === +y && +t.rate > 0 ? +t.rate : 0;
    return own && own !== r.mile && !(r.mileLater && own === r.mileLater[1]) ? own : 0;
  };
  A.mileRate = when => {
    const s = String(when),
      y = +s.slice(0, 4),
      r = yr(y);
    return ownMile(y) || (r.mileLater && s.length > 4 && s.slice(5) >= r.mileLater[0] ? r.mileLater[1] : r.mile);
  };
  A.mileValue = trips => trips.reduce((a, x) => a + +x.mi * A.mileRate(x.date), 0);
  const cents = r => +(r * 100).toFixed(1) + '¢';
  A.mileRateText = y => {
    const r = yr(+y),
      own = ownMile(y);
    return own
      ? cents(own)
      : r.mileLater
        ? cents(r.mile) + ' (through June 30) and ' + cents(r.mileLater[1]) + ' (from July 1)'
        : cents(r.mile);
  };
  A.mileOwn = y => ownMile(y);
  A.mileRateSays = y =>
    ownMile(y)
      ? 'your rate for ' + y
      : yr(+y).mileWait || !YEARLY[+y]
        ? 'the last IRS rate we have; check the ' + y + ' rate at irs.gov'
        : 'the IRS rate for ' + y;
  // ---------- the next estimated tax payment: one figure for every screen ----------
  // Tax year, Year-end plan, Tax summary, Owner pay and Today all say the same "Pay about $X by <date> (estimate)".
  // The year's set-aside is profit x the Tax year rate (profit as the Year-end plan uses it); the payment is the share
  // due by that date (a quarter per payment), less estimated tax already paid and tax withheld from wages.
  function planProfit(c) {
    const P = Object.assign({ mode: 'pace', profitTyped: '' }, c.Y.plan || {}),
      withSales = c.months.filter(m => m.sales != null).length;
    // Stretch to 12 months only when every month so far has sales and it is before October (zv263).
    // A store that opened this year stretches only to the months it is open (wave 10, zv333 #3).
    // Never from the first days: one day's sales times twelve is not a year. Under four weeks it is "so far" (early).
    const open = 12 - (c.preOpen || 0),
      t = isoDay(new Date()),
      from = [c.y + '-01-01', openedFor(c.y) || ''].sort()[1],
      // Nor before the first payment is due: on Feb 1 the same January read as a quarter of itself ($390, then $98), and
      // on Jan 29 as twelve times itself. Until then the tax is on the profit so far, all in that payment.
      pay1 = (taxDates(c.y).find(x => !(from && x.end <= from)) || {}).date || '',
      early = c.y === new Date().getFullYear() && (t < A.addDays(from, 28) || t <= pay1),
      guess = costGuess(c),
      // the same costs as Money's month: guessed item costs, and pay for hours brought in
      sofar = c.profit - (guess ? guess.amt - c.cogs : 0) - (c.oldCost || 0),
      canStretch =
        c.y === new Date().getFullYear() &&
        !early &&
        withSales &&
        withSales < open &&
        !c.monthsMissing.length &&
        new Date().getMonth() < 9;
    // fixp1 (p04): a new owner's tax counts only their part of the year (no stretching a part year)
    const own = ownShare(c),
      pace = canStretch && own === 1 ? (sofar * open) / withSales : sofar * own;
    return {
      withSales,
      canStretch: canStretch && own === 1,
      pace,
      own,
      early,
      guess,
      profit: P.mode === 'sofar' ? sofar * own : P.mode === 'typed' && P.profitTyped !== '' ? +P.profitTyped : pace,
    };
  }
  // Paid so far for year y: payments recorded on Owner pay (or the total typed on Year-end plan), plus wages withheld.
  // more: payments not recorded yet, as if they were (Money's "if they were made" figure uses the same math)
  // Dec 27 anchor 17 (a05): a payment the owner marked paid with no amount (noAmt: "Yes, all of 2026") counts at its
  // quarter's share of the year's tax (the same share the payment table shows), never an amount saved as typed
  // Which of the year's four payments the tax is spread over: those after the store opened. In its first weeks the
  // tax so far all belongs to the next one.
  function openQs(c, opened) {
    const D = taxDates(c.y),
      t = isoDay(new Date()),
      l = D.map(x => !(opened && x.end <= opened));
    if (!planProfit(c).early) return l;
    const next = l.findIndex((x, i) => x && D[i].date >= t);
    return l.map((x, i) => i === (next < 0 ? l.indexOf(true) : next));
  }
  function shareOf(c) {
    const set = Math.max(0, planProfit(c).profit) * c.rate,
      opened = taxFrom(c.y),
      open = openQs(c, opened),
      nOpen = Math.max(1, open.filter(Boolean).length);
    return q => (open[q - 1] ? set / nOpen : 0);
  }
  // w32 (a05, a06): a payment already sent can't change. The amount assumed for "marked paid, no amount" is frozen
  // when the owner answers (rec.assumed, the quarter's share then). An older record gets it the first time it is read.
  const noAmtRecs = y => {
    const seen = {};
    return ((S().payroll || {}).est || []).filter(x => x.y === y && x.noAmt && !seen[x.q] && (seen[x.q] = true));
  };
  function assumedOf(r, c, sh) {
    if (r.assumed >= 0) return +r.assumed;
    const v = Math.round((sh || shareOf(c))(+String(r.q).replace('Q', '')) * 100) / 100;
    if (c.site === 'all') r.assumed = v; // all stores, as Money and Today add it up (one store's share is smaller)
    return v;
  }
  // A payment marked paid with no amount counts as its assumed amount, frozen when it was answered; it is never "short"
  // (only a typed amount is). fixw36 (a06): w35 counted it as its whole share as that grew, so new profit after it was
  // only held at a quarter of the rate. Now the tax on that growth stays owed, in the next payment (taxDueFor fresh).
  function taxPaid(c, more) {
    const P = c.Y.plan || {},
      na = noAmtRecs(c.y),
      sh = na.length ? shareOf(c) : null,
      recs = ((S().payroll || {}).est || []).filter(x => x.y === c.y),
      rec = recs.reduce((a, x) => a + (+x.amt || 0), 0) + na.reduce((a, r) => a + assumedOf(r, c, sh), 0) + (more || 0);
    return Math.round((Math.max(rec, +P.paid || 0) + (+P.withheld || 0)) * 100) / 100;
  }
  // The four estimated tax payments for tax year y (a weekend date moves to Monday).
  function taxDates(y) {
    const bump = d => A.bizDay(d);
    // end: the day after the months the payment is for (Q1 is Jan to Mar, Q2 Apr and May, Q3 Jun to Aug, Q4 Sep to Dec)
    return [
      [1, y + '-04-15', y + '-04-01'],
      [2, y + '-06-15', y + '-06-01'],
      [3, y + '-09-15', y + '-09-01'],
      [4, y + 1 + '-01-15', y + 1 + '-01-01'],
    ].map(([q, d, end]) => ({ y, q, date: bump(d), end }));
  }
  // Wave 8 (zv315, zv320; council r125 A): no estimated payment is due for months before the store opened. The day it
  // opened is the owner's answer (asked on the tax line). A year started before y counts as open all year. Unknown: null,
  // and the tax line asks instead of naming payments as missed. The sample store opened in 2022.
  // anchor 19 (a01): "Not open yet" in Quick start: the store opens on its first sale on or after that day
  const firstSale = from =>
    ((A.daySales ? A.daySales.typed(from, '9999-12-31', 'all') : []).find(x => x.net > 0) || {}).d || '';
  const notOpenYet = () => {
    const t = S().tax || {};
    return !t.opened && !!t.notOpen && !firstSale(t.notOpen);
  };
  function openedFor(y) {
    const t = S().tax || {},
      o = t.opened || (t.notOpen && (firstSale(t.notOpen) || t.notOpen)); // w15: "Not open yet" keeps that day
    if (o) return o;
    let ys = null;
    try {
      ys = A.facts ? +A.facts.get('business.year_started') : null;
    } catch (e) {}
    if (ys > 1800) return ys !== +y ? ys + '-01-01' : null;
    return A.demo ? '2022-01-01' : null;
  }
  // fixp1 (p04): a new owner who bought a running store says the day (duties[site].ownedFrom, owner only). Taxes
  // before it were the previous owner's: estimated tax and income tax count from that day, earlier ones are not asked.
  const ownedFrom = () => ((S().duties || {})[S().site] || {}).ownedFrom || '';
  const taxFrom = y => {
    const o = openedFor(y),
      w = ownedFrom();
    return w && (!o || w > o) ? w : o;
  };
  // The part of year y's profit that is the new owner's: sales from the day they took over (by month, the first month
  // by its days), or the months when no sales are typed. 1 when no day is set or it is before the year.
  function ownShare(c) {
    const w = ownedFrom(),
      y = +c.y;
    if (!w || w <= y + '-01-01') return 1;
    if (w >= y + 1 + '-01-01') return 0;
    const k = w.slice(0, 7),
      dim = new Date(y, +w.slice(5, 7), 0).getDate(),
      part = (dim - +w.slice(8) + 1) / dim,
      ms = c.months || [],
      wt = m => (m.k > k ? 1 : m.k === k ? part : 0),
      all = ms.reduce((a, m) => a + (m.sales || 0), 0);
    return all > 0 ? ms.reduce((a, m) => a + (m.sales || 0) * wt(m), 0) / all : ms.reduce((a, m) => a + wt(m), 0) / 12;
  }
  // Anchor 11 (a02): months the store was open in year y, to one decimal (this year: up to this month). The month it
  // opened counts as the part it was open (opened Apr 12: 19 of 30 days), as on Get loan-ready. whole: calendar months
  // with any open day (a monthly bill like rent is paid for the whole first month).
  function monthsOpen(y, whole) {
    const now = new Date(),
      end = +y < now.getFullYear() ? 12 : now.getMonth() + 1,
      o = openedFor(y);
    if (!o || !o.startsWith(String(y))) return end;
    const mo = +o.slice(5, 7),
      dim = new Date(+y, mo, 0).getDate();
    if (mo > end) return end;
    if (whole) return end - mo + 1;
    return Math.max(0.1, Math.round((end - mo + (dim - +o.slice(8) + 1) / dim) * 10) / 10);
  }
  function saveOpened(v) {
    if (!/^\d{4}-\d\d-\d\d$/.test(v || '')) return toast('Pick the day the store opened.');
    if (v > isoDay(new Date())) return toast('That day has not happened yet.');
    const s = S();
    s.tax = s.tax || {};
    s.tax.opened = v;
    A.save();
    toast('Saved. Payments count from ' + A.fmtDate(v) + '.');
    A.route();
  }
  function nextTaxDate(t) {
    const y = +t.slice(0, 4);
    // a payment for months that were over before the owner opened or took over is not theirs (opened Jan 2, 2027: no
    // Jan 15, 2027 payment for 2026)
    const before = x => {
      const o = taxFrom(x.y);
      return !!o && x.end <= o;
    };
    return taxDates(y - 1)
      .slice(3)
      .concat(taxDates(y), taxDates(y + 1))
      .find(x => x.date >= t && !before(x));
  }
  // "Jan to Aug" for months in a row, else "Jan, Mar and May"
  const monthRun = ms => {
    const i = ms.map(m => +m.k.slice(5));
    return ms.length > 2 && i[i.length - 1] - i[0] === ms.length - 1
      ? ms[0].n + ' to ' + ms[ms.length - 1].n
      : ms
          .map(m => m.n)
          .join(', ')
          .replace(/, ([^,]+)$/, ' and $1');
  };
  function taxDueFor(c, n) {
    n = n || nextTaxDate(isoDay(new Date()));
    const plan = planProfit(c),
      set = Math.max(0, plan.profit) * c.rate,
      paid = taxPaid(c),
      // what counts against the year (fixw36: payments marked paid count as their frozen assumed amount)
      paidFull = paid,
      noSales = !(c.salesTotal > 0),
      unsure = !noSales && cogsLow(c),
      opened = taxFrom(n.y), // fixp1 (p04): or the day a new owner took over
      // wave 10 (zv333 #3): the year's tax is spread over the payments due after opening, so they add up to the year
      open = openQs(c, opened),
      nOpen = Math.max(1, open.filter(Boolean).length),
      allStock = stockAll(c) && (!(set > 0) || (opened || openedFor(0) || '').startsWith(String(n.y))),
      share = q => (open[q - 1] ? set / nOpen : 0),
      byNow = open.slice(0, n.q).filter(Boolean).length;
    const amount = noSales || unsure ? null : Math.max(0, Math.round((set * byNow) / nOpen - paidFull)),
      when = A.fmtDate(n.date),
      // Wave 11 (zv348): months with sales but no stock bought make profit, and so the tax, look too high
      resale = !(A.btype && A.btype().base === 'services'),
      noStock =
        resale && c.cogsSrc === 'purchases' && c.months
          ? c.months.filter(
              m => m.sales > 0 && !(m.invBuy > 0) && !(m.stockTyped > 0) && !(opened && m.k < opened.slice(0, 7)),
            )
          : [],
      gapMonths =
        noStock.length && noStock.length < c.months.filter(m => m.sales > 0).length ? noStock.map(m => m.n) : [];
    // zv287: earlier payments this year that went by with nothing recorded paid. zv297 #2 (council r124 A4): each
    // quarter on its own, so recording one payment never hides the others still missing. A total typed on Year-end
    // plan with no payment recorded here can't be split by quarter, so it names none.
    const t = isoDay(new Date()),
      recs = ((S().payroll || {}).est || []).filter(x => x.y === n.y),
      // Dec 27 anchor 14 (a02): a payment whose months have no sales typed is not sized from the other months, or asked
      tk0 = t.slice(0, 7),
      noData = x => {
        const from = x.q === 1 ? x.y + '-01' : taxDates(x.y)[x.q - 2].end.slice(0, 7),
          ms = (c.months || []).filter(
            m => m.k >= from && m.k < x.end.slice(0, 7) && m.k <= tk0 && !(opened && m.k < opened.slice(0, 7)),
          );
        return !noSales && ms.length > 0 && ms.every(m => m.sales == null);
      },
      // fixw37 (a05): the estimate a payment gone by had when it was answered (sug, or the amount assumed)
      frozeOf = x => {
        if (!(x.date < t)) return null;
        const r = recs.find(r => r.q === 'Q' + x.q && (r.sug > 0 || (r.noAmt && r.assumed > 0)));
        return r ? +(r.sug > 0 ? r.sug : r.assumed) : null;
      },
      quarters = taxDates(n.y).map(x =>
        Object.assign({}, x, {
          paid:
            Math.round(
              (recs.filter(r => r.q === 'Q' + x.q).reduce((a, r) => a + (+r.amt || 0), 0) +
                noAmtRecs(n.y)
                  .filter(r => r.q === 'Q' + x.q)
                  .reduce((a, r) => a + assumedOf(r, c), 0)) *
                100,
            ) / 100,
          // anchor 17: marked paid, no amount entered
          noAmt: recs.some(r => r.q === 'Q' + x.q && r.noAmt),
          // w32: what that answer assumed, frozen when it was saved
          assumed: noAmtRecs(n.y)
            .filter(r => r.q === 'Q' + x.q)
            .reduce((a, r) => a + assumedOf(r, c), 0),
          // w16 (a02): the state part on its own, so a short payment names who is still owed
          paidSt:
            Math.round(
              recs
                .filter(r => r.q === 'Q' + x.q && r.to === 'wi' && !unsplit(r, recs))
                .reduce((a, r) => a + (+r.amt || 0), 0) * 100,
            ) / 100,
          // anchor 11 (a05): one amount the owner typed and did not say who it went to (Dec 27 anchor 14: never split)
          split: recs.some(r => r.q === 'Q' + x.q && unsplit(r, recs)),
          noData: noData(x),
          past: x.date < t,
          // wave 8 (zv315): the store was not open yet in the months this payment is for
          before: !open[x.q - 1],
          suggest: Math.round(frozeOf(x) != null ? frozeOf(x) : share(x.q)),
          // fixw36: to the cent, so a payment marked paid holds its share exactly (no "$2" left on the next one)
          exact: Math.round((frozeOf(x) != null ? frozeOf(x) : share(x.q)) * 100) / 100,
          froze: frozeOf(x),
        }),
      ),
      due = quarters.filter(x => x.past && !x.before),
      // fixw36 (a06): payments gone by, marked paid with no amount, hold what their share was when answered. Profit
      // since then (their share grew) is owed now: its tax goes on the next payment, at the full rate.
      fresh =
        amount > 0
          ? due
              .filter(x => (x.noAmt || x.froze != null) && x.q !== n.q)
              .reduce((a, x) => a + Math.max(0, share(x.q) - (x.froze != null ? x.froze : x.paid)), 0)
          : 0,
      // wave 9 (council r126 B): the owner may have paid outside the app ("I paid it" on the line)
      gone = amount > 0 && (recs.length || !paid) ? due.filter(x => !x.paid && !x.noData) : [],
      // Dec 27 anchor 14 (a02): gone by with no sales typed for its months and nothing paid: "type those months first"
      noDataDue = due.filter(x => x.noData && !x.paid),
      // Wave 12 (a05, a06): no payment recorded for the year at all: the earlier ones are "not recorded yet", not
      // missed, and the amount is this payment's own share. Once one is recorded, the others unpaid are missed.
      none = !recs.length && !paid,
      // w15 (a06): a payment with no record is "not recorded yet" until the owner says it was not paid (estNo), even
      // after another one is recorded, so recording one never makes the headline jump
      no = (S().payroll || {}).estNo || [],
      saidNo = x => no.includes(x.y + '-Q' + x.q),
      notRec = opened ? gone.filter(x => !saidNo(x)) : [],
      // with no opening day, ask for it rather than say payments were missed
      missed = opened ? gone.filter(saidNo) : [],
      askOpen = opened ? [] : gone,
      // zv308 F8: a payment well under its quarter's share says so
      // anchor 17 (a06): "Q1 2026 is short $2" was rounding: under $5 is not short
      // w35 (a06): a payment marked paid with no amount is never short (only an amount the owner typed can be)
      short = amount > 0 ? due.filter(x => x.paid && !x.noAmt && x.paid < x.suggest - 5) : [],
      // Wave 11 (zv348): one big Jan 15 figure read as disagreeing with the quarter row. The total stays (the same
      // figure as Year-end's "Still to pay"), split into this payment's own share and what earlier ones still lack
      thisQ = Object.assign(
        quarters[n.q - 1],
        fresh >= 1 && !quarters[n.q - 1].noAmt
          ? { suggest: Math.round(share(n.q) + fresh), fresh: Math.round(fresh) }
          : {},
      ),
      qAmt =
        amount > 0 ? Math.min(amount, thisQ.noAmt ? 0 : Math.max(0, Math.round(thisQ.suggest - thisQ.paid))) : amount,
      // w15 (a06): with some not recorded, the figure is this payment plus the ones the owner said were not paid.
      // w15 (a02, a03, a04): with no opening day, no "$X for earlier ones": this payment only, and the line asks the day
      // Dec 27 anchor 14 (a02): payments with no sales typed for their months are not sized either
      // anchor 17 (a06): earlier payments each within $5 of their share: no "$6 for earlier ones", this payment only
      evenBefore = due.filter(x => x !== thisQ).every(x => x.paid > 0 && (x.noAmt || x.suggest - x.paid < 5)),
      // w32 (a02): earlier payments gone by with nothing paid and no sales typed for their months: the profit typed
      // so far is all due now ("$173 by Jan 15" left the owner short of the $690 owed for the year so far)
      catchUp =
        amount > 0 && opened && !notRec.length && noDataDue.length > 0 && !due.some(x => x !== thisQ && x.paid > 0),
      shown =
        amount > 0 && opened && evenBefore
          ? qAmt
          : catchUp
            ? amount
            : (notRec.length || noDataDue.length) && amount > 0
              ? Math.min(amount, qAmt + missed.reduce((a, x) => a + x.suggest, 0))
              : !opened && askOpen.length
                ? qAmt
                : amount,
      earlier = amount > 0 && opened ? shown - qAmt : 0,
      gapSay = gapMonths.length
        ? 'Rough: no stock bought is logged for ' + monthRun(noStock) + ', so this is too high. '
        : '',
      // Anchor 12 (a02): only December typed for a store open all year read as the whole year's tax. Months gone by
      // with no sales typed (since it opened, or Jan 1) are named, and the figure says it is partial.
      tk = t.slice(0, 7),
      unTyped =
        noSales || !c.monthsMissing
          ? []
          : c.monthsMissing.filter(m => m.k < tk && m.k.startsWith(c.y + '') && !(opened && m.k < opened.slice(0, 7))),
      typedMs = unTyped.length ? (c.months || []).filter(m => m.sales != null) : [],
      partSay = unTyped.length
        ? monthRun(unTyped) +
          ' ' +
          c.y +
          (unTyped.length === 1 ? " isn't" : " aren't") +
          ' typed yet, so this counts ' +
          (typedMs.length <= 2
            ? typedMs.map(m => new Date(m.k + '-15T12:00:00').toLocaleString('en-US', { month: 'long' })).join(' and ')
            : typedMs.length + ' months') +
          ' only. '
        : '';
    const out = Object.assign({}, n, {
      set,
      rate: c.rate,
      paid,
      // w32 (a05): the part of paid that is assumed (marked paid with no amount), and how many payments
      assumed: Math.round(quarters.reduce((a, x) => a + (x.assumed || 0), 0) * 100) / 100,
      assumedN: quarters.filter(x => x.noAmt).length,
      paidFull,
      // fixp10 (p24): each at its share to the cent (x.exact, what "marked paid" freezes), not rounded to the dollar:
      // three rounded shares left Money's "income tax $1,605" $2 off the Jan 15 payment's $1,607
      paidIf: notRec.length
        ? taxPaid(
            c,
            notRec.reduce((a, x) => a + (+x.exact || 0), 0),
          )
        : paidFull,
      amount: shown,
      // the year so far less what is recorded paid, even when nothing is recorded (the lender package)
      total: amount,
      none,
      notRec,
      noSales,
      unsure,
      // Anchor 9 (a05): Tax year's "likely low until you add shelf value", for Money's set-aside too (same test)
      noShelf: !unsure && c.cogsSrc === 'purchases' && c.purchases > 0 && !stockUnder(c),
      // all of it may still be on the shelf: no profit at all, or the store's first year (its opening stock)
      allStock: !unsure && allStock,
      // wave 10 (council r127 E): with supplier costs missing, what is missing and a rough figure, always labelled rough
      why: unsure ? supWhat(c) : null,
      rough: unsure ? Math.max(0, Math.round((set * byNow) / nOpen - paidFull)) : null,
      // what the rough figure takes for item costs, and a figure from the first weeks only ("so far")
      guess: unsure ? plan.guess : null,
      early: plan.early,
      // fixw39 (a04): $0 because costs are more than sales so far (said as the reason, never "too high")
      roughLoss: unsure && !(set > 0),
      missed,
      askOpen,
      opened,
      short,
      quarters,
      qAmt,
      gapMonths,
      gapSay,
      unTyped,
      partSay,
      noData: noDataDue,
      noDataSay: noDataDue.length && unTyped.length ? monthRun(unTyped) + ' ' + c.y : '',
      // anchor 17 (a01): "Can't tell yet: 1 supplier bill not paid yet: counts when paid. Next…" read garbled. One action.
      // fixw38 (a01): a supplier bill due after the payment can't firm it up: say what to pay by then
      text: unsure
        ? unpaidSup().length && !unpaidSup().some(a => !a.due || a.due <= n.date)
          ? 'Next estimated tax is due ' +
            when +
            ': about ' +
            usd(Math.max(0, Math.round((set * byNow) / nOpen - paidFull))) +
            ' (rough). Pay that by then. Your ' +
            (unpaidSup().length === 1 ? (unpaidSup()[0].name || 'supplier') + ' bill is' : 'supplier bills are') +
            ' due after it, so it counts once paid.'
          : unpaidSup().length
            ? 'Income tax estimate firms up when you mark the ' +
              (unpaidSup().length === 1
                ? (unpaidSup()[0].name || 'supplier') + ' bill'
                : unpaidSup().length + ' supplier bills') +
              ' paid. Next estimated tax is due ' +
              when +
              '.'
            : supSay() +
              '. ' +
              (plan.guess && (set * byNow) / nOpen - paidFull >= 1
                ? 'Until then, about ' + usd(Math.round((set * byNow) / nOpen - paidFull)) + ' is a rough guess. '
                : '') +
              'Next estimated tax is due ' +
              when +
              '.'
        : amount == null
          ? 'Next estimated tax is due ' + when + '. Add your ' + c.y + ' sales to see how much.'
          : amount > 0 && !opened && askOpen.length
            ? gapSay +
              'Next payment: about ' +
              usd(shown) +
              ' by ' +
              when +
              ' (estimate, this payment only; tell us when you opened to check earlier ones)'
            : amount > 0 && (notRec.length || noDataDue.length) && earlier <= 1
              ? // Fixw13 (a05, a06): with earlier ones not recorded, say this is the next one only, if they were paid
                gapSay +
                'Next payment: about ' +
                usd(shown) +
                ' by ' +
                when +
                ' (estimate, if the earlier ones were paid)'
              : amount > 0
                ? gapSay +
                  'Pay about ' +
                  usd(shown) +
                  ' by ' +
                  when +
                  ' (estimate)' +
                  (earlier > 1 ? ': ' + usd(qAmt) + ' for this payment and ' + usd(earlier) + ' for earlier ones' : '')
                : // Anchor 12 (a04): nothing paid and no profit is not "what is paid covers it"
                  !(set > 0) && !paid && allStock
                  ? 'No income tax shows yet, and that is likely too low: all the stock you bought counts as a cost until your Dec 31 stock count. Next estimated tax is due ' +
                    when +
                    '.'
                  : !(set > 0) && !paid
                    ? 'Nothing owed yet: no profit so far this year. Next estimated tax is due ' + when + '.'
                    : 'Next estimated tax is due ' + when + '. What is paid covers it so far (estimate).',
    });
    if (partSay && amount > 0) out.text = out.text.replace(/\(estimate/, '(partial estimate') + '. ' + partSay.trim();
    // fixp1 (p04): counted from the day a new owner took over, and said so
    const own = ownedFrom();
    if (own > n.y + '-01-01' && own < n.y + 1 + '-01-01') {
      out.ownFrom = own;
      out.text += (/[.]$/.test(out.text) ? ' ' : '. ') + 'Counted from ' + A.fmtDate(own) + ', when you took over.';
    }
    if (catchUp && earlier > 1) {
      const nb = due.filter(x => x !== thisQ).length;
      out.catchUp = nb;
      out.text +=
        (/[.]$/.test(out.text) ? ' ' : '. ') +
        nb +
        (nb === 1 ? ' earlier payment has' : ' earlier payments have') +
        ' no payment saved: paying now limits the penalty.';
    }
    // fixp5 (p11): not open yet and nothing owed: no payment date to worry about
    if (notOpenYet() && !(out.total > 0))
      out.text = 'No estimated income tax before you open. It starts after your first sale.';
    return out;
  }
  // fixw38 (a02): a year whose return day (Apr 15 the next year) has gone by and that is not marked filed: its rows ask
  // "Did you file 2025?" first, never penalty words next to "the return settles it"
  const retGone = y => +y < new Date().getFullYear() && isoDay(new Date()) > +y + 1 + '-04-15' && !filedYes(y);
  const fileFirst = y =>
    retGone(y)
      ? h(
          'b',
          { class: 'filefirst' },
          'Did you file ' +
            y +
            '? If you did, its return settled these: tap "' +
            y +
            ' is filed and settled" below. If not: ',
        )
      : '';
  // A year whose four payments have all gone by: what is still unpaid is settled on that year's tax return.
  function pastYearDue(c) {
    const d = taxDueFor(c, taxDates(c.y)[3]);
    if (!d.opened) d.amount = d.total; // a year gone by: its return settles the whole year
    d.pastYear = true;
    // fixp1 (p04): a year over before the new owner took over was the previous owner's: not asked, not owed
    if (ownedFrom() >= c.y + 1 + '-01-01') {
      Object.assign(d, {
        settled: true,
        notMine: true,
        notRec: [],
        missed: [],
        noData: [],
        short: [],
        amount: 0,
        total: 0,
      });
      d.text = 'For ' + c.y + ': before you owned the store. Not yours to pay.';
      return d;
    }
    // Dec 27 anchor 14 (a06): the owner said the year is filed and settled: nothing is past due or owed for it
    if (filedYes(c.y)) {
      Object.assign(d, { settled: true, notRec: [], missed: [], noData: [], short: [], amount: 0, total: 0 });
      d.text = 'For ' + c.y + ': filed and settled (you said so).';
      return d;
    }
    d.text = d.unsure
      ? supSay() + ' for ' + c.y + '.'
      : d.amount == null
        ? 'Add your ' + c.y + ' sales to see the tax for ' + c.y + '.'
        : d.notRec.length
          ? 'For ' +
            c.y +
            (d.none ? ': no estimated payment recorded yet.' : ': ' + d.notRec.length + ' payments not recorded yet.')
          : d.amount > 0
            ? retGone(c.y)
              ? 'For ' +
                c.y +
                ': did you file your return? If not, about ' +
                usd(d.amount) +
                ' more than the estimates paid (estimate) was due with it.'
              : 'For ' +
                c.y +
                ': about ' +
                usd(d.amount) +
                ' more than the estimates paid (estimate). Your ' +
                c.y +
                ' tax return settles it.'
            : 'For ' + c.y + ': what is paid covers it so far (estimate).';
    return d;
  }
  // Wave 10 (zv333 #2, council r127 C): "I paid it" asks which payment, the day and the amount, and saves it as an
  // Owner pay payment record, the one place the tax figures read. First it looks for a record already there for another
  // quarter or year near that due day (a Jan 15 payment saved under the new year), so nothing is counted twice.
  const estRecs = () => {
    const s = S();
    s.payroll = s.payroll || {};
    return (s.payroll.est = s.payroll.est || []);
  };
  function nearRecs(x) {
    const near = (d, due) => d >= A.addDays(due, -45) && d <= A.addDays(due, 45);
    // a record whose own due day is far from the day it was paid, but near this payment's due day
    return estRecs().filter(r => {
      const own = taxDates(+r.y)[+String(r.q).slice(1) - 1];
      return !(r.y === x.y && r.q === 'Q' + x.q) && near(r.date, x.date) && !(own && near(r.date, own.date));
    });
  }
  // Dec 27 anchor 13 (a05): after a save the form opened again on the next payment, so a Wisconsin payment for Q1 was
  // saved as Q2. The payment just saved: the next form drawn for that year opens on the same quarter and day.
  let estAgain = null;
  const againFor = list => {
    const a = estAgain;
    if (!a || Date.now() - a.t > 60000 || (list.length && list[0].y !== a.y)) return null;
    estAgain = null;
    return a;
  };
  function iPaidIt(list, label) {
    const box = h('span', { class: 'ipaid' });
    const btn = h('button', { class: 'btn sm ghost', type: 'button', onclick: () => form() }, label || 'I paid it');
    const again = againFor(list);
    if (again && again.open && !list.some(x => x.y === again.y && x.q === again.q))
      list = [taxDates(again.y)[again.q - 1]].concat(list);
    function form() {
      const ts = A.taxState ? A.taxState() : {},
        pick = h(
          'select',
          { 'aria-label': 'Which payment' },
          list.map((x, i) => h('option', { value: String(i) }, 'Q' + x.q + ' ' + x.y + ', due ' + dayOf(x))),
        ),
        day = h('input', { type: 'date', 'aria-label': 'Day you paid', max: isoDay(new Date()) }),
        amt = h('input', { type: 'number', step: '0.01', min: '0.01', 'aria-label': 'Amount paid ($)' }),
        to = h(
          'select',
          { 'aria-label': 'Paid to' },
          h('option', { value: 'fed' }, 'IRS'),
          h('option', { value: 'wi' }, ts.wi ? 'Wisconsin' : 'Your state'),
        ),
        found = h('span', { class: 'small', style: 'display:block' });
      const x = () => list[+pick.value];
      const said = h('span', { class: 'small estsaid', role: 'status', style: 'display:block' });
      if (again) {
        pick.value = String(list.findIndex(q => q.y === again.y && q.q === again.q));
        day.value = again.date;
        day.dataset.typed = '1';
        to.value = again.to;
        said.textContent = again.say;
      }
      const done = t => {
        A.save();
        toast(t);
        A.route();
      };
      // a record already there near this due day: say so first, and move it instead of adding a second one
      const look = () => {
        const near = nearRecs(x());
        amt.placeholder = 'what you paid'; // Anchor 7 (a05, a06): not today's estimate
        found.replaceChildren(
          ...near.map(r =>
            h(
              'span',
              { style: 'display:block' },
              'Already recorded: ' +
                usd(+r.amt) +
                ' on ' +
                A.fmtDate(r.date) +
                ', saved for ' +
                r.q +
                ' ' +
                r.y +
                '. Is that this payment? ',
              h(
                'button',
                {
                  class: 'btn sm',
                  type: 'button',
                  onclick: () => {
                    r.y = x().y;
                    r.q = 'Q' + x().q;
                    done('Moved to Q' + x().q + ' ' + x().y + '. Nothing is counted twice.');
                  },
                },
                'Yes, it is for Q' + x().q,
              ),
            ),
          ),
        );
      };
      // w18 (a02): the day starts on the payment's due day while that is past (a 2025 payment is not paid today)
      const dayDef = () => {
        if (!day.dataset.typed) day.value = x().date < isoDay(new Date()) ? x().date : isoDay(new Date());
      };
      day.addEventListener('input', () => (day.dataset.typed = '1'));
      pick.onchange = () => {
        dayDef();
        look();
      };
      to.onchange = look;
      dayDef();
      const save = h(
        'button',
        {
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            const v = Math.round(+amt.value * 100) / 100;
            if (!/^\d{4}-\d\d-\d\d$/.test(day.value)) return toast('Pick the day you paid.');
            if (!(v > 0)) return toast('Type the amount you paid.');
            // at: when it was saved, so Recent changes names it (Dec 27, a05: it showed as "Payroll added")
            const r = {
              id: uid(),
              y: x().y,
              q: 'Q' + x().q,
              to: to.value,
              date: day.value,
              amt: v,
              at: new Date().toISOString(),
            };
            estRecs().push(r);
            // the other one still unpaid for this quarter: To switches to it, and the form asks
            const other = r.to === 'fed' ? 'wi' : 'fed',
              left = !ts.noIncome && !estRecs().some(e => e.y === r.y && e.q === r.q && e.to === other),
              nm = t => payTo({ to: t });
            estAgain = {
              t: Date.now(),
              y: r.y,
              q: x().q,
              date: r.date,
              to: other,
              open: left, // both parts recorded: the form stays shut, so the next one starts fresh
              say:
                'Saved ' +
                r.q +
                ' ' +
                nm(r.to) +
                ' ' +
                (v % 1 ? '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2 }) : usd(v)) +
                '. Also paying ' +
                nm(other) +
                ' for ' +
                r.q +
                '?',
            };
            done(estSaid(r));
          },
        },
        'Save payment',
      );
      box.replaceChildren(
        h(
          'span',
          { class: 'row small', style: 'display:flex' },
          h('label', { class: 'f' }, 'Which one', pick),
          h('label', { class: 'f' }, 'Day paid', day),
          h('label', { class: 'f' }, 'Amount ($)', amt),
          h('label', { class: 'f' }, 'To', to),
          save,
        ),
        said,
        found,
        h('span', { class: 'small muted' }, 'Paid more than one? Save each one. All payments: '),
        h('a', { class: 'small', href: '#/ownerpay' }, 'Owner pay'),
      );
      look();
    }
    box.append(btn);
    if (again) {
      if (again.open) form();
      // Dec 27 anchor 13 (a05): Money jumped to the bottom after Save payment. Bring the table and the form into view,
      // and put focus on the row just saved.
      setTimeout(() => {
        const blk = box.closest('.taxdue'),
          tbl = blk && blk.querySelector('.esttable'),
          row = tbl && tbl.querySelector('tr[data-q="' + again.y + '-Q' + again.q + '"]');
        (tbl || box).scrollIntoView({ block: 'start' });
        if (row) {
          row.tabIndex = -1;
          row.classList.add('justsaved');
          row.focus({ preventScroll: true });
        }
      }, 50);
    }
    return box;
  }
  // w15 (a05): the IRS and state parts of a tax figure, where the app knows the state has income tax (the Ripple
  // brackets, in the same shares as the rate). null: not known, or no state income tax.
  function incSplit(amt) {
    const R = window.Ripple,
      ts = A.taxState ? A.taxState() : {};
    if (!R || !R.taxRate || !R.forState || !(amt > 0) || ts.noIncome) return null;
    const st = R.forState(Object.assign({}, R.DEFAULTS, S().ripple || {}));
    if (!(st.wi > 0)) return null;
    const t = R.taxRate(st),
      part = Math.round((amt * t.wi) / t.all);
    return { fed: Math.round(amt) - part, st: part, name: ts.wi ? 'Wisconsin' : ts.picked ? ts.label : 'your state' };
  }
  // w16 (a02): what is still short on payments partly paid, by who it goes to (an IRS payment leaves the state part)
  // Anchor 11 (a02, a05): the rate covers federal and state income tax. Where the app can't split a figure (or split
  // one typed amount itself), what is short is owed to both: "federal + Ohio", not "IRS".
  const bothName = () => {
    const ts = A.taxState ? A.taxState() : {};
    return ts.noIncome ? 'IRS' : 'federal + ' + (ts.wi ? 'Wisconsin' : ts.picked ? ts.label : 'your state');
  };
  const shortWho = list => {
    let fed = 0,
      st = 0,
      both = 0,
      name = '';
    list.forEach(x => {
      const sp = incSplit(x.suggest);
      if (!sp || x.split) return (both += Math.max(0, x.suggest - x.paid));
      name = sp.name;
      st += Math.max(0, sp.st - x.paidSt);
      fed += Math.max(0, sp.fed - (x.paid - x.paidSt));
    });
    return [
      both > 1 && bothName() + ' about ' + usd(both),
      fed > 1 && 'IRS about ' + usd(fed),
      st > 1 && name + ' about ' + usd(st),
    ].filter(Boolean);
  };
  // who a saved payment went to: a "before the app" amount the app could not split covers both
  const payTo = r => {
    const ts = A.taxState ? A.taxState() : {};
    if (r.to === 'both') return bothName() + ' (not split)';
    if (r.to !== 'fed') return ts.wi ? 'Wisconsin' : ts.picked ? ts.label : 'your state';
    return r.before && !incSplit(1000) ? bothName() : 'IRS';
  };
  // Dec 27 anchor 14 (a05): an amount the owner did not say who it went to ('both'), or an older "before the app" amount
  // the app split by itself (an IRS and a state part saved at the same moment, not typed as parts: no own flag)
  function unsplit(r, recs) {
    if (r.to === 'both') return true;
    return (
      !!r.before &&
      !r.own &&
      (recs || []).some(f => f !== r && f.y === r.y && f.q === r.q && f.at === r.at && f.before && f.to !== r.to)
    );
  }
  // Dec 27 anchor 14 (a06): a year the owner said is filed (the lender package's record, duties[site].filed, owner
  // only). Tax is the owner's, so any store's answer counts.
  const filedYes = y => Object.values(S().duties || {}).some(d => d && d.filed && d.filed[y] && d.filed[y].yes);
  // one tap: "2025 is filed and settled", which closes the year everywhere (Money, Today, Tax year, the lender)
  // fixw37 (a02): it asks first, in the page (no browser box), and says what it hides. open: the year's open estimates
  // ($, when known). quiet: a link, on its own line under the rows (it sat close enough to the rows to be tapped by mistake)
  function settleBtn(y, after, open, quiet) {
    const go = () => {
      const s = S(),
        d = ((s.duties = s.duties || {})[s.site] = s.duties[s.site] || {}),
        f = (d.filed = d.filed || {}),
        was = f[y];
      f[y] = { yes: true, settled: true, at: new Date().toISOString() };
      A.save();
      if (after) after();
      else A.route();
      A.undoToast(y + ' marked filed and settled.', () => {
        if (was) f[y] = was;
        else delete f[y];
        A.save();
        if (after) after();
        else A.route();
      });
    };
    const b = h(
      'button',
      {
        class: (quiet ? 'linkbtn small' : 'btn sm ghost') + ' settleyr',
        type: 'button',
        onclick: () => {
          const ask = h(
            'span',
            { class: 'small settleask', role: 'status', style: 'display:block' },
            'Mark all of ' +
              y +
              ' filed and settled? ' +
              (open >= 1
                ? 'This hides ' + usd(Math.round(open)) + ' of open estimates. '
                : 'This hides its open estimates. '),
            h('button', { class: 'btn sm settleyes', type: 'button', onclick: go }, 'Yes'),
            ' · ',
            h('button', { class: 'linkbtn small', type: 'button', onclick: () => ask.replaceWith(b) }, 'Cancel'),
          );
          b.replaceWith(ask);
        },
      },
      y + ' is filed and settled (paid with the return or by my preparer)',
    );
    return b;
  }
  // w15 (a06): payments with no record get a tick-list, like sales tax: ticked ones are saved paid at about their
  // share (day not known), unticked ones and "No" are kept as not paid (payroll.estNo), so they count as owed.
  // w16 (a06): amt: what the owner typed for each one ticked (else the estimate). The ones not picked are kept as
  // not paid (estNo). Returns the records added (w19: "Yes, all paid" on Money uses it too, and can undo them).
  // Dec 27 (a05): days: the day each was sent, where typed
  // Dec 27 anchor 14 (a05): never split by the app. to: who each was sent to ('fed', 'wi', 'both' = not split, or
  // 'split' with stAmt the state part the owner typed). Not said: 'both' (one record, "Paid (not split)").
  function estSave(list, picked, amt, days, to, stAmt) {
    const p = (S().payroll = S().payroll || {}),
      at = new Date().toISOString(),
      out = [];
    p.est = p.est || [];
    p.estNo = p.estNo || [];
    list.forEach(x => {
      const k = x.y + '-Q' + x.q;
      if (!picked.includes(x)) return p.estNo.includes(k) || p.estNo.push(k);
      const i = list.indexOf(x),
        v = amt ? amt[i] : x.suggest,
        ts = A.taxState ? A.taxState() : {},
        t = ts.noIncome ? 'fed' : (to && to[i]) || 'both',
        s = stAmt ? +stAmt[i] || 0 : 0,
        parts =
          t === 'split'
            ? s > 0 && s < v
              ? [
                  ['fed', Math.round((v - s) * 100) / 100],
                  ['wi', s],
                ]
              : [[s >= v ? 'wi' : 'both', v]]
            : [[t, v]];
      const date = (days && days[i]) || '';
      parts.forEach(([to, amt]) =>
        out.push(
          Object.assign(
            { id: uid(), y: x.y, q: 'Q' + x.q, to, date, amt, before: true, at },
            parts.length > 1 ? { own: true } : {},
            sugOf(x),
          ),
        ),
      );
    });
    p.est.push(...out);
    return out;
  }
  // fixw37 (a05): a payment gone by keeps the estimate it had when it was answered (sug), so later profit never
  // moves its row ("$1,861" next to "assumed $1,868"); the tax on that profit goes on the next payment (taxDueFor fresh)
  const sugOf = x =>
    x.date && x.date < isoDay(new Date()) && x.suggest > 0
      ? { sug: Math.round((x.exact > 0 ? x.exact : x.suggest) * 100) / 100 }
      : {};
  // Dec 27 anchor 17 (a05): "Yes, all of 2026" / ticked in "Some": paid, no amount and no day entered. Returns them.
  function estMark(list) {
    const p = (S().payroll = S().payroll || {}),
      at = new Date().toISOString(),
      out = list.map(x => ({
        id: uid(),
        y: x.y,
        q: 'Q' + x.q,
        to: 'both',
        date: '',
        amt: 0,
        noAmt: true,
        // w32: the amount assumed, frozen now (the quarter's share at this answer)
        assumed: x.suggest > 0 ? Math.round((x.exact > 0 ? x.exact : x.suggest) * 100) / 100 : undefined,
        before: true,
        at,
        ...sugOf(x),
      }));
    (p.est = p.est || []).push(...out);
    return out;
  }
  // open: start with the tick list showing (w19: "Mark them paid" on Money opens it)
  function estTick(list, open) {
    const box = h('span', { class: 'esttick' });
    const done = (picked, amt) => {
      estSave(list, picked, amt);
      A.save();
      toast(picked.length ? 'Marked ' + picked.length + ' paid.' : 'Saved: not paid.');
      A.route();
    };
    const pick = () => {
      const boxes = list.map(() => h('input', { type: 'checkbox', checked: '' })),
        // w16 (a06): the amount paid, so what is saved is what was really paid. Anchor 7 (a05, a06): empty, not
        // today's estimate (a real owner paid what their accountant said)
        amts = list.map((x, i) =>
          h('input', {
            type: 'number',
            step: '0.01',
            min: '0',
            inputmode: 'decimal',
            'aria-label': 'Amount paid for Q' + x.q + ' ' + x.y + ' ($)',
            placeholder: 'what you paid',
            style: 'width:7.5rem',
          }),
        ),
        go = h('button', { class: 'btn sm', type: 'button' });
      const count = () => {
        const n = boxes.filter(b => b.checked).length;
        go.textContent = n ? 'Mark ' + (n === 1 ? 'this 1' : 'these ' + n) + ' paid' : 'None paid';
      };
      boxes.forEach(b => (b.onchange = count));
      go.onclick = () => {
        const v = amts.map(a => Math.round(+a.value * 100) / 100);
        if (list.some((x, i) => boxes[i].checked && !(v[i] > 0))) return toast('Type the amount paid, or untick it.');
        // Anchor 11 (a02): every one ticked, more than one: say what it marks before it does
        const all = list.length > 1 && boxes.every(b => b.checked),
          sum = v.reduce((a, x) => a + (x || 0), 0),
          full = list.every((x, i) => v[i] >= x.suggest - 1);
        if (
          all &&
          !confirm('Mark all ' + list.length + ' as paid ' + (full ? 'in full' : '(' + usd(sum) + ' in all)') + '?')
        )
          return;
        done(
          list.filter((x, i) => boxes[i].checked),
          v,
        );
      };
      count();
      box.replaceChildren(
        'Untick any you did not pay:',
        h(
          'span',
          { class: 'estpick', style: 'display:block' },
          ...list.map((x, i) =>
            h(
              'label',
              { style: 'display:block' },
              boxes[i],
              ' Q' + x.q + ' ' + x.y + ', due ' + dayOf(x) + ': paid $',
              amts[i],
            ),
          ),
        ),
        go,
      );
    };
    box.append(
      h('button', { class: 'btn sm', type: 'button', onclick: pick }, 'Mark them paid'),
      ' ',
      iPaidIt(list, 'Record it'),
      ' ',
      // fixw38 (a02): one tap saved three payments as not paid (a tap meant for a date above it). It asks first.
      h('button', { class: 'linkbtn small', type: 'button', onclick: noAsk }, 'Not paid'),
    );
    function noAsk() {
      const was = [...box.childNodes];
      box.replaceChildren(
        'Save ' + list.map(dayOf).join(', ') + ' as not paid? ',
        h('button', { class: 'btn sm noyes', type: 'button', onclick: () => done([]) }, 'Yes, not paid'),
        ' ',
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => box.replaceChildren(...was) }, 'Cancel'),
      );
    }
    if (open) pick();
    return box;
  }
  // Wave 12 (a02): the toast says what was saved, not where. "Saved: $2,478 estimated tax, Q2 2025 (IRS)"
  function estSaid(r) {
    return 'Saved: ' + usd(+r.amt) + ' estimated tax, ' + r.q + ' ' + r.y + ' (' + payTo(r) + ')';
  }
  // The last year's (or the year picked on Tax year, when earlier) payments with no payment recorded: {y, missed,
  // each, owed, none} or null. none: nothing recorded for that year at all ("not recorded yet", not missed). The
  // shared tax block shows it in one line; the lender package lists it as tax possibly owed.
  async function missedPast(y) {
    const now = new Date().getFullYear();
    y = y || (S().booksYear && +S().booksYear < now ? +S().booksYear : now - 1);
    const d = pastYearDue(await compute(y, 'all')),
      l = d.notRec && d.notRec.length ? d.notRec : d.missed;
    if (!l || !l.length) return null;
    return { y, missed: l, none: !!d.notRec.length, each: l[0].suggest, owed: d.total, days: l.map(dayOf) };
  }
  // Wave 12 (a05): last year's payments, one line under this year's in the shared tax block (Money, Owner pay, Tax
  // summary, Tax year), so every screen tells the same story for each year.
  // Anchor 10 (a02): a payment the owner said was not paid is "Missed", said kindly, with how to pay
  // Dec 27 anchor 16 (a02): plainly which payments are past due and what a partly paid one still lacks ("Jun 15 and
  // Sep 15 are past due ($1,961 each); Q2 is short $764"); the penalty in one folded line. short: partly paid quarters.
  function missedSay(list, short) {
    const x = incSplit(1000),
      who = x ? 'The IRS and ' + x.name + ' add' : 'The IRS adds',
      left = q => Math.max(0, (q.suggest || 0) - (q.paid || 0)),
      sh = (short || []).filter(q => left(q) >= 5 && !list.includes(q)),
      days = list.map(q => A.fmtDate(q.date) + ' (' + usd(left(q)) + ')'),
      say = [
        days.length &&
          (days.length > 1 ? days.slice(0, -1).join(', ') + ' and ' + days[days.length - 1] : days[0]) +
            (days.length > 1 ? ' are' : ' is') +
            ' past due',
        sh.length && sh.map(q => 'Q' + q.q + ' ' + q.y + ' is short ' + usd(left(q))).join(', '),
      ].filter(Boolean);
    return [
      h('b', null, say.join('; ') + '. '),
      'Pay at ',
      h('a', { href: 'https://www.irs.gov/payments', target: '_blank', rel: 'noopener' }, 'irs.gov/payments'),
      '. ',
      h(
        'details',
        { class: 'penfold', style: 'display:inline' },
        h('summary', { style: 'display:inline' }, 'Late fees? ›'),
        who + ' an underpayment penalty, like interest, for each day it is late. Paying now stops it growing. ',
      ),
      // fixp1 (p03): the prior-year safe harbor, next to "short", with its source
      sh.length || days.length
        ? h(
            'span',
            { class: 'small safeharbor', style: 'display:block' },
            // fixp12 (p28 #5): "short" after paying: say what the quarter's share is measured against
            sh.length
              ? 'Short means less than a quarter of ' +
                  sh[0].y +
                  "'s estimate as it stands today, so it can grow as the year's profit grows. "
              : '',
            'Paid at least your whole ' +
              ((list[0] || sh[0]).y - 1) +
              ' tax this year, in 4 parts on time (110% if your income was over $150,000)? Then there is usually no federal penalty. ',
            h(
              'a',
              { href: 'https://www.irs.gov/instructions/i2210', target: '_blank', rel: 'noopener' },
              'IRS Form 2210 instructions',
            ),
          )
        : '',
      ' Paid it already? ',
    ];
  }
  function pastLine(d, noHead) {
    const days = d.none ? d.days.join(', ') : orJoin(d.days),
      each = d.each > 0 ? ' (about ' + usd(d.each) + ' each)' : '';
    return h(
      'p',
      { class: 'msg taxmissedpast' + (d.none ? '' : ' warn') },
      noHead ? '' : yrHead(d.y),
      // Dec 27 anchor 14 (a06): nothing answered is not "owed"; a year done with its return closes in one tap
      d.none
        ? 'Not answered: did you pay ' + d.y + '? Due ' + days + each + '. '
        : [fileFirst(d.y), missedSay(d.missed)],
      d.none ? estTick(d.missed) : iPaidIt(d.missed),
      ' ',
      d.y < new Date().getFullYear() ? [settleBtn(d.y, null, d.owed), ' '] : '',
      h(
        'a',
        {
          href: '#/books',
          onclick: () => {
            S().booksYear = d.y;
            delete S().booksYearAt;
            A.save(true);
          },
        },
        'See ' + d.y + ' on Tax year',
      ),
    );
  }
  // The next payment, worked out from all stores (tax is the owner's, not one store's).
  async function taxDue() {
    const n = nextTaxDate(isoDay(new Date()));
    return taxDueFor(await compute(n.y, 'all'), n);
  }
  // The headline line: bold amount and date, and how it is figured, with a link to Owner pay to record a payment.
  // w16: "Jun 16, Sep 15 or Jan 15, 2026" (a date may carry its year, so no comma search)
  const orJoin = l => (l.length > 1 ? l.slice(0, -1).join(', ') + ' or ' + l[l.length - 1] : l.join(''));
  // w16 (a02, a06): a date in another year than the tax year keeps its year (Q4's Jan 15 is next year's)
  const dayOf = x =>
    x.y && x.date.slice(0, 4) !== String(x.y) ? A.fmtDate(x.date) : A.fmtDate(x.date).replace(/, \d{4}$/, '');
  // Fixw13 (a05, a06): each year's lines start with the year, so no line reads as another year's
  const yrHead = y => h('b', { class: 'taxyr', style: 'display:block' }, y + ' estimated tax');
  // The opening-day question on the tax line (wave 8, zv315).
  function openAsk(d) {
    const inp = h('input', { type: 'date', max: isoDay(new Date()), 'aria-label': 'Day the store opened' });
    return h(
      'span',
      { class: 'small taxopen', style: 'display:block' },
      'Estimated tax is due only for the months the store was yours and open. When did it open? (Took it over? Type that day.) ',
      inp,
      ' ',
      h('button', { class: 'btn sm', type: 'button', onclick: () => saveOpened(inp.value) }, 'Save'),
      ' Then the app can tell if ' + orJoin(d.askOpen.map(dayOf)) + (d.askOpen.length > 1 ? ' were' : ' was') + ' due.',
    );
  }
  // w32 (a05): "Type the real amount" opens Money's form for amounts sent outside the app (IRS / state split)
  function realAmt(t) {
    return h(
      'a',
      {
        class: 'realamt',
        href: '#/money/estamt',
        onclick: e => {
          const d = document.querySelector('main details.estchange');
          if (!d) return;
          e.preventDefault();
          d.open = true;
          d.scrollIntoView({ behavior: 'smooth', block: 'start' });
        },
      },
      t || 'Type the real amount',
    );
  }
  function taxHead(d, here) {
    if (d.unsure)
      return h(
        'p',
        { class: 'taxdue taxunsure' },
        yrHead(d.y),
        h('b', null, d.text),
        h(
          'span',
          { class: 'small' },
          ' ' + d.why.t + ' ',
          d.why.href === '#/books'
            ? h('a', { href: '#/books', onclick: toShelf }, d.why.a)
            : [
                h('a', { href: '#/books', onclick: toStock }, 'Add stock bought by month ›'),
                ' (or log each supplier bill in ',
                h('a', { href: '#/expenses' }, 'Expenses'),
                ').',
              ],
          ' ' + roughSay(d),
        ),
      );
    return h(
      'p',
      { class: 'taxdue' },
      yrHead(d.y),
      h('b', null, d.text),
      h(
        'span',
        { class: 'small muted' },
        (live().length > 1 ? ' · All stores.' : ' ·') + ' From Tax year profit x your tax rate, less what is paid. ',
        // w34 (a02): opens Owner pay on the year shown (2025's link opened 2026)
        here === 'ownerpay'
          ? null
          : h('a', { href: '#/ownerpay', onclick: () => (S().payYear = +d.y || undefined) }, 'Record a payment'),
      ),
      partners() && here ? partnerNote() : null,
      rateNote(d),
      splitNext(d),
      // w35 (a02): a year gone by asks "filed?" first, above its table
      d.pastYear ? notRecLine(d) : null,
      estTable(d),
      d.askOpen && d.askOpen.length ? openAsk(d) : null,
      d.pastYear ? null : notRecLine(d),
      (d.missed && d.missed.length) || (d.short && d.short.length && !d.pastYear)
        ? h(
            'span',
            { class: 'small taxmissed', style: 'display:block' },
            d.pastYear ? fileFirst(d.y) : '',
            missedSay(d.missed || [], d.pastYear ? [] : d.short),
            iPaidIt(d.missed && d.missed.length ? d.missed : d.short),
          )
        : null,
      d.pastYear && !d.settled ? settleLine(d) : null,
      // a payment just saved with nothing else left to record this year: its form still opens (the other part)
      estAgain && estAgain.open && estAgain.y === d.y && !d.pastYear
        ? h('span', { class: 'small', style: 'display:block' }, iPaidIt([], 'Record a payment'))
        : null,
    );
  }
  // Dec 27 anchor 15 (a05): who gets the next payment: "Jan 15: IRS about $1,690 · Wisconsin about $418", in the same
  // shares as the rate. A state whose rate is not typed is not in the estimate, so all of it is the IRS's.
  function splitNext(d) {
    const ts = A.taxState ? A.taxState() : {};
    if (d.unsure || d.pastYear || !(d.amount > 0) || ts.noIncome || !window.Ripple) return null;
    // fixp1 (p03): a payment gone by and part paid keeps its own split (an IRS payment leaves the state part short), as
    // its row says; only the rest goes by the rate's shares. It said IRS $304 · Wisconsin $65 over rows of $22 · $347.
    // fixp13 (p28): an earlier short payment counts only when the figure holds it (d.amount less this payment's own
    // part). Jan 15 alone (Q1 not in it) read IRS $1,358 · Wisconsin $504 against quarters of IRS $1,534 · $328.
    const partOf = x =>
        !x.before && x.paid > 0 && !x.split && !x.noAmt && x.paid < x.suggest - 5 && incSplit(x.suggest),
      left = x => x.suggest - x.paid,
      early = (d.quarters || []).filter(x => x.past && partOf(x)),
      thisQ = (d.quarters || []).find(x => x.q === d.q && !x.past && partOf(x)),
      roomEarly = d.amount - (d.qAmt != null ? d.qAmt : d.amount),
      part = (early.reduce((a, x) => a + left(x), 0) <= roomEarly + 1 ? early : []).concat(thisQ ? [thisQ] : []),
      own = part.reduce(
        (a, x) => {
          const q = incSplit(x.suggest);
          a.fed += Math.max(0, q.fed - (x.paid - x.paidSt));
          a.st += Math.max(0, q.st - x.paidSt);
          return a;
        },
        { fed: 0, st: 0 },
      ),
      rest = d.amount - own.fed - own.st,
      r0 =
        part.length && rest >= -1 ? incSplit(Math.max(0, rest)) || { fed: Math.round(Math.max(0, rest)), st: 0 } : null,
      sp = r0
        ? { fed: Math.round(own.fed) + r0.fed, st: Math.round(own.st) + r0.st, name: incSplit(1000).name }
        : incSplit(d.amount),
      who = ts.wi || ts.picked ? ts.label : 'your state',
      when = A.fmtDate(d.date).replace(/, \d{4}$/, '') + ': ';
    return h(
      'span',
      { class: 'small estsplit', style: 'display:block' },
      sp
        ? when +
            'IRS about ' +
            usd(sp.fed) +
            ' · ' +
            sp.name +
            ' about ' +
            usd(sp.st) +
            (r0 ? ' (what each payment still needs).' : ' (the same shares as your rate).')
        : when + 'all of it is for the IRS; ' + who + ' income tax is not in this estimate until you type its rate. ',
      sp ? '' : h('a', { href: '#/books', onclick: toRate }, 'Type it ›'),
    );
  }
  // Anchor 10 (a02): picking Wisconsin moved the worked-out rate from 23% to 28% (state income tax joins federal and
  // self-employment tax), and every tax figure with it, without a word. One line until "Got it". The rate last seen is
  // the owner's (payroll.rateSeen); a rate typed on Tax year has its own Save message, so it is left out.
  function rateNote(d) {
    if (!isOwner() || !(d.rate > 0)) return null;
    const def = defaultRate(),
      p = (S().payroll = S().payroll || {}),
      ts = A.taxState ? A.taxState() : {},
      now = { r: def, st: ts.code || '' },
      seen = p.rateSeen;
    if (Math.abs(d.rate - def) > 1e-4) return null;
    if (!seen || !(seen.r > 0)) {
      // w36 (a05): the app's own note, named so in Recent changes (not an owner edit)
      p.rateSeen = Object.assign({ at: new Date().toISOString(), auto: true }, now);
      A.save(true);
      return null;
    }
    if (Math.abs(seen.r - def) < 1e-4) return null;
    const pc = r => Math.round(r * 100) + '%',
      why = ts.picked && now.st !== seen.st ? " because you're in " + ts.label : ' because your tax settings changed',
      line = h(
        'span',
        { class: 'small msg ratenote', role: 'status', style: 'display:block' },
        'Your rate is now ' +
          pc(def) +
          why +
          (d.set > 0
            ? ': ' +
              d.y +
              ' tax went from ' +
              usd(Math.round((d.set * seen.r) / def)) +
              ' to ' +
              usd(Math.round(d.set)) +
              '. '
            : ' (it was ' + pc(seen.r) + '). '),
        h(
          'button',
          {
            class: 'linkbtn',
            type: 'button',
            onclick: () => {
              S().payroll.rateSeen = Object.assign({ at: new Date().toISOString() }, now);
              A.save();
              document.querySelectorAll('.ratenote').forEach(x => x.remove());
            },
          },
          'Got it',
        ),
      );
    return line;
  }
  // fixw37 (a02): "2025 is filed and settled" apart from the rows, quiet, with what it would hide
  function settleLine(d) {
    const open = (d.quarters || [])
      .filter(x => !x.before && x.date < isoDay(new Date()))
      .reduce((a, x) => a + Math.max(0, (x.suggest || 0) - (x.paid || 0)), 0);
    return h(
      'p',
      { class: 'small muted settleline', style: 'margin-top:1rem' },
      'Done with ' + d.y + ' already? ',
      settleBtn(d.y, null, open, true),
    );
  }
  function notRecLine(d) {
    if (!(d.notRec && d.notRec.length)) return null;
    return h(
      'span',
      { class: 'small taxnotrec', style: 'display:block' },
      // Dec 27 anchor 14 (a06): a year gone by with nothing answered is asked, not called owed
      d.pastYear
        ? 'Not answered: did you pay ' + d.y + '? Due ' + d.notRec.map(dayOf).join(', ') + '. '
        : 'Not recorded: ' + d.notRec.map(dayOf).join(', ') + '. Already paid? ',
      // w35 (a02): filed and settled: fixw37 (a02) on its own line under the rows (settleLine)
      d.pastYear ? 'Answer each row below, or all at once: ' : '',
      estTick(d.notRec),
    );
  }
  // w19 (a02, a05): one small table instead of sentences: due date | estimate | paid | still owed, one row for each
  // payment that applies (not the ones before the store opened). The same shares as before (the year / payments open).
  function estTable(d) {
    const rows = (d.quarters || []).filter(x => !x.before);
    if (d.amount == null || !rows.length || !(d.set > 0)) return null;
    // Dec 27 anchor 13 (a05, a07): the IRS and state parts side by side, so a payment saved to the wrong one shows.
    // A state with no income tax: one Paid column.
    const ts = A.taxState ? A.taxState() : {},
      two = !ts.noIncome,
      recs = ((S().payroll || {}).est || []).filter(r => r.y === d.y),
      // Dec 27 anchor 14 (a05): an amount not said to be IRS or state is never split: it has its own column
      sum = l => Math.round(l.reduce((a, r) => a + (+r.amt || 0), 0) * 100) / 100,
      paidTo = (x, st) =>
        sum(recs.filter(r => r.q === 'Q' + x.q && !(two && unsplit(r, recs)) && (r.to === 'fed') !== st)),
      paidBoth = x => sum(recs.filter(r => r.q === 'Q' + x.q && unsplit(r, recs))),
      both = two && rows.some(x => paidBoth(x) > 0),
      // short headers, so Still owed fits on a phone: "WI paid"
      stName = ts.code && ts.code.length === 2 ? ts.code : 'State',
      paidTd = v => td(v ? usd(v) : '—'),
      saidNo = x => ((S().payroll || {}).estNo || []).includes(x.y + '-Q' + x.q),
      // a year gone by asks "filed and settled?" first (above the table); this year's rows ask here
      // fixw36 (a02): a year gone by asks on each row too ("Or each one:" above had no buttons on the rows)
      rowAsk = x =>
        h(
          'span',
          { class: 'rowask small', style: 'display:block' },
          'Not recorded yet: did you pay this? ',
          h('button', { class: 'linkbtn small', type: 'button', onclick: e => rowPaid(x, e.target) }, 'Paid'),
          ' · ',
          h('button', { class: 'linkbtn small', type: 'button', onclick: () => rowSave(x, false) }, 'Not paid'),
        ),
      // fixw38 (a02): the estimate holds federal and state tax, so what is short is split the same way: "(IRS about
      // $3,880 · Wisconsin about $831)". A payment the owner did not split is split by the rate's shares.
      shortParts = x => {
        const w = x.split || !two ? [] : shortWho([x]).filter(t => !/^federal \+/.test(t)),
          sp = w.length ? null : incSplit(x.suggest - x.paid);
        return w.length
          ? ' (' + w.join(' · ') + ')'
          : sp
            ? ' (IRS about ' + usd(sp.fed) + ' · ' + sp.name + ' about ' + usd(sp.st) + ')'
            : '';
      },
      // fixw36 (a02): part paid reads as calmly as a row not answered ($4,000 of $4,600 turned the row bold "Past due")
      shortAsk = x => {
        const more = iPaidIt([x], 'I paid more'),
          b = more.querySelector('button');
        if (b) b.className = 'linkbtn small'; // a link, like Paid · Not paid on the rows around it
        return h(
          'span',
          { class: 'rowask rowshort small', style: 'display:block' },
          'Short ' + usd(x.suggest - x.paid) + shortParts(x) + ': pay the rest? ',
          more,
        );
      },
      // fixw37 (a02): Paid opens the day and amount, filled in (as the sales tax rows do), never "amount not entered"
      rowPaid = (x, btn) => {
        const t = isoDay(new Date()),
          day = h('input', {
            type: 'date',
            max: t,
            value: x.date < t ? x.date : t,
            'aria-label': 'Day you paid Q' + x.q + ' ' + x.y,
          }),
          amt = h('input', {
            type: 'number',
            step: '0.01',
            min: '0.01',
            inputmode: 'decimal',
            value: x.exact > 0 ? String(x.exact) : x.suggest > 0 ? String(x.suggest) : '',
            'aria-label': 'Amount you paid for Q' + x.q + ' ' + x.y + ' ($)',
            style: 'width:6rem',
          }),
          save = h(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                const v = Math.round((A.amt ? A.amt(amt.value) : +amt.value) * 100) / 100;
                if (!/^\d{4}-\d\d-\d\d$/.test(day.value)) return toast('Pick the day you paid.');
                if (!(v > 0)) return toast('Type the amount you paid.');
                const p = (S().payroll = S().payroll || {}),
                  k = x.y + '-Q' + x.q,
                  out = estSave([x], [x], [v], [day.value]);
                p.estNo = (p.estNo || []).filter(e => e !== k);
                A.save();
                A.undoToast(
                  'Saved: ' + usd(v) + ' for Q' + x.q + ' ' + x.y + ' on ' + dayOf({ date: day.value }) + '.',
                  () => {
                    p.est = (p.est || []).filter(e => !out.includes(e));
                    A.save();
                    A.route();
                  },
                );
                A.route();
              },
            },
            'Save',
          ),
          box = h('span', { class: 'row small rowpaid' }, 'Paid $', amt, ' on ', day, ' ', save);
        (btn.closest('.rowask') || btn).replaceWith(box);
        amt.focus();
      },
      rowSave = (x, yes) => {
        const p = (S().payroll = S().payroll || {}),
          k = x.y + '-Q' + x.q,
          r = yes ? estMark([x])[0] : null;
        if (!yes) (p.estNo = p.estNo || []).includes(k) || p.estNo.push(k);
        A.save();
        A.undoToast(
          'Q' + x.q + ' ' + x.y + (yes ? ': marked paid (amount not entered).' : ': saved as not paid.'),
          () => {
            if (r) p.est = (p.est || []).filter(e => e !== r);
            else p.estNo = (p.estNo || []).filter(e => e !== k);
            A.save();
            A.route();
          },
        );
        A.route();
      },
      // w35 (a06): the assumed amount spans both Paid columns; it names both parts, the same shares as the estimate,
      // so the state never looks unpaid
      asSplit = x => {
        const sp = two && incSplit(x.assumed);
        return sp ? ': IRS ' + usd(sp.fed) + ' + ' + stName + ' ' + usd(sp.st) : '';
      },
      ahead = x =>
        !d.pastYear && x.q === d.q && x.y === d.y && d.qAmt >= 0 && !x.noAmt && x.suggest - x.paid - d.qAmt >= 1
          ? Math.round(x.suggest - x.paid - d.qAmt)
          : 0;
    // five columns: tighter cells, so Still owed stays on a 390-wide phone
    const pad = two ? (both ? 'padding:.4rem .15rem' : 'padding:.5rem .3rem') : null,
      td = (t, c) => h('td', { class: c || 'num', style: pad }, t),
      // w16 (a02): a payment partly paid to one side names who is still owed ("$572 (Wisconsin)")
      owedTo = x => {
        const w = x.paid && !both ? shortWho([x]) : []; // with a Not split column, no room (and no one to name)
        return w.length === 1 ? ' (' + w[0].replace(/ about .*$/, '') + ')' : '';
      };
    return h(
      'div',
      { class: 'tablewrap esttable' },
      h(
        'table',
        { class: 't small', style: both ? 'font-size:.78rem' : null },
        h(
          'caption',
          { class: 'small muted', style: 'text-align:left' },
          "Based on today's profit",
          // fixp1 (p04): the payments before a new owner took over are not listed: say why
          d.ownFrom && d.quarters.some(x => x.before) ? '. Earlier payments: before you owned it, not yours.' : '',
        ),
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            (two
              ? ['Due', 'Estimate', 'IRS paid', stName + ' paid'].concat(both ? ['Not split'] : [], 'Still owed')
              : ['Due', 'Estimate', 'Paid', 'Still owed']
            ).map(t => h('th', { style: pad }, t)),
          ),
        ),
        h(
          'tbody',
          null,
          rows.map(x =>
            h(
              'tr',
              { 'data-q': x.y + '-Q' + x.q },
              // w34 (a02): a payment gone by and not paid (or not answered) is called late, on its own row
              td(
                [
                  // fixw38 (a02): the day on its own, so a tap on it lands on the day, never on a button
                  h('span', { class: 'rowday' }, dayOf(x)),
                  // w35 (a02, a05, a06, a07): nothing saved for it and not said Not paid: asked, never called late
                  x.noAmt || d.settled || !(x.date < isoDay(new Date())) || x.paid >= x.suggest - 5
                    ? ''
                    : x.paid > 0
                      ? shortAsk(x)
                      : !saidNo(x)
                        ? rowAsk(x)
                        : d.pastYear && retGone(d.y)
                          ? // fixw38 (a02): its return day has gone by: "filed?" first, no penalty words
                            h(
                              'span',
                              { class: 'rowask filedq small', style: 'display:block' },
                              'You said not paid. Did you file ' + d.y + '? See below.',
                            )
                          : h(
                              'span',
                              { class: 'pastdue', style: 'display:block' },
                              'Past due since ' + A.fmtDate(x.date) + ': pay now; penalties grow monthly',
                            ),
                ],
                '',
              ),
              td(usd(x.suggest)),
              // anchor 17 (a05): marked paid with no amount says so, in place of the amounts
              x.noAmt
                ? h(
                    'td',
                    { class: 'noamt', colspan: two ? (both ? 3 : 2) : 1, style: pad },
                    'assumed ' + usd(x.assumed) + asSplit(x) + " (you didn't type the amount) · ",
                    realAmt(),
                  )
                : two
                  ? [paidTd(paidTo(x, false)), paidTd(paidTo(x, true)), both ? paidTd(paidBoth(x)) : '']
                  : td(x.paid ? usd(x.paid) : '—'),
              // anchor 17 (a06): under $5 apart is even, not short
              // w35 (a06): marked paid with no amount: nothing owed on that row
              // fixw38 (a02): a year marked filed and settled owes nothing on its rows
              // fixw38 (a05): the next payment's row says the headline's figure ($1,842, not $1,865), and why
              d.settled
                ? td('Settled')
                : ahead(x) > 0
                  ? td([
                      usd(d.qAmt),
                      h(
                        'span',
                        { class: 'small muted aheadby', style: 'display:block' },
                        usd(ahead(x)) + ' less: paid ahead earlier',
                      ),
                    ])
                  : td(x.noAmt || x.paid >= x.suggest - 5 ? '$0' : usd(x.suggest - x.paid) + owedTo(x)),
            ),
          ),
        ),
      ),
    );
  }

  // The headline for a screen that already has a year's numbers (c, may be null): the same figure, all stores.
  // more: the screen's own lines for year c.y (Owner pay), kept under that year's heading, before last year's block
  // pastTo: a box of its own for last year's line (Dec 27, a05: on a card titled for this year it read as this year's)
  function taxHeadFor(c, here, more, pastTo) {
    const n = nextTaxDate(isoDay(new Date()));
    if (c && c.y === n.y && c.site === 'all') return withPast(taxHead(taxDueFor(c, n), here), n, more, pastTo);
    // Wave 8 (zv320 #4): an earlier year picked: that year's payments, not this year's bill
    if (c && c.y < n.y) {
      const box = h('div', { class: 'taxdue-box' });
      (c.site === 'all' ? Promise.resolve(c) : compute(c.y, 'all'))
        .then(ca => box.prepend(taxHead(pastYearDue(ca), here)))
        .catch(() => null);
      box.append(...(more || []));
      return box;
    }
    const box = h('span');
    // On a failure, still show the date (zv287: the line went away).
    taxDue()
      .then(d => box.replaceWith(taxHead(d, here)))
      .catch(() =>
        box.replaceWith(h('p', { class: 'taxdue' }, h('b', null, 'Next estimated tax is due ' + A.fmtDate(n.date)))),
      );
    // w16 (a02): a later year picked on Owner pay: its lines get their own heading
    return withPast(box, n, more && c && c.y > n.y ? [yrHead(c.y), ...more] : more, pastTo);
  }
  // This year's line, then last year's when a payment for it is not recorded (one block, the same on every screen).
  function withPast(line, n, more, pastTo) {
    const past = h('span');
    missedPast(n.y - 1)
      .then(d => {
        if (!d) return past.remove();
        if (!pastTo) return past.replaceWith(pastLine(d));
        past.remove();
        pastTo.append(h('h2', null, d.y + ' estimated tax'), pastLine(d, true));
        pastTo.hidden = false;
      })
      .catch(() => past.remove());
    // Dec 27 (a01): a state's city income tax (Ohio), one line from the state table in facts.js
    const ts = A.taxState ? A.taxState() : {},
      city = A.stateTaxHelp ? A.stateTaxHelp(ts.code).city : '';
    return h(
      'div',
      { class: 'taxdue-box' },
      line,
      ...(more || []),
      city ? h('p', { class: 'small citytax' }, city) : '',
      pastTo ? '' : past,
    );
  }

  // Today, owner only: the next estimated tax payment. Shown whenever money is still owed, and in the 3 weeks or so
  // before it is due (zv278: Dec 24 said nothing about Jan 15). zv287: the amount was worked out once a day, so after
  // months were typed Today still said "covers it". Now it is worked out again each time Today opens.
  const dueMemo = { d: null, busy: false };
  // Fixw13 (a07): "Pay about $X by Jan 15" read like payroll tax on Today; it says it is income tax
  const todayText = d =>
    d.amount > 0
      ? 'Income tax estimate: ' +
        d.text
          .replace(/^Next payment: /, 'next payment ')
          .replace(/^Pay/, 'pay')
          .replace(/ \(estimate(, |\))/, (m, e) => (e === ')' ? '' : ' ('))
          .replace(/ \(partial estimate(, |\))/, (m, e) => (e === ')' ? ' (partial)' : ' (partial, '))
      : d.text;
  const onToday = () => /^#\/(home)?$/.test(location.hash || '#/');
  const owes = (d, n) => !!(d && d.date === n.date && d.amount > 0);
  function dueRefresh(n) {
    if (dueMemo.busy || (dueMemo.d && !onToday())) return;
    dueMemo.busy = true;
    Promise.all([taxDue(), missedPast(n.y - 1).catch(() => null)])
      .then(([d, past]) => {
        const had = owes(dueMemo.d, n),
          was = overdue().amt;
        dueMemo.d = d;
        dueMemo.past = past && !past.none && past.y !== d.y ? past : null;
        if (!was && overdue().amt && onToday()) return A.route();
        const el = [
          ...document.querySelectorAll(
            '.needlist a[href="#/ownerpay"] span, .needlist a[href="#/books"] span, .needlist a[href="#/bills"] span',
          ),
        ].find(x => /estimated tax|income tax estimate/i.test(x.textContent));
        if (el) el.textContent = todayText(d);
        else if (!had && owes(d, n) && onToday()) A.route();
      })
      .catch(() => {})
      .finally(() => (dueMemo.busy = false));
  }
  // Anchor 12 (a02): payments the owner said were not paid (this year's and last year's), still owed: {amt, say}
  function overdue() {
    const d = dueMemo.d,
      p = dueMemo.past,
      l = ((d && d.missed) || []).concat((p && p.missed) || []),
      short = q => Math.max(0, (q.suggest || 0) - (q.paid || 0));
    const ys = [...new Set(l.map(q => q.y))].sort();
    return {
      // Dec 27 anchor 13 (a02): last year's part is what is still owed for that year (Money, Tax year, the lender)
      amt: Math.round(
        ((d && d.missed) || []).reduce((a, q) => a + short(q), 0) +
          (p && p.missed.length
            ? Math.max(
                p.owed || 0,
                p.missed.reduce((a, q) => a + short(q), 0),
              )
            : 0),
      ),
      date: l.map(q => q.date).sort()[0] || '', // fixp1 (p04): the first one past due, for Today's date badge
      // "3 for 2025, 3 for 2026": a bare "Jan 15" could be either year's
      say:
        l.length === 1
          ? A.fmtDate(l[0].date)
          : l.length + ' payments: ' + ys.map(y => l.filter(q => q.y === y).length + ' for ' + y).join(', '),
    };
  }
  const taxNeeds = () => {
    if (!isOwner() || !A.bizDay) return []; // no bizDay yet: duties.js is still loading, Today redraws after it
    const t = isoDay(new Date()),
      n = nextTaxDate(t),
      d = dueMemo.d && dueMemo.d.date === n.date ? dueMemo.d : null;
    dueRefresh(n);
    // Anchor 12 (a02): overdue estimated tax leads Needs you, with its amount (Money says "Missed…")
    const od = d ? overdue() : { amt: 0 },
      late =
        od.amt > 0
          ? [
              {
                t:
                  'Estimated tax past due: about ' +
                  usd(od.amt) +
                  ' (' +
                  od.say +
                  '). Paying now stops the penalty growing.',
                href: '#/money',
                area: 'money',
                first: true,
                dueOn: od.date,
              },
            ]
          : [];
    if (!owes(d, n) && n.date > A.addDays(t, 24)) return late;
    // fixw42 (b03): not open yet, nothing owed: a calm line at the end, not a tax date at the top
    if (!owes(d, n) && notOpenYet())
      return late.concat([
        {
          t: 'No income tax to pay before you open. It starts after your first sales.',
          href: '#/money',
          area: 'money',
          last: true,
        },
      ]);
    return late.concat([
      {
        t: d ? todayText(d) : 'Estimated tax is due ' + A.fmtDate(n.date),
        href: d && d.unsure ? (unpaidSup().length ? '#/bills' : '#/books') : '#/ownerpay',
        area: 'money',
        first: n.date <= A.addDays(t, 7), // fixw40 (r07): a tax due within 7 days leads Needs you
        dueOn: owes(d, n) ? n.date : '', // fixp1 (p04): due today: first, with a date badge
      },
    ]);
  };
  if (window.SSAreas && SSAreas.needs) SSAreas.needs.unshift(taxNeeds);

  A.books = {
    taxNeeds,
    ownedFrom,
    taxFrom,
    defaultRate,
    typedFor,
    typedTax,
    monthHadSales,
    monthCounts,
    cogsLow,
    toStock,
    toShelf,
    stockSay,
    SUPPLIERS,
    supSay,
    roughSay,
    unpaidSup,
    LINES,
    toMonths,
    toGrid,
    lastYearAsk,
    taxHeadFor,
    planProfit,
    oldPay,
    taxPaid,
    taxDates,
    openedFor,
    notOpenYet,
    monthsOpen,
    saveOpened,
    gridStock,
    gridCosts,
    usualCosts,
    covK,
    covSay,
    incSplit,
    rateSay,
    toRate,
    missedPast,
    filedYes,
    settleBtn,
    unsplit,
    missedSay,
    iPaidIt,
    estTick,
    estSave,
    estMark,
    realAmt,
    estSaid,
    shortWho,
    payTo,
    orJoin,
    dayOf: x => dayOf(x),
    nextTaxDate,
    taxDueFor,
    taxDue,
    taxHead,
    loanMath,
    payCsv,
    monthCsv,
    dailyCsv,
    dailyAll,
    yearFiles,
    nec1099,
    depFor,
    regular,
    treat,
    shopifyMonths,
    compute,
    guarded,
    card,
    stat,
    tbl,
    usd,
    DB,
    isOwner,
    CLASSES,
    RULES,
    YEARLY,
  };
})();
