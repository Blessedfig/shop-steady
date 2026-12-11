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
// household money) stays on this device. The package says it's the owner's own numbers, not audited statements.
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
  // DSCR for the store and for the household (global). Inputs are yearly dollars.
  function coverage(o){
    const cf = (+o.profit || 0) + (+o.interest || 0) + (+o.dep || 0);
    const ds = (+o.debtYear || 0) + (+o.newYear || 0);
    const gcf = cf + (+o.otherIncome || 0) - (+o.living || 0), gds = ds + (+o.persDebt || 0);
    return {cf:r2(cf), ds:r2(ds), store:ds > 0 ? cf / ds : null, gcf:r2(gcf), gds:r2(gds), global:gds > 0 && (o.living != null && o.living !== '') ? gcf / gds : null};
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
    const gates = [];
    if (values.dscr != null && values.dscr < 1){ score = Math.min(score, 34); gates.push('The store\'s cash flow doesn\'t cover the payments yet, so most lenders stop there.'); }
    if (values.dscr != null && values.dscr >= 1 && values.stress != null && values.stress < 1){ score = Math.min(score, 69); gates.push('A 15% drop in sales would leave the payments uncovered. Lenders test for a bad year, so a smaller loan or a longer term reads safer.'); }
    if (values.credit != null && values.credit < 580){ score = Math.min(score, 44); gates.push('A credit score under 580 sends most banks to "no"; mission lenders still look.'); }
    if (values.debt >= 3){ score = Math.min(score, 44); gates.push('Two or more cash advances at once (stacking) is a stop sign for most lenders.'); }
    const band = D().bands.find(b => score >= b[0]);
    const raise = items.filter(x => x.lost > 0.5).sort((a, b) => b.lost - a.lost);
    return {score, band:{key:band[1], t:band[2], next:band[3]}, items, raise, gates};
  }
  // Collateral value after the lender's usual discount.
  function collatValue(rows){
    const ADV = D().advance;
    return r2((rows || []).reduce((a, r) => a + Math.max(0, (+r.value || 0) - (+r.owed || 0)) * ((ADV[r.kind] || ADV.other)[0]), 0));
  }
  // Every way to fund `amount`: yearly rate, total cost, monthly payment, and a fit for this store.
  //   p: {amount, rate, years, purpose, dscrAt(payYear) -> number, credit, yearsIn, citizens, guarantee, onShopify,
  //       shopSales, shopFee, shopRemit, mcaFactor, mcaMonths, inWI, taxRate}
  function compare(p){
    const prime = D().prime.rate, amt = Math.max(0, +p.amount || 0);
    return D().options.map(o => {
      const c = o.cost; let apr = null, total = null, monthly = null, note = '', years = null;
      if (c.type === 'apr'){
        const rate = c.fixed != null ? c.fixed : c.add === 'sba' ? sbaCap(amt, prime) : prime + c.add;
        years = c.line ? 1 : (c.years || p.years);
        monthly = c.line ? r2(amt * rate / 1200) : r2(pmt(amt, rate, years));
        const fee = c.feePct ? amt * (c.guar || 1) * c.feePct / 100 : 0;
        total = c.line ? r2(amt * rate / 100) : r2(monthly * years * 12 - amt + fee);
        apr = fee ? rateFor(amt - fee, pmt(amt, rate, years), years * 12, 12) : rate;
        note = c.line ? 'Interest only, a year of it, if you use it all' : (c.fixed != null ? 'Typical rate' : c.add === 'sba' ? 'SBA\'s cap at today\'s prime (' + prime + '%); lenders can charge less' : 'Prime (' + prime + '%) + ' + c.add + '%, a starting guess') + ', ' + years + ' years' + (fee ? ', with the SBA guarantee fee' : '');
      } else if (c.type === 'fixed'){
        const x = fixedFee(amt, p.shopFee != null ? p.shopFee : c.feePct, p.shopRemit != null ? p.shopRemit : c.remitPct, Math.max(1, +p.shopSales || 1));
        apr = x.apr; total = x.fee; monthly = x.perMonth; years = x.months / 12;
        note = (p.shopFee != null ? p.shopFee : c.feePct) + '% fee, ' + (p.shopRemit != null ? p.shopRemit : c.remitPct) + '% of sales: paid off in about ' + x.months + ' months' + (x.capped ? ' (the 18-month limit: a payment would be due)' : '');
      } else if (c.type === 'factor'){
        const f = p.mcaFactor || c.factor, m = p.mcaMonths || c.months, x = factorCost(amt, f, m);
        apr = x.apr; total = x.fee; monthly = x.perMonth; years = m / 12; note = 'Factor ' + f + ' over ' + m + ' months, debited daily';
      } else { note = c.note; total = o.id === 'cash' || o.id === 'faire' ? 0 : null; }
      const fit = fitFor(o, p, monthly);
      return {o, apr:apr == null ? null : Math.round(apr * 10) / 10, total, monthly, note, years, fit};
    }).sort((a, b) => (a.fit.k === 'no') - (b.fit.k === 'no') || R(a) - R(b) || FITN[a.fit.k] - FITN[b.fit.k]);
  }
  const FITN = {good:0, maybe:1, no:2};
  const R = r => r.apr != null ? r.apr : r.total === 0 ? 0 : 99;
  function sbaCap(amt, prime){ return prime + (amt <= 25000 ? 8 : amt <= 50000 ? 7 : amt <= 250000 ? 6 : 5); }
  function fitFor(o, p, monthly){
    const amt = +p.amount || 0, why = [], k = s => ({k:s, why});
    const d = monthly != null && p.dscrAt ? p.dscrAt(monthly * 12) : null;
    const cr = p.credit, yrs = p.yearsIn, purpose = p.purpose;
    const dTxt = d != null ? 'coverage ' + d.toFixed(2) : '';
    switch (o.id){
      case 'shopify': if (!p.onShopify){ why.push('Only for stores selling through Shopify Payments.'); return k('no'); }
        why.push('Offers show in Shopify admin under Capital; no credit check is listed.'); if (p.debt >= 2) { why.push('You already carry an advance: a second one stacks.'); return k('maybe'); }
        if (d != null && d < 1.1){ why.push('Its share of sales takes about $' + Math.round(monthly).toLocaleString('en-US') + ' a month while it runs (' + dTxt + ').'); return k('maybe'); }
        if (p.purpose === 1 || p.purpose === 0){ why.push('Expensive for a slow season or a loss: best for stock that sells fast.'); return k('maybe'); }
        return k('good');
      case 'kiva':
        if (amt > 15000){ why.push('Kiva lends up to $15,000.'); return k('no'); }
        if (purpose === 2){ why.push('Kiva can\'t refinance debt.'); return k('no'); }
        why.push('0% if 5 to 40 people you know lend first.'); return k('good');
      case 'cuterm': case 'culine':
        if (d != null && d < 1.1){ why.push('Payment would leave ' + dTxt + '; lenders look for about 1.25.'); return k('no'); }
        if (cr != null && cr < 640){ why.push('Many banks and credit unions want the mid-600s or more (a rule of thumb).'); return k('no'); }
        if (yrs != null && yrs < 2) why.push('Under 2 years: expect questions and a plan.');
        if (d != null && d < 1.25) why.push('Tight: ' + dTxt + '.');
        if (o.id === 'culine' && purpose === 3) why.push('Better as a term loan: a line is for seasonal swings.');
        if (amt < 50000) why.push('Under $50,000 total, federal business-loan rules for credit unions don\'t apply; their own policy does.');
        return k(why.some(w => /Tight|Under 2|Better/.test(w)) || cr == null ? 'maybe' : 'good');
      case 'sbasmall':
        if (amt > 350000){ why.push('Over $350,000 is a standard 7(a) loan.'); return k('maybe'); }
        if (p.citizens === false){ why.push('SBA needs every owner to be a U.S. citizen or national.'); return k('no'); }
        if (p.guarantee === false){ why.push('SBA needs a personal guarantee from every 20% owner.'); return k('no'); }
        if (d != null && d < 1.1){ why.push('SBA\'s floor is coverage 1.10; this gives ' + d.toFixed(2) + '.'); return k('no'); }
        why.push('The lender must show you can\'t get it on reasonable terms elsewhere.');
        return k(d != null && d >= 1.25 ? 'maybe' : 'maybe');
      case 'micro':
        if (amt > 50000){ why.push('Microloans stop at $50,000.'); return k('no'); }
        if (purpose === 2){ why.push('Microloans can\'t pay existing debts.'); return k('no'); }
        if (d != null && d < 1){ why.push('The payment isn\'t covered yet (' + dTxt + ').'); return k('maybe'); }
        why.push('Made for newer and smaller businesses; coaching included.'); return k('good');
      case 'wwbic':
        if (p.inWI === false){ why.push('WWBIC lends in Wisconsin; look for a CDFI in your state.'); return k('maybe'); }
        if (amt > 350000){ why.push('Over WWBIC\'s top amount.'); return k('no'); }
        if (d != null && d < 1){ why.push('The payment isn\'t covered yet (' + dTxt + ').'); return k('maybe'); }
        why.push('All credit histories invited; free training.'); return k('good');
      case 'sba504': if (purpose !== 4){ why.push('Only for a building or equipment that lasts 10+ years.'); return k('no'); } return k('good');
      case 'faire': if (purpose !== 3){ why.push('Only pays for Faire wholesale orders.'); return k('no'); } why.push('Within your Faire terms limit.'); return k('good');
      case 'card': if (amt > 15000){ why.push('Too big for a card unless paid off within a month.'); return k('no'); } if (cr != null && cr < 670){ why.push('Needs good personal credit.'); return k('no'); } why.push('Only if paid off in full each month.'); return k('maybe');
      case 'equip': if (purpose !== 5){ why.push('Only for buying equipment.'); return k('no'); } return k('good');
      case 'mca': why.push('Last resort: high cost, daily debits.'); return k('no');
      case 'cash': if (p.cushionAfter != null && p.cushionAfter < 27){ why.push('Would leave about ' + Math.round(p.cushionAfter) + ' days of cash; the typical small business keeps 27.'); return k('no'); } why.push('Only money you won\'t need for six months.'); return k('maybe');
      case 'investor': why.push('Possible any time; weigh the share of future profit.'); return k('maybe');
    }
    return k('maybe');
  }
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
  const PURE = {pmt, maxLoan, rateFor, fixedFee, factorCost, coverage, odds, collatValue, compare, sbaCap};
  if (!W.SSApp || !W.document){ W.SSCapital = PURE; if (typeof module !== 'undefined') module.exports = PURE; return; }

  // ---------- the screen ----------
  const A = W.SSApp, {h} = A;
  const S = () => A.state();
  const usd = n => (n == null || !isFinite(n)) ? '—' : (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US');
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.sb || A.myRole === 'owner');
  const expert = () => A.helpLevel && A.helpLevel() === 'expert';
  const rec = id => W.SSEvidence && W.SSEvidence.findings[id];
  const chips = ids => h('span', {class:'sec-chips'}, ...(ids || []).map(id => { const f = rec(id); return f ? h('a', {class:'chip ' + (['solid','some'].includes(f.grade) ? 'calm' : 'grey'), href:f.url, target:'_blank', rel:'noopener', title:f.src}, (W.SSEvidence.grade[f.grade] || f.grade)) : null; }).filter(Boolean));
  const LR = () => { const s = S(); s.loanready = s.loanready || {}; const m = s.loanready[s.site] = s.loanready[s.site] || {};
    ['ticks','plan','pfs','over','pay'].forEach(k => m[k] = m[k] || {}); m.collat = m.collat || []; return m; };
  const save = () => A.save(true);
  const PURPOSES = [[3,'Stock that sells (inventory)'],[5,'Equipment or fixtures'],[4,'A building or big renovation'],[2,'Paying off costlier debt'],[1,'Working capital for a slow season'],[0,'Covering losses']];

  // What the books say. Cached per render; every number can be typed over (m.over).
  async function storeNumbers(){
    const out = {src:'typed', months:0};
    if (A.books && A.books.compute){
      const y = new Date().getFullYear();
      const pick = async yy => { try { return await A.books.compute(yy, 'all'); } catch (e){ return null; } };
      const now = await pick(y), last = await pick(y - 1);
      const filled = c => c ? c.months.filter(m => m.sales != null).length : 0;
      let c = null, scale = 1;
      if (filled(last) >= 10){ c = last; out.src = 'Tax year ' + (y - 1); }
      else if (filled(now) >= 1){ c = now; scale = 12 / filled(now); out.src = 'Tax year ' + y + ' so far, scaled to 12 months (' + filled(now) + ' months in)'; }
      if (c){
        out.months = filled(c); out.sales = c.salesTotal * scale; out.cogs = c.cogs * scale; out.profit = c.profit * scale; out.interest = c.loanInt * scale; out.dep = (c.depFed + c.demin) * scale;
        out.lines = c.lines; out.draws = c.months.reduce((a, m) => a + (m.draws || 0), 0) * scale; out.inv = c.end ? c.end.v : null; out.c = c;
        out.slowMonth = Math.min.apply(null, c.months.filter(m => m.sales != null).map(m => m.sales));
      }
      out.loans = []; try { const L = await A.books.DB.loans(); out.loans = L.loans.map(l => Object.assign({l}, A.books.loanMath(l, L.pays), {pays:L.pays.filter(p => p.loan_id === l.id)})).filter(x => x.l.kind !== 'owner' && !x.l.closed_on && x.owed > 0.5); } catch (e){}
      out.assets = []; try { out.assets = await A.books.DB.assets(); } catch (e){}
      out.prev = last && filled(last) >= 10 && now && filled(now) ? now : null; out.last = last && filled(last) >= 10 ? last : null; out.now = now;
    }
    return out;
  }
  // Yearly payment for one debt: typed, or the last 12 months of payments, or (Shopify Capital) its share of sales.
  function debtYear(x, m, sales){
    const t = m.pay[x.l.id]; if (t != null && t !== '') return +t * 12;
    const since = A.addDays(A.isoDay(new Date()), -365), recent = x.pays.filter(p => p.paid_on >= since);
    if (recent.length){ const first = recent[0].paid_on, days = Math.max(30, (Date.now() - new Date(first)) / 864e5); return recent.reduce((a, p) => a + +p.amount, 0) * 365 / days; }
    if (x.l.kind === 'capital' && x.l.holdback && sales) return Math.min(x.owed, sales * x.l.holdback / 100);
    return 0;
  }

  async function view(v){
    head(v);
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'Get loan-ready is for the owner: it reads the books and holds the owner\'s own money.'))); return; }
    const m = LR(), wait = h('p', {class:'small muted'}, 'Adding up your books…'); v.append(wait);
    const N = await storeNumbers(); wait.remove();
    const val = (k, def) => m.over[k] != null && m.over[k] !== '' ? +m.over[k] : def;
    const set = (k, x) => { m[k] = x; save(); };
    m.amount = m.amount != null ? m.amount : 25000; m.rate = m.rate != null ? m.rate : r2(D().prime.rate + 2); m.years = m.years != null ? m.years : 5; m.purpose = m.purpose != null ? m.purpose : 3;
    const box = {loan:h('div', {class:'card'}), odds:h('div', {class:'card'}), opts:h('div', {class:'card'})};
    v.append(h('p', {class:'small muted'}, 'From your own books. An estimate to prepare with, not a lending decision: only a lender can say yes. Everything you type here stays on this device.'),
      box.loan, box.odds, box.opts);

    // live numbers used by all three cards
    const C = () => {
      const sales = val('sales', N.sales), profit = val('profit', N.profit), interest = val('interest', N.interest || 0), dep = val('dep', N.dep || 0);
      const debts = (N.loans || []).map(x => ({x, year:debtYear(x, m, sales)}));
      const debtYr = val('debtYear', debts.reduce((a, d) => a + d.year, 0)) + (+m.over.otherDebtYear || 0);
      const pf = m.pfs, living = pf.living != null && pf.living !== '' ? +pf.living : null, otherIncome = ['salary','rental','invest','otheri'].reduce((a, k) => a + (+pf[k] || 0), 0), persDebt = +pf.persdebt || 0;
      const pay = pmt(m.amount, m.rate, m.years);
      const cov = coverage({profit, interest, dep, debtYear:debtYr, newYear:pay * 12, otherIncome, living, persDebt});
      const cf = (S().cashflow || {})[S().site] || {}, bank = cf.bank != null ? +cf.bank : (m.over.cash != null ? +m.over.cash : null);
      const costsDay = sales != null && profit != null ? Math.max(1, (sales - profit) / 365) : null;
      const cushion = bank != null && costsDay ? bank / costsDay : null;
      const covAt = (py, pr) => { const c2 = coverage({profit:pr != null ? pr : profit, interest, dep, debtYear:debtYr, newYear:py, otherIncome, living, persDebt}); return c2.global != null ? Math.min(c2.store, c2.global) : c2.store; };
      const capital = (N.loans || []).filter(x => x.l.kind === 'capital').length + (+m.over.otherAdvances || 0);
      const margin = sales && N.cogs != null ? Math.max(0.05, 1 - val('cogs', N.cogs) / sales) : 0.45;
      // Stress test: coverage if sales fall by `drop` (0.15 = 15%) and the lost sales take their margin with them.
      const stressAt = (py, drop) => sales != null && profit != null ? covAt(py, profit - sales * drop * margin) : null;
      return {sales, profit, interest, dep, debts, debtYr, living, otherIncome, persDebt, pay, cov, bank, cushion, covAt, stressAt, capital, margin};
    };
    const rate = () => { const y = (A.books && A.books.compute && N.c && N.c.rate) || 0.28; return y; };

    // Redraw after the change event finishes: redrawing the box that holds the input inside its own
    // change (fired by blur when focus moves) removes a node the browser is still handling.
    const later = f => setTimeout(f, 0);
    function drawLoan(){
      const sl = (label, key, min, max, step, fmt) => { const r = h('input', {type:'range', min:String(min), max:String(max), step:String(step), value:String(m[key]), 'aria-label':label}), o = h('output', null, fmt(m[key]));
        r.addEventListener('input', () => { m[key] = +r.value; o.textContent = fmt(m[key]); drawOut(); drawOdds(); drawOpts(); }); r.addEventListener('change', save);
        return h('label', {class:'f lr-sl'}, label + ': ', o, r); };
      const out = h('ul', {class:'small lr-out', 'aria-live':'polite'});
      const sel = h('select', {'aria-label':'What the money is for'}, ...PURPOSES.map(([k, t]) => h('option', {value:String(k), selected:m.purpose === k}, t)));
      sel.onchange = () => { set('purpose', +sel.value); drawOdds(); drawOpts(); };
      function drawOut(){
        const c2 = C(), cv = c2.cov, tot = c2.pay * m.years * 12 - m.amount, bestNow = cv.store != null ? Math.min(cv.store, cv.global != null ? cv.global : 9e9) : null;
        const rm = cv.cf / 1.25 - c2.debtYr, rmG = cv.global != null ? cv.gcf / 1.25 - c2.debtYr - c2.persDebt : rm, mostNow = Math.max(0, maxLoan(Math.min(rm, rmG) / 12, m.rate, m.years));
        const tx = rate();
        fill(out, 
          h('li', null, h('b', null, 'Payment: '), usd(c2.pay) + ' a month, ' + usd(c2.pay * 12) + ' a year. Total interest over ' + m.years + ' years: ' + usd(tot) + '.'),
          h('li', null, h('b', null, 'Coverage (DSCR): '), cv.store == null ? 'add your profit under Your numbers to see it.' :
            'store ' + cv.store.toFixed(2) + (cv.global != null ? ', with your household ' + cv.global.toFixed(2) : ' (type household costs in Your personal statement to see the household number)') +
            '. ' + (bestNow >= 1.25 ? 'At or above the 1.25 most lenders look for.' : bestNow >= 1.1 ? 'Meets SBA\'s 1.10 floor for small loans; under the 1.25 most banks want.' : bestNow >= 1 ? 'Covers it, with nothing to spare.' : 'Doesn\'t cover the payments yet.'), chips(['sbasmall2026'])),
          cv.store != null ? h('li', null, h('b', null, 'Most you could borrow at 1.25 coverage: '), usd(mostNow) + ' at ' + m.rate + '% over ' + m.years + ' years' + (mostNow < m.amount ? '. Borrow less, stretch the years, or grow profit first.' : '.')) : null,
          h('li', null, h('b', null, 'Hidden effects: '), 'interest on money used for the business is usually deductible: about ' + usd(tot / m.years) + ' a year, worth roughly ' + usd(tot / m.years * tx) + ' in tax at your ' + Math.round(tx * 100) + '% rate, if the loan is in the business\'s name or traced to business use and you have taxable profit to offset (an estimate; check with your tax preparer). The ' + usd(m.amount / m.years) + ' a year you pay back on the loan itself is never deductible. ' +
            'To pay for itself, what it buys has to earn about ' + usd(c2.pay / c2.margin) + ' a month in extra sales at your ' + Math.round(c2.margin * 100) + '% margin.'),
          c2.stressAt(c2.pay * 12, 0.15) != null ? (() => { const s15 = c2.stressAt(c2.pay * 12, 0.15), s20 = c2.stressAt(c2.pay * 12, 0.2);
            return h('li', null, h('b', null, 'If sales drop: '), 'with sales 15% lower, coverage would be ' + s15.toFixed(2) + '; 20% lower, ' + s20.toFixed(2) + '. ' + (s20 >= 1.1 ? 'Still covered with room to spare.' : s15 >= 1 ? 'Still covered in a bad year, but tight.' : 'A bad year would leave the payment uncovered: borrow less or wait.')); })() : null,
          N.slowMonth != null && isFinite(N.slowMonth) ? h('li', null, h('b', null, 'Slow months: '), 'your slowest month had ' + usd(N.slowMonth) + ' in sales; this payment is ' + Math.round(c2.pay / Math.max(1, N.slowMonth) * 100) + '% of that month.') : null);
      }
      fill(box.loan, h('h2', null, '1. Your loan'),
        h('div', {class:'grid'}, sl('Amount', 'amount', 1000, 350000, 1000, usd), sl('Yearly rate', 'rate', 3, 30, 0.25, x => x + '%'), sl('Years', 'years', 1, 25, 1, x => x + (x === 1 ? ' year' : ' years')),
          h('label', {class:'f'}, 'What it\'s for', sel)), out,
        h('p', {class:'small muted'}, 'Prime was ' + D().prime.rate + '% on ' + A.fmtDate(D().prime.asOf) + '. Credit unions and banks often lend at prime plus a few points; SBA caps its rates (see the compare list).'));
      drawOut();
    }

    // ---------- 2. How likely is a yes? ----------
    function drawOdds(){
      const c = C(), books = (m.ticks.taxes ? 1 : 0) + (m.ticks.current ? 1 : 0) + (m.ticks.statements ? 1 : 0) + (m.ticks.nsf ? 1 : 0);
      const cv = c.covAt(c.pay * 12), collat = collatValue(m.collat);
      const vals = {dscr:c.cov.store == null ? null : cv, credit:m.credit != null && m.credit !== '' ? +m.credit : null, years:m.yearsIn != null && m.yearsIn !== '' ? +m.yearsIn : null,
        collat:m.amount ? collat / m.amount : null, equity:m.equity != null && m.equity !== '' ? +m.equity / 100 : null,
        stress:c.cov.store == null ? null : c.stressAt(c.pay * 12, 0.15), debt:c.capital >= 2 ? 3 : c.capital === 1 ? 2 : c.debtYr > 0 ? 1 : 0, cushion:c.cushion, books, purpose:m.purpose === 4 || m.purpose === 5 ? 3 : m.purpose, relation:m.relation != null ? +m.relation : null};
      const r = odds(vals);
      const ctl = id => {
        const num = (key, ph, max) => { const i = h('input', {type:'number', inputmode:'numeric', min:'0', max:String(max), value:m[key] != null ? m[key] : '', placeholder:ph, 'aria-label':ph, style:'width:7rem'});
          i.addEventListener('change', () => { set(key, i.value === '' ? null : +i.value); later(() => { drawOdds(); drawOpts(); }); }); return i; };
        if (id === 'credit') return num('credit', 'Your score', 850);
        if (id === 'years') return num('yearsIn', 'Years open', 99);
        if (id === 'equity') return h('span', null, num('equity', '% of project', 100), ' % of the project from you');
        if (id === 'relation'){ const s = h('select', {'aria-label':'History with this lender'}, h('option', {value:''}, 'Pick one'), h('option', {value:'2', selected:m.relation === 2}, 'Years, with the store\'s account there'), h('option', {value:'1', selected:m.relation === 1}, 'Some history'), h('option', {value:'0', selected:m.relation === 0}, 'New to them'));
          s.onchange = () => { set('relation', s.value === '' ? null : +s.value); drawOdds(); }; return s; }
        if (id === 'books') return h('span', {class:'row'}, ...[['taxes','Tax returns filed'],['current','Books current this month'],['statements','Bank statements in hand'],['nsf','No overdrafts or bounced payments in 3 months']].map(([k, t]) => { const b = h('input', {type:'checkbox', checked:!!m.ticks[k]}); b.onchange = () => { m.ticks[k] = b.checked; save(); drawOdds(); }; return h('label', {class:'small'}, b, ' ' + t); }));
        if (id === 'collat') return h('a', {href:'#lr-collat', class:'small'}, usd(collat) + ' after the usual discount · edit the list');
        if (id === 'cushion') return h('span', {class:'small muted'}, c.cushion == null ? h('a', {href:'#/cashflow'}, 'Type today\'s bank balance') : Math.round(c.cushion) + ' days of costs in the bank');
        if (id === 'debt') return h('span', {class:'small muted'}, c.capital ? c.capital + ' revenue-based advance' + (c.capital > 1 ? 's' : '') + ' open' : c.debtYr ? usd(c.debtYr) + ' a year in payments' : 'No open debts in Loans and capital');
        if (id === 'dscr') return h('span', {class:'small muted'}, vals.dscr == null ? 'Needs your profit' : vals.dscr.toFixed(2) + ' with this loan' + (c.cov.global != null ? ', counting your household' : '; store only until you type household costs in Your personal statement (lenders count your living costs too)') + (vals.stress != null ? '. With sales 15% lower: ' + vals.stress.toFixed(2) : ''));
        return null;
      };
      const bar = h('div', {class:'lr-gauge', role:'img', 'aria-label':'Estimate: ' + r.band.t}, h('span', {style:'width:' + r.score + '%', class:'lr-g-' + r.band.key}));
      const list = h('ul', {class:'lr-factors'}, ...r.items.map(x => h('li', {class:x.share >= 0.75 ? 'ok' : x.share >= 0.4 ? 'mid' : 'low'},
        h('div', null, h('b', null, x.f.t), ' ', h('span', {class:'small muted'}, '(' + x.f.c + ')'), x.f.src ? chips(x.f.src) : h('span', {class:'chip grey', title:'No published threshold: our estimate'}, 'Rule of thumb')),
        h('div', {class:'small'}, x.label), ctl(x.f.id))));
      const top = r.raise.slice(0, 3).map(x => h('li', null, raiseTip(x, c, vals)));
      fill(box.odds, h('h2', null, '2. How likely is a yes?'),
        h('p', {class:'lr-band'}, h('b', null, r.band.t)), bar,
        h('p', {class:'small'}, r.band.next), r.gates.length ? h('ul', {class:'small warnlist'}, ...r.gates.map(g => h('li', null, g))) : null,
        top.length ? h('div', null, h('h3', null, 'What would raise it most'), h('ol', null, ...top)) : null,
        h('details', {open:!expert()}, h('summary', null, 'The ten things a lender weighs, and where you stand'), list),
        h('p', {class:'small muted'}, 'An estimate built from published SBA rules and common lender practice, weighted by us. It isn\'t a lender\'s model and never a promise; no public model can predict one lender\'s yes. ', h('a', {href:'#/lesson/fivecs'}, 'How lenders judge you')));
    }
    function raiseTip(x, c, vals){
      const id = x.f.id;
      if (id === 'dscr'){ const room = c.cov.cf / 1.25 - c.debtYr; const most = Math.max(0, maxLoan(room / 12, m.rate, m.years));
        return vals.dscr == null ? 'Add your profit (Your numbers) so coverage can be figured.' : 'Coverage: at ' + m.years + ' years, about ' + usd(most) + ' keeps the store at 1.25; or stretch the term, pay off a small debt first, or grow profit.'; }
      if (id === 'credit') return vals.credit == null ? 'Type your credit score (free from most card issuers or your bank).' : 'Credit: pay every card on time and keep balances under about 30% of the limit for a few months; dispute errors.';
      if (id === 'years') return vals.years == null ? 'Type how many years the store has been open.' : 'Time: until you have two tax years, lead with a short plan and more of your own money in the project.';
      if (id === 'collat') return 'Collateral: list what could back it (equipment, stock, savings at the lender). Under $50,000, SBA lenders don\'t require any.';
      if (id === 'equity') return 'Your money in: 10% of the project is SBA\'s floor for a purchase; 20% makes any lender more comfortable.';
      if (id === 'debt') return c.capital ? 'Debt: let the open advance finish (or refinance it) before asking; lenders count it against your cash flow.' : 'Debt: pay down a card or small loan first; 37% of turned-down owners heard "too much debt".';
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
      const rows = compare({amount:m.amount, rate:m.rate, years:m.years, purpose:m.purpose, credit:m.credit, yearsIn:m.yearsIn, citizens:lr.citizens, guarantee:lr.guarantee, onShopify:onShop,
        shopSales, shopFee:lr.shopFee, shopRemit:lr.shopRemit, mcaFactor:lr.mcaFactor, mcaMonths:lr.mcaMonths, inWI:(A.site() || {}).state ? /^(wi|wisconsin)$/i.test((A.site() || {}).state) : null,
        dscrAt:py => c.cov.store == null ? null : c.covAt(py), debt:c.capital ? 2 : 0, cushionAfter:cushAfter});
      const FIT = {good:['calm','Fits'], maybe:['grey','Maybe'], no:['amber','Not a fit']};
      const list = h('div', {class:'lr-opts'}, ...rows.map(r => h('div', {class:'lr-opt lr-fit-' + r.fit.k},
        h('div', {class:'lr-opt-h'}, h('b', null, r.o.ic + ' ' + r.o.t), ' ', h('span', {class:'chip ' + FIT[r.fit.k][0]}, FIT[r.fit.k][1])),
        h('div', {class:'small muted'}, r.o.kind + ' · ' + r.o.speed),
        h('div', {class:'lr-opt-n'}, h('span', null, h('b', null, r.apr == null ? '—' : r.apr.toFixed(1) + '%'), ' a year'), h('span', null, h('b', null, r.monthly == null ? '—' : usd(r.monthly)), ' a month'), h('span', null, h('b', null, r.total == null ? '—' : usd(r.total)), ' total cost')),
        h('details', {class:'small'}, h('summary', null, r.fit.why[0] || r.o.good), h('p', null, r.note + '.'), h('p', null, h('b', null, 'Good: '), r.o.good), h('p', null, h('b', null, 'Watch: '), r.o.watch),
          h('p', null, h('b', null, 'Needs: '), r.o.needs), ...r.fit.why.slice(1).map(w => h('p', null, w)), chips(r.o.src)))));
      const n = (label, key, ph, step) => { const i = h('input', {type:'number', step:step || 'any', min:'0', value:lr[key] != null ? lr[key] : '', placeholder:ph, 'aria-label':label, style:'width:6rem'}); i.onchange = () => { lr[key] = i.value === '' ? null : +i.value; save(); later(drawOpts); }; return h('label', {class:'small'}, label + ' ', i); };
      const yn = (label, key) => { const s = h('select', {'aria-label':label}, h('option', {value:''}, 'Not sure'), h('option', {value:'y', selected:lr[key] === true}, 'Yes'), h('option', {value:'n', selected:lr[key] === false}, 'No')); s.onchange = () => { lr[key] = s.value === '' ? null : s.value === 'y'; save(); drawOpts(); drawOdds(); }; return h('label', {class:'small'}, label + ' ', s); };
      fill(box.opts, h('h2', null, '3. Ways to fund ' + usd(m.amount) + ', compared'),
        h('p', {class:'small'}, 'Ranked for your store: everything that could work, cheapest yearly rate first; what doesn\'t fit goes last, and the chip says how well each fits. Totals cover different lengths, so check the years. Yearly rate (APR) puts fees and interest on one scale; total cost is what you pay beyond the money you got.'),
        list,
        h('details', null, h('summary', null, 'Your real offers (makes the rates exact)'),
          h('div', {class:'row'}, n('Shopify fee %', 'shopFee', '13'), n('Shopify share of sales %', 'shopRemit', '12'), n('Monthly sales through Shopify $', 'shopSales', String(shopSales), '100')),
          h('div', {class:'row'}, n('Cash advance factor', 'mcaFactor', '1.35', '0.01'), n('over months', 'mcaMonths', '8', '1')),
          h('div', {class:'row'}, yn('Every owner a U.S. citizen or national?', 'citizens'), yn('Willing to personally guarantee?', 'guarantee'))),
        h('p', {class:'small muted'}, 'Defaults are published terms and starting guesses (checked ' + A.fmtDate(D().checked) + '); your real offer wins. ', h('a', {href:'#/lesson/fundingpaths'}, 'The true cost of each'), ' · ', h('a', {href:'#/lesson/mca'}, 'Cash advance traps')));
      box.opts.appendChild(h('div', {class:'card lr-find'}, h('h3', null, 'Find a lender (free)'),
        h('p', {class:'small'}, 'Two free, public ways to reach lenders who make loans like these. Downtown Stube isn\'t paid by any lender and recommends none; bring your lender package and compare at least two offers.'),
        h('ul', {class:'small'},
          h('li', null, h('a', {href:'https://www.sba.gov/funding-programs/loans/lender-match', target:'_blank', rel:'noopener'}, 'SBA Lender Match'), ': answer a short form and SBA-approved lenders near you can reply if interested.'),
          h('li', null, h('a', {href:'https://www.sba.gov/sbdc', target:'_blank', rel:'noopener'}, 'Your local Small Business Development Center (SBDC)'), ': free one-on-one help reading offers and getting the package ready.'),
          h('li', null, 'Your own bank or credit union, where the store already has its account: history with a lender counts (factor above).'))));
    }

    drawLoan(); drawOdds(); drawOpts();
    numbersCard(v, N, m, val, () => { drawLoan(); drawOdds(); drawOpts(); });
    collatCard(v, m, () => { drawOdds(); });
    pfsCard(v, m, () => { drawLoan(); drawOdds(); drawOpts(); });
    checkCard(v, m);
    planCard(v, m);
    v.append(h('div', {class:'card'}, h('h2', null, '9. The lender package'),
      h('p', null, 'Profit and loss, balance sheet, debts, coverage, collateral, your plan and (if you tick it) your personal statement, laid out for a loan officer. Print it or save it as a PDF, then add your tax returns.'),
      h('a', {class:'btn', href:'#/loanpack'}, 'Open the lender package')));
  }
  function head(v){ v.append(A.head('Money · ' + ((A.site() || {}).name || ''), 'Get loan-ready', 'How a lender would see the store, what each way of borrowing really costs, and the package that gets a yes.')); }

  // ---------- 4. Your numbers ----------
  function numbersCard(v, N, m, val, redraw){
    const d = h('details', {class:'card', open:!N.c && !expert()});
    const row = (label, key, auto, hint) => { const i = h('input', {type:'number', step:'any', value:m.over[key] != null ? m.over[key] : '', placeholder:auto == null ? 'type it' : String(Math.round(auto)), 'aria-label':label, style:'width:9rem'});
      i.onchange = () => { m.over[key] = i.value === '' ? null : +i.value; A.save(true); redraw(); };
      return h('tr', null, h('td', null, label, hint ? h('div', {class:'small muted'}, hint) : null), h('td', {class:'num'}, auto == null ? '—' : usd(auto)), h('td', null, i)); };
    d.append(h('summary', null, h('h2', {style:'display:inline'}, '4. Your numbers'), h('span', {class:'small muted'}, ' · ' + (N.c ? 'from ' + N.src : 'type them, or fill Tax year'))),
      h('table', {class:'lr-num'}, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'From the books'), h('th', null, 'Use instead'))), h('tbody', null,
        row('Sales, a year', 'sales', N.sales), row('Cost of goods sold, a year', 'cogs', N.cogs), row('Profit before your draws, a year', 'profit', N.profit, 'Schedule C line 31: what the store kept'),
        row('Interest paid, a year', 'interest', N.interest, 'Added back: the payment already includes it'), row('Depreciation, a year', 'dep', N.dep, 'Added back: no cash left the store'),
        row('Loan payments now, a year', 'debtYear', null, 'Leave empty to add up the debts below'), row('Other debt payments, a year', 'otherDebtYear', null, 'Cards, Faire invoices on a plan, anything not in Loans and capital'),
        row('Other cash advances open', 'otherAdvances', null, 'Not Shopify Capital (that one is counted from Loans and capital)'),
        row('Cash in the bank today', 'cash', null, 'Only if Can I pay my bills? has no bank balance'))),
      N.loans && N.loans.length ? h('div', null, h('h3', null, 'Debts from Loans and capital'), h('table', null, h('tbody', null, ...N.loans.map(x => { const i = h('input', {type:'number', step:'any', value:m.pay[x.l.id] != null ? m.pay[x.l.id] : '', placeholder:'auto', 'aria-label':'Monthly payment for ' + x.l.lender, style:'width:7rem'});
        i.onchange = () => { m.pay[x.l.id] = i.value === '' ? null : +i.value; A.save(true); redraw(); };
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
      const ch = () => { r.what = t.value; r.kind = k.value; r.value = +val.value || 0; r.owed = +ow.value || 0; A.save(true); sum.textContent = usd(collatValue(m.collat)); redraw(); };
      [t, k, val, ow].forEach(x => x.addEventListener('change', ch));
      const del = h('button', {class:'linkbtn', type:'button', 'aria-label':'Remove'}, '✕'); del.onclick = () => { m.collat.splice(i, 1); A.save(true); draw(); redraw(); };
      return h('tr', null, h('td', null, t), h('td', null, k), h('td', null, val), h('td', null, ow), h('td', {class:'num small'}, usd(Math.max(0, (+r.value || 0) - (+r.owed || 0)) * (ADV[r.kind] || ADV.other)[0])), h('td', null, del)); })); };
    const sum = h('b', null, usd(collatValue(m.collat)));
    const add = h('button', {class:'btn ghost', type:'button'}, 'Add something'); add.onclick = () => { m.collat.push({kind:'equipment'}); draw(); };
    d.append(h('summary', null, h('h2', {style:'display:inline'}, '5. Collateral'), h('span', {class:'small muted'}, ' · what could back a loan')),
      h('p', {class:'small'}, 'Lenders count collateral at what a quick sale would bring, so they discount it. The discounts here are common starting points, not rules; ask your lender.'),
      h('div', {class:'tablewrap'}, h('table', null, h('thead', null, h('tr', null, ...['What','Kind','Worth','Owed','Lender might count',''].map(x => h('th', null, x)))), tb)), add,
      h('p', null, 'Total a lender might count: ', sum, ' ', chips(['sbacollat'])));
    draw(); v.append(d);
  }
  // ---------- 6. Personal financial statement (this device only) ----------
  function pfsCard(v, m, redraw){
    const P = D().pfs, f = m.pfs, d = h('details', {class:'card'});
    const tot = () => { const a = P.assets.reduce((s, [k]) => s + (+f[k] || 0), 0), l = P.liabs.reduce((s, [k]) => s + (+f[k] || 0), 0); return {a, l, nw:a - l}; };
    const nw = h('p', {class:'small'});
    const showNw = () => { const t = tot(); nw.textContent = 'Assets ' + usd(t.a) + ' − debts ' + usd(t.l) + ' = net worth ' + usd(t.nw) + '.'; };
    const grp = (title, list) => h('fieldset', null, h('legend', null, title), ...list.map(([k, lab]) => { const i = h('input', {type:'number', step:'any', value:f[k] != null ? f[k] : '', 'aria-label':lab, style:'width:9rem'});
      i.onchange = () => { f[k] = i.value === '' ? null : +i.value; A.save(true); showNw(); redraw(); }; return h('label', {class:'f'}, lab, i); }));
    const asOf = h('input', {type:'date', value:f.asOf || '', 'aria-label':'As of'}); asOf.onchange = () => { f.asOf = asOf.value; A.save(true); };
    d.append(h('summary', null, h('h2', {style:'display:inline'}, '6. Your personal financial statement'), h('span', {class:'small muted'}, ' · stays on this device')),
      h('p', {class:'small'}, 'Lenders ask every owner for this (SBA uses Form 413, dated within 90 days). It is yours, not the store\'s: it never leaves this device unless you print it. Household costs and other income here feed the household coverage above.'),
      h('label', {class:'f'}, 'As of ', asOf), h('div', {class:'grid'}, grp('What you own', P.assets), grp('What you owe', P.liabs), grp('Income, a year', P.income), grp('Household, a year', P.yearly), grp('Could come due', P.contingent)), nw,
      h('p', {class:'small muted'}, 'SBA Form 413: ', h('a', {href:'https://www.sba.gov/managing-business/forms/small-business-forms/financial-assistance-forms/personal-financial-statement', target:'_blank', rel:'noopener'}, 'sba.gov')));
    showNw(); v.append(d);
  }
  // ---------- 7. Checklists ----------
  function checkCard(v, m){
    const Ck = D().checks, d = h('details', {class:'card'}), body = h('div');
    const sel = h('select', {'aria-label':'Loan type'}, ...Object.entries(Ck).map(([k, c]) => h('option', {value:k, selected:(m.checkType || 'cu') === k}, c.t)));
    const draw = () => { const k = m.checkType || 'cu', t = m.ticks['c_' + k] = m.ticks['c_' + k] || {}, lines = Ck[k].lines;
      fill(body, h('p', {class:'small'}, lines.filter((_, i) => t[i]).length + ' of ' + lines.length + ' ready'),
        h('ul', {class:'ticklist'}, ...lines.map(([txt, src], i) => { const b = h('input', {type:'checkbox', checked:!!t[i]}); b.onchange = () => { t[i] = b.checked; A.save(true); draw(); };
          return h('li', null, h('label', null, b, ' ' + txt), src ? chips([src]) : null); }))); };
    sel.onchange = () => { m.checkType = sel.value; A.save(true); draw(); };
    d.append(h('summary', null, h('h2', {style:'display:inline'}, '7. What to gather')), h('label', {class:'f'}, 'For ', sel), body,
      h('p', {class:'small muted'}, 'Your lender\'s list wins. ', h('a', {href:'#/lesson/loanmeeting'}, 'What to bring to a loan meeting'), ' · ', h('a', {href:'#/papers'}, 'Business papers')));
    draw(); v.append(d);
  }
  // ---------- 8. Business plan builder ----------
  function planCard(v, m){
    const d = h('details', {class:'card'});
    const done = () => D().plan.filter(p => (m.plan[p.id] || '').trim()).length;
    const cnt = h('span', {class:'small muted'}, ' · ' + done() + ' of ' + D().plan.length + ' filled');
    d.append(h('summary', null, h('h2', {style:'display:inline'}, '8. A short business plan'), cnt),
      h('p', {class:'small'}, 'Nine short answers. Lenders read the first and the last most closely. The numbers come into the package from your books by themselves.'),
      ...D().plan.map(p => { const t = h('textarea', {rows:'3', placeholder:p.eg, 'aria-label':p.t}, m.plan[p.id] || ''); t.addEventListener('change', () => { m.plan[p.id] = t.value; A.save(true); cnt.textContent = ' · ' + done() + ' of ' + D().plan.length + ' filled'; });
        return h('label', {class:'f'}, h('b', null, p.t), h('span', {class:'small muted'}, p.q), t); }),
      h('p', {class:'small muted'}, 'Example text shows in each box until you type. ', chips(['brinckmann2010'])));
    v.append(d);
  }

  // ---------- the lender package (#/loanpack) ----------
  async function pack(v){
    v.append(A.head('Money · ' + ((A.site() || {}).name || ''), 'Lender package', 'Everything a loan officer asks for first, from your books.'));
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'The lender package is for the owner.'))); return; }
    const m = LR(), wait = h('p', {class:'small muted noprint'}, 'Putting the package together…'); v.append(wait);
    const N = await storeNumbers(); wait.remove();
    const val = (k, def) => m.over[k] != null && m.over[k] !== '' ? +m.over[k] : def;
    const site = A.site() || {}, name = site.name || 'The store', today = A.isoDay(new Date());
    const incl = h('input', {type:'checkbox', checked:!!m.packPfs}); incl.onchange = () => { m.packPfs = incl.checked; A.save(true); draw(); };
    const doc = h('div', {class:'lr-pack'});
    v.append(h('div', {class:'card noprint'}, h('p', null, 'Check it, then print or save as PDF (in the print box, pick "Save as PDF"). Add your tax returns and bank statements behind it.'),
      h('label', null, incl, ' Include my personal financial statement'), h('div', {class:'row'}, h('button', {class:'btn', type:'button', onclick:() => W.print()}, 'Print or save as PDF'), h('a', {class:'btn ghost', href:'#/loanready'}, 'Back to Get loan-ready'))), doc);
    const T = (rows, cls) => h('table', {class:cls || ''}, h('tbody', null, ...rows.filter(Boolean).map(r => h('tr', {class:r[2] || ''}, h('td', null, r[0]), h('td', {class:'num'}, r[1])))));
    function draw(){
      const sales = val('sales', N.sales), cogs = val('cogs', N.cogs), profit = val('profit', N.profit), interest = val('interest', N.interest || 0), dep = val('dep', N.dep || 0);
      const debts = (N.loans || []).map(x => ({x, year:debtYear(x, m, sales)}));
      const debtYr = val('debtYear', debts.reduce((a, d) => a + d.year, 0)) + (+m.over.otherDebtYear || 0);
      const pay = pmt(m.amount || 0, m.rate || 0, m.years || 5), f = m.pfs, living = f.living != null && f.living !== '' ? +f.living : null;
      const cov = coverage({profit, interest, dep, debtYear:debtYr, newYear:pay * 12, otherIncome:['salary','rental','invest','otheri'].reduce((a, k) => a + (+f[k] || 0), 0), living, persDebt:+f.persdebt || 0});
      const cf = (S().cashflow || {})[S().site] || {}, cash = cf.bank != null ? +cf.bank : (m.over.cash != null ? +m.over.cash : null);
      const equip = (N.assets || []).filter(a => !a.sold_on).reduce((s, a) => { let acc = 0; const y0 = +String(a.in_service).slice(0, 4), y1 = new Date().getFullYear(); for (let y = y0; y <= y1; y++){ try { acc += A.books.depFor(a, y).fed || 0; } catch (e){} } return s + Math.max(0, (+a.cost * (+a.business_pct || 100) / 100) - acc); }, 0);
      const owed = debts.reduce((a, d) => a + d.x.owed, 0), otherL = +m.over.otherLiab || 0;
      const assets = (cash || 0) + (N.inv || 0) + equip, liab = owed + otherL;
      const lines = N.c ? Object.entries(N.c.lines || {}).filter(([, v2]) => v2).sort((a, b) => b[1] - a[1]) : [];
      const plan = D().plan.filter(p => (m.plan[p.id] || '').trim());
      const P = D().pfs, pa = P.assets.reduce((s, [k]) => s + (+f[k] || 0), 0), pl = P.liabs.reduce((s, [k]) => s + (+f[k] || 0), 0);
      const purpose = (PURPOSES.find(p => p[0] === m.purpose) || [0, ''])[1];
      fill(doc, 
        h('header', {class:'lr-cover'}, h('h1', null, name), h('p', null, 'Loan request package · ' + A.fmtDate(today)),
          h('p', {class:'small'}, 'Prepared by the owner from the store\'s own books (Shopify sales, Tax year, Loans and capital). Not audited or reviewed by an accountant. Tax returns attached separately.')),
        h('section', null, h('h2', null, '1. The request'), T([['Amount', usd(m.amount)], ['For', purpose], ['Term asked', (m.years || 5) + ' years'], ['Payment at ' + m.rate + '%', usd(pay) + ' a month']]),
          (m.plan.ask || '').trim() ? h('p', null, m.plan.ask) : null),
        h('section', null, h('h2', null, '2. Profit and loss'), h('p', {class:'small'}, N.c ? N.src : 'Typed by the owner'),
          T([['Sales', usd(sales)], ['Cost of goods sold', usd(cogs)], ['Gross profit', usd(sales - cogs), 'sub'], ...lines.map(([k, v2]) => ['Expenses: Schedule C line ' + k, usd(v2)]), ['Net profit', usd(profit), 'sub'],
            ['Add back interest', usd(interest)], ['Add back depreciation', usd(dep)], ['Cash flow available for debt', usd(cov.cf), 'sub'], N.draws ? ['Owner draws taken', usd(N.draws)] : null]),
          N.last && N.prev ? h('p', {class:'small'}, 'This year so far: sales ' + usd(N.prev.salesTotal) + ', profit ' + usd(N.prev.profit) + ' (' + N.prev.months.filter(x => x.sales != null).length + ' months).') : null),
        h('section', null, h('h2', null, '3. Balance sheet, ' + A.fmtDate(today)),
          T([['Cash in bank', cash == null ? 'not entered' : usd(cash)], ['Inventory at cost', N.inv == null ? 'not entered' : usd(N.inv)], ['Equipment (cost less tax depreciation)', usd(equip)], ['Total assets', usd(assets), 'sub'],
            ['Loans and advances owed', usd(owed)], otherL ? ['Other debts', usd(otherL)] : null, ['Total liabilities', usd(liab), 'sub'], ['Owner\'s equity', usd(assets - liab), 'sub']])),
        h('section', null, h('h2', null, '4. Debt schedule'), debts.length ? h('div', {class:'lr-scroll'}, h('table', null, h('thead', null, h('tr', null, ...['Lender','Kind','Started','Original','Rate or fee','Owed','Yearly payments'].map(x => h('th', null, x)))),
          h('tbody', null, ...debts.map(d => h('tr', null, h('td', null, d.x.l.lender), h('td', null, d.x.l.kind), h('td', null, A.fmtDate(d.x.l.started)), h('td', {class:'num'}, usd(d.x.l.amount)),
            h('td', null, d.x.l.kind === 'capital' ? usd(d.x.l.fee) + ' fee' + (d.x.l.holdback ? ', ' + d.x.l.holdback + '% of sales' : '') : (+d.x.l.rate || 0) + '%'), h('td', {class:'num'}, usd(d.x.owed)), h('td', {class:'num'}, usd(d.year))))))) : h('p', null, 'No open business debts.')),
        h('section', null, h('h2', null, '5. Debt service coverage'), T([['Cash flow available', usd(cov.cf)], ['Existing payments, a year', usd(debtYr)], ['New loan payments, a year', usd(pay * 12)],
          ['Coverage, the store', cov.store == null ? '—' : cov.store.toFixed(2) + 'x', 'sub'], cov.global != null ? ['Coverage with household income and costs', cov.global.toFixed(2) + 'x', 'sub'] : null])),
        m.collat.length ? h('section', null, h('h2', null, '6. Collateral offered'), h('table', null, h('thead', null, h('tr', null, ...['Item','Kind','Value','Owed on it'].map(x => h('th', null, x)))),
          h('tbody', null, ...m.collat.map(r => h('tr', null, h('td', null, r.what || ''), h('td', null, (D().advance[r.kind] || D().advance.other)[1]), h('td', {class:'num'}, usd(r.value)), h('td', {class:'num'}, usd(r.owed))))))) : null,
        plan.length ? h('section', null, h('h2', null, '7. Business plan'), ...plan.map(p => h('div', null, h('h3', null, p.t), h('p', null, m.plan[p.id])))) : null,
        m.packPfs ? h('section', {class:'lr-pfs'}, h('h2', null, '8. Personal financial statement' + (f.asOf ? ', as of ' + A.fmtDate(f.asOf) : '')),
          T([...P.assets.filter(([k]) => +f[k]).map(([k, l]) => [l, usd(f[k])]), ['Total assets', usd(pa), 'sub'], ...P.liabs.filter(([k]) => +f[k]).map(([k, l]) => [l, usd(f[k])]), ['Total liabilities', usd(pl), 'sub'], ['Net worth', usd(pa - pl), 'sub'],
            ...P.income.filter(([k]) => +f[k]).map(([k, l]) => [l, usd(f[k])]), ...P.contingent.filter(([k]) => +f[k]).map(([k, l]) => ['Contingent: ' + l, usd(f[k])])]),
          h('p', {class:'small'}, 'Signed: ______________________  Date: __________')) : null,
        h('p', {class:'small muted lr-foot'}, 'Made with Downtown Stube. Figures are the owner\'s; please ask for anything missing.'));
    }
    draw();
  }

  A.register({id:'loanready', name:'Get loan-ready', what:'Owner only. How likely a lender would say yes from your own books, a loan calculator with hidden effects, every way to fund it compared, and a lender package to print.', tiers:['owner'],
    views:{loanready:{t:'Get loan-ready', ic:'🏦', render:view, min:'owner'}, loanpack:{t:'Lender package', ic:'📁', render:pack, min:'owner', hidden:true}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && !t.modules.includes('loanready')) t.modules.push('loanready'); });
  W.SSCapital = PURE;
})();
