// Get loan-ready (#/loanready) and the lender package (#/loanpack). Christian, Dec 11 2026: a capital and finance
// section written to the standards a careful lender would respect, with "a loan calculator,
// how likely we would be they or someone else would fund it with their current revenue", "and everything else at
// play", and the options side by side ("right now Shopify will, and a few might").
//
// One owner screen, in the order an owner needs it:
//   1. Your loan       sliders: amount, rate, years, what it's for -> payment, total interest, the write-off, the extra
//                      sales it takes, DSCR for the store and for the household, the most you can borrow at 1.25
//   2. Likely yes?     ten factors a lender weighs (capital-data.js FACTORS), each with its input right there, a band
//                      (never a percent: no public model predicts one lender's yes) and what would raise it most
//   3. Ways to fund it every option with its yearly rate, total cost, payment, speed, needs, and fit for this store
//   4. Your numbers    profit and loss from Tax year (A.books.compute), debts from Loans and capital, cash from Can I
//                      pay my bills?; any number can be typed over
//   5. Collateral, personal statement, checklists, business plan -> the lender package (#/loanpack, print or PDF)
// Storage: state.loanready is NOT in sync.js SHARED, so everything typed here (credit score, the personal statement,
// household money) is an owner-only shared area since Dec 20 (stays on this device until household.sql of Dec 20 runs). The package says it's the owner's own numbers, not audited statements.
(function(){
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const D = () => W.SSCapitalData;
  const r2 = n => Math.round(n * 100) / 100;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  // ---------- pure math (tests/capital-test.js) ----------
  // Monthly payment on an amortizing loan.
  function pmt(amount, ratePct, years){
    const n = Math.max(1, Math.round(years * 12)), i = (+ratePct || 0) / 1200, a = +amount || 0;
    return i ? a * i / (1 - Math.pow(1 + i, -n)) : a / n;
  }
  // The most you can borrow for a given monthly payment.
  function maxLoan(payment, ratePct, years){
    const n = Math.max(1, Math.round(years * 12)), i = (+ratePct || 0) / 1200, p = Math.max(0, +payment || 0);
    return i ? p * (1 - Math.pow(1 + i, -n)) / i : p * n;
  }
  // Yearly rate (APR) for `amount` received and `n` equal payments of `pay` each period (periods per year `per`).
  function rateFor(amount, pay, n, per){
    if (!(amount > 0) || !(pay > 0) || !(n > 0) || pay * n <= amount) return 0;
    let lo = 0, hi = 1;
    for (let k = 0; k < 200; k++){ const m = (lo + hi) / 2; let s = 0; const f = 1 / (1 + m); let d = f;
      for (let j = 0; j < n; j++){ s += pay * d; d *= f; } if (s > amount) lo = m; else hi = m; }
    return (lo + hi) / 2 * (per || 12) * 100;
  }
  // A fixed fee paid from a share of sales (Shopify Capital): months to repay and the yearly rate.
  function fixedFee(amount, feePct, remitPct, monthlySales){
    const owe = amount * (1 + feePct / 100), perMonth = Math.max(1, monthlySales * remitPct / 100);
    const months = clamp(Math.ceil(owe / perMonth), 1, 18);
    return {months, perMonth:r2(owe / months), fee:r2(owe - amount), apr:rateFor(amount, owe / months, months, 12), capped:owe / perMonth > 18};
  }
  // A merchant cash advance: amount x factor in daily debits (about 21 business days a month).
  function factorCost(amount, factor, months){
    const owe = amount * factor, days = Math.max(1, Math.round(months * 21));
    return {owe:r2(owe), perMonth:r2(owe / months), fee:r2(owe - amount), apr:rateFor(amount, owe / days, days, 252)};
  }
  // Household living costs for the household coverage, typed once (round 55): the personal statement's box wins; left empty, it
  // reads Household money's Personal-side bare minimum (x12), live (never saved as typed).
  // Business-side lines are already in the store's costs, so they are left out; lines marked neither are counted nowhere and named.
  // w23 (a02): income tax is no longer folded in here (a typed box skipped it): coverage takes it off the cash flow itself.
  function livingYear(pf){
    if (pf && pf.living != null && pf.living !== '') return {v:+pf.living, from:'typed'};
    const hh = S().household; if (!hh || !(hh.costs || []).length) return {v:null, from:'none'};
    const mo = x => { const a = +x.amt || 0; return x.per === 'year' ? a / 12 : x.per === 'week' ? a * 52 / 12 : a; };
    const mine = hh.costs.filter(x => x.who !== 'partner' && mo(x) > 0), home = mine.filter(x => x.side === 'home');
    const unmarked = mine.filter(x => x.side !== 'home' && x.side !== 'biz').length;
    if (!home.length) return {v:null, from:'none', unmarked};
    const basics = home.reduce((a, x) => a + mo(x), 0);
    return {v:Math.round(basics * 12), from:'household', basics:Math.round(basics * 12), unmarked};
  }
  // The yearly income tax estimate for coverage: the year's profit (scaled like the coverage) x the Tax year rate
  function incTaxYr(N, profitYr){
    if (profitYr == null || !Number.isFinite(+profitYr)) return null;
    const rate = N && N.c && N.c.rate != null ? +N.c.rate : A.books && A.books.defaultRate ? A.books.defaultRate() : null;
    return rate == null ? null : Math.round(Math.max(0, +profitYr) * rate);
  }
  // w19 (a02): a link to a box on Get loan-ready opens and scrolls to it; a bare '#lr-pfs' went to Today
  const jump = (sel, t, cls) => h('a', {href:'#/loanready', class:cls || null, onclick:e => { const el = W.document.querySelector(sel); if (!el) return; e.preventDefault(); if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({behavior:'smooth', block:'start'}); }}, t);
  const livingNote = (L, pf) => L.from !== 'household' ? null : h('div', {class:'small muted lr-living'}, 'Household living costs: ' + usd(L.v) + ' a year from ',
    h('a', {href:'#/household'}, 'Household money'), ' (your Personal-side bare minimum). ' +
    'A bare minimum is the least a lender will see; many expect fuller costs. Type a number in Your personal statement to use your own; clear it to go back.' +
    (L.unmarked ? ' ' + L.unmarked + ' line' + (L.unmarked === 1 ? ' isn\'t' : 's aren\'t') + ' marked Business or Personal there, so ' + (L.unmarked === 1 ? 'it is' : 'they are') + ' left out: mark ' + (L.unmarked === 1 ? 'it' : 'them') + '.' : '') +
    (pf && +pf.persdebt ? ' Personal debt payments count from the personal statement only; leave them off Household money\'s Personal side so they aren\'t counted twice.' : ''));
  // w23 (a02): the line that says what came off the cash flow before coverage
  const taxOutTxt = cv => !(cv.out > 0) ? null : cv.byDraws ? 'owner draws of ' + usd(cv.out) + ' a year (more than the ' + usd(cv.tax) + ' estimated income tax)' : 'about ' + usd(cv.tax) + ' a year of estimated income tax';

  // DSCR for the store and for the household (global). Inputs are yearly dollars.
  function coverage(o){
    // No profit known (not typed, no books) means coverage is unknown, never 0.
    const known = o.profit != null && o.profit !== '' && isFinite(+o.profit);
    // w23 (a02): income tax leaves before any payment, so it comes off first; for the store, owner draws instead when
    // they were more. The household side counts living costs instead of draws, so it takes off the tax only.
    const pre = (+o.profit || 0) + (+o.interest || 0) + (+o.dep || 0), tax = Math.max(0, +o.tax || 0), drw = Math.max(0, +o.draws || 0);
    const out = Math.max(tax, drw), cf = pre - out;
    const ds = (+o.debtYear || 0) + (+o.newYear || 0);
    const gcf = pre - tax + (+o.otherIncome || 0) - (+o.living || 0), gds = ds + (+o.persDebt || 0);
    const store = known && ds > 0 ? cf / ds : null, global = known && gds > 0 && (o.living != null && o.living !== '') ? gcf / gds : null;
    // lead: the one coverage figure both Get loan-ready and the lender package show first (wave 4, zv285: they showed
    // 7.34 and 7.85 for the same numbers): the lower of the store's and the household's, as lenders read it.
    return {pre:r2(pre), tax:r2(tax), out:r2(out), byDraws:drw > tax, cf:r2(cf), ds:r2(ds), store, gcf:r2(gcf), gds:r2(gds), global, lead:store == null ? null : global != null ? Math.min(store, global) : store};
  }
  // Score one factor: its steps are [threshold, share, label], checked in order; the first the value meets wins.
  function stepFor(f, v){
    if (v == null || isNaN(v)) return {share:0, label:'Not filled in yet', unknown:true};
    const s = f.steps.find(st => v >= st[0]) || f.steps[f.steps.length - 1];
    return {share:s[1], label:s[2]};
  }
  // The "How likely is a yes?" estimate. values: {dscr, credit, years, collat, equity, debt, cushion, books, purpose, relation}
  function odds(values){
    const F = D().factors, items = F.map(f => { const st = stepFor(f, values[f.id]); return {f, v:values[f.id], share:st.share, label:st.label, unknown:!!st.unknown, pts:f.w * st.share, lost:f.w * (1 - st.share)}; });
    let score = Math.round(items.reduce((a, x) => a + x.pts, 0));
    const gates = [], cap = (n, t) => { score = Math.min(score, n); gates.push(t); };
    const who = values.side === 'household' ? 'Your household\'s money left after living costs' : 'The store\'s cash flow';
    if (values.dscr != null && values.dscr < 1) cap(34, who + ' doesn\'t cover the payments yet, so most lenders stop there.');
    else if (values.dscr != null && values.dscr < 1.1) cap(54, 'Coverage is under 1.10, SBA\'s floor for small loans; most banks want 1.25.');
    else if (values.dscr != null && values.dscr < 1.2) cap(74, 'Coverage is under 1.20: possible, but most banks want 1.25.');
    if (values.derog) cap(34, 'A judgment, lien, back taxes or recent bankruptcy is a stop sign for most lenders until it is settled.');
    if (values.dscr != null && values.dscr >= 1 && values.stress != null && values.stress < 1){ score = Math.min(score, 69); gates.push('A 15% drop in sales would leave the payments uncovered. Lenders test for a bad year, so a smaller loan or a longer term reads safer.'); }
    if (values.credit != null && values.credit < 580) cap(44, 'A credit score under 580 sends most banks to "no"; mission lenders still look.');
    else if (values.credit != null && values.credit < 640) cap(54, 'A score under 640: most banks pass; credit unions and mission lenders may still say yes.');
    if (values.years != null && values.years < 1) cap(54, 'Open under a year: lenders judge your plan, your own money in and your experience. Microloans, WWBIC and Kiva are built for this.');
    if (values.storeOnly && values.dscr != null) cap(74, 'This uses the store\'s numbers only. Lenders also count what your household lives on: add it in Your personal statement.');
    if (values.debt >= 3) cap(44, 'Two or more cash advances at once (stacking) is a stop sign for most lenders.');
    const raise = items.filter(x => x.lost > 0.5).sort((a, b) => b.lost - a.lost);
    // Blank answers score 0, so with key answers missing the band would mislead: say so instead.
    const missing = items.filter(x => x.unknown), keyMissing = missing.filter(x => ['dscr','credit','years'].includes(x.f.id));
    const answered = 100 - missing.reduce((a, x) => a + x.f.w, 0);
    if (keyMissing.length || answered < 75){
      return {score, answered, incomplete:true, band:{key:'incomplete', t:'Not enough to tell yet', next:'Fill in ' + missing.map(x => x.f.t.toLowerCase()).slice(0, 4).join(', ') + ' (about a minute) to see an estimate.'}, items, raise:missing.concat(raise.filter(x => !x.unknown)), gates};
    }
    const band = D().bands.find(b => score >= b[0]);
    return {score, answered, band:{key:band[1], t:band[2], next:band[3]}, items, raise, gates};
  }
  // Collateral value after the lender's usual discount.
  function collatValue(rows){
    return r2((rows || []).reduce((a, r) => a + collatOne(r), 0));
  }
  // Lenders count value x their advance rate, then subtract what is still owed on it.
  function collatOne(r){
    const ADV = D().advance; return Math.max(0, (+r.value || 0) * ((ADV[r.kind] || ADV.other)[0]) - (+r.owed || 0));
  }
  // Every way to fund `amount`: yearly rate, total cost, monthly payment, and a fit for this store.
  //   p: {amount, rate, years, purpose, dscrAt(payYear) -> number, credit, yearsIn, citizens, guarantee, onShopify,
  //       shopSales, shopFee, shopRemit, mcaFactor, mcaMonths, inWI, taxRate}
  function compare(p){
    const prime = D().prime.rate, amt = Math.max(0, +p.amount || 0);
    // w18 (a02): p.state (two letters, '' unknown): a state lender only for its state, else one CDFI line;
    // p.kind: Faire terms only for kinds that buy what Faire sells (or a store that said it buys on Faire)
    const local = p.state !== undefined && D().options.some(o => o.state && o.state === p.state);
    const shown = o => o.state ? p.state === undefined || o.state === p.state : o.noStateMatch ? p.state !== undefined && !local :
      !o.kinds || !p.kind || p.onFaire === true || o.kinds.includes(p.kind);
    return D().options.filter(shown).map(o => {
      const c = o.cost; let apr = null, total = null, monthly = null, note = '', years = null;
      if (c.type === 'apr'){
        const rate = c.fixed != null ? c.fixed : c.add === 'sba' ? sbaCap(amt, prime) : prime + c.add;
        years = c.line ? 1 : (c.years || p.years);
        monthly = c.line ? r2(amt * rate / 1200) : r2(pmt(amt, rate, years));
        const fee = c.add === 'sba' ? sbaFee(amt, p.rural) : c.feePct ? amt * (c.guar || 1) * c.feePct / 100 : 0;
        total = c.line ? r2(amt * rate / 100) : r2(monthly * years * 12 - amt + fee);
        apr = fee ? rateFor(amt - fee, pmt(amt, rate, years), years * 12, 12) : rate;
        note = c.line ? 'Interest only, a year of it, if you use it all' : (c.fixed != null ? 'Typical rate' : c.add === 'sba' ? 'SBA\'s variable-rate cap at today\'s prime (' + prime + '%); lenders can charge less' : 'Prime (' + prime + '%) + ' + c.add + '%, a starting guess') + ', ' + years + ' years' + (fee ? ', with ' + (c.add === 'sba' ? 'the SBA guarantee fee' : c.feeLabel || 'fees') : c.add === 'sba' ? ', no guarantee fee (rural waiver)' : '');
      } else if (c.type === 'fixed'){
        const x = fixedFee(amt, p.shopFee != null ? p.shopFee : c.feePct, p.shopRemit != null ? p.shopRemit : c.remitPct, Math.max(1, +p.shopSales || 1));
        apr = x.apr; total = x.fee; monthly = x.perMonth; years = x.months / 12;
        note = (p.shopFee != null ? p.shopFee : c.feePct) + '% fee, ' + (p.shopRemit != null ? p.shopRemit : c.remitPct) + '% of sales: paid off in about ' + x.months + ' months' + (x.capped ? ' (the 18-month limit: a payment would be due)' : '');
      } else if (c.type === 'factor'){
        const f = p.mcaFactor || c.factor, m = p.mcaMonths || c.months, x = factorCost(amt, f, m);
        apr = x.apr; total = x.fee; monthly = x.perMonth; years = m / 12; note = 'Factor ' + f + ' over ' + m + ' months, debited daily';
      } else { note = c.note; total = o.id === 'cash' || o.id === 'faire' ? 0 : null; }
      if (total != null && Math.abs(total) < 1) total = 0;
      const fit = fitFor(o, p, monthly);
      // w23 (a02): rates keep two decimals, the way the loan's own rate shows (9.25%, not 9.3%)
      return {o, apr:apr == null ? null : r2(apr), total, monthly, note, years, fit};
    }).sort((a, b) => (a.fit.k === 'no') - (b.fit.k === 'no') || R(a) - R(b) || FITN[a.fit.k] - FITN[b.fit.k]);
  }
  const FITN = {good:0, maybe:1, no:2};
  const R = r => r.apr != null ? r.apr : 99; // no yearly rate (terms, cash, investor): after the priced options
  // SBA 7(a) variable-rate caps (most 7(a) loans are variable; fixed caps run higher) and the FY2027 guarantee fee.
  function sbaCap(amt, prime){ return prime + (amt <= 50000 ? 6.5 : amt <= 250000 ? 6 : amt <= 350000 ? 4.5 : 3); }
  function sbaFee(amt, rural){ if (rural && amt <= 700000) return 0; return amt <= 150000 ? amt * 0.85 * 0.02 : amt * 0.75 * (amt <= 700000 ? 0.03 : 0.035); }
  function fitFor(o, p, monthly){
    const amt = +p.amount || 0, why = [], k = s => ({k:s, why});
    const d = monthly != null && p.dscrAt ? p.dscrAt(monthly * 12) : null;
    const cr = p.credit, yrs = p.yearsIn, purpose = p.purpose;
    const dTxt = d != null ? (d < 0 ? 'coverage below 0: the cash flow is negative' : 'coverage ' + d.toFixed(2)) : '';
    switch (o.id){
      case 'shopify': if (!p.onShopify){ why.push('Only for stores selling through Shopify Payments.'); return k('no'); }
        if (p.debt >= 3 || (p.debt >= 2 && purpose === 2)){ why.push(p.debt >= 3 ? 'You already carry two or more advances: another one stacks, and stacking is a stop sign for lenders.' : 'Another advance to pay off an advance is the treadmill: look for a term loan instead.'); return k('no'); }
        if (p.debt >= 2) { why.push('You already carry an advance: a second one stacks.'); return k('maybe'); }
        why.push('Offers show in Shopify admin under Capital.');
        if (d != null && d < 1.1){ why.push('Its share of sales takes about $' + Math.round(monthly).toLocaleString('en-US') + ' a month while it runs (' + dTxt + ').'); return k('maybe'); }
        if (p.purpose === 1 || p.purpose === 0){ why.push('Expensive for a slow season or a loss: best for stock that sells fast.'); return k('maybe'); }
        return k('good');
      case 'cdfi': if (d != null && d < 1){ why.push('The payment isn\'t covered yet (' + dTxt + ').'); return k('maybe'); }
        why.push('Find one near you at cdfifund.gov.'); return k('good');
      case 'kiva':
        if (amt > 15000){ why.push('Kiva lends up to $15,000.'); return k('no'); }
        if (purpose === 2){ why.push('Kiva can\'t refinance debt.'); return k('no'); }
        why.push('0% if 5 to 40 people you know lend first.'); return k('good');
      case 'cuterm': case 'culine':
        if (d != null && d < 1.1){ why.push('Payment would leave ' + dTxt + '; lenders look for about 1.25.'); return k('no'); }
        if (cr != null && cr < 640){ why.push('Many banks and credit unions want the mid-600s or more (a rule of thumb).'); return k('no'); }
        if (yrs != null && yrs < 2) why.push('Under 2 years: expect questions and a plan.');
        if (d != null && d < 1.25) why.push('Tight: ' + dTxt + '.');
        if (o.id === 'culine' && (purpose === 4 || purpose === 5 || purpose === 6 || purpose === 2)){ why.push('A line is for seasonal stock and slow months, not ' + (purpose === 2 ? 'paying off debt' : 'something you\'ll own for years') + ': a term loan fits better.'); return k('no'); }
        if (amt < 50000) why.push('Under $50,000 total, federal business-loan rules for credit unions don\'t apply; their own policy does.');
        return k(why.some(w => /Tight|Under 2|Better/.test(w)) || cr == null ? 'maybe' : 'good');
      case 'sbasmall':
        if (p.citizens === false){ why.push('SBA needs every owner to be a U.S. citizen or national.'); return k('no'); }
        if (p.guarantee === false){ why.push('SBA needs a personal guarantee from every 20% owner.'); return k('no'); }
        if (amt > 350000){ why.push('Over $350,000 is a standard 7(a) loan.'); return k('maybe'); }
        if (d != null && d < 1.1){ why.push('SBA\'s floor is coverage 1.10; this gives ' + d.toFixed(2) + '.'); return k('no'); }
        why.push('The lender must show you can\'t get it on reasonable terms elsewhere.');
        return k('maybe');
      case 'micro':
        if (p.citizens === false){ why.push('SBA needs every owner to be a U.S. citizen or national, for microloans too.'); return k('no'); }
        if (amt > 50000){ why.push('Microloans stop at $50,000.'); return k('no'); }
        if (purpose === 2){ why.push('Microloans can\'t pay existing debts.'); return k('no'); }
        if (d != null && d < 1){ why.push('The payment isn\'t covered yet (' + dTxt + ').'); return k('maybe'); }
        if (purpose === 4){ why.push('Microloans can\'t buy real estate.'); return k('no'); }
        why.push('Made for newer and smaller businesses; coaching included.'); return k('good');
      case 'wwbic':
        if (p.inWI === false){ why.push('WWBIC lends in Wisconsin; look for a CDFI in your state.'); return k('maybe'); }
        if (amt > 350000){ why.push('Over WWBIC\'s top amount.'); return k('no'); }
        if (d != null && d < 1){ why.push('The payment isn\'t covered yet (' + dTxt + ').'); return k('maybe'); }
        why.push('All credit histories invited; free training.'); return k('good');
      case 'sba504':
        if (p.citizens === false){ why.push('SBA needs every owner to be a U.S. citizen or national.'); return k('no'); }
        if (p.guarantee === false){ why.push('SBA needs a personal guarantee from every 20% owner.'); return k('no'); }
        if (purpose === 5){ why.push('If the equipment lasts 10 years or more; CDCs usually prefer bigger projects.'); return k('maybe'); }
        if (purpose !== 4){ why.push('Only for a building you work in or equipment that lasts 10+ years.'); return k('no'); }
        if (d != null && d < 1.15){ why.push('Payment would leave ' + dTxt + '.'); return k('maybe'); }
        why.push('Bring about 10% down (more for a startup or special-use building).'); return k('good');
      case 'faire': if (purpose !== 3){ why.push('Only pays for Faire wholesale orders.'); return k('no'); } if (p.onFaire === false){ why.push('Only for stores that buy on Faire.'); return k('no'); } why.push('Only for goods sold on Faire, and only up to the limit Faire gives your account: check it in Faire.'); return k('maybe');
      case 'card': if (amt > 15000){ why.push('Too big for a card unless paid off within a month.'); return k('no'); } if (cr != null && cr < 670){ why.push('Needs good personal credit.'); return k('no'); } why.push('Only if paid off in full each month.'); return k('maybe');
      case 'equip': if (purpose !== 5 && purpose !== 6){ why.push('Only for buying equipment or a vehicle.'); return k('no'); } return k('good');
      case 'mca': why.push('Last resort: high cost, daily debits.'); return k('no');
      case 'cash':
        if (p.bank != null && amt > p.bank){ why.push('You\'d need about $' + Math.round(amt - Math.max(0, p.bank)).toLocaleString('en-US') + ' more than is in the bank.'); return k('no'); }
        if (p.cushionAfter != null && p.cushionAfter < 27){ why.push('Would leave about ' + Math.max(0, Math.round(p.cushionAfter)) + ' days of costs in the bank; the typical small business keeps 27.'); return k('no'); } why.push('Only money you won\'t need for six months.'); return k('maybe');
      case 'investor': why.push('Possible any time; weigh the share of future profit.'); return k('maybe');
    }
    return k('maybe');
  }
  // Redraw after the change event finishes (and after a press is let go): redrawing the box that holds the
  // input inside its own change, fired by blur when focus moves, removes a node the browser is still handling,
  // and a redraw between pointerdown and pointerup swallows the click.
  let down = false;
  if (W.document){ W.document.addEventListener('pointerdown', () => { down = true; }, true); W.document.addEventListener('pointerup', () => { down = false; }, true); W.document.addEventListener('pointercancel', () => { down = false; }, true); }
  const later = f => { if (down) W.document.addEventListener('pointerup', () => setTimeout(f, 0), {once:true}); else setTimeout(f, 0); };
  // w23 (a02): a number box applies while typing, after a short pause (the loan amount waited for Enter); Enter or
  // leaving the box applies it at once
  // fixw35 (a02): "$22,000" typed, then "Open my lender package" tapped at once, was lost: a box still waiting saves
  // before a link is followed, the screen changes, or the page goes away
  const pend = new Set(), flushAll = () => [...pend].forEach(f => f());
  if (W.document){ W.document.addEventListener('pointerdown', e => { if (e.target && e.target.closest && e.target.closest('a[href]')) flushAll(); }, true);
    W.addEventListener('hashchange', flushAll); W.addEventListener('pagehide', flushAll); }
  function onType(el, f, ms){ let t = 0; const run = () => { pend.delete(run); clearTimeout(t); t = 0; f(); };
    el.addEventListener('input', () => { clearTimeout(t); pend.add(run); t = setTimeout(run, ms || 450); }); el.addEventListener('change', run); return el; }
  // Dec 27 (a02): a money box that keeps what is typed: it saves after a short pause and says "Saved $24,000 ✓" beside
  // it (the box stays put); Enter, Save or leaving the box saves and then redraws. "$24,000" and "24,000" both work.
  function keepBox(i, put, done){
    const said = h('span', {class:'small muted lr-keepsaid', 'aria-live':'polite'}); let t = 0;
    const read = () => { const v = A.amt(i.value); if (v == null) return null; if (Number.isNaN(v) || v < 0){ said.textContent = 'Numbers only, like 24000'; return undefined; } return v; };
    const keep = () => { pend.delete(keep); clearTimeout(t); t = 0; const v = read(); if (v === undefined) return false; put(v); A.save(); said.textContent = v == null ? '' : 'Saved ' + usd(v) + ' ✓'; return true; };
    const go = () => { if (keep() && done) later(done); };
    i.addEventListener('input', () => { clearTimeout(t); pend.add(keep); t = setTimeout(keep, 600); });
    i.addEventListener('change', go);
    i.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go(); } });
    return h('span', {class:'lr-keep'}, i, ' ', h('button', {class:'btn sm ghost', type:'button', onclick:go}, 'Save'), ' ', said);
  }
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
  // Redraw a card but keep what the person was doing: which panels were open and which control had focus.
  const keyOf = el => el && (el.getAttribute('aria-label') || (el.closest('label') && el.closest('label').textContent.trim().slice(0, 60)) || (el.tagName === 'SUMMARY' ? 'S:' + el.textContent.trim().slice(0, 60) : null));
  function refill(el, ...kids){
    const open = new Set([...el.querySelectorAll('details')].map(d => { const sm = d.querySelector('summary'); return [sm && sm.textContent.trim().slice(0, 60), d.open]; }).filter(x => x[0]).map(x => x[0] + '|' + x[1]));
    const had = new Set([...open].map(x => x.split('|')[0]));
    const act = W.document.activeElement, focusKey = act && el.contains(act) ? keyOf(act) : null;
    fill(el, ...kids);
    el.querySelectorAll('details').forEach(d => { const sm = d.querySelector('summary'), k = sm && sm.textContent.trim().slice(0, 60); if (k && had.has(k)) d.open = open.has(k + '|true'); });
    if (focusKey){ const nx = [...el.querySelectorAll('input,select,textarea,button,summary,a')].find(x => keyOf(x) === focusKey); if (nx) nx.focus({preventScroll:true}); }
  }
  const PURE = {pmt, maxLoan, rateFor, fixedFee, factorCost, coverage, odds, collatValue, collatOne, compare, sbaCap};
  if (!W.SSApp || !W.document){ W.SSCapital = PURE; if (typeof module !== 'undefined') module.exports = PURE; return; }

  // ---------- the screen ----------
  const A = W.SSApp, {h} = A;
  const S = () => A.state();
  // Math.round first, so -0.4 shows $0, never -$0 (wave 8, zv320 #1)
  const usd = n => (n == null || !isFinite(n)) ? '—' : (Math.round(n) < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US');
  // Coverage in words: a ratio below 0 means the cash flow itself is negative, so say that.
  // one rule for every yearly rate on these screens: up to two decimals, no trailing zeros (9.25%, 9.3%, 13%)
  const pctTxt = x => r2(+x) + '%';
  const covTxt = x => x == null ? '—' : x < 0 ? 'below 0' : x.toFixed(2);
  // Coverage in dollars first (round 55: "coverage 30.33" and "DSCR" meant nothing to new owners): $1.34 for each $1 of loan payments.
  const covD = x => x == null ? '—' : x < 0 ? 'less than $0' : '$' + x.toFixed(2);
  // Anchor 10 (a02): "$7.87 for each $1" looked like money, not a ratio: "7.9x (you'd have $7.87 for every $1 of payments)"
  const covX = x => x == null ? '—' : x < 0 ? 'less than $0 for each $1 of payments' : x.toFixed(1) + 'x (you\'d have ' + covD(x) + ' for every $1 of payments)';
  // fixw35 (a02): "Store: 5.0x ($4.96 per $1) ✓. After your household costs and income tax: about $12,000 short a year."
  // anchor 10: a ratio reads as a ratio first ("5.0x"), the dollars after it
  // w37 (a02): "about 9.9x from the business alone" while household costs are not typed yet
  const aloneTxt = x => x == null ? '' : x < 0 ? 'from the business alone, less than $0 for each $1 of payments' : 'about ' + x.toFixed(1) + 'x from the business alone';
  const perOne = x => (x < 0 ? 'less than $0 per $1' : x.toFixed(1) + 'x ($' + x.toFixed(2) + ' per $1)') + (x >= 1.25 ? ' ✓' : '');
  const bothTxt = cv => 'Store: ' + perOne(cv.store) + '. After your household costs and income tax: ' + (cv.global >= 1 ? perOne(cv.global) : 'about ' + usd(cv.gds - cv.gcf) + ' short a year') + '.';
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.sb || A.myRole === 'owner');
  const expert = () => A.helpLevel && A.helpLevel() === 'expert';
  const rec = id => W.SSEvidence && W.SSEvidence.findings[id];
  const chips = ids => h('span', {class:'sec-chips'}, ...(ids || []).map(id => { const f = rec(id); return f ? h('a', {class:'chip ' + (['solid','some'].includes(f.grade) ? 'calm' : 'grey'), href:f.url, target:'_blank', rel:'noopener', title:f.src}, (W.SSEvidence.grade[f.grade] || f.grade)) : null; }).filter(Boolean));
  const whereKept = () => A.plansShared ? 'Saved to your login, owner only: it opens on your other devices, and managers and staff never see it.' : 'Stays on this device for now. Once the Dec 20 setup file has run, it follows your login (owner only).';
  const LR = () => { const s = S(); s.loanready = s.loanready || {}; const m = s.loanready[s.site] = s.loanready[s.site] || {};
    ['ticks','plan','pfs','over','pay','have'].forEach(k => m[k] = m[k] || {}); m.collat = m.collat || [];
    // w23 (a02): "Back taxes owed" joined "Unpaid taxes" (one box); an older answer moves over, the larger kept
    const f = m.pfs; if (f.taxdue != null && f.taxdue !== ''){ f.taxes = f.taxes != null && f.taxes !== '' ? Math.max(+f.taxes, +f.taxdue) : +f.taxdue; } delete f.taxdue;
    return m; };
  const save = () => A.save();
  // The loan the owner asked for: only what they set on Get loan-ready (m.set), never the sliders' starting values
  // (wave 8, zv320 #1: a $25,000 request went into the package untyped). Older copies count a value moved off the start.
  const START = () => ({amount:25000, rate:r2(D().prime.rate + 2), years:5, purpose:3});
  // Wave 10 (zv333 #1): once the amount is set, the rate, years and use showing beside it on Get loan-ready are the
  // owner's too ($30,000 at the 9.25% and 5 years shown printed "not set yet").
  function asked(m){ const st = START(), o = {}; m.set = m.set || {};
    const has = k => m[k] != null && m[k] !== '' && (m.set[k] || m[k] !== st[k]), amt = has('amount');
    Object.keys(st).forEach(k => { o[k] = m[k] != null && m[k] !== '' && (amt || has(k)) ? m[k] : null; }); return o; }
  // The year the numbers come from: the owner picks; last full year when it has data (wave 8, zv320 #3)
  function yearPick(m, N){
    if (!N.years || !N.years.length) return null;
    const sel = h('select', {'aria-label':'Year the numbers come from'}, ...N.years.map(([yy, n]) => h('option', {value:String(yy), selected:N.year === yy}, yy + ' (' + n + (n === 1 ? ' month' : ' months') + ' of sales)')));
    sel.onchange = () => { m.year = +sel.value; A.save(); A.route(); };
    return h('label', {class:'f lr-year noprint'}, 'Numbers from ', sel, N.scaled ? h('span', {class:'small muted'}, ' Not a full year, so it is scaled to 12 months.') : null);
  }
  // the store's state, two letters ('' when not saved yet)
  const stCode = () => { const c = A.taxState ? A.taxState().code : String((A.site() || {}).state || '').toUpperCase(); return /^[A-Z]{2}$/.test(c || '') ? c : ''; };
  const PURPOSES = [[3,'Stock that sells (inventory)'],[5,'Equipment or fixtures'],[6,'A vehicle'],[4,'A building or big renovation'],[2,'Paying off costlier debt'],[1,'Working capital for a slow season'],[0,'Covering losses']];

  // What the books say. Cached per render; every number can be typed over (m.over).
  // want: the year the owner picked (wave 8, zv320 #3); left out, last year when it has 10 months or more, else this year.
  async function storeNumbers(want){
    const out = {src:'typed', months:0, years:[]};
    if (A.books && A.books.compute){
      const y = new Date().getFullYear();
      const pick = async yy => { try { return await A.books.compute(yy, 'all'); } catch (e){ return null; } };
      const now = await pick(y), last = await pick(y - 1), old = await pick(y - 2);
      const filled = c => c ? c.months.filter(m => m.sales != null).length : 0;
      const byY = {[y]:now, [y - 1]:last, [y - 2]:old};
      out.years = [y, y - 1, y - 2].filter(yy => filled(byY[yy])).map(yy => [yy, filled(byY[yy])]);
      let c = null, scale = 1;
      // A year is never made from fewer than 6 months (one December times 12 is not a year); when it is scaled, every
      // line is scaled the same way so the P&L adds up, and the package says so.
      // Wave 10 (zv333 #1, council r127 C): a past year with every month since opening filled is that year's Tax year,
      // as it is (one source of figures per year), never scaled; the package says how many months it covers.
      const whole = cc => !!cc && filled(cc) > 0 && !cc.monthsMissing.length && filled(cc) >= 12 - (cc.preOpen || 0);
      // Dec 27 (a02): the month the store opened counts as the part it was open (opened Apr 15: half of April), so a
      // year from 9 months with a half April is scaled x12/8.5, not x12/9. partM: that month, left out of "slowest".
      const partM = cc => { const o = A.books.openedFor ? A.books.openedFor(cc.y) : null; if (!o || !o.startsWith(String(cc.y)) || o.slice(8) === '01') return null;
        const k = o.slice(0, 7), m = cc.months.find(x => x.k === k && x.sales != null), dim = new Date(+k.slice(0, 4), +k.slice(5), 0).getDate();
        return m ? {k, f:(dim - +o.slice(8) + 1) / dim} : null; };
      const eff = cc => { const p = partM(cc); return Math.round((filled(cc) - (p ? 1 - p.f : 0)) * 10) / 10; };
      // Anchor 11 (a02): the year picker says the same months as the package (8.6, not 9)
      out.years = out.years.map(([yy]) => [yy, eff(byY[yy])]);
      const use = yy => { const cc = byY[yy], n = filled(cc), ne = cc ? eff(cc) : n; out.year = yy; out.monthsEff = ne !== n ? ne : null;
        // w18 (a02): coverage compares a year with a year, so a part year is scaled to 12 months for coverage only
        if (yy < y && (n >= 10 || whole(cc))){ c = cc; if (ne < 12) out.part = 12 / ne; out.src = 'Tax year ' + yy + (n < 12 ? ' (' + ne + ' months of sales' + (cc.preOpen ? ', open from ' + A.fmtDate(A.books.openedFor(yy)) : '') + ')' : ''); }
        else if (n >= 6){ c = cc; scale = 12 / ne; out.scaled = true; out.src = 'Tax year ' + yy + (yy === y ? ' so far' : '') + ', scaled to 12 months (' + ne + ' months in)'; }
        else if (n >= 1) out.short = n; };
      if (want && byY[want] && filled(byY[want])) use(+want);
      else if (filled(last) >= 10 || whole(last)) use(y - 1);
      else use(y);
      if (c){
        out.months = filled(c); out.sales = c.salesTotal * scale; out.cogs = c.cogs * scale; out.profit = c.profit * scale; out.interest = c.loanInt * scale; out.dep = c.depFed * scale; // de minimis items are expensed as supplies: cash did leave, so they aren't added back
        out.lines = {}; Object.entries(c.lines || {}).forEach(([k, v]) => out.lines[k] = v * scale); out.draws = c.months.reduce((a, m) => a + (m.draws || 0), 0) * scale; out.inv = c.end ? c.end.v : null; out.invAt = !c.end ? null : c.end.soFar ? c.end.src : 'Dec 31, ' + c.y + ' (' + ({'your Dec 31 count':'your count', 'Shopify value on Dec 31':'Shopify value'}[c.end.src] || c.end.src) + ')'; out.c = c;
        // a slowest month means something only with a few months to compare
        // Dec 27 (a02): not the month it opened part way through, nor this month so far
        const pm = partM(c), full = c.months.filter(m => m.sales != null && m.k !== (pm && pm.k) && m.k !== A.isoDay(new Date()).slice(0, 7));
        out.slowMonth = full.length >= 3 ? Math.min.apply(null, full.map(m => m.sales)) : null;
        // wave 8 (zv320 #2): no wages in the books but people with pay on the team list: count their pay (an estimate)
        out.team = teamPay();
        if (!(out.lines['26'] > 0) && out.team && out.team.year > 0){ out.lines['26'] = out.team.year; out.profit -= out.team.year; out.wagesEst = out.team.year; }
        // wave 12 (a02): cost of goods is stock bought until there is a shelf count, as Tax year says
        out.noShelf = c.cogsSrc === 'purchases' && c.purchases > 0 && !(A.books.cogsLow && A.books.cogsLow(c));
        out.noRent = !['20b', '16a', '30'].some(k => out.lines[k] > 0);
        out.noWages = !(out.lines['26'] > 0);
      }
      out.loans = []; try { const L = await A.books.DB.loans(); out.loans = L.loans.map(l => Object.assign({l}, A.books.loanMath(l, L.pays), {pays:L.pays.filter(p => p.loan_id === l.id)})).filter(x => x.l.kind !== 'owner' && !x.l.closed_on && x.owed > 0.5); } catch (e){}
      out.assets = []; try { out.assets = await A.books.DB.assets(); } catch (e){}
      out.prev = c && c === last && filled(now) ? now : null; out.last = c && c === last ? last : null; out.now = now;
    }
    return out;
  }
  // Pay a year for the people on the team list (not the owner, not those who left), from their pay rates and the
  // shifts on the Schedule 4 weeks back and 4 ahead. Null with no team; year null with no shifts or no rates.
  function teamPay(){
    const s = S(), X = s.shifts || {}, ppl = ((X.team || {})[s.site] || []).filter(p => p.tier !== 'owner' && !p.left && !p.leaving);
    if (!ppl.length) return null;
    const rate = (p, d) => +A.rateOn(p, d) || 0; // Dec 28 (a09): the rate in force on the shift's day
    const t = A.isoDay(new Date()), from = A.addDays(t, -28), to = A.addDays(t, 28);
    const mins = x => { const [a, b] = String(x || '0:0').split(':').map(Number); return a * 60 + (b || 0); };
    const sh = ((X.sched || {})[s.site] || []).filter(x => x.date >= from && x.date < to && ppl.some(p => p.n === x.who));
    let wages = 0; sh.forEach(x => { let d = mins(x.end) - mins(x.start); if (d <= 0) d += 1440; wages += d / 60 * rate(ppl.find(p => p.n === x.who), x.date); });
    const weeks = new Set(sh.map(x => A.addDays(x.date, -new Date(x.date + 'T12:00:00').getDay()))).size; // Sunday to Saturday
    return {n:ppl.length, rated:ppl.filter(p => rate(p) > 0).length, year:weeks && wages ? Math.round(wages / weeks * 52) : null};
  }
  // Wave 9 (zv328 #1, council r126 B): one "what's missing" rule for Get loan-ready and the lender package. Rent or
  // payroll missing from the books makes coverage look better than it is, so both screens say "can't tell" instead.
  const typedOverOf = m => ['sales','cogs','profit'].some(k => m.over[k] != null && m.over[k] !== '');
  function costGaps(N, m){
    const books = !!N.c && !typedOverOf(m) && !m.projected;
    return [books && N.noRent && !m.noRent ? 'rent' : null, books && N.noWages && !m.noPay ? 'payroll' : null].filter(Boolean);
  }
  const gapLink = () => h('a', {href:'#/books', onclick:e => A.books && A.books.toMonths ? A.books.toMonths(e, 'Rent for') : null}, 'Add last year\'s rent, pay and bills');
  // Wave 9 (zv328 #4): years open from the day the store opened (Tax year asks it), so nobody types it twice.
  // {yrs (one decimal), txt, since} or null. yearsIn typed on Get loan-ready still wins.
  function openedYears(){
    const o = ((S().tax || {}).opened) || null; if (!o) return null;
    const mo = Math.max(0, Math.floor((new Date() - new Date(o + 'T12:00:00')) / (864e5 * 30.44))), y = Math.floor(mo / 12), r = mo % 12;
    const txt = [y && y + (y === 1 ? ' year' : ' years'), r && r + (r === 1 ? ' month' : ' months')].filter(Boolean).join(' ') || 'under a month';
    return {yrs:Math.round(mo / 12 * 10) / 10, txt, since:o};
  }
  // "a year", or "10 months" when the books hold less than a full year and it is not scaled (wave 9, zv328 #4)
  const moOf = N => N.monthsEff || N.months;
  const perOf = N => N.c && !N.scaled && N.months && moOf(N) < 12 ? moOf(N) + ' months' : 'a year';
  // w18 (a02): what a part year's cash flow is multiplied by for coverage (1 when typed, projected or a full year)
  const yearK = (N, m) => N.part && !typedOverOf(m) && !m.projected ? N.part : 1;
  const times = (x, k) => x == null || !Number.isFinite(+x) ? x : x * k;
  // w23 (a02): owner draws from the books for the same year (none when the figures are typed or projected)
  const drawsOf = (N, m, yk) => N.c && N.draws > 0 && !typedOverOf(m) && !m.projected ? N.draws * yk : 0;
  // Fewer than 6 months in the books: say so instead of guessing a year.
  const shortTxt = N => 'Only ' + N.short + (N.short === 1 ? ' month' : ' months') + ' of sales in the books so far. That is not enough to make a year from yet: type your yearly numbers in 4. Your numbers (last year\'s tax return works), or wait until 6 months are in.';
  // zv297 #3 (council r124 B15): a soft check before printing, never a block. A gross margin far outside the usual for
  // this kind of store, or a coverage far above what stores show, usually means a number is missing (no shelf value,
  // stock bought not logged). Says what to fill first. Rough usual margins: ABA ABACUS for bookstores; others a guess.
  // Anchor 10 (a02): one table of usual shares of sales, by kind of store: gross margin, payroll, rent. Deliberately wide.
  // w27 (a02): the table lives in compare-data.js (SSCompareData.RANGES), so How you compare shows the same ranges.
  // A flag only means "be ready to explain", never "wrong".
  const BANK = window.SSCompareData.RANGES;
  const bankKind = () => { const t = (A.site() || {}).type, b = ((A.D.BUSINESS_TYPES || {})[t] || {}).base || t; return window.SSCompareData.rangeKind(t, b); };
  const USUAL = {bookstore:BANK.bookstore.gm.concat('bookstore'), retail:BANK.other.gm.concat('shop'), cafe:BANK.cafe.gm.concat('café')};
  // "Before the banker sees it": each share against the usual range, and a first part year scaled up to 12 months
  // w37 (a02): the same flags print on the package's "To check before the bank" page (bankFlags)
  function banker(N, sales, cogs, typed){
    if (!(sales > 0)) return null;
    const u = BANK[bankKind()], out = bankFlags(N, sales, cogs, typed);
    return h('div', {class:'msg lr-banker noprint'}, h('b', null, 'Before the banker sees it'),
      out.length ? h('ul', {class:'small'}, ...out.map(x => h('li', null, x))) : h('p', {class:'small'}, 'Margin, payroll and rent are in the usual range for ' + u.t + '.'));
  }
  function bankFlags(N, sales, cogs, typed){
    if (!(sales > 0)) return [];
    const u = BANK[bankKind()], L = (!typed && N.lines) || {}, out = [], pc = (a, b) => Math.round(100 * a / b);
    const check = (name, v, r) => { if (!r || v == null) return;
      if (v > r[1]) out.push(name + ' ' + v + '%: higher than most ' + u.t + ' (' + r[0] + '–' + r[1] + '%). Be ready to explain.');
      else if (v < r[0]) out.push(name + ' ' + v + '%: lower than most ' + u.t + ' (' + r[0] + '–' + r[1] + '%). Be ready to explain.'); };
    check('Gross margin', cogs != null ? 100 - pc(cogs, sales) : null, u.gm);
    if (!typed && N.c){
      check('Payroll', L['26'] > 0 ? pc(L['26'], sales) : null, u.pay);
      const rent = ['20b', '16a', '30'].reduce((a, k) => a + (+L[k] || 0), 0);
      check('Rent', rent > 0 ? pc(rent, sales) : null, u.rent);
    }
    if (!typed && (N.part || N.scaled)) out.push('A part year: ' + moOf(N) + ' months of ' + N.year + ' are scaled up to 12. A busy season (like December) makes the year look bigger. Be ready to explain.');
    return out;
  }
  function sanity(N, sales, cogs, cov, typed){
    const t = (A.site() || {}).type, k = ((A.D.BUSINESS_TYPES || {})[t] || {}).base || t, u = USUAL[k];
    const warn = [], first = [];
    if (u && sales > 0 && cogs != null){
      const gm = Math.round(100 * (1 - cogs / sales));
      if (gm > u[1] + 15 || gm < u[0] - 15) warn.push('Gross margin shows ' + gm + '%. A ' + u[2] + ' usually keeps about ' + u[0] + '-' + u[1] + '% of each sale after the cost of the item.');
    }
    // wave 7 (zv308 F5): with no other debt, high coverage is normal; it alone is no reason to warn
    if (cov != null && cov > 10 && (N.loans || []).length) warn.push('Coverage shows ' + cov.toFixed(1) + 'x. Most stores that borrow show about 1.25x to 3x.');
    if (!warn.length) return null;
    const c = !typed && N.c;
    // w33 (a02): the shelf value item lands on the box itself (Tax year's warning), for that year
    if (c && c.cogsSrc === 'purchases') first.push([c.end ? 'The Jan 1 shelf value (0 if you opened that year), on Tax year' : 'The Dec 31 shelf value (what the stock on hand cost you), on Tax year', '#/books', 'shelf']);
    if (c && sales > 0 && cogs < sales * 0.15) first.push(['Every stock order you paid for this year, in Expenses', '#/expenses']);
    if (c && c.monthsMissing && c.monthsMissing.length) first.push(['Sales for ' + c.monthsMissing.map(x => x.n).join(', ') + ', on Tax year', '#/books']);
    if (typed) first.push(['Your typed numbers in 4. Your numbers on Get loan-ready', '#/loanready']);
    if (!first.length) first.push(['Cost of goods sold and every month\'s sales, on Tax year', '#/books']);
    return h('div', {class:'msg lr-sane noprint'}, h('p', null, h('b', null, 'These numbers look off. A lender will ask. '), ...warn.map(x => x + ' ')),
      h('p', {class:'small'}, 'Fill these first:'), h('ol', {class:'small'}, ...first.map(([x, href, k]) => h('li', null, h('a', k === 'shelf' && A.books.toShelf ? {href, class:'lr-toshelf', onclick:() => { S().booksYear = c.y; delete S().booksYearAt; A.save(true); A.booksShelf = true; }} : {href}, x)))),
      h('p', {class:'small muted'}, 'You can still print it. Check the numbers first.'));
  }
  // Yearly payment for one debt: typed, or the last 12 months of payments, or (Shopify Capital) its share of sales.
  function debtYear(x, m, sales){
    const t = m.pay[x.l.id]; if (t != null && t !== '') return +t * 12;
    const since = A.addDays(A.isoDay(new Date()), -365), recent = x.pays.filter(p => p.paid_on >= since);
    // The payments' own rhythm: n payments span n - 1 gaps. Dividing by the days since the first one counted a payment too
    // many (two $415 payments a month apart read $9,835 a year, not $4,980).
    if (recent.length){ const on = [...new Set(recent.map(p => String(p.paid_on).slice(0, 10)))].sort(), sum = recent.reduce((a, p) => a + +p.amount, 0);
      const gap = on.length > 1 ? (new Date(on[on.length - 1]) - new Date(on[0])) / 864e5 / (on.length - 1) : 365 / 12;
      return sum / on.length * (365 / Math.max(1, gap)); }
    if (x.l.kind === 'capital' && x.l.holdback && sales) return Math.min(x.owed, sales * x.l.holdback / 100);
    // No payments logged and none typed: never count a real debt as $0. Estimate 5 years at its rate (or 9%).
    return x.owed > 0 ? pmt(x.owed, +x.l.rate || 9, 5) * 12 : 0;
  }
  // True when a debt's yearly payment above is an estimate the owner should replace with the real one.
  function debtEst(x, m){ const t = m.pay[x.l.id]; return !(t != null && t !== '') && !x.pays.some(p => p.paid_on >= A.addDays(A.isoDay(new Date()), -365)) && x.l.kind !== 'capital'; }

  // w23 (a02): past years' estimated income tax with no payment recorded, once the return day has passed and the return
  // isn't marked filed (the lender package lists the same years). {amt, ys} or null. The personal statement's one tax
  // box shows it until the owner types the real figure (0 when paid).
  // Dec 27 (a02): one source for Get loan-ready and the lender package: past years' estimated tax with nothing
  // recorded (not marked filed), sales tax collected and not paid (answered or not), and this year's estimated tax.
  async function taxBits(N){
    const yNow = new Date().getFullYear(), taxYrs = [...new Set([yNow - 1, N && N.year].filter(y => y && y < yNow))];
    const owedAll = A.books && A.books.missedPast ? (await Promise.all(taxYrs.map(y => A.books.missedPast(y).catch(() => null)))).filter(x => x && x.owed > 0) : [];
    owedAll.forEach(x => { x.retDue = retDue(x.y); x.late = A.isoDay(new Date()) > x.retDue; });
    // w14 (a02): sales tax collected and not paid (this store), and this year's estimated tax not recorded paid
    const tw = A.daySales && A.daySales.taxOwed ? await A.daySales.taxOwed().catch(() => null) : null;
    // w15: periods the owner has not confirmed (left out of Money's set-aside until answered) still count here
    const tw2 = tw && Object.assign({}, tw, {sales:tw.sales + (tw.unsureAmt || 0), late:tw.late.concat(tw.unsure || []), lateAmt:tw.lateAmt + (tw.unsureAmt || 0)});
    const stAll = tw2 && !tw2.st.unknown && tw2.sales > 0 ? tw2 : null;
    const incAll = tw && tw.known && tw.d.total > 0 && !owedAll.some(x => x.y === tw.d.y) ? {y:tw.d.y, owed:tw.d.total} : null;
    return {owedAll, tw, stAll, incAll};
  }
  // {amt, ys, st} or null: the same total the lender package prints (owed, or owed but not confirmed)
  async function backTaxes(N, bits){
    const b = bits || await taxBits(N), est = b.owedAll.filter(x => !(filedOf(x.y) || {}).yes);
    const amt = est.reduce((a, x) => a + Math.round(x.owed), 0) + Math.round(b.stAll ? b.stAll.sales : 0) + Math.round(b.incAll ? b.incAll.owed : 0);
    return amt > 0 ? {amt, ys:est.map(x => x.y).concat(b.incAll ? [b.incAll.y] : []), st:b.stAll ? Math.round(b.stAll.sales) : 0} : null;
  }
  const typedTax = f => f && f.taxes != null && f.taxes !== '';
  const taxesOf = (f, bt) => typedTax(f) ? +f.taxes || 0 : bt ? bt.amt : 0;
  const btWhat = bt => [bt.ys.length ? bt.ys.join(' and ') + ' estimated income tax with no payment recorded' : '', bt.st ? 'sales tax collected and not marked paid' : ''].filter(Boolean).join(', and ');

  async function view(v){
    head(v);
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'Get loan-ready is for the owner: it reads the books and holds the owner\'s own money.'))); return; }
    const m = LR(), wait = h('p', {class:'small muted'}, 'Adding up your books…'); v.append(wait);
    const N = await storeNumbers(m.year), bt = await backTaxes(N).catch(() => null); wait.remove();
    const val = (k, def) => m.over[k] != null && m.over[k] !== '' ? +m.over[k] : def;
    const set = (k, x) => { m[k] = x; m.set = m.set || {}; m.set[k] = true; save(); };
    m.amount = m.amount != null ? m.amount : 25000; m.rate = m.rate != null ? m.rate : r2(D().prime.rate + 2); m.years = m.years != null ? m.years : 5; m.purpose = m.purpose != null ? m.purpose : 3;
    const box = {loan:h('div', {class:'card', id:'lr-loan'}), odds:h('div', {class:'card', id:'lr-odds'}), opts:h('div', {class:'card', id:'lr-opts'})};
    // Anchor 11 (a02): the package and what it still needs come first; the tutorial is folded at the bottom
    box.top = h('div', {class:'card lr-top', id:'lr-pack'});
    v.append(h('p', {class:'small muted'}, 'From your own books. An estimate to prepare with, not a lending decision: only a lender can say yes. ' + whereKept()),
      ...(!N.c && N.short && !['sales','profit'].some(k => m.over[k] != null && m.over[k] !== '') ? [h('p', {class:'small'}, shortTxt(N))] : []),
      box.top, box.sane = h('div'), box.loan, box.odds, box.opts);

    // live numbers used by all three cards
    const C = () => {
      const sales = val('sales', N.sales), profit = val('profit', N.profit), interest = val('interest', N.interest || 0), dep = val('dep', N.dep || 0);
      const debts = (N.loans || []).map(x => ({x, year:debtYear(x, m, sales), est:debtEst(x, m)}));
      // Paying off costlier debt: the advances this loan replaces stop, so they leave the existing payments.
      let left = m.purpose === 2 ? m.amount * 1.02 : 0; const payoff = [];
      debts.filter(d => d.x.l.kind === 'capital' || d.x.l.kind === 'card').sort((a, b) => b.year - a.year).forEach(d => { if (d.x.owed <= left){ left -= d.x.owed; payoff.push(d); } });
      const payoffYr = payoff.reduce((a, d) => a + d.year, 0);
      const debtYr = Math.max(0, val('debtYear', debts.reduce((a, d) => a + d.year, 0)) - payoffYr + (+m.over.otherDebtYear || 0));
      const yk = yearK(N, m), gone = costGaps(N, m), pf = m.pfs, taxYr = gone.length ? null : incTaxYr(N, times(profit, yk)), L = livingYear(pf), living = L.v, otherIncome = ['salary','rental','invest','otheri'].reduce((a, k) => a + (+pf[k] || 0), 0), persDebt = +pf.persdebt || 0;
      const pay = pmt(m.amount, m.rate, m.years), draws = drawsOf(N, m, yk);
      // with rent or payroll missing, coverage is unknown (as on the lender package), never a strong-looking number
      const cov = coverage({profit:gone.length ? null : times(profit, yk), interest:times(interest, yk), dep:times(dep, yk), debtYear:debtYr, newYear:pay * 12, otherIncome, living, persDebt, tax:taxYr, draws});
      const cf = (S().cashflow || {})[S().site] || {}, bank = cf.bank != null ? +cf.bank : (m.over.cash != null ? +m.over.cash : null);
      const costsDay = sales != null && profit != null ? Math.max(1, (sales - profit) / 365) : null;
      const cushion = bank != null && costsDay ? bank / costsDay : null;
      // Dec 27 (a02): a lower profit (the stress test) has a lower income tax too, at the same Tax year rate
      const covAt = (py, pr) => { const tx = pr != null && taxYr != null ? incTaxYr(N, times(pr, yk)) : taxYr;
        const c2 = coverage({profit:times(pr != null ? pr : profit, yk), interest:times(interest, yk), dep:times(dep, yk), debtYear:debtYr, newYear:py, otherIncome, living, persDebt, tax:tx, draws}); return c2.global != null ? Math.min(c2.store, c2.global) : c2.store; };
      const capital = (N.loans || []).filter(x => x.l.kind === 'capital').length + (+m.over.otherAdvances || 0);
      // Margin: typed or booked cost of goods. None at all (a service business) uses 45% so a sales drop isn't treated as all profit.
      const cg = val('cogs', N.cogs), service = cg != null && +cg === 0, guess = !(sales && cg != null) || service;
      const margin = !guess ? clamp(1 - cg / sales, 0.05, 0.95) : 0.45;
      // Stress test: coverage if sales fall by `drop` (0.15 = 15%) and the lost sales take their margin with them.
      const stressAt = (py, drop) => sales != null && profit != null && !gone.length ? covAt(py, profit - sales * drop * margin) : null;
      // The most you could borrow at 1.25: the lower of what the store and the household can carry. One helper for every card.
      const room = cov.store == null ? null : Math.min(cov.cf / 1.25 - debtYr, cov.global != null ? cov.gcf / 1.25 - debtYr - persDebt : Infinity);
      // Dec 27 (a02): no household living costs typed: coverage and the most you could borrow wait for them
      const noHome = living == null, most = yrs => room == null || noHome ? null : Math.max(0, maxLoan(room / 12, m.rate, yrs || m.years));
      // A slowest month from the books only describes the books: hide it when sales are typed over.
      const slow = m.over.sales == null || m.over.sales === '' ? N.slowMonth : null;
      return {yk, pf, taxYr, sales, profit, interest, dep, debts, debtYr, payoff, payoffYr, living, L, otherIncome, persDebt, pay, cov, bank, cushion, covAt, stressAt, capital, margin, service, guess, room, most, slow, gone, noHome};
    };
    const homeFirst = () => ['Add your household costs first: lenders count what your household lives on. ', h('a', {href:'#/household'}, 'Fill the bare minimum in Household money'), ' or ', jump('#lr-pfs', 'type it in Your personal statement'), '.'];
    const rate = () => { const y = A.books && A.books.compute && N.c && N.c.rate; return {r:y || (A.books && A.books.defaultRate ? A.books.defaultRate() : 0.29), guess:!y}; };
    let fast = 0; // slider drags redraw the loan card now and the other two once per frame
    const soon = () => { if (fast) return; fast = W.requestAnimationFrame(() => { fast = 0; drawOdds(); drawOpts(); }); };

    function drawLoan(){
      const exGone = () => { const e = box.loan.querySelector('.lr-example'); if (e) e.remove(); };
      const sl = (label, key, min, max, step, fmt) => { const r = h('input', {type:'range', min:String(min), max:String(max), step:String(step), value:String(m[key]), 'aria-label':label, 'aria-valuetext':fmt(m[key])}), o = h('output', null, fmt(m[key]));
        r.addEventListener('input', () => { m[key] = +r.value; m.set = m.set || {}; m.set[key] = true; if (key === 'amount') exGone(); o.textContent = fmt(m[key]); r.setAttribute('aria-valuetext', fmt(m[key])); if (box2) box2.value = m[key]; drawOut(); soon(); }); r.addEventListener('change', () => { m.set = m.set || {}; m.set[key] = true; save(); later(() => { drawTop(); drawSane(); }); });
        // the amount also takes typing: a slider is too coarse on a phone ($1,000 to $350,000)
        let box2 = null;
        // w31 (a02): a text box, so "$30,000" is read as 30000 (a number box dropped it and went back to $25,000)
        if (key === 'amount'){ box2 = h('input', {type:'text', inputmode:'numeric', value:String(m[key]), 'aria-label':'Amount in dollars', class:'lr-amt'});
          // w23 (a02): applied while typing ($30,000 kept the $25,000 payment until Enter); the box is only tidied
          // (kept in range) once the person leaves it, so typing 3 on the way to 30000 isn't turned into 1000
          const use = tidy => { const v = A.amt(box2.value); if (v == null || isNaN(v)) return; const x = clamp(Math.round(v), min, max); if (tidy) box2.value = x; if (x === m[key] && !tidy) return;
            m[key] = x; r.value = x; o.textContent = fmt(x); r.setAttribute('aria-valuetext', fmt(x)); m.set = m.set || {}; m.set.amount = true; exGone(); save(); drawOut(); later(() => { drawTop(); drawSane(); drawOdds(); drawOpts(); }); };
          box2.addEventListener('input', () => { clearTimeout(box2.t); box2.t = setTimeout(() => use(false), 450); });
          box2.addEventListener('change', () => { clearTimeout(box2.t); use(true); }); }
        return h('label', {class:'f lr-sl'}, label + ': ', o, r, box2); };
      const out = h('ul', {class:'small lr-out'});
      const top = h('p', {class:'lr-answer', role:'status'});
      const sel = h('select', {'aria-label':'What the money is for'}, ...PURPOSES.map(([k, t]) => h('option', {value:String(k), selected:m.purpose === k}, t)));
      sel.onchange = () => { set('purpose', +sel.value);
        // a building runs 20 years or more; a 5-year payment on one would read as "can't afford it"
        if (m.purpose === 4 && m.years < 15){ m.years = 20; save(); later(() => { drawLoan(); drawOdds(); drawOpts(); }); return; }
        drawOut(); later(() => { drawOdds(); drawOpts(); }); };
      function drawOut(){
        const c2 = C(), cv = c2.cov, n = m.years * 12, tot = c2.pay * n - m.amount, best = cv.lead;
        const mostNow = c2.most(), tx = rate(); let y1 = 0; { let bal = m.amount; const i = m.rate / 1200; for (let k = 0; k < Math.min(12, n); k++){ const it = bal * i; y1 += it; bal -= c2.pay - it; } }
        const loss = c2.profit != null && c2.profit <= 0, yrs = m.years === 1 ? '1 year' : m.years + ' years';
        const cant = c2.gone.length ? 'can\'t tell: ' + c2.gone.join(' and ') + ' missing from the books' + (N.year ? ' for ' + N.year : '') + '. Without ' + (c2.gone.length > 1 ? 'them' : 'it') + ' the store looks stronger than it is. ' : null;
        if (cant) fill(top, h('b', null, usd(c2.pay) + ' a month'), ' · ' + cant, gapLink(), '.');
        // w37 (a02): the business-only coverage shows now; the household one (and the most you could borrow) waits
        else if (best != null && c2.noHome) fill(top, h('b', null, usd(c2.pay) + ' a month'), ' · ' + aloneTxt(cv.store) + ' · with your household: add your household costs to see it and the most you could borrow');
        // fixw35 (a02): "less than $0 for each $1, counting your household" hid a 4.96x store: say both, the household in dollars
        else fill(top, h('b', null, usd(c2.pay) + ' a month'), ' · ' + (best == null ? 'add your profit to see if the store can carry it' : cv.global != null ? bothTxt(cv) : covX(best)) + (mostNow != null ? ' · most you could borrow: ' + (mostNow < 1 ? 'nothing yet' : 'about ' + usd(mostNow)) : ''));
        const pts = [];
        pts.push(h('li', null, h('b', null, 'Payment: '), usd(c2.pay) + ' a month, ' + usd(c2.pay * 12) + ' a year. Total interest over ' + yrs + ': ' + usd(tot) + '.'));
        if (c2.payoff.length) pts.push(h('li', null, h('b', null, 'Before and after: '), 'the debts this pays off take about ' + usd(c2.payoffYr) + ' a year; this loan takes ' + usd(c2.pay * 12) + '. That is ' + (c2.payoffYr > c2.pay * 12 ? usd(c2.payoffYr - c2.pay * 12) + ' a year less going out.' : usd(c2.pay * 12 - c2.payoffYr) + ' a year more: stretch the years so it saves money.')));
        pts.push(h('li', null, h('b', null, 'Can the store carry it? '), cant ? [cant, gapLink(), ', or tick that you have none on the lender package.'] : cv.store == null ? 'add your profit under Your numbers (or a first-year projection if you aren\'t open yet) to see it.' : c2.noHome ? [aloneTxt(cv.store) + '. With your household: not counted yet. '].concat(homeFirst()) :
          (cv.cf <= 0 ? 'the store\'s cash flow was ' + usd(cv.cf) + ' last year, so no payment is covered yet. A lender will ask why and what changed.' :
            'Each year, the store has ' + covD(cv.store) + ' of spare cash for every $1 of loan payments, this new loan included' + (cv.global != null ? '; counting your household, ' + covD(cv.global) : '') + '. ' +
            'Lenders call this coverage (DSCR); many want at least $1.25. ' +
            (best >= 1.25 ? 'You\'re at or above that.' : best >= 1.1 ? 'You meet SBA\'s $1.10 floor for small loans, under the $1.25 most banks want.' : best >= 1 ? 'It covers the payments, with nothing to spare.' : 'Under $1: not enough to cover the payments.')),
          cv.store != null && cv.global == null && !c2.noHome ? h('div', {class:'small muted'}, 'Store only so far. Lenders also count what your household lives on: ', h('a', {href:'#/household'}, 'fill the bare minimum in Household money'), ' or ', jump('#lr-pfs', 'type it in Your personal statement'), '.') : null, cv.store != null && !c2.noHome && taxOutTxt(cv) ? h('div', {class:'small muted lr-taxout'}, 'Taken off the cash flow first: ' + taxOutTxt(cv) + (cv.byDraws ? '.' : ' (profit x your Tax year rate).')) : null, c2.yk !== 1 && cv.store != null ? h('div', {class:'small muted lr-part'}, 'A yearly estimate from ' + moOf(N) + ' months of cash flow: the store was open part of ' + N.year + '.') : null, cv.global != null ? livingNote(c2.L, m.pfs) : null, chips(['sbasmall2026'])));
        if (mostNow != null) pts.push(h('li', null, h('b', null, 'Most you could borrow and keep $1.25 for each $1 of payments: '), cv.cf <= 0 ? 'nothing yet: grow profit first. No amount or term fixes a negative cash flow.' : mostNow < 1 ? (cv.global != null && cv.global < cv.store ? 'nothing yet: after what your household lives on, nothing is left for a new payment. Grow profit, trim the bare minimum, or pay off a debt first.' : 'nothing yet: the payments you already make use up the cash flow. Pay one off or grow profit first.') : usd(mostNow) + ' at ' + pctTxt(m.rate) + ' over ' + yrs + (mostNow < m.amount ? '. Borrow less, stretch the years, or grow profit first.' : '.')));
        // Tax: plain, short, and honest in a loss year.
        pts.push(h('li', null, h('b', null, 'Taxes: '), loss ? 'no tax saving this year: the store had no taxable profit. Unused losses may carry forward; ask your tax preparer.' :
          'interest on money spent on the business is usually deductible. In year one that is about ' + usd(y1) + ', worth about ' + usd(y1 * tx.r) + ' in tax at ' + Math.round(tx.r * 100) + '%' + (tx.guess ? ' (a guess: set your rate in Tax year)' : '') + '. Paying back the loan itself is not deductible. Check with your tax preparer.'));
        pts.push(h('li', null, h('b', null, m.purpose === 2 ? 'Pays for itself: ' : m.purpose === 4 ? 'Against rent: ' : 'To pay for itself: '),
          m.purpose === 2 ? 'by costing less each year than the debts it replaces.' : m.purpose === 4 ? 'a building payment replaces rent. Compare ' + usd(c2.pay) + ' a month with the rent you pay now; lenders count the rent you stop paying.' :
          'what it buys has to bring about ' + usd(c2.pay / c2.margin) + ' a month in extra sales at ' + (c2.service ? 'a 45% margin (a guess for a service business)' : c2.guess ? 'a 45% margin (a guess: no sales and cost of goods yet)' : 'your ' + Math.round(c2.margin * 100) + '% margin') + '.'));
        const s15 = cv.cf > 0 && !c2.noHome ? c2.stressAt(c2.pay * 12, 0.15) : null, s20 = cv.cf > 0 && !c2.noHome ? c2.stressAt(c2.pay * 12, 0.2) : null;
        if (s15 != null) pts.push(h('li', null, h('b', null, 'If sales drop: '), 'with sales 15% lower, ' + covD(s15) + ' for each $1 of payments; 20% lower, ' + covD(s20) + '. ' +
          'The test lowers sales, so gross profit' + (c2.taxYr != null ? ' and income tax are' : ' is') + ' lower; costs and payments stay the same. ' +
          (s20 >= 1.25 ? 'Still covered with room to spare.' : s20 >= 1 ? 'Still covered in a bad year, but tight.' : s15 >= 1 ? 'Covered if sales fall 15%, not if they fall 20%.' : 'A bad year would leave the payment uncovered: borrow less or wait.')));
        if (c2.slow != null && isFinite(c2.slow) && c2.slow > 0) pts.push(h('li', null, h('b', null, 'Slow months: '), 'your slowest month had ' + usd(c2.slow) + ' in sales; this payment is ' + Math.round(c2.pay / c2.slow * 100) + '% of that month.'));
        fill(out, pts);
      }
      // fixw42 (b03): the starting numbers are an example until chosen; the package leaves the loan blank until then
      const ex = asked(m).amount == null ? h('p', {class:'small lr-example'}, h('b', null, 'Example, not saved. '), 'The lender package leaves the loan blank until you choose. ',
        h('button', {class:'btn sm', type:'button', onclick:() => { m.set = m.set || {}; ['amount','rate','years','purpose'].forEach(k => { m.set[k] = true; }); save(); A.toast('Saved: ' + usd(m.amount) + ' at ' + pctTxt(m.rate) + ' for ' + m.years + (m.years === 1 ? ' year' : ' years')); drawLoan(); drawTop(); drawSane(); }}, 'Use these numbers')) : null;
      fill(box.loan, h('h2', null, '1. Your loan'), ex, top,
        h('div', {class:'grid'}, sl('Amount', 'amount', 1000, 350000, 1000, usd), sl('Yearly rate', 'rate', 3, 30, 0.25, pctTxt), sl('Years', 'years', 1, 25, 1, x => x + (x === 1 ? ' year' : ' years')),
          h('label', {class:'f'}, 'What it\'s for', sel)), out,
        h('p', {class:'small muted'}, 'Prime was ' + D().prime.rate + '% on ' + A.fmtDate(D().prime.asOf) + '. Credit unions and banks often lend at prime plus a few points; SBA caps its rates (see the compare list).'));
      drawOut();
    }

    // ---------- 2. How likely is a yes? ----------
    function drawOdds(){
      const c = C(), books = (m.ticks.taxes ? 1 : 0) + (m.ticks.current ? 1 : 0) + (m.ticks.statements ? 1 : 0) + (m.ticks.nsf ? 1 : 0);
      const cv = c.covAt(c.pay * 12), collat = collatValue(m.collat);
      const vals = {dscr:c.cov.store == null || c.noHome ? null : cv, credit:m.credit != null && m.credit !== '' ? +m.credit : null, years:m.yearsIn != null && m.yearsIn !== '' ? +m.yearsIn : openedYears() ? openedYears().yrs : null,
        collat:m.amount ? collat / m.amount : null, equity:m.equity != null && m.equity !== '' ? +m.equity / 100 : null,
        stress:c.cov.store == null || c.cov.cf <= 0 || c.noHome ? null : c.stressAt(c.pay * 12, 0.15), debt:debtLevel(c), cushion:c.cushion, books, purpose:m.purpose >= 4 ? 3 : m.purpose, relation:m.relation != null ? +m.relation : null,
        side:c.cov.global != null && c.cov.store != null && c.cov.global < c.cov.store ? 'household' : 'store', storeOnly:c.cov.global == null, derog:derog()};
      const r = odds(vals);
      const ctl = id => {
        // numbers are kept in range (a typo of 900 or -5 shouldn't score); the label sits beside the box, the placeholder is a short example
        const num = (key, label, ph, lo, hi) => { const i = h('input', {type:'number', inputmode:'numeric', min:String(lo), max:String(hi), value:m[key] != null ? m[key] : '', placeholder:ph, 'aria-label':label, class:'lr-nin'});
          i.addEventListener('change', () => { const x = i.value === '' || isNaN(+i.value) ? null : clamp(+i.value, lo, hi); if (x != null) i.value = x; set(key, x); later(() => { drawOdds(); drawOpts(); }); }); return h('label', {class:'small lr-numl'}, label + ' ', i); };
        if (id === 'credit') return num('credit', 'Your score', 'e.g. 700', 300, 850);
        if (id === 'years'){ const oy = openedYears(); return num('yearsIn', 'Years open', oy ? oy.yrs + ' from the opening day' : 'e.g. 3', 0, 99); }
        if (id === 'equity') return num('equity', '% of the project from you', 'e.g. 10', 0, 100);
        if (id === 'relation'){ const s = h('select', {'aria-label':'History with this lender'}, h('option', {value:''}, 'Pick one'), h('option', {value:'2', selected:m.relation === 2}, 'Years, with the store\'s account there'), h('option', {value:'1', selected:m.relation === 1}, 'Some history'), h('option', {value:'0', selected:m.relation === 0}, 'New to them'));
          s.onchange = () => { set('relation', s.value === '' ? null : +s.value); later(drawOdds); }; return s; }
        if (id === 'books') return h('span', {class:'row'}, ...[['taxes','Tax returns filed'],['current','Books current this month'],['statements','Bank statements in hand'],['nsf','No overdrafts or bounced payments in 3 months']].map(([k, t]) => { const b = h('input', {type:'checkbox', checked:!!m.ticks[k]}); b.onchange = () => { m.ticks[k] = b.checked; save(); later(drawOdds); }; return h('label', {class:'small lr-tick'}, b, ' ' + t); }));
        if (id === 'collat') return jump('#lr-collat', usd(collat) + ' after the usual discount · edit the list', 'small');
        if (id === 'cushion') return h('span', {class:'small muted'}, c.cushion == null ? h('a', {href:'#/cashflow'}, 'Type today\'s bank balance') : Math.round(c.cushion) + ' days of costs in the bank');
        if (id === 'debt') return h('span', {class:'small muted'}, (c.capital ? c.capital + ' revenue-based advance' + (c.capital > 1 ? 's' : '') + ' open' : c.debtYr ? usd(c.debtYr) + ' a year in payments' : 'No open debts in Loans and capital') + (c.debts.some(d => d.est) ? ' (some payments estimated: type the real ones under Your numbers)' : '') + (c.payoff.length ? '; ' + c.payoff.length + ' paid off by this loan' : ''));
        if (id === 'dscr') return h('span', {class:'small muted'}, vals.dscr == null ? (c.gone.length ? 'Can\'t tell: ' + c.gone.join(' and ') + ' missing' : c.cov.store != null && c.noHome ? homeFirst() : 'Needs your profit') : covX(vals.dscr) + ' with this loan' + (c.cov.global != null ? ', counting your household' : ', store only') + (vals.stress != null ? '. With sales 15% lower: ' + covD(vals.stress) : ''));
        return null;
      };
      const words = r.incomplete ? r.band.t + ' (' + r.answered + '% of the picture filled in)' : r.band.t + ': ' + r.score + ' out of 100';
      const bar = h('div', {class:'lr-gauge' + (r.incomplete ? ' lr-g-dim' : ''), role:'img', 'aria-label':'Estimate: ' + words},
        h('span', {style:'width:' + r.score + '%', class:'lr-g-' + r.band.key}), ...[35, 55, 75].map(t => h('i', {style:'left:' + t + '%', 'aria-hidden':'true'})));
      const list = h('ul', {class:'lr-factors'}, ...r.items.map(x => h('li', {class:x.unknown ? 'unk' : x.share >= 0.75 ? 'ok' : x.share >= 0.4 ? 'mid' : 'low'},
        h('div', null, h('b', null, x.f.t), ' ', h('span', {class:'small muted'}, '(' + x.f.c + ')'), chip1(x.f)),
        h('div', {class:'small'}, x.label), ctl(x.f.id))));
      const top = r.raise.slice(0, 3).map(x => h('li', null, raiseTip(x, c, vals)));
      // w23 (a02): unpaid taxes typed in the personal statement tick the tax line and link to it. Dec 27 (a02): the books'
      // unconfirmed estimate never ticks it (it capped the score at 34); it shows as a question, the tick is the owner's
      const owes = typedTax(m.pfs) ? +m.pfs.taxes || 0 : 0, owesWhy = owes > 0 ? h('span', {class:'muted lr-owes'}, ' (' + usd(owes) + ' in your personal statement: ', jump('#lr-pfs', 'Unpaid or back taxes'), ')') : null;
      const btAsk = !typedTax(m.pfs) && bt ? h('div', {class:'small lr-btask'}, jump('#lr-pfs', 'The app sees possible back taxes of ' + usd(bt.amt) + ' (not answered) ›')) : null;
      const dg = h('div', {class:'small lr-derog'}, h('b', null, 'Anything a lender will find? '), ...[['bk','Bankruptcy in the last 7 years'],['lien','Tax lien or back taxes'],['judg','Judgment or collections']].map(([k, t]) => {
        const auto = k === 'lien' && owes > 0, b = h('input', {type:'checkbox', checked:auto || !!(m.derog || {})[k], disabled:auto}); b.onchange = () => { m.derog = m.derog || {}; m.derog[k] = b.checked; save(); later(drawOdds); }; return [h('label', {class:'lr-tick'}, b, ' ' + t, auto ? owesWhy : null), k === 'lien' ? btAsk : null]; }));
      refill(box.odds, h('h2', null, '2. How likely is a yes?'),
        h('div', {role:'status'}, h('p', {class:'lr-band'}, h('b', null, r.band.t), r.incomplete ? null : h('span', {class:'lr-score'}, ' · ' + r.score + ' / 100')), bar,
          h('p', {class:'small'}, r.band.next)), r.gates.length ? h('ul', {class:'small warnlist'}, ...r.gates.map(g => h('li', null, g))) : null,
        top.length ? h('div', null, h('h3', null, r.incomplete ? 'Fill these in first' : 'What would raise it most'), h('ol', null, ...top)) : null,
        h('details', {open:r.incomplete && !expert()}, h('summary', null, 'The ten things a lender weighs, and where you stand'), list, dg),
        h('p', {class:'small muted'}, 'An estimate built from published SBA rules and common lender practice, weighted by us. It isn\'t a lender\'s model and never a promise; no public model can predict one lender\'s yes, and only an application gets an answer. ', h('a', {href:'#/lesson/fivecs'}, 'How lenders judge you')));
    }
    // one evidence chip per factor (the strongest), naming its sources for screen readers; the rest sit in the lesson
    function chip1(f){
      if (!f.src || !f.src.length) return h('span', {class:'chip grey', title:'No published threshold: our estimate'}, 'Rule of thumb');
      const order = ['official','solid','some','industry','concept'], recs = f.src.map(rec).filter(Boolean).sort((a, b) => order.indexOf(a.grade) - order.indexOf(b.grade));
      if (!recs.length) return null; const t = recs[0];
      return h('a', {class:'chip ' + (['solid','some'].includes(t.grade) ? 'calm' : 'grey'), href:t.url, target:'_blank', rel:'noopener', title:recs.map(x => x.src).join('; '), 'aria-label':(W.SSEvidence.grade[t.grade] || t.grade) + ' for ' + f.t + ': ' + t.src + (recs.length > 1 ? ', and ' + (recs.length - 1) + ' more' : '') + ' (opens a new tab)'},
        (W.SSEvidence.grade[t.grade] || t.grade) + (recs.length > 1 ? ' +' + (recs.length - 1) : ''));
    }
    // only what the owner ticked or typed counts (Dec 27, a02: never the books' estimate)
    function derog(){ const d = m.derog || {}, pf = m.pfs || {}; return !!(d.bk || d.lien || d.judg || +pf.legal > 0 || (typedTax(pf) && +pf.taxes > 0)); }
    function debtLevel(c){ const adv = Math.max(0, c.capital - c.payoff.filter(d => d.x.l.kind === 'capital').length); return adv >= 2 ? 3 : adv === 1 ? 2 : c.debtYr > 0 ? 1 : 0; }
    function raiseTip(x, c, vals){
      const id = x.f.id;
      if (id === 'dscr'){ const most = c.most();
        if (vals.dscr == null && c.gone.length) return h('span', null, 'Coverage: ' + c.gone.join(' and ') + ' missing from the books. ', gapLink(), ' (Tax year, by the month) or log them in Expenses.');
        if (vals.dscr == null && c.cov.store != null && c.noHome) return h('span', null, ...homeFirst());
        if (vals.dscr == null) return 'Add your profit (Your numbers) so coverage can be figured. Not open yet? Type a first-year projection and say so to the lender.';
        // Dec 27 (a02): each reason says the number it comes from (a store with a profit read "why last year lost money")
        if (c.cov.cf <= 0 || !(most >= 1)){ const cv = c.cov, home = cv.global != null && cv.global < cv.store;
          if (c.profit != null && c.profit <= 0) return 'Coverage: the store lost money (' + usd(c.profit) + ' profit). No amount or term covers a payment from a loss; bring the lender why, and this year so far.';
          if (cv.cf <= 0) return 'Coverage: after ' + (cv.byDraws ? 'owner draws' : 'income tax') + ', the store\'s cash flow is ' + usd(cv.cf) + ' a year, so nothing is left for a payment. ' + (cv.byDraws ? 'Smaller draws or more profit first.' : 'Grow profit first.');
          if (home && cv.gcf <= 0) return 'Coverage: after household costs, nothing is left each month (' + usd(cv.gcf / 12) + ' a month). Trim the bare minimum, add other income, or grow profit first.';
          return home ? 'Coverage: after household costs and the payments you already make, nothing is left for a new one. Pay off a debt, trim the bare minimum, or grow profit first.' : 'Coverage: the payments you already make use up the store\'s cash flow. Pay one off or grow profit first.'; }
        return 'Coverage: at ' + m.years + ' years, about ' + usd(most) + ' keeps you at 1.25' + (c.cov.global != null ? ' counting your household' : '') + '; or stretch the term, pay off a small debt first, or grow profit.'; }
      if (id === 'credit') return vals.credit == null ? 'Type your credit score (free from most card issuers or your bank).' : 'Credit: pay every card on time and keep balances under about 30% of the limit for a few months; dispute errors.';
      if (id === 'years') return vals.years == null ? 'Type how many years the store has been open.' : 'Time: until you have two tax years, lead with a short plan and more of your own money in the project.';
      if (id === 'collat') return m.purpose === 4 ? 'Collateral: the building you\'re buying backs the loan (lenders count about 80% of its value): add it to the collateral list.' : (m.purpose === 5 || m.purpose === 6) ? 'Collateral: what you\'re buying usually backs the loan: add it to the collateral list, with anything else (savings at the lender, home equity).' : 'Collateral: list what could back it (equipment, stock, savings at the lender, home equity).' + (m.amount <= 50000 ? ' Under $50,000, SBA lenders don\'t require any.' : '');
      if (id === 'equity') return 'Your money in: SBA asks a startup or a business purchase for 10% of the project; 20% makes any lender more comfortable.';
      if (id === 'debt') return m.purpose === 2 && c.capital ? 'Debt: bring the payoff letters for the advances to the SBDC and your credit union and ask about one term loan to replace them (WWBIC and SBA loans can\'t pay off a running advance). See the lesson on cash advances.' : c.capital ? 'Debt: let the open advance' + (c.capital > 1 ? 's' : '') + ' finish (or refinance with a term loan) before asking; lenders count ' + (c.capital > 1 ? 'them' : 'it') + ' against your cash flow.' : 'Debt: pay down a card or small loan first; 37% of turned-down owners heard "too much debt".';
      if (id === 'cushion') return c.cushion == null ? 'Cushion: type today\'s bank balance on Can I pay my bills?' : 'Cushion: build toward 27+ days of costs in the bank; a lender reads it as staying power.';
      if (id === 'books') return 'Records: file the tax returns, close this month in Tax year, and download the last two bank statements.';
      if (id === 'purpose') return 'Purpose: tie the money to something that earns it back, with a number (e.g. the extra sales from new stock).';
      if (id === 'relation') return 'Relationship: move the store\'s checking to the lender you hope to borrow from and let it run a while; meet the business lender before you need them.';
      return x.f.t;
    }

    // ---------- 3. Ways to fund it ----------
    function drawOpts(){
      const c = C(), lr = LR();
      const onShop = !!(S().shopify && (S().shopify.connected || S().shopify.shop)) || (N.loans || []).some(x => /shopify/i.test(x.l.lender)) || lr.onShopify === true;
      const shopSales = lr.shopSales != null ? +lr.shopSales : c.sales ? Math.round(c.sales / 12) : 10000;
      const spend = m.amount, cushAfter = c.cushion != null && c.bank ? (c.bank - spend) / Math.max(1, (c.sales - c.profit) / 365) : null;
      const rows = compare({amount:m.amount, rate:m.rate, years:m.years, purpose:m.purpose, credit:m.credit, yearsIn:m.yearsIn != null && m.yearsIn !== '' ? +m.yearsIn : openedYears() ? openedYears().yrs : null, citizens:lr.citizens, guarantee:lr.guarantee, onShopify:onShop,
        shopSales, shopFee:lr.shopFee, shopRemit:lr.shopRemit, mcaFactor:lr.mcaFactor, mcaMonths:lr.mcaMonths, inWI:(A.site() || {}).state ? /^(wi|wisconsin)$/i.test((A.site() || {}).state) : null, state:stCode(), kind:(A.site() || {}).type || '',
        dscrAt:py => c.cov.store == null || c.noHome ? null : c.covAt(py), debt:debtLevel(c), cushionAfter:cushAfter, bank:c.bank, rural:lr.rural, onFaire:lr.onFaire});
      const FIT = {good:['calm','Worth asking'], maybe:['grey','Maybe'], no:['amber','Unlikely today']};
      const card = r => h('div', {class:'lr-opt lr-fit-' + r.fit.k},
        h('div', {class:'lr-opt-h'}, h('b', null, r.o.ic + ' ' + r.o.t), ' ', h('span', {class:'chip ' + FIT[r.fit.k][0]}, FIT[r.fit.k][1])),
        h('div', {class:'small muted'}, r.o.kind + ' · ' + r.o.speed),
        h('div', {class:'lr-opt-n'}, h('span', null, h('b', null, r.apr == null ? '—' : pctTxt(r.apr)), ' a year'), h('span', null, h('b', null, r.monthly == null ? '—' : usd(r.monthly)), ' a month'), h('span', null, h('b', null, r.total == null ? '—' : usd(r.total)), ' total cost')),
        h('details', {class:'small'}, h('summary', null, r.fit.why[0] || r.o.good), h('p', null, r.note + '.'), h('p', null, h('b', null, 'Good: '), r.o.good), h('p', null, h('b', null, 'Watch: '), r.o.watch),
          h('p', null, h('b', null, 'Needs: '), r.o.needs, r.o.url ? [' ', h('a', {href:r.o.url, target:'_blank', rel:'noopener'}, 'Open cdfifund.gov ›')] : null), ...r.fit.why.slice(1).map(w => h('p', null, w)), chips(r.o.src)));
      const yes = rows.filter(r => r.fit.k !== 'no'), nos = rows.filter(r => r.fit.k === 'no');
      const list = h('div', null, h('div', {class:'lr-opts'}, ...yes.map(card)),
        nos.length ? h('details', {class:'lr-nofit'}, h('summary', null, nos.length + ' that don\'t fit right now, and why'), h('div', {class:'lr-opts'}, ...nos.map(card))) : null);
      const n = (label, key, ph, step) => { const i = h('input', {type:'number', step:step || 'any', min:'0', value:lr[key] != null ? lr[key] : '', placeholder:ph, 'aria-label':label, style:'width:6rem'}); i.onchange = () => { const LIM = {shopFee:[0, 50], shopRemit:[1, 100], shopSales:[0, 1e8], mcaFactor:[1, 3], mcaMonths:[1, 36]}, L = LIM[key] || [0, 1e9]; const x = i.value === '' || isNaN(+i.value) ? null : clamp(+i.value, L[0], L[1]); if (x != null) i.value = x; lr[key] = x; save(); later(drawOpts); }; return h('label', {class:'small'}, label + ' ', i); };
      const yn = (label, key) => { const s = h('select', {'aria-label':label}, h('option', {value:''}, 'Not sure'), h('option', {value:'y', selected:lr[key] === true}, 'Yes'), h('option', {value:'n', selected:lr[key] === false}, 'No')); s.onchange = () => { lr[key] = s.value === '' ? null : s.value === 'y'; save(); drawOpts(); drawOdds(); }; return h('label', {class:'small'}, label + ' ', s); };
      refill(box.opts, h('h2', null, '3. Ways to fund ' + usd(m.amount) + ', compared'),
        h('p', {class:'small'}, 'Ranked for your store, cheapest yearly rate first. The chip is our read of the fit; only a lender decides, and only an application gets an answer. Totals cover different lengths, so check the years. Yearly rate (APR) puts fees and interest on one scale; total cost is what you pay beyond the money you got.'),
        list,
        h('details', null, h('summary', null, 'Your real offers (makes the rates exact)'),
          h('div', {class:'row'}, n('Shopify fee %', 'shopFee', '13'), n('Shopify share of sales %', 'shopRemit', '12'), n('Monthly sales through Shopify $', 'shopSales', String(shopSales), '100')),
          h('div', {class:'row'}, n('Cash advance factor', 'mcaFactor', '1.35', '0.01'), n('over months', 'mcaMonths', '8', '1')),
          h('div', {class:'row'}, yn('Every owner a U.S. citizen or national?', 'citizens'), yn('Willing to personally guarantee?', 'guarantee')),
          h('div', {class:'row'}, yn('Buy on Faire with net-60 terms?', 'onFaire'), yn('Store in a rural ZIP code (SBA fee waiver)?', 'rural'))),
        h('p', {class:'small muted'}, 'Defaults are published terms and starting guesses (checked ' + A.fmtDate(D().checked) + '); your real offer wins. ', h('a', {href:'#/lesson/fundingpaths'}, 'The true cost of each'), ' · ', h('a', {href:'#/lesson/mca'}, 'Cash advance traps')));
      box.opts.appendChild(h('div', {class:'card lr-find'}, h('h3', null, 'Find a lender (free)'),
        h('p', {class:'small'}, 'Three free ways to reach lenders who make loans like these. Downtown Stube isn\'t a lender or a broker, isn\'t paid by any lender, and sends nothing to anyone: lenders named on this screen are examples, not endorsements. Bring your lender package and compare at least two offers.'),
        h('ul', {class:'small'},
          h('li', null, h('a', {href:'https://www.sba.gov/funding-programs/loans/lender-match', target:'_blank', rel:'noopener'}, 'SBA Lender Match'), ': answer a short form and SBA-approved lenders near you can reply if interested.'),
          h('li', null, h('a', {href:'https://www.sba.gov/sbdc', target:'_blank', rel:'noopener'}, 'Your local Small Business Development Center (SBDC)'), ': free one-on-one help reading offers and getting the package ready.'),
          h('li', null, 'Your own bank or credit union, where the store already has its account: history with a lender counts (factor above).'))));
    }

    const typedOver = () => typedOverOf(m);
    const drawSane = () => { const c = C(); fill(box.sane, sanity(N, c.sales, val('cogs', N.cogs), c.cov.lead, typedOver()), banker(N, c.sales, val('cogs', N.cogs), typedOver())); };
    // What the package still needs that this screen (or one tap away) fills; each opens the place to fix it
    const who = A.bizDetails ? A.bizDetails().then(z => { z = z || {}; return [!(z.contact_name || z.contact_first || z.contact_last) && 'owner', !z.entity_type && 'legal form', !(z.street || z.city) && 'address', !z.phone && 'phone'].filter(Boolean); }).catch(() => []) : Promise.resolve([]);
    const drawTop = () => { const c = C(), inv = nowInv(m) != null ? nowInv(m) : val('inv', N.inv), li = [];
      if (c.noHome) li.push(h('li', null, jump('#lr-pfs', 'Household costs'), ': lenders count what your household lives on.'));
      if (c.bank == null) li.push(h('li', null, jump('#lr-num', 'Cash in the bank'), ': not entered.'));
      if (inv == null) li.push(h('li', null, jump('#lr-num', 'Stock on hand'), ': not entered, so the balance sheet leaves out your stock.'));
      if (c.gone.length) li.push(h('li', null, gapLink(), ': ' + c.gone.join(' and ') + ' missing from the books.'));
      const ul = h('ul', {class:'small lr-topmiss'}, ...li);
      fill(box.top, h('h2', null, 'Your lender package'),
        h('p', {class:'small'}, 'Profit and loss, balance sheet, debts, coverage, collateral and your plan, laid out for a loan officer. Print it or save it as a PDF, then add your tax returns.'),
        h('a', {class:'btn', href:'#/loanpack'}, 'Open my lender package'), h('p', {class:'small lr-topsay'}, h('b', null, 'Missing before you print:')), ul);
      who.then(w => { if (w.length) ul.append(h('li', null, h('a', {href:'#/bizinfo'}, 'Your details'), ': ' + w.join(', ') + ' not filled in.'));
        if (!ul.children.length) box.top.querySelector('.lr-topsay').replaceChildren('Nothing missing here. The package lists anything else to check.'); }); };
    drawTop(); drawSane(); drawLoan(); drawOdds(); drawOpts();
    numbersCard(v, N, m, val, () => { drawTop(); drawSane(); drawLoan(); drawOdds(); drawOpts(); });
    collatCard(v, m, () => { drawOdds(); });
    pfsCard(v, m, bt, () => { drawTop(); drawSane(); drawLoan(); drawOdds(); drawOpts(); }, () => livingYear(null));
    checkCard(v, m);
    planCard(v, m);
    v.append(pathCard(m));
  }
  function head(v){ v.append(A.head('Money · ' + ((A.site() || {}).name || ''), 'Get loan-ready', 'How a lender would see the store, what each way of borrowing really costs, and the package a lender asks for.')); }

  // ---------- The loan tutorial: one guided path through the lessons and this screen ----------
  // Each step: learn it (a short lesson), then do it here. Ticks are kept with the rest of Get loan-ready.
  function pathCard(m){
    m.path = m.path || {};
    const P = D().path || [], done = () => P.filter(p => m.path[p.id]).length;
    const L = (W.SSBasicsData && W.SSBasicsData.lessons) || {};
    const cnt = h('span', {class:'small muted'}), bar = h('div', {class:'lr-gauge lr-path-bar', role:'img'}, h('span', {class:'lr-g-strong'}));
    const upd = () => { const n = done(); cnt.textContent = ' · ' + n + ' of ' + P.length + ' done'; bar.firstChild.style.width = Math.round(n / Math.max(1, P.length) * 100) + '%'; bar.setAttribute('aria-label', n + ' of ' + P.length + ' steps done'); };
    const d = h('details', {class:'card lr-path'},
      h('summary', null, h('h2', {style:'display:inline'}, 'The loan tutorial'), cnt, h('span', {class:'small'}, ' · ' + P.length + ' steps, open to start')),
      h('p', {class:'small'}, P.length + ' short steps, in the order a first-time borrower needs them. Read the lesson, then do that step on this screen. Skip the side topics that don\'t apply to you.'), bar,
      h('ol', {class:'lr-steps'}, ...P.map(p => { const les = L[p.id], b = h('input', {type:'checkbox', checked:!!m.path[p.id], 'aria-label':'Done: ' + p.t});
        b.onchange = () => { m.path[p.id] = b.checked; A.save(); upd(); };
        return h('li', {class:p.side ? 'side' : ''}, h('label', {class:'lr-tick'}, b, h('b', null, p.t)), p.side ? h('span', {class:'chip grey'}, 'If it applies') : null,
          h('div', {class:'small'}, p.do),
          h('div', {class:'row small'}, les ? h('a', {href:'#/lesson/' + p.id}, '📖 Learn it' + (les.min ? ' · ' + les.min + ' min' : '')) : null, p.go ? h('a', {href:p.go, onclick:e => { if (p.go[0] === '#' && p.go[1] !== '/'){ e.preventDefault(); const t = W.document.querySelector(p.go); if (t){ if (t.tagName === 'DETAILS') t.open = true; t.scrollIntoView({behavior:'smooth', block:'start'}); } } }}, '👉 Do it here') : null)); })));
    upd(); return d;
  }

  // fixw35 (a02, replaces w15/w31): the Dec 31 count is Tax year's (shown here, changed there). Typing today's shelf
  // count changed last year's profit ($34,720 to -$1,280); today's count is its own box, for the balance sheet only
  // (m.over.invNow). An older m.over.inv (kept "for the loan papers only") still counts until invNow is typed.
  const nowInv = m => m.over.invNow != null && m.over.invNow !== '' ? +m.over.invNow : null;
  // ---------- 4. Your numbers ----------
  function numbersCard(v, N, m, val, redraw){
    const d = h('details', {class:'card', id:'lr-num', open:!N.c && !expert()}), per = perOf(N);
    const shown = key => m.over[key] != null ? m.over[key] : '';
    const row = (label, key, auto, hint) => { const i = h('input', {type:'number', step:'any', value:shown(key), placeholder:auto == null ? 'type it' : String(Math.round(auto)), 'aria-label':label, class:'lr-in'});
      onType(i, () => { const x = i.value === '' ? null : +i.value; if (x === (m.over[key] != null && m.over[key] !== '' ? +m.over[key] : null)) return; m.over[key] = x; A.save(); later(redraw); });
      return h('tr', null, h('td', null, label, hint ? h('div', {class:'small muted'}, hint) : null), h('td', {class:'num'}, auto == null ? '—' : usd(auto)), h('td', null, i)); };
    // fixw35 (a02): Tax year's Dec 31 count, read only here
    const decRow = () => h('tr', {class:'lr-dec31'}, h('td', null, 'Inventory Dec 31, ' + N.c.y + ' (from Tax year)', h('div', {class:'small muted'}, 'Last year\'s cost of goods and profit use it')),
      h('td', {class:'num'}, N.inv == null ? '—' : usd(N.inv)), h('td', null, h('a', {href:'#/books', onclick:() => { S().booksYear = N.c.y; delete S().booksYearAt; A.save(true); }}, 'Change it on Tax year ›')));
    A.add(d, h('summary', null, h('h2', {style:'display:inline'}, '4. Your numbers'), h('span', {class:'small muted'}, ' · ' + (N.c ? 'from ' + N.src : N.short ? 'not enough months yet' : 'type them, or fill Tax year'))),
      yearPick(m, N), ...(!N.c && N.short ? [h('p', {class:'small'}, shortTxt(N))] : []),
      h('table', {class:'lr-num'}, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'From the books'), h('th', null, 'Use instead'))), h('tbody', null,
        row('Sales, ' + per, 'sales', N.sales), row('Cost of goods sold, ' + per, 'cogs', N.cogs), row('Profit before your draws, ' + per, 'profit', N.profit, 'What the store kept after every cost'),
        row('Interest paid, ' + per, 'interest', N.interest, 'Added back: the payment already includes it'), row('Depreciation, ' + per, 'dep', N.dep, 'Added back: no cash left the store'),
        row('Loan payments now, a year', 'debtYear', null, 'Leave empty to add up the debts below'), row('Other debt payments, a year', 'otherDebtYear', null, 'Cards, Faire invoices on a plan, anything not in Loans and capital'),
        row('Other cash advances open', 'otherAdvances', null, 'Not Shopify Capital (that one is counted from Loans and capital)'),
        row('Cash in the bank today', 'cash', null, 'Only if Can I pay my bills? has no bank balance'),
        N.c ? decRow() : null,
        row('Stock on hand today, at cost', 'invNow', null, 'Balance sheet only. Tax year is not changed.'),
        row('Equipment and fixtures, worth today', 'equipNow', null, 'For the balance sheet; leave empty to use cost less tax depreciation'),
        row('Other debts owed (cards and the like)', 'otherLiab', null, 'For the balance sheet. Sales tax and income tax the app knows about are added by themselves'))),
      h('p', {class:'small muted'}, 'Not open yet? Type your first-year projection here, and tick "These are projections" so the package says so. ',
        (() => { const b = h('input', {type:'checkbox', checked:!!m.projected}); b.onchange = () => { m.projected = b.checked; A.save(); }; return h('label', {class:'lr-tick'}, b, ' These are projections'); })()),
      N.loans && N.loans.length ? h('div', null, h('h3', null, 'Debts from Loans and capital'), h('table', null, h('tbody', null, ...N.loans.map(x => { const i = h('input', {type:'number', step:'any', value:m.pay[x.l.id] != null ? m.pay[x.l.id] : '', placeholder:'auto', 'aria-label':'Monthly payment for ' + x.l.lender, style:'width:7rem'});
        onType(i, () => { m.pay[x.l.id] = i.value === '' ? null : Math.max(0, +i.value); A.save(); later(redraw); });
        return h('tr', null, h('td', null, x.l.lender), h('td', {class:'num'}, usd(x.owed) + ' owed'), h('td', null, 'Monthly payment ', i)); })))) :
        h('p', {class:'small'}, 'No open debts in ', h('a', {href:'#/loans'}, 'Loans and capital'), '. Add them there so the package lists them.'),
      h('p', {class:'small muted'}, 'Fill ', h('a', {href:'#/books'}, 'Tax year'), ' and ', h('a', {href:'#/loans'}, 'Loans and capital'), ' once and these fill themselves.'));
    v.append(d);
  }
  // ---------- 5. Collateral ----------
  function collatCard(v, m, redraw){
    const ADV = D().advance, d = h('details', {class:'card', id:'lr-collat', open:!expert() && !m.collat.length}), tb = h('tbody');
    const draw = () => { fill(tb, ...m.collat.map((r, i) => {
      const t = h('input', {value:r.what || '', placeholder:'What it is', 'aria-label':'What it is'}), k = h('select', {'aria-label':'Kind'}, ...Object.entries(ADV).map(([key, [, lab]]) => h('option', {value:key, selected:r.kind === key}, lab)));
      const val = h('input', {type:'number', step:'any', value:r.value || '', placeholder:'Worth', 'aria-label':'Worth', style:'width:7rem'}), ow = h('input', {type:'number', step:'any', value:r.owed || '', placeholder:'Owed on it', 'aria-label':'Owed on it', style:'width:7rem'});
      const cell = h('td', {class:'num small'}, usd(collatOne(r)));
      const ch = () => { r.what = t.value; r.kind = k.value; r.value = Math.max(0, +val.value || 0); r.owed = Math.max(0, +ow.value || 0); A.save(); sum.textContent = usd(collatValue(m.collat)); cell.textContent = usd(collatOne(r)); later(redraw); };
      [t, k, val, ow].forEach(x => x.addEventListener('change', ch));
      const del = h('button', {class:'linkbtn', type:'button', 'aria-label':'Remove'}, '✕'); del.onclick = () => { m.collat.splice(i, 1); A.save(); draw(); redraw(); };
      return h('tr', null, h('td', null, t), h('td', null, k), h('td', null, val), h('td', null, ow), cell, h('td', null, del)); })); };
    const sum = h('b', null, usd(collatValue(m.collat)));
    const add = h('button', {class:'btn ghost', type:'button'}, 'Add something'); add.onclick = () => { m.collat.push({kind:'equipment'}); draw(); };
    d.append(h('summary', null, h('h2', {style:'display:inline'}, '5. Collateral'), h('span', {class:'small muted'}, ' · what could back a loan')),
      h('p', {class:'small'}, 'Lenders count collateral at what a quick sale would bring, so they discount it. The discounts here are common starting points, not rules; ask your lender.'),
      h('div', {class:'tablewrap'}, h('table', {class:'lr-collat-t'}, h('thead', null, h('tr', null, ...['What','Kind','Worth','Owed','Lender might count','Remove'].map(x => h('th', null, x)))), tb)), add,
      h('p', null, 'Total a lender might count: ', sum, ' ', chips(['sbacollat'])));
    draw(); v.append(d);
  }
  // ---------- 6. Personal financial statement (owner only) ----------
  function pfsCard(v, m, bt, redraw, hhNow){
    const P = D().pfs, f = m.pfs, d = h('details', {class:'card', id:'lr-pfs'});
    const tot = () => { const a = P.assets.reduce((s, [k]) => s + Math.round(+f[k] || 0), 0), l = P.liabs.reduce((s, [k]) => s + Math.round(k === 'taxes' ? taxesOf(f, bt) : +f[k] || 0), 0); return {a, l, nw:a - l}; };
    const btNote = h('div', {class:'small muted lr-btax'});
    const showBt = () => { btNote.textContent = bt && !typedTax(f) ? 'From your books, check it: ' + usd(bt.amt) + ' of ' + btWhat(bt) + '. Type the real amount (0 if it is paid).' : ''; };
    const nw = h('p', {class:'small'});
    const showNw = () => { const t = tot(); nw.textContent = 'Assets ' + usd(t.a) + ' − debts ' + usd(t.l) + ' = net worth ' + usd(t.nw) + '.'; };
    const grp = (title, list) => h('fieldset', null, h('legend', null, title), ...list.map(([k, lab]) => { const i = h('input', {type:'number', step:'any', value:f[k] != null ? f[k] : '', 'aria-label':lab, style:'width:9rem'});
      if (k === 'living'){ const L = hhNow ? hhNow() : livingYear(null); if (L.v != null) i.placeholder = Math.round(L.v) + ' from Household money'; }
      if (k === 'taxes' && bt) i.placeholder = bt.amt + ' from your books';
      // w23 (a02): applied while typing (after a short pause), not only on Enter or leaving the box
      const apply = () => { f[k] = i.value === '' ? null : +i.value; A.save(); showNw(); showBt(); redraw(); };
      onType(i, apply);
      return h('label', {class:'f'}, lab, i, k === 'taxes' ? btNote : null); }));
    const asOf = h('input', {type:'date', value:f.asOf || '', 'aria-label':'As of'}); asOf.onchange = () => { f.asOf = asOf.value; A.save(); };
    d.append(h('summary', null, h('h2', {style:'display:inline'}, '6. Your personal financial statement'), h('span', {class:'small muted'}, A.plansShared ? ' · owner only' : ' · stays on this device')),
      h('p', {class:'small'}, 'Lenders ask every owner for this (SBA uses Form 413, dated within 90 days). It is yours, not the store\'s: only you (the owner) can open it, never managers or staff. Household costs and other income here feed the household coverage above.'),
      h('label', {class:'f'}, 'As of ', asOf), h('div', {class:'grid'}, grp('What you own', P.assets), grp('What you owe', P.liabs), grp('Income, a year', P.income), grp('Household, a year', P.yearly), grp('Could come due', P.contingent)), nw,
      h('p', {class:'small muted'}, 'SBA Form 413: ', h('a', {href:'https://www.sba.gov/document/sba-form-413-personal-financial-statement', target:'_blank', rel:'noopener'}, 'sba.gov')));
    showNw(); showBt(); v.append(d);
  }
  // ---------- 7. Checklists ----------
  function checkCard(v, m){
    const Ck = D().checks, d = h('details', {class:'card', id:'lr-gather'}), body = h('div');
    const sel = h('select', {'aria-label':'Loan type'}, ...Object.entries(Ck).map(([k, c]) => h('option', {value:k, selected:(m.checkType || 'cu') === k}, c.t)));
    const draw = () => { const k = m.checkType || 'cu', t = m.ticks['c_' + k] = m.ticks['c_' + k] || {}, lines = Ck[k].lines;
      const on = (txt, i) => { const pk = D().paperKey(txt); return pk ? hasPaper(m, pk) : !!t[i]; };
      fill(body, h('p', {class:'small'}, lines.filter(([txt], i) => on(txt, i)).length + ' of ' + lines.length + ' ready'),
        h('ul', {class:'ticklist'}, ...lines.map(([txt, src], i) => { const pk = D().paperKey(txt), b = h('input', {type:'checkbox', checked:on(txt, i)});
          b.onchange = () => { t[i] = b.checked; if (pk) m.have[pk] = b.checked; A.save(); draw(); };
          return h('li', null, h('label', null, b, ' ' + txt), pk ? h('span', {class:'small muted'}, ' · also on the Business plan list') : null, src ? chips([src]) : null); }))); };
    sel.onchange = () => { m.checkType = sel.value; A.save(); draw(); };
    d.append(h('summary', null, h('h2', {style:'display:inline'}, '7. What to gather')), h('label', {class:'f'}, 'For ', sel), body,
      h('p', {class:'small muted'}, 'Your lender\'s list wins. ', h('a', {href:'#/lesson/loanmeeting'}, 'What to bring to a loan meeting'), ' · ', h('a', {href:'#/papers'}, 'Business papers')));
    draw(); v.append(d);
  }
  // A shared paper mark (m.have, in the owner-only Get loan-ready area). Before Dec 23 each list kept its own ticks: a tick on
  // either old list counts until the owner changes it here or there; after that the shared mark wins (an untick isn't revived).
  function hasPaper(m, pk){
    m.have = m.have || {}; if (m.have[pk] != null) return !!m.have[pk];
    const old = Object.keys(m.ticks || {}).some(g => g.startsWith('c_') && Object.entries(m.ticks[g] || {}).some(([i, v]) => v && D().checks[g.slice(2)] && D().paperKey((D().checks[g.slice(2)].lines[i] || [''])[0]) === pk));
    const bp = (S().bizplan || {})[S().site] || {}, bt = bp.ticks || {};
    return old || Object.keys(bt).some(t => bt[t] && D().paperKey(t) === pk);
  }
  // ---------- 8. Business plan builder ----------
  function planCard(v, m){
    const d = h('details', {class:'card', id:'lr-plan'});
    const done = () => D().plan.filter(p => (m.plan[p.id] || '').trim()).length;
    const cnt = h('span', {class:'small muted'}, ' · ' + done() + ' of ' + D().plan.length + ' filled');
    d.append(h('summary', null, h('h2', {style:'display:inline'}, '8. A short business plan'), cnt),
      h('p', {class:'small'}, 'Nine short answers. Lenders read the first and the last most closely. The numbers come into the package from your books by themselves.'),
      ...D().plan.map(p => { const t = h('textarea', {rows:'3', placeholder:p.eg, 'aria-label':p.t}, m.plan[p.id] || ''); t.addEventListener('change', () => { m.plan[p.id] = t.value; A.save(); cnt.textContent = ' · ' + done() + ' of ' + D().plan.length + ' filled'; });
        return h('label', {class:'f'}, h('b', null, p.t), h('span', {class:'small muted'}, p.q), t); }),
      h('p', {class:'small muted'}, 'Example text shows in each box until you type. ', chips(['brinckmann2010'])));
    v.append(d);
  }

  // Fixw13 (a02): estimated tax still unpaid for a year is settled with that year's return (due Apr 15 the next year).
  // Once that day has passed, ask once if the return was filed; filed takes the "possibly owed" line off.
  // Kept in the owner-only 'duties' area (duties[site].filed): 'tax' is shared with staff logins (sec w14).
  const filedAll = () => { const s = S(); s.duties = s.duties && typeof s.duties === 'object' ? s.duties : {};
    const d = (s.duties[s.site] = s.duties[s.site] || {}); return (d.filed = d.filed || {}); };
  const filedOf = y => filedAll()[y] || null;
  // w16 (a02): back taxes the app has no payment for are asked about before they print as debts: "Still owed" is kept
  // here (duties[site].lpOwed[key] = true, owner only); "Record it" saves the payment where it lives.
  const owedSaid = () => { const s = S(); s.duties = s.duties && typeof s.duties === 'object' ? s.duties : {};
    const d = (s.duties[s.site] = s.duties[s.site] || {}); return (d.lpOwed = d.lpOwed || {}); };
  const owedBtn = (k, redraw) => h('button', {class:'btn sm ghost', type:'button', onclick:() => { owedSaid()[k] = true; A.save(); redraw(); }}, 'No, still owed');
  function retDue(y){ let d = (+y + 1) + '-04-15'; while ([0, 6].includes(new Date(d + 'T12:00:00').getDay())) d = A.addDays(d, 1); return d; }
  function fileAsk(x, redraw){
    const amt = h('input', {type:'number', step:'0.01', min:'0', class:'lr-in', placeholder:'0', 'aria-label':'Paid with the ' + x.y + ' return ($)'});
    const say = v => { filedAll()[x.y] = v; A.save(); redraw(); };
    return h('span', {class:'lr-filed', style:'display:block'}, 'The ' + x.y + ' tax return was due ' + A.fmtDate(x.retDue) + '. Did you file ' + x.y + '? Paid with the return: $', amt, ' ',
      h('button', {class:'btn sm', type:'button', onclick:() => say({yes:true, paid:amt.value === '' ? null : +amt.value})}, 'Yes, filed'), ' ',
      h('button', {class:'btn sm ghost', type:'button', onclick:() => say({yes:false})}, 'Not yet'));
  }
  // Before printing: what is still missing, each with where to fill it (wave 8, zv320 #2). Never a block.
  function missing(N, m, ask, z, books, gone, redraw, owedTax, cash, inv, stOwed, asks){
    const li = [], tick = (k, t) => { const b = h('input', {type:'checkbox', checked:!!m[k]}); b.onchange = () => { m[k] = b.checked; A.save(); redraw(); }; return h('label', {class:'lr-tick'}, b, ' ' + t); };
    const yr = N.year ? ' for ' + N.year : '';
    // wave 12 (a02): with no cash or stock figure the balance sheet shows a store worth less than nothing, so these come first
    const type = (k, label) => { const i = h('input', {type:'text', inputmode:'decimal', 'aria-label':label, class:'lr-in', placeholder:'type it'});
      return keepBox(i, v => { if (v != null) m.over[k] = v; }, redraw); };
    if (inv == null) li.push(h('li', {class:'lr-top'}, h('b', null, 'Stock on hand: '), 'not entered, so the balance sheet leaves out your biggest asset. Type today\'s value at cost: ', type('invNow', 'Stock on hand at cost ($)'), ' (balance sheet only), or count it on ', h('a', {href:'#/books'}, 'Tax year'), '.'));
    // w27 (a02): the answers only the owner has (cash, back taxes) come first, each with its buttons right here
    const qs = [];
    if (cash == null && !asks.ye) qs.push(h('li', {class:'lr-top'}, h('b', null, 'Cash in the bank: '), 'not entered. Type today\'s balance: ', type('cash', 'Cash in the bank today ($)'), ' or add it on ', h('a', {href:'#/cashflow'}, 'Can I pay my bills?'), '.'));
    if (!ask.amount || ask.purpose == null || !ask.years || ask.rate == null) li.push(h('li', null, h('b', null, 'The loan: '), [!ask.amount && 'amount', ask.purpose == null && 'what it\'s for', !ask.years && 'how many years', ask.rate == null && 'yearly rate'].filter(Boolean).join(', ') + ' not set yet. ', h('a', {href:'#/loanready'}, 'Set it on Get loan-ready')));
    if (books && N.noRent && !m.noRent) li.push(h('li', null, h('b', null, 'Rent: '), 'none in the books' + yr + '. Add it in ', h('a', {href:'#/expenses'}, 'Expenses'), '. ', tick('noRent', 'I pay no rent')));
    if (books && N.wagesEst) li.push(h('li', null, h('b', null, 'Pay: '), 'none in the books' + yr + ', so the team list and Schedule are used: about ' + usd(N.wagesEst) + ' a year, an estimate. Add real pay in ', h('a', {href:'#/expenses'}, 'Expenses'), ' to replace it.'));
    else if (books && N.noWages && !m.noPay) li.push(h('li', null, h('b', null, 'Payroll: '), 'none in the books' + yr + (N.team ? '. ' + N.team.n + (N.team.n === 1 ? ' person is' : ' people are') + ' on the team list, but ' + (N.team.rated ? 'no shifts on the Schedule' : 'with no pay rate') + ' to count from. ' : ' and nobody on the team list. '), h('a', {href:'#/expenses'}, 'Add wages in Expenses'), '. ', tick('noPay', 'No one is on payroll')));
    // Anchor 10 (a02): payments the owner said were not paid read "Missed", with how to pay (books.js missedSay)
    // fixw38 (a02): its return day gone by, "Did you file?" comes first, before any penalty words
    (owedTax || []).forEach(x => { const fa = x.late && !filedOf(x.y) ? fileAsk(x, redraw) : null;
      li.push(h('li', null, h('b', null, 'Tax: '), fa, x.none || !A.books.missedSay ? 'no estimated payment recorded for ' + x.y + ' on ' + A.books.orJoin(x.days) + ', so about ' + usd(x.owed) + ' shows as tax possibly owed. ' : [h('span', {class:'lr-saidno'}, 'You said not paid, so about ' + usd(x.owed) + ' shows as owed. '), A.books.missedSay(x.missed)], A.books.iPaidIt(x.missed), ' ', h('a', {href:'#/ownerpay', onclick:() => (S().payYear = +x.y || undefined)}, 'Record a payment'))); });
    if (stOwed && stOwed.lateAmt > 0) li.push(h('li', {class:'lr-backst'}, h('b', null, 'Back sales tax: '), usd(stOwed.lateAmt) + ' not marked paid (' + stOwed.late.map(p => p.name).join(', ') + '). Explain it, or ', h('a', {href:'#/money'}, 'mark it paid on Money'), '.'));
    // w16 (a02): not answered yet: left off the balance sheet until the owner says paid or still owed
    const na = h('span', {class:'muted'}, ' Not answered, so it stays off the balance sheet (listed on its own page to check).');
    // w27 (a02): "Sales tax: yes, all paid" saves here (as on Money); "Some" opens Money on the list, one row a period
    if (asks.st) qs.push(h('li', {class:'lr-backst lr-ask'}, h('b', null, 'Back sales tax: '), usd(asks.st.amt) + ' with no payment saved (' + asks.st.names.join(', ') + '). Paid these? ',
      A.daySales && A.daySales.stYes ? h('button', {class:'btn sm', type:'button', onclick:() => A.daySales.stYes(asks.st.list, () => A.route())}, 'Sales tax: yes, all paid') : null, ' ',
      h('a', {class:'btn sm ghost', href:'#/money/stbefore'}, 'Some: pick them'), ' ', owedBtn(asks.st.key, redraw), na));
    const settle = (y, o) => y < new Date().getFullYear() && A.books.settleBtn ? [' ', A.books.settleBtn(y, null, o)] : [];
    asks.est.forEach(x => qs.push(h('li', {class:'lr-ask'}, h('b', null, 'Estimated tax ' + x.y + ': '), x.none || !A.books.missedSay ? 'no payment recorded for ' + A.books.orJoin(x.days) + ' (about ' + usd(x.owed) + '). Paid these? ' : A.books.missedSay(x.missed), A.books.iPaidIt(x.missed, 'Yes: record it'), ...settle(x.y, x.owed), ' ', owedBtn(x.key, redraw), na.cloneNode(true))));
    if (asks.inc) qs.push(h('li', {class:'lr-ask'}, h('b', null, 'Estimated tax ' + asks.inc.y + ': '), 'no payment recorded for ' + A.books.orJoin(asks.inc.days) + ' (about ' + usd(asks.inc.owed) + ' for the year so far). Paid these? ', A.books.iPaidIt(asks.inc.missed, 'Yes: record it'), ' ', owedBtn(asks.inc.key, redraw), na.cloneNode(true)));
    // Fixw13 (a02): no sales typed this year: a lender asks how this year is going
    const yNow = new Date().getFullYear();
    if (N.now && !(N.now.salesTotal > 0)) li.push(h('li', null, h('b', null, 'This year: '), 'no sales typed for ' + yNow + ' yet. A lender will ask how this year is going. ', h('a', {href:'#/books', onclick:e => { S().booksYear = yNow; delete S().booksYearAt; A.save(true); return A.books.toMonths && A.books.toMonths(e); }}, 'Type them on Tax year'), '.'));
    const who = [!(z.contact_name || z.contact_first || z.contact_last) && 'owner', !z.entity_type && 'legal form', !(z.street || z.city) && 'address', !z.phone && 'phone'].filter(Boolean);
    if (who.length) li.push(h('li', null, h('b', null, 'Your details: '), who.join(', ') + ' not filled in, so those lines print blank. ', h('a', {href:'#/bizinfo'}, 'Fill them in Business details')));
    // what the owner said there is none of, with a way back
    const none = books ? [N.noRent && m.noRent && ['noRent', 'I pay no rent'], N.noWages && !N.wagesEst && m.noPay && ['noPay', 'No one is on payroll']].filter(Boolean) : [];
    const filed = Object.entries(filedAll()).filter(([, f]) => f && f.yes), undo = y => h('button', {class:'btn sm quiet', type:'button', onclick:() => { delete filedAll()[y]; A.save(); redraw(); }}, 'Undo');
    const owes = Object.keys(owedSaid()).filter(k => asks.said.includes(k)), unOwe = k => h('button', {class:'btn sm quiet', type:'button', onclick:() => { delete owedSaid()[k]; A.save(); redraw(); }}, 'Undo');
    const said = none.length || filed.length || owes.length ? h('p', {class:'small muted noprint lr-said'}, 'You said: ', ...none.map(([k, t]) => tick(k, t + ' ')),
      ...filed.map(([y, f]) => h('span', null, 'the ' + y + ' tax return is filed' + (f.paid != null ? ', ' + usd(f.paid) + ' paid with it' : '') + '. ', undo(y), ' ')),
      ...owes.map(k => h('span', null, (k.startsWith('st:') ? 'back sales tax' : 'estimated tax for ' + k.split(':')[1]) + ' is still owed. ', unOwe(k), ' '))) : null;
    // fixw38 (a02): one plain question a year gone by, at the top, the same answer as Money's (A.daySales.yrAnswer)
    const yQ = new Date().getFullYear(), yAns = (y, a) => A.daySales.yrAnswer(y, a).then(() => {
      A.undoToast(y + (a === 'yes' ? ': saved as filed and paid.' : ': saved as not paid yet, so it counts as owed.'), () => { A.daySales.yrUndo(y); A.route(); });
      A.route(); });
    const askYs = A.daySales && A.daySales.yrAnswer ? [...new Set(asks.est.map(x => +x.y).concat(asks.st ? asks.st.list.map(p => +p.y) : []))].filter(y => y < yQ && !(filedOf(y) || {}).yes).sort() : [];
    qs.unshift(...askYs.map(y => h('li', {class:'lr-top lr-yrq', 'data-y':y}, h('b', null, 'Did you file your ' + y + ' return and pay what it said? '),
      h('button', {class:'btn sm', type:'button', onclick:() => yAns(y, 'yes')}, 'Yes'), ' ',
      h('a', {class:'btn sm ghost', href:'#/money/stbefore'}, 'Some'), ' ',
      h('button', {class:'btn sm ghost', type:'button', onclick:() => yAns(y, 'no')}, 'Not yet'))));
    if (!li.length && !qs.length) return said;
    return h('div', {class:'msg lr-missing'}, qs.length ? h('p', null, h('b', null, 'Answer these before the bank sees them:')) : null, qs.length ? h('ul', {class:'small lr-answer'}, ...qs) : null,
      li.length ? h('p', null, h('b', null, qs.length ? 'Also missing:' : 'Before you print, these are missing:')) : null, li.length ? h('ul', {class:'small'}, ...li) : null, said,
      gone.length ? h('p', {class:'small'}, 'Until then, coverage says "can\'t tell": without ' + gone.join(' and ') + ' it looks better than it is.') : null,
      h('p', {class:'small muted'}, 'You can still print it.'));
  }

  // ---------- the lender package (#/loanpack) ----------
  async function pack(v){
    v.append(A.head('Money · ' + ((A.site() || {}).name || ''), 'Lender package', 'Everything a loan officer asks for first, from your books.'));
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'The lender package is for the owner.'))); return; }
    if (v.firstElementChild) v.firstElementChild.classList.add('noprint');
    const m = LR(), wait = h('p', {class:'small muted noprint'}, 'Putting the package together…'); v.append(wait);
    const ask = asked(m);
    const N = await storeNumbers(m.year), bz = A.bizDetails ? await A.bizDetails().catch(() => null) : null;
    // wave 9 (zv328 #3): estimated tax with no payment recorded, last year and the year the numbers come from
    const yNow = new Date().getFullYear(), bits = await taxBits(N), {owedAll, tw, stAll, incAll} = bits, bt = await backTaxes(N, bits).catch(() => null);
    // w16 (a02): past-due sales tax and estimated payments with nothing recorded: asked first (keys change with the list)
    // w32 (a02): only periods not answered on Money are asked here; one answered Not paid there is owed, not asked again
    const stAsk = stAll ? stAll.late.filter(p => ((tw && tw.unsure) || []).some(u => u.from === p.from)) : [], stAskAmt = stAsk.reduce((a, p) => a + p.tax.amt, 0);
    const stKey = stAsk.length ? 'st:' + stAsk.map(p => p.from).sort().join(',') : '';
    owedAll.forEach(x => { x.key = 'est:' + x.y + ':' + x.missed.map(q => q.date).join(','); });
    const incMiss = incAll && tw.d.notRec && tw.d.notRec.length ? tw.d.notRec : null;
    const incKey = incMiss ? 'est:' + incAll.y + ':' + incMiss.map(q => q.date).join(',') : '';
    wait.remove();
    // zv288: the Borrower lines come from Business details when they are saved there; blank lines stay for the rest
    const z = bz || {}, line = '______________________', yr0 = +z.year_started, own = z.contact_name || [z.contact_first, z.contact_last].filter(Boolean).join(' ') || (A.ownerNames ? A.ownerNames().join(' and ') : ''); // w15 (a02): else the name typed in Quick start
    const oy = openedYears();
    const yearsOpen = m.yearsIn != null && m.yearsIn !== '' ? String(m.yearsIn) : oy ? oy.txt + ' (since ' + A.fmtDate(oy.since) + ')' : yr0 > 1800 ? String(new Date().getFullYear() - yr0) + ' (since ' + yr0 + ')' : '______';
    const owners = own ? own + (/sole|single/i.test(z.entity_type || '') ? ', 100%' : '') : line;
    const form = [z.entity_type, z.ein ? 'EIN ' + z.ein : ''].filter(Boolean).join(' · ') || line;
    const addr = [[z.street, z.street2, z.city, [z.state, z.zip].filter(Boolean).join(' ')].filter(Boolean).join(', '), z.phone].filter(Boolean).join(' · ') || line;
    const val = (k, def) => m.over[k] != null && m.over[k] !== '' ? +m.over[k] : def;
    const site = A.site() || {}, name = site.name || 'The store', today = A.isoDay(new Date());
    const incl = h('input', {type:'checkbox', checked:!!m.packPfs}); incl.onchange = () => { m.packPfs = incl.checked; A.save(); draw(); };
    // w18 (a02): the balance sheet date: end of the P&L year when the stock figure is from then, or today
    const endDay = N.c && N.year < yNow ? N.year + '-12-31' : null;
    // w19 (a02): today by default (cash and debts are today's). The year-end date asks for that day's cash and debts.
    const bsAt = () => endDay && m.bsAt === 'end' ? endDay : today;
    const bsEnd = () => { const e = m.bsEnd && m.bsEnd.at === endDay ? m.bsEnd : {}; return {cash:e.cash != null && e.cash !== '' ? +e.cash : null, debts:e.debts != null && e.debts !== '' ? +e.debts : null}; };
    const endBox = (k, lab) => { const i = h('input', {type:'text', inputmode:'decimal', 'aria-label':lab, value:bsEnd()[k] != null ? bsEnd()[k] : '', style:'width:8rem'});
      return h('label', {class:'f'}, lab + ' ($) ', keepBox(i, v => { m.bsEnd = m.bsEnd && m.bsEnd.at === endDay ? m.bsEnd : {at:endDay}; m.bsEnd[k] = v; }, draw)); };
    const endAsk = h('div', {class:'lr-bsend'});
    const bs = endDay ? h('select', {'aria-label':'Balance sheet date'}, h('option', {value:'end', selected:bsAt() === endDay}, A.fmtDate(endDay) + ' (end of the P&L year)'), h('option', {value:'today', selected:bsAt() === today}, 'Today, ' + A.fmtDate(today))) : null;
    if (bs) bs.onchange = () => { m.bsAt = bs.value; A.save(); draw(); };
    const endTyped = () => bsEnd().cash != null && bsEnd().debts != null;
    // the year-end sheet with that day's cash or debts not typed yet: ask before printing
    // Dec 27 (a02): back taxes not answered print as owed; ask first, like the year-end check below
    let ncNow = 0;
    // w30 (a02): over $1,000 not answered, two plain buttons before printing (a yes/no box printed on "Cancel")
    const ncAsk = h('div', {class:'noprint lr-ncask', hidden:''});
    const toAsk = () => { ncAsk.hidden = true; const el = W.document.querySelector('.lr-missing'); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); };
    const printNow = () => { ncAsk.hidden = true; if (bsAt() !== today && !endTyped() && !W.confirm('The ' + A.fmtDate(endDay) + ' cash and debts are not typed yet, so the balance sheet is not complete. Print anyway?')) return; W.print(); };
    // w34 (a02): any tax period not answered is asked right here before printing (the same answer buttons, moved under
    // Print). Not answered stays off the balance sheet: it prints on its own "To check before the bank" page.
    const printIt = () => { if (!(ncNow > 0)) return printNow();
      const ul = miss.querySelector('.lr-answer');
      fill(ncAsk, h('div', {class:'msg'}, h('p', null, h('b', null, 'Paid, still owed, or don\'t know? '), usd(ncNow) + ' of tax is not answered yet.'), ul,
        h('p', {class:'small'}, 'Don\'t know yet? Leave it. It stays off the balance sheet and prints on its own page, "To check before the bank".'),
        h('button', {class:'btn sm ghost', type:'button', onclick:printNow}, 'Print now')));
      ncAsk.hidden = false; };
    const doc = h('div', {class:'lr-pack'}), sane = h('div', {class:'noprint'}), miss = h('div', {class:'noprint'});
    v.append(h('div', {class:'card noprint'}, h('p', null, 'Check it, then print or save as PDF (in the print box, pick "Save as PDF"). Add your tax returns and bank statements behind it.'),
      yearPick(m, N), bs ? h('label', {class:'f lr-bsat'}, 'Balance sheet date ', bs) : null, endAsk, h('label', null, incl, ' Include my personal financial statement'), h('div', {class:'row'}, h('button', {class:'btn', type:'button', onclick:printIt}, 'Print or save as PDF'), h('a', {class:'btn ghost', href:'#/loanready'}, 'Back to Get loan-ready')), ncAsk), miss, sane, doc);
    const T = (rows, cls) => h('table', {class:cls || ''}, h('tbody', null, ...rows.filter(Boolean).map(r => h('tr', {class:r[2] || ''}, h('td', null, r[0]), h('td', {class:'num'}, r[1])))));
    function draw(){
      // Dec 27 (a02): a payment the owner answered "not paid" (x.none false) is answered: owed, not "not confirmed"
      const said = owedSaid(), isOwed = x => said[x.key] || !x.none, owedTax = owedAll.filter(x => !(filedOf(x.y) || {}).yes && isOwed(x));
      const asks = {said:[stKey, incKey, ...owedAll.filter(x => !(filedOf(x.y) || {}).yes).map(x => x.key)].filter(Boolean), est:owedAll.filter(x => !(filedOf(x.y) || {}).yes && !isOwed(x)),
        st:stKey && !said[stKey] ? {key:stKey, amt:stAskAmt, names:stAsk.map(p => p.name), list:stAsk} : null,
        inc:incKey && !said[incKey] ? {key:incKey, y:incAll.y, owed:incAll.owed, missed:incMiss, days:incMiss.map(A.books.dayOf)} : null};
      // not answered: only the part not yet due counts as owed
      const stHeld = stAll && asks.st ? Object.assign({}, stAll, {sales:stAll.sales - stAskAmt, late:stAll.late.filter(p => !stAsk.includes(p)), lateAmt:stAll.lateAmt - stAskAmt}) : stAll;
      const stOwed = stHeld && stHeld.sales > 0.005 ? stHeld : null, incNow = asks.inc ? null : incAll;
      // w14 (a02): no profit known means the cash flow lines say "not entered", never $0 or blank
      const sales = val('sales', N.sales), cogs = val('cogs', N.cogs), profit = val('profit', N.profit), noP = !Number.isFinite(profit), NE = 'not entered';
      const interest = val('interest', Number.isFinite(N.interest) ? N.interest : noP ? null : 0), dep = val('dep', Number.isFinite(N.dep) ? N.dep : noP ? null : 0);
      const debts = (N.loans || []).map(x => ({x, year:debtYear(x, m, sales)}));
      let left = ask.purpose === 2 && ask.amount ? ask.amount * 1.02 : 0; const payoff = [];
      debts.filter(d => d.x.l.kind === 'capital' || d.x.l.kind === 'card').sort((a, b) => b.year - a.year).forEach(d => { if (d.x.owed <= left){ left -= d.x.owed; payoff.push(d); } });
      const payoffYr = payoff.reduce((a, d) => a + d.year, 0);
      const debtYr = Math.max(0, val('debtYear', debts.reduce((a, d) => a + d.year, 0)) - payoffYr + (+m.over.otherDebtYear || 0));
      // no payment is made up: with no amount, rate or term set, the payment and the coverage say so
      const pay = ask.amount && ask.rate != null && ask.years ? pmt(ask.amount, ask.rate, ask.years) : null, f = m.pfs, yk0 = yearK(N, m), living = livingYear(f).v;
      const taxYr = costGaps(N, m).length ? null : incTaxYr(N, times(profit, yk0));
      const typed = ['sales','cogs','profit'].some(k => m.over[k] != null && m.over[k] !== ''), src = m.projected ? 'Projection for the first year, typed by the owner' : typed ? 'Owner\'s figures, typed (they differ from the books' + (N.c ? ': ' + N.src : '') + ')' : N.c ? N.src : 'Typed by the owner';
      const yk = yearK(N, m), cf0 = noP ? null : profit + (interest || 0) + (dep || 0);
      const cov = coverage({profit:times(profit, yk), interest:times(interest, yk), dep:times(dep, yk), debtYear:debtYr, newYear:(pay || 0) * 12, otherIncome:['salary','rental','invest','otheri'].reduce((a, k) => a + (+f[k] || 0), 0), living, persDebt:+f.persdebt || 0, tax:taxYr, draws:drawsOf(N, m, yk0)});
      const ye = bsAt() !== today, E = bsEnd(), cf = (S().cashflow || {})[S().site] || {}, cash = ye ? E.cash : cf.bank != null ? +cf.bank : (m.over.cash != null ? +m.over.cash : null);
      const equipBook = (N.assets || []).filter(a => !a.sold_on).reduce((s, a) => { let acc = 0; const y0 = +String(a.in_service).slice(0, 4), y1 = new Date().getFullYear(); for (let y = y0; y <= y1; y++){ try { acc += A.books.depFor(a, y).fed || 0; } catch (e){} } return s + Math.max(0, (+a.cost * (+a.business_pct || 100) / 100) - acc); }, 0);
      const equip = m.over.equipNow != null && m.over.equipNow !== '' ? +m.over.equipNow : equipBook, invOne = !!(N.c && N.c.Y && N.c.Y.endInv != null) && (m.over.inv == null || m.over.inv === ''), invNow = ye ? null : nowInv(m), inv = invNow != null ? invNow : invOne ? N.inv : val('inv', N.inv);
      const owed = debts.reduce((a, d) => a + d.x.owed, 0), otherL = +m.over.otherLiab || 0, overdraft = cash != null && cash < 0 ? -cash : 0;
      const taxOwed = owedTax.reduce((a, x) => a + x.owed, 0), taxRow = x => x.none || said[x.key] ? 'Income tax possibly owed for ' + x.y + ' (no estimated payment recorded for ' + A.books.orJoin(x.days) + ')' : 'Income tax owed for ' + x.y + ' (estimated payments not paid: ' + A.books.orJoin(x.days).replace(' or ', ' and ') + ')';
      const stRow = stOwed ? ['Sales tax collected, not paid yet' + (stOwed.late.length ? ' (' + stOwed.late.map(p => p.name).join(', ') + ' past due)' : ''), usd(stOwed.sales)] : null;
      const incRow = incNow ? ['Estimated income tax for ' + incNow.y + ', not recorded paid', usd(incNow.owed)] : null;
      // Dec 27 (a02): back taxes not answered yet still print, as "not confirmed", until marked paid or still owed
      const nc = [asks.st && ['back sales tax', asks.st.amt], ...asks.est.map(x => ['estimated tax ' + x.y, x.owed]), asks.inc && ['estimated tax ' + asks.inc.y, asks.inc.owed]].filter(x => x && x[1] > 0);
      const ncAmt = nc.reduce((a, x) => a + x[1], 0); ncNow = ncAmt;
      // w34 (a02): not answered is not a debt: off the balance sheet, on its own page (chk) for the owner to check
      const chk = nc.length ? nc : null; // security v414: the Dec 31 papers get the line, the check page and the ask too
      // security v413: left out of the totals, but both statements print a line naming it, so the bank's copy never hides it
      const ncLine = chk ? h('p', {class:'small lr-notinc'}, ye ? 'Taxes not yet confirmed as paid: about ' + usd(ncAmt) + ' (' + chk.map(x => x[0]).join(', ') + '). Check they are in the debts figure.' : 'Not included: about ' + usd(ncAmt) + ' of taxes not yet confirmed as paid (' + chk.map(x => x[0]).join(', ') + ').') : null;
      // Dec 27 (a02): each line is rounded once and the totals add the rounded lines ($83,500 - $17,734 read $65,767)
      const rd = x => Math.round(+x || 0), assets = rd(Math.max(0, cash || 0)) + rd(inv) + rd(equip),
        liab = ye ? rd(E.debts) + rd(overdraft) : rd(owed) + rd(otherL) + rd(overdraft) + owedTax.reduce((a, x) => a + rd(x.owed), 0) + rd(stOwed ? stOwed.sales : 0) + rd(incNow ? incNow.owed : 0);
      const invTyped = invNow != null || (!invOne && m.over.inv != null && m.over.inv !== ''), invAt = invTyped ? 'owner\'s figure' : N.invAt;
      const lines = N.c && !typed ? Object.entries(N.lines || {}).filter(([, v2]) => v2).sort((a, b) => b[1] - a[1]) : [];
      const opex = sales != null && cogs != null && profit != null ? sales - cogs - profit : null;
      const todo = (t) => h('p', {class:'small'}, t);
      const none0 = x => Math.round(+x || 0) === 0 ? ' (none recorded)' : ''; // w27 (a02): a $0 says why
      const plan = D().plan.filter(p => (m.plan[p.id] || '').trim());
      // w34 (a02): the personal statement's back taxes leave out what is not answered too (it is on the check page)
      const unY = asks.est.map(x => x.y).concat(asks.inc ? [asks.inc.y] : []), btP = bt && !typedTax(f) ? Object.assign({}, bt, {amt:Math.max(0, bt.amt - Math.round(ncAmt)), ys:bt.ys.filter(y => !unY.includes(y)), st:Math.max(0, bt.st - Math.round(asks.st ? asks.st.amt : 0))}) : bt;
      const P = D().pfs, pv = k => Math.round(k === 'taxes' ? taxesOf(f, btP) : +f[k] || 0), pa = P.assets.reduce((s, [k]) => s + Math.round(+f[k] || 0), 0), pl = P.liabs.reduce((s, [k]) => s + pv(k), 0);
      const purpose = (PURPOSES.find(p => p[0] === ask.purpose) || [0, ''])[1], NS = 'not set yet';
      // wave 8 (zv320 #2): a cost missing from the books makes the coverage look better than it is, so say so
      const books = N.c && !typed && !m.projected;
      const gone = costGaps(N, m);
      const cant = gone.length ? 'can\'t tell: ' + gone.join(' and ') + ' missing' : pay == null ? 'can\'t tell: loan amount not set yet' : living == null && !noP ? 'Add your household costs first' : null;
      const flags = bankFlags(N, sales, cogs, typed);
      asks.ye = ye; // the year-end sheet asks for that day's cash in its own box
      fill(miss, missing(N, m, ask, z, books, gone, draw, owedTax, cash, inv, stOwed, asks));
      const noShelf = N.noShelf && !typed && !m.projected, noJan = noShelf && !!N.c.end, at = bsAt(), blank = [inv == null && 'stock', cash == null && 'cash', ye && E.debts == null && 'debts'].filter(Boolean);
      // w19 (a02): the year-end date: that day's cash and debts, typed by the owner; red until both are in
      fill(endAsk, ye ? [h('div', {class:'row'}, endBox('cash', 'Cash in the bank on ' + A.fmtDate(endDay)), endBox('debts', 'Debts owed on ' + A.fmtDate(endDay))),
        !endTyped() ? h('p', {class:'msg err lr-bsneed'}, 'Type your ' + A.fmtDate(endDay).replace(/, \d{4}$/, '') + ' cash and debts. Today\'s figures don\'t belong on a ' + A.fmtDate(endDay) + ' balance sheet.') : null] : null);
      // w18 (a02): the balance sheet and the P&L must read the same stock; if not, a red line before print
      const plEnd = N.c && N.c.cogsSrc === 'books' && N.c.end ? N.c.end.v : null;
      const invDiff = typed || m.projected || inv == null || !N.c ? null : noShelf ? 'the profit and loss counts all stock bought in ' + N.year + ' as sold (' + (noJan ? 'no Jan 1 shelf value' : 'no Dec 31 shelf value') + ')'
        : plEnd != null && at === endDay && Math.abs(inv - plEnd) >= 1 ? 'the profit and loss uses ' + usd(plEnd) + ' for Dec 31, ' + N.year : null;
      fill(sane, invDiff ? h('p', {class:'msg err lr-invdiff noprint'}, h('b', null, 'Stock doesn\'t match. '), 'The balance sheet shows ' + usd(inv) + ' of stock, but ' + invDiff + '. ', h('a', {href:'#/books'}, 'Fix it on Tax year ›')) : null,
        sanity(N, sales, cogs, cant ? null : cov.lead, typed));
      fill(doc, 
        h('header', {class:'lr-cover'}, h('h1', null, name), h('p', null, 'Loan request package · ' + A.fmtDate(today)),
          h('p', {class:'small'}, 'Prepared by the owner' + (typed || m.projected ? '' : ' from the store\'s own books') + '. Not audited or reviewed by an accountant. Tax returns and bank statements attached separately.')),
        h('section', null, h('h2', null, '1. Borrower'), T([['Business', z.legal_name && z.legal_name !== name ? name + ' (' + z.legal_name + ')' : name], ['Years open', yearsOpen], ['Owner(s) and share', owners], ['Legal form and EIN', form], ['Address and phone', addr]])),
        h('section', null, h('h2', null, '2. The request and use of funds'), T([['Amount', ask.amount ? usd(ask.amount) : NS], ['For', purpose || NS], ['Term asked', ask.years ? ask.years + (ask.years === 1 ? ' year' : ' years') : NS], pay != null ? ['Payment at ' + pctTxt(ask.rate), usd(pay) + ' a month'] : ['Payment', NS],
            payoff.length ? ['Debts it pays off', usd(payoff.reduce((a, d) => a + d.x.owed, 0)) + ' (payments of ' + usd(payoffYr) + ' a year stop)'] : null]),
          (m.plan.ask || '').trim() ? h('p', null, m.plan.ask) : todo('How the money will be spent, line by line, and how it pays back: add it in the business plan on Get loan-ready (quotes attached).')),
        h('section', null, h('h2', null, '3. Profit and loss'), h('p', {class:'small'}, src), !N.c && N.short && !typed && !m.projected ? todo(shortTxt(N)) : null,
          T([['Sales', usd(sales)], [noShelf ? 'Cost of goods sold (stock bought; no ' + (noJan ? 'Jan 1 shelf value' : 'shelf count') + ' yet)' : 'Cost of goods sold', usd(cogs)], ['Gross profit', usd(sales - cogs), 'sub'], ...(lines.length ? lines.map(([k, v2]) => [k === '26' && N.wagesEst ? 'Wages (estimate from the team list and Schedule)' : (A.books.LINES && A.books.LINES[k]) || 'Other expenses', usd(v2)]) : opex != null ? [['Operating expenses', usd(opex)]] : []), ['Net profit', noP ? NE : usd(profit), 'sub'],
            ['Add back interest', interest == null ? NE : usd(interest) + none0(interest)], ['Add back depreciation', dep == null ? NE : usd(dep) + none0(dep)], ['Cash flow available for debt', noP ? NE : usd(cf0), 'sub'], N.draws && !typed ? ['Owner draws taken', usd(N.draws)] : null]),
          noShelf ? todo('Cost of goods is everything bought in ' + N.year + '. Without a ' + (noJan ? 'Jan 1 shelf value' : 'Dec 31 shelf count') + ', the stock still on the shelf is counted as sold, so profit shows low.') : null,
          interest > 0 && !debts.length && !(+m.over.debtYear) && !(+m.over.otherDebtYear) ? todo('Note: interest was paid but no debts are listed. List the loan it was on so its payments are counted.') : null,
          N.last && N.prev && !typed && !m.projected ? h('p', {class:'small'}, 'This year so far: sales ' + usd(N.prev.salesTotal) + ', profit ' + usd(N.prev.profit) + ' (' + N.prev.months.filter(x => x.sales != null).length + ' months).') : null),
        h('section', null, h('h2', null, '4. Balance sheet, ' + A.fmtDate(at)),
          // wave 9 (zv328 #4): the stock figure says its own date when it is not today's
          T([['Cash in bank', cash == null ? 'not entered' : usd(Math.max(0, cash))], ['Inventory at cost' + (inv != null && invAt ? ', ' + invAt : ''), inv == null ? 'not entered' : usd(inv)], ['Equipment and fixtures' + (m.over.equipNow != null && m.over.equipNow !== '' ? ', owner\'s value' : ' (cost less tax depreciation)'), usd(equip)], ['Total assets' + (blank.length ? ' (so far)' : ''), usd(assets), 'sub'],
            ...(ye ? [['Debts owed (loans, cards, taxes not paid), owner\'s figure', E.debts == null ? 'not entered' : usd(E.debts)]] : [['Loans and advances owed', usd(owed)], overdraft ? ['Overdrawn bank account', usd(overdraft)] : null, otherL ? ['Other debts', usd(otherL)] : null, stRow, incRow, ...owedTax.map(x => [taxRow(x), usd(x.owed)])]), ['Total liabilities', usd(liab), 'sub'], ['Owner\'s equity', blank.length ? 'can\'t tell until ' + blank.join(' and ') + ' ' + (blank.length > 1 ? 'are' : 'is') + ' entered' : usd(assets - liab), 'sub']]),
          inv != null && invAt && !invTyped && !/so far/.test(invAt) && at === today ? h('p', {class:'small'}, 'Inventory is from ' + invAt.replace(/ \(.*$/, '') + ', not ' + A.fmtDate(today) + '. A new count gives a current figure.') : null,
          ye ? h('p', {class:'small'}, 'Cash and debts are the owner\'s figures for ' + A.fmtDate(at) + '.') : null, ncLine),
        h('section', null, h('h2', null, '5. Debt schedule'), debts.length ? h('div', {class:'lr-scroll'}, h('table', null, h('thead', null, h('tr', null, ...['Lender','Kind','Started','Original','Rate or fee','Owed','Yearly payments'].map(x => h('th', null, x)))),
          h('tbody', null, ...debts.map(d => h('tr', null, h('td', null, d.x.l.lender), h('td', null, d.x.l.kind), h('td', null, A.fmtDate(d.x.l.started)), h('td', {class:'num'}, usd(d.x.l.amount)),
            h('td', null, d.x.l.kind === 'capital' ? usd(d.x.l.fee) + ' fee' + (d.x.l.holdback ? ', ' + d.x.l.holdback + '% of sales' : '') : (+d.x.l.rate || 0) + '%'), h('td', {class:'num'}, usd(d.x.owed)), h('td', {class:'num'}, usd(d.year))))))) : h('p', null, owedTax.length || stRow || incRow ? 'No open loans.' : 'No open business debts.'),
          stRow || incRow ? h('p', {class:'lr-other'}, h('b', null, 'Other debts owed: '), [stRow, incRow].filter(Boolean).map(r => r[0].charAt(0).toLowerCase() + r[0].slice(1) + ' ' + r[1]).join('; ') + '.') : null,
          ...owedTax.map(x => h('p', null, h('b', null, 'Tax possibly owed: '), 'about ' + usd(x.owed) + ' income tax for ' + x.y + '. No estimated payment is recorded for ' + A.books.orJoin(x.days) + '. ' + (!x.late ? 'Settled with the ' + x.y + ' tax return.' : filedOf(x.y) ? 'The ' + x.y + ' tax return is not filed yet (it was due ' + A.fmtDate(x.retDue) + ').' : 'The ' + x.y + ' tax return was due ' + A.fmtDate(x.retDue) + '.')))),
        h('section', null, h('h2', null, '6. Debt service coverage'), perOf(N) !== 'a year' && !typed && !m.projected ? h('p', {class:'small'}, 'Cash flow is for ' + perOf(N) + ' of sales, not a full year; payments are for a full year.' + (yk !== 1 ? ' So coverage uses a yearly estimate: ' + perOf(N) + ' of cash flow times 12/' + moOf(N) + '.' : '')) : null,
          T([['Cash flow available' + (yk !== 1 ? ', yearly estimate from ' + perOf(N) : perOf(N) !== 'a year' && !typed && !m.projected ? ', ' + perOf(N) : '') + (cov.out > 0 ? ', before income tax' : ''), noP ? NE : usd(cov.pre)],
          // w23 (a02): the income tax the books estimate (or the owner draws, when more) comes off before coverage
          cov.out > 0 && !noP ? [cov.byDraws ? 'Less owner draws (more than the ' + usd(cov.tax) + ' estimated income tax)' : 'Less estimated income tax', '-' + usd(cov.out)] : null,
          cov.out > 0 && !noP ? ['Cash flow after income tax', usd(cov.cf), 'sub'] : null, ['Existing payments, a year' + (payoff.length ? ' (after the payoff)' : ''), usd(debtYr)], ['New loan payments, a year', pay == null ? NS : usd(pay * 12)],
          ['Coverage' + (cov.global != null && !cant ? ', the lower of the two below' : ''), cant && living == null && !gone.length && pay != null && cov.store != null ? aloneTxt(cov.store) + '; with household costs: to follow' : cant || (cov.lead == null ? '—' : covTxt(cov.lead) + (cov.lead >= 0 ? 'x (' + covD(cov.lead) + ' for each $1 of payments)' : '')), 'sub'],
          cov.global != null && !cant ? ['Coverage, the store', covTxt(cov.store) + (cov.store >= 0 ? 'x' : '')] : null, cov.global != null && !cant ? ['Coverage with household income and costs', covTxt(cov.global) + (cov.global >= 0 ? 'x' : '')] : null])),
        !m.collat.length ? h('section', null, h('h2', null, '7. Collateral offered'), todo('Not listed yet (to follow).')) : h('section', null, h('h2', null, '7. Collateral offered'), h('table', null, h('thead', null, h('tr', null, ...['Item','Kind','Value','Owed on it'].map(x => h('th', null, x)))),
          h('tbody', null, ...m.collat.map(r => h('tr', null, h('td', null, r.what || ''), h('td', null, (D().advance[r.kind] || D().advance.other)[1]), h('td', {class:'num'}, usd(r.value)), h('td', {class:'num'}, usd(r.owed))))))),
        h('section', null, h('h2', null, '8. Business plan'), ...(plan.length ? plan.map(p => h('div', null, h('h3', null, p.t), h('p', null, m.plan[p.id]))) : [todo('Not written yet (to follow).')])),
        m.packPfs ? h('section', {class:'lr-pfs'}, h('h2', null, '9. Personal financial statement' + (f.asOf ? ', as of ' + A.fmtDate(f.asOf) : '')),
          T([...P.assets.filter(([k]) => +f[k]).map(([k, l]) => [l, usd(f[k])]), ['Total assets', usd(pa), 'sub'], ...P.liabs.filter(([k]) => pv(k)).map(([k, l]) => [k === 'taxes' && !typedTax(f) ? l + ' (from the books: ' + btWhat(btP) + '; to be checked)' : l, usd(pv(k))]), ['Total liabilities', usd(pl), 'sub'], ['Net worth', usd(pa - pl), 'sub'],
            ...P.income.filter(([k]) => +f[k]).map(([k, l]) => [l, usd(f[k])]), ...P.contingent.filter(([k]) => +f[k]).map(([k, l]) => ['Contingent: ' + l, usd(f[k])])]),
          ncLine ? ncLine.cloneNode(true) : null, h('p', {class:'small'}, 'Signed: ______________________  Date: __________')) : null,
        h('p', {class:'small muted lr-foot'}, 'Figures are the owner\'s; please ask for anything missing.'), // Dec 27 (a02): no app name on the bank's papers
        chk || flags.length ? h('section', {class:'lr-check', style:'break-before:page;page-break-before:always'}, h('h2', null, 'To check before the bank'),
          chk ? h('p', {class:'small'}, 'For the owner. Not answered yet, so not in the balance sheet totals (the statements print a "Not included" line). Find out if each was paid, then answer on Money. Take this page out before you hand the package over.') : h('p', {class:'small'}, 'For the owner. Take this page out before you hand the package over.'),
          chk ? T(chk.map(x => [x[0].charAt(0).toUpperCase() + x[0].slice(1), usd(x[1])])) : null,
          // w37 (a02): the "Be ready to explain" flags from Get loan-ready print here too
          flags.length ? h('div', {class:'lr-flags'}, h('h3', null, 'A banker may ask about'), h('ul', {class:'small'}, ...flags.map(x => h('li', null, x)))) : null) : null);
    }
    draw();
  }

  // Business plan (bizplan.js) reads the same numbers and the same loan, so the plan and the lender package never disagree.
  // w23 (a02): what comes off the cash flow before coverage (income tax at the Tax year rate, or owner draws when more)
  const cashOut = (N, profit, m) => Math.max(incTaxYr(N, profit) || 0, drawsOf(N || {}, m || {over:{}}, 1));
  A.capital = {storeNumbers, debtYear, LR, coverage, pmt, purposes:PURPOSES, hasPaper, asked, cashOut, backTaxes};
  A.register({id:'loanready', name:'Get loan-ready', what:'Owner only. How likely a lender would say yes from your own books, a loan calculator with hidden effects, every way to fund it compared, and a lender package to print.', tiers:['owner'],
    views:{loanready:{t:'Get loan-ready', ic:'🏦', render:view, min:'owner'}, loanpack:{t:'Lender package', ic:'📁', render:pack, min:'owner', hidden:true}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && !t.modules.includes('loanready')) t.modules.push('loanready'); });
  W.SSCapital = PURE;
})();
