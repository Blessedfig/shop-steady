// How you compare (Christian, Dec 5 2026: "I have nothing to compare to on Shopify"). Owner only.
// The store's own year (sales, margin, profit, growth, payroll, sales per square foot, inventory turns, average sale,
// rental occupancy and rate, household income rank) next to public benchmarks for the same kind of business and the
// nearest region (app/compare-data.js), each with its source, year and how close a match it is, plus what the gap
// means and one thing to try.
//
// Where the store's numbers come from (Christian: "These are files you need to access in this app"):
//   Tax year (books.js compute): sales by month from Shopify (shopify-sync) or typed/imported, cost of goods from the
//   Dec 31 counts or Shopify unit costs, every expense from Expenses (receipts, Bills, records import), owner draws,
//   Shopify Capital fees; receipts from shopify_orders; selling floor from Business details; rental payouts typed in.
//   Every number says whether it is real (Shopify or your records), typed by you, an estimate, or missing, and how
//   to fill in a missing one.
//
// Private: the typed numbers here stay on the owner's device (state 'compare', not a shared area), and nothing on
// this screen is ever used by the public website. Selling floor, state/county, the owner's weekly hours and shelf feet
// per section are store facts (facts.js): owner-only where private, typed once, shared with the screens that need them.
(function () {
  const A = window.SSApp,
    CD = window.SSCompareData;
  if (!A || !CD) return;
  const { h, head, toast } = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const C = () => {
    const s = S();
    s.compare = s.compare || {};
    const c = (s.compare[s.site] = s.compare[s.site] || {});
    c.over = c.over || {};
    c.rental = c.rental || {};
    c.own = c.own || [];
    return c;
  };
  // Store facts (facts.js) keep the selling floor, state, county, your weekly hours and shelf feet once for the whole
  // app. Before supabase/facts.sql has run, the numbers typed on this screen are used as before.
  const FX = () => (A.facts && A.facts.ready() ? A.facts : null);
  const fact = (k, legacy) => {
    const f = FX();
    return f ? f.get(k) : legacy;
  };
  const setFact = (k, v, legacy) => {
    const f = FX();
    if (f)
      return f.set(k, v).then(
        () => A.route(),
        e => toast(e.message),
      );
    legacy(v);
    A.save(true);
    A.route();
  };
  const placeState = () => {
    const s = fact('business.state', null);
    return s && CD.PLACES.states[s] ? s : 'WI';
  };
  const placeCounty = st => {
    const k = fact('business.county', null);
    return k && CD.PLACES.counties[st + '/' + k] ? st + '/' + k : st === 'WI' ? 'WI/Langlade' : '';
  };
  const ownerHours = () => fact('owner.hours_per_week', C().hours) || null;
  const M = CD.METRICS;
  const thisYear = () => new Date().getFullYear();
  const whole = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString();
  const fmt = (k, v) =>
    v == null || !isFinite(v)
      ? '—'
      : M[k] && M[k].fmt === 'pct'
        ? Math.round(v * 10) / 10 + '%'
        : M[k] && M[k].fmt === 'x'
          ? Math.round(v * 10) / 10 + '×'
          : k === 'avgsale' || k === 'adr' || k === 'sqft'
            ? '$' +
              (Math.round(v * 100) / 100).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })
            : whole(v);
  const helpNew = () => !(A.helpLevel && A.helpLevel() === 'expert');
  const typeOf = () => {
    const st = A.setupOf ? A.setupOf(S().site) : {};
    return st.type || (A.D.SITES.find(x => x.id === S().site) || {}).type || 'bookstore';
  };
  const typeName = t => (t === 'rental' ? 'Short-term rental' : (A.D.BUSINESS_TYPES[t] || {}).name || t);
  // w27 (a02): rentals show only for a store that has them: rental money set up, a rental typed here, or the kind picked
  const rentOn = (c, type) =>
    type === 'rental' ||
    type === 'services' ||
    !!(c.rental && c.rental.payout) ||
    Object.values(S().stays || {}).some(x => x && ((x.units || []).length || (x.inc || []).length));
  // w27 (a02): a kind with no checked figures of its own (a hardware store) uses its wider group's (all retail),
  // one match step looser; a kind with none at all shows the rough range Get loan-ready uses (SSCompareData.rangeFor)
  const baseOf = t => (A.D.BUSINESS_TYPES[t] || {}).base || null;
  const LOOSER = { close: 'partial', partial: 'loose', loose: 'loose' };
  const RANGE_OF = { gm: 'gm', payroll: 'pay' };
  const SRC = {
    real: ['✓ Real', 'From Shopify or your own records'],
    typed: ['✎ Typed by you', 'A number you typed on this screen'],
    est: ['≈ Estimate', 'Worked out from part of the year or a rule of thumb'],
    sample: ['Sample', 'Demo numbers, not a real store'],
    missing: ['○ Missing', 'Not in the app yet'],
  };

  // ---------- the store's own numbers ----------
  let profile = null; // business details (owner only, live): square feet, state
  async function loadProfile() {
    if (profile || A.demo || !A.sb) return profile || {};
    try {
      const r = await A.sb.rpc('business_profile_get', { p_site: 'app', p_purpose: 'view' });
      profile = (!r.error && r.data) || {};
    } catch (e) {
      profile = {};
    }
    return profile;
  }
  async function receipts(y) {
    if (A.demo || !A.sb) return null;
    try {
      const r = await A.sb
        .from('shopify_orders')
        .select('order_id', { count: 'exact', head: true })
        .gte('day', y + '-01-01')
        .lte('day', y + '-12-31');
      return r.error ? null : r.count;
    } catch (e) {
      return null;
    }
  }
  async function yearOf(y) {
    try {
      return await A.books.compute(y, S().site);
    } catch (e) {
      return { err: String(e.message || e) };
    }
  }

  // Demo: one made-up small bookstore, clearly marked as a sample.
  const SAMPLE = {
    sales: 118000,
    prev: 96000,
    gm: 41.5,
    profit: 21400,
    payroll: 0,
    sqft: 1400,
    turns: 2.1,
    orders: 5600,
    draws: 18000,
    rental: { payout: 9800, nights: 84, open: 300, costs: 4200 },
  };

  async function gather(y) {
    const c = C(),
      out = { y, so: {}, notes: [], missing: [] };
    const set = (k, v, src, from, fix) => {
      if (c.over[k] != null && c.over[k] !== '') {
        out[k] = +c.over[k];
        out.so[k] = { src: 'typed', from: 'You typed it' };
        return;
      }
      out[k] = v;
      out.so[k] = { src: v == null ? 'missing' : src, from, fix };
      if (v == null && fix) out.missing.push([M[k] ? M[k].t : k, fix]);
    };
    const R = c.rental,
      rent = R.payout ? { payout: +R.payout, nights: +R.nights || 0, open: +R.open || 0, costs: +R.costs || 0 } : null;
    if (A.demo) {
      const s = SAMPLE;
      out.sample = true;
      const so = k => (out.so[k] = { src: 'sample', from: 'Sample store' });
      Object.assign(out, {
        sales: s.sales,
        gm: s.gm,
        profit: s.profit,
        payroll: s.payroll,
        sqft: s.sales / s.sqft,
        turns: s.turns,
        avgsale: s.sales / s.orders,
        growth: (s.sales / s.prev - 1) * 100,
        net: (s.profit / s.sales) * 100,
        draws: s.draws,
      });
      ['sales', 'gm', 'profit', 'payroll', 'sqft', 'turns', 'avgsale', 'growth', 'net'].forEach(so);
      // w27 (a02): the sample rental only for a store with rentals set up
      const r = rent || (rentOn(c, typeOf()) ? s.rental : null);
      out.rent = r;
      out.occ = r && r.open ? (r.nights / r.open) * 100 : null;
      out.adr = r && r.nights ? r.payout / r.nights : null;
      if (r) {
        so('occ');
        so('adr');
      }
      if (rent) {
        out.so.occ = out.so.adr = { src: 'typed', from: 'You typed it' };
      }
      out.income = s.profit + (r ? r.payout - r.costs : 0);
      so('income');
      return out;
    }
    const [cur, prev, prof, nRec] = await Promise.all([yearOf(y), yearOf(y - 1), loadProfile(), receipts(y)]);
    out.cur = cur;
    out.state = fact('business.state', null) || (prof && prof.state) || '';
    if (cur.err) {
      out.err = cur.err;
    }
    const months = cur.months || [],
      now = A.isoDay(new Date()).slice(0, 7),
      done = months.filter(m => m.k <= now);
    const synced = done.filter(m => m.synced != null && m.typed == null).length,
      typed = done.filter(m => m.typed != null).length,
      gaps = done.filter(m => m.sales == null);
    const partYear = y === thisYear(),
      haveM = done.length - gaps.length,
      // The year run: 13 days of March against all of last March read "-15.1%, behind" in a year that was up 2.9%, and
      // half a month counted as one when the year was worked out. A month still going is left out of both.
      going = partYear && A.books.monthGoing ? A.books.monthGoing(cur) : null,
      full = done.filter(m => m.sales != null && !(going && m.k === going.k)),
      fullN = full.length,
      fullSales = full.reduce((s, m) => s + m.sales, 0),
      lastYr = (prev.months || []).filter(m => m.sales != null),
      lastSame = lastYr.filter(p => full.some(m => m.k.slice(5) === p.k.slice(5))).reduce((s, m) => s + m.sales, 0),
      // with all of last year in, the year takes last year's shape (a bookstore's December is not its March)
      shaped = partYear && fullN && fullN < 12 && lastYr.length === 12 && lastSame > 0,
      salesYear = !partYear
        ? cur.salesTotal || 0
        : shaped
          ? (lastYr.reduce((s, m) => s + m.sales, 0) * fullSales) / lastSame
          : fullN
            ? (fullSales / fullN) * 12
            : null;
    // sales: the year so far, and for this year a full-year estimate (12 months at the average so far)
    const salesSoFar = cur.salesTotal || 0;
    out.salesSoFar = salesSoFar;
    out.monthsIn = haveM;
    out.gaps = gaps.map(m => m.n);
    const salesSrc = !haveM ? 'missing' : partYear || gaps.length ? 'est' : typed && !synced ? 'typed' : 'real';
    const salesFrom = !haveM
      ? ''
      : (synced ? synced + ' month' + (synced === 1 ? '' : 's') + ' from Shopify' : '') +
        (synced && typed ? ', ' : '') +
        (typed ? typed + ' typed or imported on Tax year' : '') +
        (!partYear
          ? ''
          : !fullN
            ? '. ' + whole(salesSoFar) + ' so far; the year is worked out once the first month is over'
            : '. ' +
              whole(fullSales) +
              ' in ' +
              (fullN === 1 ? 'the one finished month' : fullN + ' finished months') +
              (going ? ' (' + going.n + ' is not over, so it is left out)' : '') +
              (shaped
                ? ', stretched to the year the way ' + (y - 1) + ' went month by month'
                : ', times 12 months over ' + fullN + ' (December is usually bigger, so this runs low)')) +
        (gaps.length ? '. Missing: ' + gaps.map(m => m.n).join(', ') : '');
    set('sales', haveM ? salesYear : null, salesSrc, salesFrom, [
      'Connect Shopify, or type monthly sales on Tax year',
      '#/books',
    ]);
    // gross margin
    const cogsFrom = {
      books: 'Dec 31 counts and purchases (Tax year)',
      shopify: 'Shopify unit costs on what sold',
      purchases: 'Inventory purchases only (no counts yet), so this is rough',
    }[cur.cogsSrc];
    const gm = salesSoFar > 0 && cur.cogs != null ? ((salesSoFar - cur.cogs) / salesSoFar) * 100 : null;
    set(
      'gm',
      gm,
      cur.cogsSrc === 'books' || cur.cogsSrc === 'shopify'
        ? cur.cogsSrc === 'shopify' && cur.shopCovered < salesSoFar * 0.8
          ? 'est'
          : 'real'
        : 'est',
      cogsFrom || '',
      ['Add product costs in Shopify, or count stock on Dec 31', '#/books'],
    );
    // profit (Schedule C line 31, from Tax year) and profit share
    const prof$ = salesSoFar > 0 ? cur.profit : null;
    // the finished months' profit, stretched the same way as sales, so the share of sales is one number everywhere
    const profFull = partYear && prof$ != null ? prof$ - (going ? going.profit : 0) : prof$,
      profYear = partYear && prof$ != null && fullN && fullSales > 0 ? (profFull * salesYear) / fullSales : null;
    set(
      'profit',
      prof$ == null ? null : !partYear ? prof$ : profYear,
      partYear ? 'est' : 'real',
      'Tax year: sales minus cost of goods and every logged expense' +
        (partYear ? ', the finished months stretched to the year' : ''),
      ['Log expenses and import statements', '#/expenses'],
    );
    set(
      'net',
      partYear && fullSales > 0 ? (profFull / fullSales) * 100 : salesSoFar > 0 ? (prof$ / salesSoFar) * 100 : null,
      partYear ? 'est' : 'real',
      'Profit divided by sales on Tax year',
    );
    // growth: same months this year vs last year
    const pm = prev.months || [];
    const sameMonths = full.filter(m => pm.find(p => p.k.slice(5) === m.k.slice(5) && p.sales != null));
    const a = sameMonths.reduce((s, m) => s + m.sales, 0),
      b = sameMonths.reduce((s, m) => s + pm.find(p => p.k.slice(5) === m.k.slice(5)).sales, 0);
    set(
      'growth',
      b > 0 ? (a / b - 1) * 100 : null,
      sameMonths.length >= 12 ? 'real' : 'est',
      sameMonths.length
        ? sameMonths.length +
            ' finished month' +
            (sameMonths.length === 1 ? '' : 's') +
            ' against the same in ' +
            (y - 1)
        : '',
      ["Type last year's monthly sales on Tax year (from your return or Shopify)", '#/books'],
    );
    // payroll share: Payroll + Payroll taxes in Expenses (owner draws are not payroll)
    const payExp = (cur.exp || [])
      .filter(x => x.cat === 'Payroll' || x.cat === 'Payroll taxes')
      .reduce((s, x) => s + (+x.amt || 0), 0);
    // w27 (a02): pay typed by the month on Tax year, and pay from the time clock, count too (as on Tax year)
    const payTyped = months.reduce(
        (s, m) => s + ((m.costs && m.costs.payTypedBy && m.costs.payTypedBy.counts) || 0),
        0,
      ),
      payClock = +cur.clockPay || 0,
      pay = payExp + payTyped + payClock;
    const payFrom = [
      payExp && 'Expenses',
      payTyped && 'the months typed on Tax year',
      payClock && 'the time clock',
    ].filter(Boolean);
    set(
      'payroll',
      salesSoFar > 0 ? (pay / salesSoFar) * 100 : null,
      'real',
      pay ? 'Payroll and payroll taxes from ' + payFrom.join(' and ') : 'No payroll in the books this year',
    );
    out.draws = months.reduce((s, m) => s + (m.draws || 0), 0);
    // sales per square foot
    const fi = FX() && FX().info('building.sales_floor_sqft');
    const sq = fi ? +fi.val || 0 : +c.sqft || +(prof && prof.square_feet) || 0;
    const sqFrom = fi
      ? fi.src === 'rooms'
        ? 'added up from your rooms'
        : 'Store facts'
      : c.sqft
        ? 'typed here'
        : 'Business details';
    set(
      'sqft',
      sq && out.sales ? out.sales / sq : null,
      out.so.sales.src === 'real' ? 'real' : 'est',
      sq ? 'Sales over ' + sq.toLocaleString() + ' sq ft (' + sqFrom + ')' : '',
      fi
        ? ['Add your rooms, or type the selling floor, in Store facts', '#/facts']
        : ['Type your selling floor in square feet below', '#/compare'],
    );
    // inventory turns: cost of goods / average stock at cost
    const invNow = ((S().inv && S().inv[S().site]) || []).reduce((s, r) => s + (+r.have || 0) * (+r.cost || 0), 0);
    // a store that opened this year had no Jan 1 stock, but 0 is not its average stock
    const beg = cur.beg && !cur.beg.opened ? cur.beg : null;
    const avgInv = beg && cur.end ? (beg.v + cur.end.v) / 2 : cur.end ? cur.end.v : beg ? beg.v : invNow || null;
    set(
      'turns',
      avgInv && cur.cogs && (!partYear || fullN)
        ? (partYear ? ((cur.cogs - (going ? going.cogs : 0)) / fullN) * 12 : cur.cogs) / avgInv
        : null,
      beg && cur.end && !partYear ? 'real' : 'est',
      avgInv
        ? 'Cost of goods over ' +
            whole(avgInv) +
            ' of stock at cost (' +
            (beg && cur.end ? 'Dec 31 values' : cur.end ? cur.end.src : beg ? beg.src : "today's stock list") +
            ')'
        : '',
      ["Count stock on Dec 31 (Shelf count), or let Shopify's stock value sync", '#/books'],
    );
    // average sale: sales / receipts
    const nOrders = c.over.orders ? +c.over.orders : nRec;
    set(
      'avgsale',
      nOrders && salesSoFar ? salesSoFar / nOrders : null,
      c.over.orders ? 'typed' : 'real',
      nOrders ? nOrders.toLocaleString() + ' receipts ' + (c.over.orders ? '(typed)' : 'from Shopify') : '',
      ['Turn on Shopify Checkout, or type the number of receipts below', '#/compare'],
    );
    // rental (typed: payouts and nights from Airbnb/Vrbo)
    out.rent = rent;
    set(
      'occ',
      rent && rent.open ? (rent.nights / rent.open) * 100 : null,
      'typed',
      rent ? rent.nights + ' of ' + rent.open + ' nights' : '',
      null,
    );
    set(
      'adr',
      rent && rent.nights ? rent.payout / rent.nights : null,
      'typed',
      rent ? 'Payouts over nights booked (after the platform fee)' : '',
      null,
    );
    // household income: store profit + rental profit (one earner)
    const inc = out.profit != null ? out.profit + (rent ? rent.payout - rent.costs : 0) : null;
    set(
      'income',
      inc,
      out.so.profit && out.so.profit.src === 'real' && !rent ? 'real' : 'est',
      inc != null ? 'Store profit' + (rent ? ' plus rental payouts minus rental costs' : '') : '',
    );
    return out;
  }

  // ---------- benchmarks for this store ----------
  const RANKM = { close: 3, partial: 2, loose: 1 };
  const regionScore = (b, st, county) => (b.region === county ? 3 : b.region === st ? 2 : b.region === 'US' ? 1 : 0);
  function benchFor(metric, type, st, county) {
    const own = C()
      .own.filter(o => o.metric === metric)
      .map(o => Object.assign({ own: true, stat: 'typical', region: 'US', match: 'close' }, o));
    const has = t => CD.BENCH.some(b => b.types[t]),
      base = !has(type) && baseOf(type),
      t = base && has(base) ? base : type;
    const pub = CD.BENCH.filter(b => b.metric === metric && b.types[t] && regionScore(b, st, county))
      .map(b => Object.assign({ match: t === type ? b.types[t] : LOOSER[b.types[t]] }, b))
      .sort((a, b) => RANKM[b.match] - RANKM[a.match] || regionScore(b, st, county) - regionScore(a, st, county));
    return own.concat(pub).slice(0, 3);
  }
  // You vs them, in words. Returns {mark, word, cls, line}.
  function gap(k, you, b) {
    const m = M[k],
      d = you - b,
      rel = b ? Math.abs(d) / Math.abs(b) : 0,
      isPct = m.fmt === 'pct';
    const near = isPct ? Math.abs(d) < 1.5 : rel < 0.05;
    const amt = isPct
      ? Math.round(Math.abs(d) * 10) / 10 + ' points'
      : m.fmt === 'x'
        ? Math.round(Math.abs(d) * 10) / 10 + ' turns'
        : fmt(k, Math.abs(d)) + ' (' + Math.round(rel * 100) + '%)';
    if (near)
      return { mark: '●', word: 'About the same', cls: 'calm', line: 'Within ' + (isPct ? '1.5 points' : '5%') + '.' };
    const higher = d > 0;
    if (!m.dir)
      return {
        mark: higher ? '▲' : '▼',
        word: higher ? 'Higher' : 'Lower',
        cls: 'grey',
        line: amt + (higher ? ' higher.' : ' lower.'),
      };
    const ahead = m.dir > 0 === higher;
    return {
      mark: ahead ? '▲' : '▼',
      word: ahead ? 'Ahead' : 'Behind',
      cls: ahead ? 'calm' : 'amber',
      line: amt + (higher ? ' higher.' : ' lower.'),
    };
  }
  const MATCH = { close: 'Close match', partial: 'Partial match', loose: 'Loose match' };
  const STAT = { typical: 'typical store', mean: 'average', share: 'share' };
  // How sure a comparison is: how close the match, how fresh, how many stores, and how solid your own number is.
  function confidence(b, so) {
    const why = [],
      yr = parseInt(b.year, 10),
      age = yr ? thisYear() - yr : 99;
    let p = { close: 2, partial: 1, loose: 0 }[b.match] || 0;
    why.push(MATCH[b.match] || 'Your own yardstick');
    if (b.own) {
      p = 2;
    }
    p += age <= 3 ? 2 : age <= 6 ? 1 : 0;
    why.push(yr ? (age <= 3 ? 'recent' : age + ' years old') + ' (' + yr + ' data)' : 'year not given');
    p += b.n >= 300 ? 2 : b.n >= 50 ? 1 : 0;
    why.push(
      b.n
        ? b.n.toLocaleString() +
            ' ' +
            (b.kind === 'tax returns'
              ? 'returns'
              : b.kind === 'company filing'
                ? 'stores, one company'
                : 'businesses') +
            (b.kind ? ', ' + b.kind : '')
        : 'sample size not given',
    );
    const src = so ? so.src : 'missing';
    p += src === 'real' || src === 'sample' ? 2 : src === 'typed' ? 1 : 0;
    why.push(
      src === 'real'
        ? 'your number is real'
        : src === 'typed'
          ? 'your number is typed'
          : src === 'est'
            ? 'your number is an estimate'
            : src === 'sample'
              ? 'sample number'
              : 'your number is missing',
    );
    const level = p >= 6 ? 'High' : p >= 3 ? 'Medium' : 'Low';
    return { level, cls: level === 'High' ? 'calm' : level === 'Medium' ? 'amber' : 'grey', why };
  }
  function bars(k, you, them) {
    const max = Math.max(Math.abs(you), Math.abs(them), 0.0001),
      w = v => Math.max(2, Math.round((Math.abs(v) / max) * 100)) + '%';
    return h(
      'div',
      { class: 'cmpbars', 'aria-hidden': 'true' },
      h('div', { class: 'cmpbar you' }, h('span', null, 'You'), h('i', { style: 'width:' + w(you) })),
      h('div', { class: 'cmpbar them' }, h('span', null, 'Them'), h('i', { style: 'width:' + w(them) })),
    );
  }
  function srcChip(so) {
    if (!so) return null;
    const s = SRC[so.src] || SRC.missing;
    return h('span', { class: 'chip cmpsrc ' + so.src, title: s[1] }, s[0]);
  }

  // ---------- income rank ----------
  function percentile(v) {
    const P = CD.INCOME.pct;
    if (v <= 0) return 0;
    if (v < P[0][1]) return Math.round((v / P[0][1]) * P[0][0]);
    for (let i = 1; i < P.length; i++)
      if (v < P[i][1])
        return Math.round(P[i - 1][0] + ((v - P[i - 1][1]) / (P[i][1] - P[i - 1][1])) * (P[i][0] - P[i - 1][0]));
    return 99;
  }

  // ---------- view ----------
  async function view(v) {
    v.append(
      head(
        'Money · owner only',
        'How you compare',
        'Your year next to stores like yours, with where every number comes from. Shopify shows your own numbers; this shows what they mean.',
      ),
    );
    if (!isOwner()) {
      v.append(A.needLevel('owner', 'How you compare'));
      return;
    }
    const c = C(),
      y = c.year && c.year <= thisYear() ? +c.year : thisYear();
    v.append(
      h(
        'p',
        { class: 'small cmppriv' },
        '🔒 Only you see this screen. ' +
          (FX()
            ? 'Your selling floor, shelf feet and weekly hours live in Store facts, so every screen uses the same numbers (your hours stay owner only). The other numbers you type stay on this device.'
            : 'Typed numbers stay on this device.') +
          ' None of it ever goes on your website.',
      ),
    );
    const type0 = typeOf(),
      type = c.type || (type0 === 'services' && c.rental.payout ? 'rental' : type0);
    const st = c.state || placeState(),
      county = c.county || placeCounty(st);
    // controls
    const ysel = h(
      'select',
      { 'aria-label': 'Year' },
      [thisYear(), thisYear() - 1, thisYear() - 2].map(x =>
        h('option', { value: x, selected: x === y }, x === thisYear() ? x + ' (so far)' : String(x)),
      ),
    );
    ysel.addEventListener('change', () => {
      c.year = +ysel.value;
      A.save(true);
      A.route();
    });
    const tsel = h(
      'select',
      { 'aria-label': 'Kind of business' },
      Object.keys(A.D.BUSINESS_TYPES)
        .concat(['rental'])
        .map(k => h('option', { value: k, selected: k === type }, typeName(k))),
    );
    tsel.addEventListener('change', () => {
      c.type = tsel.value;
      A.save(true);
      A.route();
    });
    const rsel = h(
      'select',
      { 'aria-label': 'Region' },
      Object.entries(CD.PLACES.states).map(([k, t]) => h('option', { value: k, selected: k === st }, t)),
    );
    rsel.addEventListener('change', () => {
      c.state = rsel.value;
      c.county = '';
      A.save(true);
      A.route();
    });
    const csel = h(
      'select',
      { 'aria-label': 'County' },
      h('option', { value: '' }, 'No county'),
      Object.entries(CD.PLACES.counties)
        .filter(([k]) => k.startsWith(st + '/'))
        .map(([k, t]) => h('option', { value: k, selected: k === county }, t)),
    );
    csel.addEventListener('change', () => {
      c.county = csel.value || 'none';
      A.save(true);
      A.route();
    });
    v.append(
      h(
        'div',
        { class: 'row cmpctl' },
        h('label', { class: 'f' }, 'Year', ysel),
        h('label', { class: 'f' }, 'Compare with', tsel),
        h('label', { class: 'f' }, 'Region', rsel),
        h('label', { class: 'f' }, 'County', csel),
      ),
    );
    const box = h('div', { class: 'grid' }, h('p', { class: 'muted' }, 'Adding up your year…'));
    v.append(box);
    let me;
    try {
      me = await gather(y);
    } catch (e) {
      box.replaceChildren(h('div', { class: 'card' }, h('p', null, "Couldn't add up the year: " + (e.message || e))));
      return;
    }
    const cty = county === 'none' ? '' : county;
    box.replaceChildren();
    if (me.err)
      box.append(
        h(
          'div',
          { class: 'card warn' },
          h(
            'p',
            null,
            "The Tax year numbers didn't load, so most of this is empty. ",
            h('a', { href: '#/books' }, 'Open Tax year'),
            ' to see why.',
          ),
          h('p', { class: 'small muted' }, me.err),
        ),
      );
    if (me.sample)
      box.append(
        h(
          'div',
          { class: 'card' },
          h(
            'p',
            null,
            h('b', null, 'Sample numbers. '),
            'This demo shows a made-up small bookstore. Signed in to your store, the numbers come from your Shopify sales and your records.',
          ),
        ),
      );
    else if (!(me.cur && me.cur.shopSynced))
      // fixw40 (r02, r09): no developer steps or the app's own name here. Setup steps live on the Shopify screen.
      box.append(
        h(
          'div',
          { class: 'card cmpwarn' },
          A.usesShopify && !A.usesShopify()
            ? h(
                'p',
                null,
                h('b', null, 'Sales come from what you type. '),
                'Type them on ',
                h('a', { href: '#/books' }, 'Tax year'),
                '.',
              )
            : h(
                'p',
                null,
                h('b', null, "Shopify isn't connected yet. "),
                'Until it is, sales come from what you type. ',
                h('a', { class: 'btn ghost sm', href: '#/shopify' }, 'Connect'),
              ),
        ),
      );

    const tfor = k => (['occ', 'adr'].includes(k) ? 'rental' : type === 'rental' ? type0 : type);
    const rows = ['sales', 'growth', 'gm', 'net', 'profit', 'payroll', 'sqft', 'turns', 'avgsale'].concat(
      type === 'rental' || me.rent ? ['occ', 'adr'] : [],
    );
    // ---- headline: where you stand ----
    const scored = [];
    rows.forEach(k => {
      if (me[k] == null) return;
      const b = benchFor(k, tfor(k), st, cty)[0];
      if (!b || !M[k].dir || b.match !== 'close' || confidence(b, me.so[k]).level === 'Low') return; // only fair tests make the headline
      const g = gap(k, me[k], b.v);
      const rel = Math.max(-2, Math.min(2, M[k].fmt === 'pct' ? (me[k] - b.v) / 10 : (me[k] - b.v) / Math.abs(b.v)));
      scored.push({ k, b, g, rel: rel * M[k].dir });
    });
    const best = scored.slice().sort((a, b) => b.rel - a.rel)[0],
      worst = scored.slice().sort((a, b) => a.rel - b.rel)[0];
    const pctl = me.income != null ? percentile(me.income) : null;
    box.append(
      h(
        'div',
        { class: 'card cmphead' },
        h('h2', null, 'Where you stand' + (y === thisYear() ? ' this year so far' : ' in ' + y)),
        h(
          'ul',
          { class: 'cmplist' },
          best && best.rel > 0
            ? h(
                'li',
                null,
                '▲ Strongest: ',
                h('b', null, M[best.k].t),
                ' (' + fmt(best.k, me[best.k]) + ' against ' + fmt(best.k, best.b.v) + ').',
              )
            : null,
          worst && worst.rel < 0
            ? h(
                'li',
                null,
                '▼ Biggest gap: ',
                h('b', null, M[worst.k].t),
                ' (' + fmt(worst.k, me[worst.k]) + ' against ' + fmt(worst.k, worst.b.v) + '). ',
                CD.TRY[worst.k] ? h('span', null, 'Try this: ' + CD.TRY[worst.k]) : null,
              )
            : null,
          pctl != null
            ? h(
                'li',
                null,
                '🏠 As a household income, about ',
                h('b', null, ordinal(pctl) + ' percentile'),
                ' in the U.S. (',
                h('a', { href: '#cmp-income' }, 'details'),
                ').',
              )
            : null,
          me.missing.length
            ? h(
                'li',
                null,
                '○ ' + me.missing.length + ' number' + (me.missing.length === 1 ? ' is' : 's are') + ' missing. ',
                h('a', { href: '#cmp-real' }, "See what's real and how to fill in the rest"),
                '.',
              )
            : h('li', null, '✓ Every number has a source.'),
        ),
        !scored.length
          ? h('p', { class: 'muted' }, 'Nothing to compare yet. Fill in the missing numbers below.')
          : null,
      ),
    );

    // ---- each comparison ----
    rows.forEach(k => box.append(metricCard(k, me, tfor(k), st, cty)));
    box.append(
      sectionsCard(),
      incomeCard(me, st, cty),
      h(
        'a',
        { class: 'card bas-next', href: '#/heading' },
        h('span', { class: 'small muted' }, 'Next: the future'),
        h('b', null, '🧭 Where this is heading: keep going, fix, or pivot?'),
      ),
    );
    box.append(
      realCard(me),
      inputsCard(me),
      ownCard(),
      h(
        'p',
        { class: 'small muted' },
        'Benchmarks were checked on their source pages on ' +
          A.fmtDate(CD.CHECKED) +
          '. They describe other stores, not a goal you must hit. Estimates are best guesses from part of the year; not tax or investment advice.',
      ),
    );
  }
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

  function metricCard(k, me, type, st, cty) {
    const m = M[k],
      you = me[k],
      bs = benchFor(k, type, st, cty),
      so = me.so[k];
    const card = h(
      'details',
      { class: 'card cmpcard', open: helpNew() || null },
      h(
        'summary',
        null,
        h('b', null, m.t),
        ' ',
        h('span', { class: 'cmpyou' }, fmt(k, you)),
        ' ',
        srcChip(so),
        you != null && bs[0]
          ? (g => h('span', { class: 'chip ' + g.cls }, g.mark + ' ' + g.word))(gap(k, you, bs[0].v))
          : null,
      ),
    );
    const body = h('div', { class: 'grid' });
    body.append(h('p', { class: 'small muted' }, m.what, so && so.from ? ' Yours: ' + so.from + '.' : ''));
    if (you == null && so && so.fix)
      body.append(h('p', null, '○ Not in the app yet. ', h('a', { href: so.fix[1] }, so.fix[0]), '.'));
    // w27 (a02): no checked figure, but Get loan-ready has a rough range for this kind: show that one, said as rough
    const rg = !bs.length && RANGE_OF[k] ? CD.rangeFor(type, baseOf(type)) : null,
      rr = rg && rg[RANGE_OF[k]];
    if (rr)
      body.append(
        h(
          'p',
          { class: 'small cmprange' },
          h('b', null, rr[0] + '–' + rr[1] + '%'),
          ' · usual for ' +
            rg.t +
            '. A rough trade rule, not a checked study; Get loan-ready uses the same range.' +
            (you != null ? ' Yours is ' + (you < rr[0] ? 'below it.' : you > rr[1] ? 'above it.' : 'inside it.') : ''),
        ),
      );
    else if (!bs.length)
      body.append(
        h(
          'p',
          { class: 'small' },
          'No checked public number for a ' +
            typeName(type).toLowerCase() +
            ' yet. Compare with yourself year to year, or ',
          h('a', { href: '#cmp-own' }, "add your trade group's number"),
          '.',
        ),
      );
    bs.forEach(b => {
      const g = you != null ? gap(k, you, b.v) : null;
      body.append(
        h(
          'div',
          { class: 'cmpbench' },
          h(
            'p',
            null,
            h('b', null, fmt(k, b.v)),
            ' · ' + b.label + (b.near ? ' (' + b.near + ')' : '') + ', ' + (STAT[b.stat] || b.stat) + '. ',
            h(
              'span',
              { class: 'chip ' + (b.match === 'close' ? 'calm' : b.match === 'partial' ? 'amber' : 'grey') },
              b.own ? 'Added by you' : MATCH[b.match],
            ),
          ),
          g ? bars(k, you, b.v) : null,
          g
            ? h(
                'p',
                { class: 'small' },
                g.mark + ' ' + g.word + ': ' + g.line,
                ' ',
                (cf => h('span', { class: 'chip ' + cf.cls, title: cf.why.join(', ') }, 'How sure: ' + cf.level))(
                  confidence(b, so),
                ),
              )
            : null,
          g
            ? h('p', { class: 'small muted cmpconf' }, 'How sure, because: ' + confidence(b, so).why.join(', ') + '.')
            : null,
          h(
            'p',
            { class: 'small muted' },
            b.why ? b.why + ' ' : '',
            'Source: ',
            b.url ? h('a', { href: b.url, target: '_blank', rel: 'noopener' }, b.src) : b.src || 'your note',
            ' (' + (b.year || 'year not given') + ').',
          ),
        ),
      );
    });
    const firstGap = you != null && bs[0] ? gap(k, you, bs[0].v) : null;
    if (CD.TRY[k] && (k === 'payroll' || (firstGap && firstGap.word === 'Behind')))
      body.append(h('p', { class: 'cmptry' }, '💡 One thing to try: ' + CD.TRY[k]));
    card.append(body);
    return card;
  }

  function incomeCard(me, st, cty) {
    const v = me.income,
      card = h('div', { class: 'card', id: 'cmp-income' }, h('h2', null, 'Your household income rank'));
    if (v == null) {
      card.append(h('p', null, "Needs this year's profit first (sales and expenses on Tax year)."));
      return card;
    }
    const p = percentile(v);
    card.append(
      h(
        'p',
        null,
        'Store profit',
        me.rent ? ' plus rental profit' : '',
        ', as one earner: ',
        h('b', null, whole(v)),
        ' ',
        srcChip(me.so.income),
        ". That's about the ",
        h('b', null, ordinal(p) + ' percentile'),
        ' of U.S. households (higher than ' + p + ' in 100).',
      ),
    );
    const meds = CD.INCOME.medians.filter(m => m.region === 'US' || m.region === st || m.region === cty);
    card.append(
      h(
        'ul',
        { class: 'cmplist' },
        meds.map(m => {
          const d = v - m.v;
          return h(
            'li',
            null,
            m.t + ' median household: ',
            h('b', null, whole(m.v)),
            ' (' + m.year + "). You're " + whole(Math.abs(d)) + (d >= 0 ? ' above' : ' below') + '. ',
            h('a', { href: m.url, target: '_blank', rel: 'noopener', class: 'small' }, 'Source'),
          );
        }),
      ),
    );
    if (helpNew())
      card.append(
        h(
          'p',
          { class: 'small muted' },
          "Household income counts everyone in a home; a two-earner home has a head start. It is before tax. Owning your building, your stock and a growing store is wealth this number doesn't show, and a small town's lower costs make the same dollars go further. Percentiles: ",
          h('a', { href: CD.INCOME.pctSrc.url, target: '_blank', rel: 'noopener' }, CD.INCOME.pctSrc.src),
          '.',
        ),
      );
    return card;
  }

  function realCard(me) {
    const card = h('div', { class: 'card', id: 'cmp-real' }, h('h2', null, "What's real, and what's missing"));
    card.append(
      h(
        'div',
        { class: 'tablewrap' },
        h(
          'table',
          { class: 't' },
          h(
            'thead',
            null,
            h('tr', null, h('th', null, 'Number'), h('th', null, 'Yours'), h('th', null, 'Where it comes from')),
          ),
          h(
            'tbody',
            null,
            Object.keys(me.so)
              .filter(k => M[k])
              .map(k =>
                h(
                  'tr',
                  null,
                  h('td', null, M[k].t),
                  h('td', null, fmt(k, me[k]), ' ', srcChip(me.so[k])),
                  h(
                    'td',
                    { class: 'small' },
                    me.so[k].from || '',
                    me[k] == null && me.so[k].fix ? [' ', h('a', { href: me.so[k].fix[1] }, me.so[k].fix[0])] : null,
                  ),
                ),
              ),
          ),
        ),
      ),
    );
    if (!me.sample)
      card.append(
        h(
          'p',
          { class: 'small muted' },
          'Feeds: Shopify sales and product costs (shopify-sync), Expenses (receipts, Bills and accounts, imported bank and card statements), owner draws, loans and Shopify Capital fees, Dec 31 counts, and the rental numbers you type below. ',
          h('a', { href: '#/importrec' }, 'Import statements'),
          ' · ',
          h('a', { href: '#/expenses' }, 'Expenses'),
          ' · ',
          h('a', { href: '#/books' }, 'Tax year'),
        ),
      );
    return card;
  }

  function inputsCard(me) {
    const c = C();
    const num = (label, val, onset, help, attrs) => {
      const i = h(
        'input',
        Object.assign(
          { type: 'number', min: '0', step: 'any', value: val != null ? val : '', 'aria-label': label },
          attrs || {},
        ),
      );
      i.addEventListener('change', () => {
        onset(i.value === '' ? null : +i.value);
        A.save(true);
        A.route();
      });
      return h('label', { class: 'f' }, label, i, help ? h('span', { class: 'small muted' }, help) : null);
    };
    const R = c.rental;
    return h(
      'details',
      { class: 'card', open: (me.missing.length && helpNew()) || null },
      h(
        'summary',
        null,
        h('b', null, "Type in what the app can't see"),
        h('span', { class: 'small muted' }, ' · stays on this device'),
      ),
      h(
        'div',
        { class: 'grid' },
        sqftInput(num, c),
        num(
          'Receipts this year (number of sales)',
          c.over.orders,
          x => (c.over.orders = x),
          "Shopify > Analytics > Orders, if Checkout isn't connected.",
        ),
        ...(rentOn(c, c.type || typeOf())
          ? [
              h('h3', null, 'Short-term rental (Airbnb, Vrbo)'),
              num(
                'Payouts this year ($)',
                R.payout,
                x => (R.payout = x),
                'What landed in the bank, after the platform fee.',
              ),
              num('Nights booked', R.nights, x => (R.nights = x)),
              num('Nights open for booking', R.open, x => (R.open = x), 'Leave out nights you blocked for yourself.'),
              num(
                'Rental costs this year ($)',
                R.costs,
                x => (R.costs = x),
                'Cleaning, supplies, utilities share, room tax, insurance share.',
              ),
            ]
          : []),
        h('h3', null, 'Use your own number instead'),
        h(
          'p',
          { class: 'small muted' },
          'If a number above is wrong, type the right one. It shows as "Typed by you". Clear the box to go back.',
        ),
        ...['sales', 'gm', 'profit'].map(k =>
          num(M[k].t + (M[k].fmt === 'pct' ? ' (%)' : ' ($)'), c.over[k], x => {
            if (x == null) delete c.over[k];
            else c.over[k] = x;
          }),
        ),
      ),
    );
  }

  // The selling floor: one number for the whole app (Store facts). Added up from rooms when you've entered them.
  function sqftInput(num, c) {
    const f = FX();
    if (!f)
      return num(
        'Selling floor (square feet)',
        c.sqft,
        x => (c.sqft = x),
        'The space customers shop in, not storage or apartments.',
      );
    const x = f.info('building.sales_floor_sqft');
    if (x.src === 'rooms')
      return h(
        'p',
        { class: 'small' },
        h('b', null, 'Selling floor: ' + Math.round(x.val).toLocaleString() + ' sq ft'),
        ', added up from your rooms. ',
        h('a', { href: '#/facts' }, 'Change it in Store facts'),
        '.',
      );
    const i = h('input', {
      type: 'number',
      min: '0',
      step: 'any',
      value: x.val ?? '',
      'aria-label': 'Selling floor (square feet)',
    });
    i.addEventListener('change', () => setFact('building.sales_floor_sqft', i.value === '' ? null : +i.value));
    return h(
      'label',
      { class: 'f' },
      'Selling floor (square feet)',
      i,
      h('span', { class: 'small muted' }, 'The space customers shop in, not storage or apartments.'),
      f.usedLine('building.sales_floor_sqft', 'compare'),
    );
  }

  function ownCard() {
    const c = C();
    const f = h(
      'form',
      { class: 'grid' },
      h(
        'label',
        { class: 'f' },
        'Number',
        h(
          'select',
          { name: 'metric' },
          Object.entries(M)
            .filter(([k]) => k !== 'income' && (rentOn(c, c.type || typeOf()) || !['occ', 'adr'].includes(k)))
            .map(([k, m]) => h('option', { value: k }, m.t)),
        ),
      ),
      h(
        'label',
        { class: 'f' },
        'Their figure',
        h('input', { name: 'v', type: 'number', step: 'any', required: true }),
      ),
      h(
        'label',
        { class: 'f' },
        'Who it describes',
        h('input', {
          name: 'label',
          required: true,
          maxlength: '80',
          placeholder: 'ABACUS stores under $500k in sales',
        }),
      ),
      h(
        'label',
        { class: 'f' },
        'Source and year',
        h('input', { name: 'src', required: true, maxlength: '80', placeholder: 'ABA ABACUS 2025 report' }),
      ),
      h('button', { class: 'btn sm', type: 'submit' }, 'Add'),
    );
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = new FormData(f);
      c.own.push({
        id: A.uid(),
        metric: d.get('metric'),
        v: +d.get('v'),
        label: String(d.get('label')).trim(),
        src: String(d.get('src')).trim(),
        year: '',
      });
      A.save(true);
      toast('Added');
      A.route();
    });
    return h(
      'details',
      { class: 'card', id: 'cmp-own' },
      h(
        'summary',
        null,
        h('b', null, 'Add a benchmark from your trade group'),
        h('span', { class: 'small muted' }, ' · for example your ABACUS report'),
      ),
      h(
        'p',
        { class: 'small muted' },
        'Trade groups share fuller numbers with members (sales per square foot, turns, average sale by store size). Add one and it shows first, marked "Added by you".',
      ),
      c.own.length
        ? h(
            'ul',
            { class: 'cmplist' },
            c.own.map(o =>
              h(
                'li',
                null,
                M[o.metric].t + ': ' + fmt(o.metric, o.v) + ' · ' + o.label + ' (' + o.src + ') ',
                h(
                  'button',
                  {
                    class: 'linkbtn small',
                    type: 'button',
                    onclick: () => {
                      c.own = c.own.filter(x => x !== o);
                      A.save(true);
                      A.route();
                    },
                  },
                  'Remove',
                ),
              ),
            ),
          )
        : null,
      f,
    );
  }

  // ---------- section by section: turns and sales per foot of shelf (from the stock list) ----------
  function sections() {
    const c = C(),
      sh = (c.shelf = c.shelf || {}),
      by = {};
    const inv = A.demo && !((S().inv && S().inv[S().site]) || []).length ? [] : (S().inv && S().inv[S().site]) || [];
    inv.forEach(r => {
      const k = r.cat || 'Other',
        x = (by[k] = by[k] || { sec: k, sales: 0, cogs: 0, stock: 0, items: 0 });
      x.sales += (+r.sold30 || 0) * 12 * (+r.price || 0);
      x.cogs += (+r.sold30 || 0) * 12 * (+r.cost || 0);
      x.stock += (+r.have || 0) * (+r.cost || 0);
      x.items++;
    });
    const feetOf = sec => (FX() ? +FX().shelfFeet(sec) || 0 : +sh[sec] || 0);
    return Object.values(by)
      .map(x =>
        Object.assign(x, {
          feet: feetOf(x.sec),
          turns: x.stock ? x.cogs / x.stock : null,
          perFoot: feetOf(x.sec) ? x.sales / feetOf(x.sec) : null,
        }),
      )
      .sort((a, b) => (b.perFoot || 0) - (a.perFoot || 0) || b.sales - a.sales);
  }
  function sectionsCard() {
    const c = C(),
      list = sections();
    const card = h(
      'div',
      { class: 'card', id: 'cmp-sections' },
      h('h2', null, 'Your shelves, section by section'),
      h(
        'p',
        { class: 'small muted' },
        'Sales and turns from the last 30 days on your stock list, times 12 (≈ Estimate). Type the feet of shelf each section takes to see what each foot earns. There is no free public benchmark for this, so the useful test is your sections against each other.',
      ),
    );
    if (!list.length) {
      card.append(
        h(
          'p',
          null,
          'No stock list yet. ',
          h('a', { href: '#/inventory' }, 'Load your stock'),
          ' and each section shows up here.',
        ),
      );
      return card;
    }
    const withFeet = list.filter(x => x.perFoot != null);
    card.append(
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
              ['Section', 'Sales a year ≈', 'Stock at cost', 'Turns ≈', 'Feet of shelf', 'Sales per foot'].map(t =>
                h('th', null, t),
              ),
            ),
          ),
          h(
            'tbody',
            null,
            list.map(x => {
              const i = h('input', {
                type: 'number',
                min: '0',
                step: '1',
                value: x.feet || '',
                'aria-label': 'Feet of shelf for ' + x.sec,
                style: 'width:5rem',
              });
              i.addEventListener('change', () => {
                const ft = i.value === '' ? null : +i.value;
                if (FX())
                  FX()
                    .setShelfFeet(x.sec, ft)
                    .then(
                      () => A.route(),
                      e => toast(e.message),
                    );
                else {
                  c.shelf[x.sec] = ft;
                  A.save(true);
                  A.route();
                }
              });
              return h(
                'tr',
                null,
                h('td', null, x.sec),
                h('td', null, whole(x.sales)),
                h('td', null, whole(x.stock)),
                h('td', null, x.turns != null ? fmt('turns', x.turns) : '—'),
                h('td', null, i),
                h('td', null, x.perFoot != null ? whole(x.perFoot) : '—'),
              );
            }),
          ),
        ),
      ),
    );
    if (withFeet.length >= 2) {
      const top = withFeet[0],
        low = withFeet[withFeet.length - 1];
      card.append(
        h(
          'p',
          { class: 'cmptry' },
          '💡 ' +
            top.sec +
            ' earns ' +
            whole(top.perFoot) +
            ' a foot; ' +
            low.sec +
            ' earns ' +
            whole(low.perFoot) +
            '. ' +
            CD.TRY.shelf,
        ),
      );
    }
    const slow = list.filter(x => x.turns != null && x.turns < 1 && x.stock > 0);
    if (slow.length)
      card.append(
        h(
          'p',
          { class: 'small' },
          '▼ Turning less than once a year: ' +
            slow.map(x => x.sec).join(', ') +
            '. Money sits on those shelves longest.',
        ),
      );
    return card;
  }

  // ---------- Where this is heading: 1 to 3 years out, from your own trend ----------
  function project(me, o) {
    const typ = 5.8,
      yrs = [1, 2, 3],
      fixed = (me.sales * me.gm) / 100 - me.profit,
      rentNet = me.rent ? me.rent.payout - me.rent.costs : 0;
    const g0 = me.growth != null ? Math.max(-30, Math.min(40, me.growth)) : 0,
      gmB = o.gmBench;
    const path = (gOf, gmOf) => {
      let sales = me.sales;
      return yrs.map(t => {
        sales *= 1 + gOf(t) / 100;
        const gm = gmOf(t),
          cost = fixed * Math.pow(1.03, t),
          profit = (sales * gm) / 100 - cost + rentNet;
        return { t, sales, gm, profit, hourly: o.hours ? profit / (o.hours * 52) : null };
      });
    };
    return {
      low: path(
        () => -5,
        () => me.gm,
      ),
      mid: path(
        t => typ + (g0 - typ) * Math.pow(0.5, t),
        () => me.gm,
      ),
      high: path(
        t => (t === 1 ? Math.max(g0, typ) : typ + (Math.max(g0, typ) - typ) * Math.pow(0.5, t - 1)),
        t => (gmB ? Math.max(me.gm, Math.min(gmB, me.gm + t)) : me.gm), // a margin already over the typical one holds
      ),
      fixed,
      rentNet,
    };
  }
  async function headingView(v) {
    v.append(
      head(
        'Money · owner only',
        'Where this is heading',
        'An honest look at the next three years from your own numbers: keep going, fix a few things, or think about a different path.',
      ),
    );
    if (!isOwner()) {
      v.append(A.needLevel('owner', 'Where this is heading'));
      return;
    }
    const c = C(),
      y = thisYear(),
      st = c.state || placeState(),
      W = CD.WAGES[st] || CD.WAGES.US,
      oh = ownerHours();
    v.append(
      h(
        'p',
        { class: 'small cmppriv' },
        '🔒 Only you see this. It is a best guess from your numbers, not a prediction or financial advice.',
      ),
    );
    const box = h('div', { class: 'grid' }, h('p', { class: 'muted' }, 'Working it out…'));
    v.append(box);
    // fixp12 (p27): early in a year (or with this year not typed), last year's Tax year numbers fill it in, said so;
    // a margin not known yet is the typical one for the kind of store, marked as a guess
    const lack = m => [m.sales == null, m.gm == null, m.profit == null].filter(Boolean).length;
    let me = await gather(y),
      usedY = y;
    if (lack(me)) {
      const p = await gather(y - 1).catch(() => null);
      if (p && lack(p) < lack(me)) {
        me = p;
        usedY = y - 1;
      }
    }
    box.replaceChildren();
    const type = typeOf(),
      gmB = (benchFor('gm', type, st, '')[0] || {}).v || null,
      gmGuess = me.gm == null && me.sales != null && me.profit != null && gmB ? (me.gm = gmB) : null,
      // Store-type words (Dec 24, zv256): say whose figure it is; the bookstore numbers are named as bookstore numbers
      isBook = type === 'bookstore',
      peer = isBook ? 'bookstore' : typeName(type).toLowerCase();
    // owner hours (typed)
    const hrs = h('input', {
      type: 'number',
      min: '0',
      max: '120',
      step: '1',
      value: oh || '',
      placeholder: 'e.g. 55',
      'aria-label': 'Hours you work in the business in a usual week',
    });
    hrs.addEventListener('change', () => setFact('owner.hours_per_week', +hrs.value || null, x => (c.hours = x)));
    const need = [me.sales == null && 'sales', me.gm == null && 'gross margin', me.profit == null && 'profit'].filter(
      Boolean,
    );
    if (need.length) {
      box.append(
        h(
          'div',
          { class: 'card cmpwarn' },
          h('h2', null, 'A few numbers first'),
          h(
            'p',
            null,
            'This needs your ' + need.join(', ') + ' for the year. ',
            h('a', { href: '#/compare' }, "See what's missing in How you compare"),
            '.',
          ),
        ),
      );
      return;
    }
    if (usedY !== y || gmGuess)
      box.append(
        h(
          'p',
          { class: 'small headfrom' },
          (usedY !== y ? 'From your ' + usedY + ' numbers on Tax year (' + y + ' has barely started). ' : '') +
            (gmGuess ? 'Margin: the typical ' + peer + "'s " + gmB + '% until your stock costs are in. ' : ''),
          h('a', { href: '#/books' }, 'Tax year ›'),
        ),
      );
    const P = project(me, { hours: oh, gmBench: gmB }),
      y1 = P.mid[0],
      y3 = P.mid[2];
    // cash: the lowest point in the next 90 days (cash forecast), when the bank number is in
    const cashLow = A.cashLowest ? A.cashLowest(0) : null;
    // what's working (always first: honest, but start from strength)
    const good = [];
    if (me.growth != null && me.growth > 0)
      good.push('Sales are growing (' + fmt('growth', me.growth) + ' against last year).');
    if (me.profit > 0)
      good.push(
        'The store makes a profit (' +
          whole(me.profit) +
          ' this year' +
          (me.so.profit && me.so.profit.src === 'est' ? ', estimated' : '') +
          ').',
      );
    if (gmB && me.gm >= gmB - 1.5) good.push('Your margin is at or near the typical ' + peer + "'s.");
    if (me.rent) good.push('The building earns rent too.');
    if (cashLow && cashLow.bal >= 0) good.push('The bank account covers every bill for the next 90 days.');
    // the call
    const issues = [];
    const gmGap = gmB ? gmB - me.gm : 0;
    if (gmGap > 3)
      issues.push({
        t: 'Margin is ' + fmt('net', gmGap).replace('%', ' points') + ' under the typical ' + peer,
        worth: (me.sales * gmGap) / 100,
        fix: CD.TRY.gm,
        href: '#/compare',
      });
    if (oh && y1.hourly != null && y1.hourly < W.sales)
      issues.push({
        t:
          "You'd earn about " +
          money2(y1.hourly) +
          ' an hour next year, under the ' +
          money2(W.sales) +
          ' a sales job pays in ' +
          W.place,
        worth: (W.sales - y1.hourly) * oh * 52,
        fix: 'Raise margin first, then cut the slowest hours or hand them to a part-timer (see Could it run without you?).',
        href: '#/independence',
      });
    if (cashLow && cashLow.bal < 0)
      issues.push({
        t: 'Cash runs short around ' + A.fmtDate(cashLow.d),
        worth: -cashLow.bal,
        fix: 'Move a big order or bill, or line up a small credit line before you need it.',
        href: '#/cashflow',
      });
    if (me.growth != null && me.growth < -5)
      issues.push({
        t: 'Sales are down ' + fmt('growth', -me.growth) + ' on last year',
        worth: null,
        fix: CD.TRY.growth,
        href: '#/week',
      });
    const pivot =
      (me.profit <= 0 && (me.growth == null || me.growth < 0)) ||
      y3.profit <= 0 ||
      (P.low[2].profit < 0 && me.profit <= 0) ||
      (oh && y3.hourly != null && y3.hourly < W.sales / 2);
    const verdict = pivot
      ? {
          ic: '🔀',
          t: 'Worth thinking about a different path',
          cls: 'amber',
          p: "On today's trend the store doesn't pay you enough for the work in three years. That isn't failure: the shop, the building and what you know are worth a lot. It's a reason to look at a pivot below while you still have room to choose.",
        }
      : issues.length
        ? {
            ic: '🔧',
            t: 'Keep going, and fix ' + (issues.length === 1 ? 'one thing' : issues.length + ' things'),
            cls: 'amber',
            p:
              'The business works. ' +
              (issues.length === 1 ? 'One gap is' : 'A few gaps are') +
              ' holding it back, and each has a clear next step.',
          }
        : {
            ic: '✅',
            t: 'Keep going',
            cls: 'calm',
            p: 'Your trend holds up against stores like yours. Keep doing what works and check back each quarter.',
          };
    // how sure the whole read is
    const realN = Object.values(me.so).filter(x => x.src === 'real' || x.src === 'sample').length,
      estN = Object.values(me.so).filter(x => x.src === 'est').length;
    const sure =
      (me.monthsIn || 12) >= 12 && me.growth != null && estN <= 2
        ? 'High'
        : (me.monthsIn || 12) >= 6 || me.sample
          ? 'Medium'
          : 'Low';
    const sureWhy = [
      me.sample
        ? 'sample numbers'
        : (me.monthsIn || 0) + ((me.monthsIn || 0) === 1 ? ' month' : ' months') + ' of this year in the app',
      me.growth != null ? 'a year to compare with' : 'no last year to compare with',
      realN + ' real numbers, ' + estN + ' estimated',
      'three-year guesses are always rough',
    ];
    box.append(
      h(
        'div',
        { class: 'card cmphead' },
        h('h2', null, "What's working"),
        good.length
          ? h(
              'ul',
              { class: 'cmplist' },
              good.map(x => h('li', null, '✓ ' + x)),
            )
          : h(
              'p',
              null,
              'You opened the doors and kept them open. That already puts you ahead of many who only plan to.',
            ),
      ),
      h(
        'div',
        { class: 'card cmpverdict ' + verdict.cls },
        h('h2', null, verdict.ic + ' ' + verdict.t),
        h('p', null, verdict.p),
        h(
          'p',
          { class: 'small' },
          h(
            'span',
            { class: 'chip ' + (sure === 'High' ? 'calm' : sure === 'Medium' ? 'amber' : 'grey') },
            'How sure: ' + sure,
          ),
          ' ',
          sureWhy.join(', ') + '.',
        ),
      ),
    );
    if (issues.length)
      box.append(
        h(
          'div',
          { class: 'card' },
          h('h2', null, 'What to fix, biggest first'),
          h(
            'ol',
            null,
            issues
              .sort((a, b) => (b.worth || 0) - (a.worth || 0))
              .map(x =>
                h(
                  'li',
                  null,
                  h('b', null, x.t),
                  x.worth ? ' (worth about ' + whole(x.worth) + ' a year)' : '',
                  '. ',
                  x.fix,
                  ' ',
                  h('a', { href: x.href }, 'Open'),
                ),
              ),
          ),
        ),
      );
    // three years, three paths
    const row = (lab, f) =>
      h('tr', null, h('td', null, lab), ...['low', 'mid', 'high'].map(k => h('td', null, f(P[k][2]))));
    box.append(
      h(
        'div',
        { class: 'card' },
        h('h2', null, 'Three years out, three ways it could go'),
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
                h('th', null, y + 3),
                h('th', null, 'If sales slip 5% a year'),
                h('th', null, 'If your growth slows to typical'),
                h('th', null, 'If growth holds and margin rises'),
              ),
            ),
            h(
              'tbody',
              null,
              row('Sales', x => whole(x.sales)),
              row('Gross margin', x => fmt('gm', x.gm)),
              row('Profit' + (me.rent ? ' with rentals' : ''), x => whole(x.profit)),
              oh ? row('What you earn per hour', x => money2(x.hourly)) : null,
            ),
          ),
        ),
        h(
          'p',
          { class: 'small muted' },
          'Starting point: ' +
            whole(me.sales) +
            ' sales, ' +
            fmt('gm', me.gm) +
            ' margin, ' +
            whole(P.fixed) +
            ' of other costs (rising 3% a year)' +
            (me.rent ? ', rentals steady at ' + whole(P.rentNet) : '') +
            '. Middle path: your growth (' +
            (me.growth != null ? fmt('growth', me.growth) : 'unknown, so 0%') +
            (isBook
              ? ") eases halfway to the typical bookstore's 5.8% each year."
              : ') eases halfway to 5.8% a year. That is the bookstore figure: there is no checked one for your kind of store yet.'),
        ),
        h(
          'label',
          { class: 'f' },
          'Hours you work in the business in a usual week',
          hrs,
          h(
            'span',
            { class: 'small muted' },
            'Turns profit into pay per hour, compared with ' +
              money2(W.sales) +
              ' (sales jobs) and ' +
              money2(W.all) +
              ' (all jobs) in ' +
              W.place +
              ', ' +
              W.year +
              '. ',
            h('a', { href: W.url, target: '_blank', rel: 'noopener' }, 'Source'),
          ),
        ),
      ),
    );
    // pivots
    const pv = CD.PIVOTS[type] || CD.PIVOTS.retail;
    box.append(
      h(
        'details',
        { class: 'card', open: pivot || null },
        h(
          'summary',
          null,
          h('b', null, pivot ? 'Paths worth looking at' : 'If you ever need a different path'),
          h('span', { class: 'small muted' }, ' · ' + pv.length + ' directions'),
        ),
        h(
          'ul',
          { class: 'cmplist' },
          pv.map(([t, d, f]) =>
            h('li', null, h('b', null, t), ': ' + d + ' ', h('span', { class: 'small muted' }, '(' + f + ')')),
          ),
        ),
        h(
          'p',
          { class: 'small muted' },
          'Try one as a Trial for a set time before you commit. ',
          h('a', { href: '#/trial' }, 'Start a trial'),
        ),
      ),
    );
    // evidence
    const S5 = CD.SURVIVAL;
    box.append(
      h(
        'details',
        { class: 'card' },
        h('summary', null, h('b', null, 'The evidence behind this')),
        h(
          'ul',
          { class: 'cmplist small' },
          h(
            'li',
            null,
            'Of U.S. retail locations opened in ' +
              S5.cohort +
              ', ' +
              S5.retail.y5 +
              '% were still open after 5 years and ' +
              S5.retail.y10 +
              '% after 10 (all businesses: ' +
              S5.all.y5 +
              '% and ' +
              S5.all.y10 +
              '%). Every year you stay open puts you further into the group that lasts. ',
            h('a', { href: S5.url, target: '_blank', rel: 'noopener' }, S5.src),
          ),
          h(
            'li',
            null,
            // w27 (a02): another kind reads its own rough range (the one Get loan-ready uses), not the bookstore study
            isBook || !(CD.rangeFor(type, baseOf(type)).gm || [])[0]
              ? (isBook ? '' : 'Bookstore figures, not your kind of store (there are no checked ones for it yet): ') +
                  'Typical independent bookstore: 46.6% gross margin (ABACUS-18, 2018 data) and 5.8% sales growth in 2024. '
              : (r =>
                  'Usual gross margin for ' +
                  r.t +
                  ': about ' +
                  r.gm[0] +
                  '–' +
                  r.gm[1] +
                  '% (a rough trade rule, the same range Get loan-ready uses). ')(CD.rangeFor(type, baseOf(type))),
            h('a', { href: '#/compare' }, 'How you compare'),
          ),
          h(
            'li',
            null,
            'Pay per hour compared with BLS mean wages for ' +
              W.place +
              ' (' +
              W.year +
              "). Your profit also has to cover the risk you carry and money you've put in, so a little above a wage is the floor, not the goal.",
          ),
        ),
        h(
          'p',
          { class: 'small muted' },
          "A forecast can't see a new competitor, a road closure or a great year. Check back each quarter; the further out, the rougher the guess.",
        ),
      ),
    );
  }
  const money2 = n => (n == null || !isFinite(n) ? '—' : A.money(n));

  A.register({
    id: 'compare',
    name: 'How you compare',
    what: 'Owner only. Your sales, margin, profit, growth, turns and income rank next to public numbers for stores like yours, with the source of every number.',
    tiers: ['owner'],
    views: {
      compare: { t: 'How you compare', ic: '📊', render: view, area: 'money', group: "How it's going" },
      heading: { t: 'Where this is heading', ic: '🧭', render: headingView, area: 'money', group: "How it's going" },
    },
  });
  Object.values(A.D.BUSINESS_TYPES).forEach(t => {
    if (t.modules && !t.modules.includes('compare')) t.modules.push('compare');
  });
  A.compare = { gather, percentile, benchFor, gap, confidence, project, sections };
})();
