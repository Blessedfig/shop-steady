// Lender-style money tools (Dan's feedback, Dec 14 2026; data and lessons in lender-data.js):
//   #/spread    Your books, like a lender sees them: each year of the books on one standard sheet, side by side, the
//               ratios a credit analyst works out (DSCR, leverage, liquidity, margins, working capital), and the
//               tie-outs (it balances, it matches the tax return). A tax return or statement can be read by AI
//               (Edge Function doc-import, mode "spread"); a person checks every line before it counts.
//   #/growloan  Grow toward a bigger loan: an amount and a date, and the checkmarks a lender wants at that size, each
//               ticked from the store's own books, register, cash and staff notes, with the date it's on track for.
//   #/aidecide  What AI decides: the written policy for AI calls. Each kind of call climbs suggest -> AI decides, you
//               sign off -> auto-approve inside the policy. The policy check is PLAIN RULES IN CODE, never AI (Christian,
//               Dec 14), so every automatic yes traces to a rule the owner set; anything outside it is an exception
//               with a reason and a name. Every call is logged.
//   Risk check  on every money decision (lib/ripple.js panels: hires, raises, orders, purchases, loans, events...):
//               Low / Medium / High from time in business, the cash cushion after, the share of cash flow it takes,
//               existing coverage and how much sales swing. It describes the business only: no person's traits (ECOA).
// Storage: state.lender and state.ailadder are NOT synced areas, so the owner's figures stay on this device, like
// Get loan-ready. The pure math at the top runs without the app (tests/lender-test.js).
(function(){
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const D = () => W.SSLenderData;
  const num = x => x == null || x === '' || !isFinite(+x) ? null : +x;
  const sum = (...xs) => xs.reduce((a, x) => a + (+x || 0), 0);

  // ---------- pure: time in business ----------
  // Months open from the year (and month, 1-12, if known) the store started, to `today` (a Date).
  function monthsOpen(year, month, today){
    if (!(+year > 1800)) return null;
    const t = today || new Date(), m = +month >= 1 && +month <= 12 ? +month : 1;
    return Math.max(0, (t.getFullYear() - +year) * 12 + (t.getMonth() + 1 - m));
  }
  // The date a store started in year/month reaches `months` open (ISO date, first of that month).
  function dateAt(year, month, months){
    const m0 = (+year) * 12 + ((+month || 1) - 1) + months, y = Math.floor(m0 / 12), mm = m0 % 12 + 1;
    return y + '-' + String(mm).padStart(2, '0') + '-01';
  }

  // ---------- pure: the spread ----------
  // Group Schedule C lines (books.js) into the spread's expense groups.
  function groupLines(lines){
    const g = {payroll:0, occupancy:0, selling:0, admin:0, operating:0, dep:0, interest:0};
    Object.entries(lines || {}).forEach(([l, v]) => { const k = D().groupOf[String(l)] || 'operating'; g[k] += +v || 0; });
    return g;
  }
  // One column of the spread. c: the inputs (any may be null); bal only for the column with a balance sheet.
  //   {sales, cogs, payroll, occupancy, selling, admin, operating, dep, interest, oneTime, personal, draws,
  //    bal:{cash, recv, inv, otherCA, equip, otherA, cards, payables, curDebt, ltDebt, equityTyped},
  //    debtYear (existing loan payments a year), prevSales, returnNet (net profit on the tax return, if read or typed)}
  function spreadCol(c){
    const v = {};
    ['sales','cogs','payroll','occupancy','selling','admin','operating','dep','interest','oneTime','personal','draws'].forEach(k => v[k] = num(c[k]));
    const known = v.sales != null;
    v.gp = known ? v.sales - (v.cogs || 0) : null;
    v.opex = sum(v.payroll, v.occupancy, v.selling, v.admin, v.operating);
    v.ebitda = known ? v.gp - v.opex : null;
    v.net = known ? v.ebitda - (v.dep || 0) - (v.interest || 0) : null;
    v.adjEbitda = known ? v.ebitda + (v.oneTime || 0) + (v.personal || 0) : null;
    // A one-owner store's cash flow for debt: net profit + interest + depreciation + proven add-backs (= adjusted EBITDA).
    v.cf = v.adjEbitda;
    const b = c.bal;
    if (b){
      ['cash','recv','inv','otherCA','equip','otherA','cards','payables','curDebt','ltDebt'].forEach(k => v[k] = num(b[k]));
      v.ca = sum(Math.max(0, v.cash || 0), v.recv, v.inv, v.otherCA);
      v.assets = v.ca + sum(v.equip, v.otherA);
      v.cl = sum(v.cards, v.payables, v.curDebt) + (v.cash < 0 ? -v.cash : 0);
      v.liab = v.cl + (v.ltDebt || 0);
      v.equity = v.assets - v.liab;
      v.equityTyped = num(b.equityTyped);
    }
    const R = {};
    const ds = num(c.debtYear);
    R.dscr = v.cf != null && ds > 0 ? v.cf / ds : null;
    if (b){
      const debt = sum(v.curDebt, v.ltDebt, v.cards);
      R.lev = v.adjEbitda > 0 ? debt / v.adjEbitda : debt > 0 ? Infinity : 0;
      R.dtw = v.equity > 0 ? v.liab / v.equity : v.liab > 0 ? Infinity : 0;
      R.cur = v.cl > 0 ? v.ca / v.cl : null;
      R.quick = v.cl > 0 ? (Math.max(0, v.cash || 0) + (v.recv || 0)) / v.cl : null;
      R.wc = v.ca - v.cl;
      R.invDays = v.cogs > 0 && v.inv != null ? v.inv / v.cogs * 365 : null;
    }
    R.gm = v.sales > 0 ? v.gp / v.sales : null;
    R.nm = v.sales > 0 ? v.net / v.sales : null;
    R.growth = v.sales > 0 && num(c.prevSales) > 0 ? v.sales / c.prevSales - 1 : null;
    // Tie-outs: what an analyst checks before trusting the sheet.
    const ties = [];
    if (b && v.equityTyped != null){
      const diff = v.assets - v.liab - v.equityTyped, tol = Math.max(100, v.assets * 0.01);
      ties.push(Math.abs(diff) <= tol ? {ok:true, t:'Balances: assets equal liabilities plus the equity you entered.'} : {ok:false, t:'Doesn\'t balance by ' + usdS(diff) + ': assets minus liabilities isn\'t the equity on your balance sheet. Something is missing or counted twice.'});
    } else if (b) ties.push({ok:null, t:'Equity is worked out (assets minus liabilities). Add the equity from your balance sheet or return to check it balances.'});
    if (num(c.returnNet) != null && v.net != null){
      const diff = v.net - c.returnNet, tol = Math.max(100, Math.abs(c.returnNet) * 0.02);
      ties.push(Math.abs(diff) <= tol ? {ok:true, t:'Matches the tax return\'s net profit.'} : {ok:false, t:'Net profit is ' + usdS(diff) + ' ' + (diff > 0 ? 'higher' : 'lower') + ' than the tax return says. A lender goes by the return: find the difference first.'});
    }
    return {v, R, ties};
  }
  const usdS = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US');
  // good | ok | bad | null for one ratio value
  function grade(id, x){
    const r = D().ratios.find(q => q.id === id); if (!r || x == null || isNaN(x)) return null;
    if (r.dir === 'up') return x >= r.good ? 'good' : x >= r.ok ? 'ok' : 'bad';
    return x <= r.good ? 'good' : x <= r.ok ? 'ok' : 'bad';
  }
  // Coefficient of variation of monthly sales (how much they swing); null under 6 months.
  function swing(months){
    const xs = (months || []).filter(x => x != null && isFinite(x)); if (xs.length < 6) return null;
    const m = xs.reduce((a, x) => a + x, 0) / xs.length; if (!(m > 0)) return null;
    return Math.sqrt(xs.reduce((a, x) => a + (x - m) * (x - m), 0) / xs.length) / m;
  }

  // ---------- pure: the Risk check ----------
  // p (the store): {months (open), bookMonths (months of books it can read), cash, costsMonth, cfMonth, swing, dscr}
  // d (the decision): {cashNow (one-time), monthly (ongoing cost), gain (what it brings in a month)}
  const step = (rows, x) => rows.find(r => x >= r[0]) || rows[rows.length - 1];
  function riskCheck(p, d){
    const K = D().risk, f = [], miss = [];
    const add = (id, t, row) => f.push({id, t, pts:row[1], why:row[2]});
    if (p.months == null) miss.push('when the store opened'); else add('age', 'Time in business', step(K.age, p.months));
    const net = Math.max(0, (+d.monthly || 0) - (+d.gain || 0)), now = Math.max(0, +d.cashNow || 0);
    if (p.cash == null || !(p.costsMonth > 0)) miss.push('cash in the bank and monthly costs');
    else {
      const days = (p.cash - now - net) / (p.costsMonth / 30);
      add('cushion', 'Cash cushion after', step(K.cushion, days)); f[f.length - 1].days = Math.round(days);
      if (now > 0) add('bite', 'Cash it takes today', step(K.bite, p.cash > 0 ? now / p.cash : 1));
    }
    if (net > 0){
      if (p.cfMonth == null) miss.push('monthly cash flow');
      else add('burden', 'Share of monthly cash flow', p.cfMonth <= 0 ? [0, 25, 'The store has no cash flow to spare right now'] : step(K.burden, net / p.cfMonth));
    }
    if (p.dscr != null) add('cover', 'Loans already owed', step(K.cover, p.dscr));
    if (p.swing != null) add('swing', 'How steady sales are', step(K.swing, p.swing));
    const score = Math.min(100, f.reduce((a, x) => a + x.pts, 0));
    const band = K.bands.find(b => score >= b[0]);
    // How sure: less than a year of the store's own books means the score leans on general numbers.
    const bm = p.bookMonths || 0, confidence = miss.length > 1 || bm < 12 ? 'low' : bm < 24 || miss.length ? 'medium' : 'high';
    const lower = f.filter(x => x.pts > 0).sort((a, b) => b.pts - a.pts).map(x => LOWER[x.id]).filter(Boolean);
    return {score, band:band[1], t:band[2], factors:f, missing:miss, confidence, lower:[...new Set(lower)]};
  }
  const LOWER = {age:'Start smaller and grow it as the store\'s record builds; young stores carry more risk.', cushion:'Keep more cash back: a smaller first step, or wait a month and save toward it.',
    bite:'Spread it out: a smaller first order, a deposit, or vendor terms.', burden:'Lower the monthly cost or raise what it brings in before you commit.', cover:'Pay down a costly debt first, so loan payments have room.', swing:'Time it for your strong months, and keep a cushion for the slow ones.'};
  // What a Ripple decision costs: cash today, monthly cost, monthly gain. r is the kind's calc() result, v its values.
  function exposure(kind, v, r){
    v = v || {}; r = r || {};
    switch (kind){
      case 'raise': return r.y ? {monthly:r.y.total / 12} : null;
      case 'hire': return r.y ? {monthly:r.y.total / 12} : null;
      case 'hours': return r.y ? {monthly:r.y.total / 12, gain:(r.gp || 0) / 12} : null;
      case 'order': return r.out != null ? {cashNow:r.out} : null;
      case 'purchase': return {cashNow:+v.price || 0, monthly:+v.monthly || 0, gain:+v.saves || 0};
      case 'loan': return r.perMonth != null ? {monthly:r.perMonth} : null;
      case 'line': return r.out != null ? {cashNow:r.out, gain:r.gpMo || 0} : null;
      case 'event': return r.costs != null ? {cashNow:r.costs, gain:Math.max(0, r.gp || 0)} : null;
      case 'other': return {cashNow:+v.oneTime || 0, monthly:+v.monthlyCost || 0, gain:+v.monthlyGain || 0};
      default: return null;
    }
  }

  // ---------- pure: growth checkmarks toward a bigger loan ----------
  // p: {amount, by (ISO date), years, rate, today (Date), started:{year, month}, filedYears (returns filed), cf (a year),
  //     debtYear, sales, costsMonth, cash, debt, ebitda, growth (sales, a year), ticks:{...}, evidence:{salesMonths, handoff90, knowhow}}
  function milestones(p){
    const C = W.SSApp && W.SSApp.capital, pay = C ? C.pmt : (a, r, y) => { const n = y * 12, i = r / 1200; return i ? a * i / (1 - Math.pow(1 + i, -n)) : a / n; };
    const tier = D().tiers.find(t => p.amount <= t.max) || D().tiers[D().tiers.length - 1];
    const today = p.today || new Date(), by = p.by ? new Date(p.by + 'T12:00:00') : null;
    const yrsTo = by ? Math.max(0, (by - today) / 3.156e10) : 0, g = p.growth != null ? Math.max(-0.5, Math.min(0.5, p.growth)) : 0;
    const out = [], mk = (id, t, done, have, need, at, how, ev) => out.push({id, t, done:!!done, have, need, at:at || null, onTrack:done || (at && p.by ? at <= p.by : null), how, ev:ev || []});
    const big = p.amount > 350000;
    // 1. time in business
    const mo = p.started ? monthsOpen(p.started.year, p.started.month, today) : null, needMo = 24;
    mk('age', 'Two years open', mo != null && mo >= needMo, mo == null ? 'Start date not set' : Math.floor(mo / 12) + ' yr ' + (mo % 12) + ' mo', '2 years', mo != null && mo < needMo ? dateAt(p.started.year, p.started.month, needMo) : null,
      'Lenders read two tax returns; most closings happen in the first years (BLS).', ['From your start date in Your store, once']);
    // 2. tax returns filed
    const need = big ? 3 : 2, filed = p.filedYears || 0;
    const nextFile = n => { const y = today.getFullYear() + (today.getMonth() >= 3 ? 1 : 0) + (n - 1); return y + '-04-15'; };
    mk('returns', need + ' tax returns filed', filed >= need, filed + ' filed', String(need), filed < need ? nextFile(need - filed) : null, 'Each return is a year a lender can read. File on time; an extension delays the loan too.', ['Tick each filed year below']);
    // 3. cash flow covers the bigger payment at 1.25
    const newYr = pay(p.amount, p.rate, p.years) * 12, needCF = 1.25 * ((p.debtYear || 0) + newYr), cf = p.cf;
    const cfAt = cf != null ? cf * Math.pow(1 + g, yrsTo) : null;
    let cfDate = null;
    if (cf != null && cf < needCF && cf > 0 && g > 0){ const yrs = Math.log(needCF / cf) / Math.log(1 + g); cfDate = isoOf(new Date(today.getTime() + yrs * 3.156e10)); }
    mk('cover', 'Cash flow covers the new payment 1.25 times', cf != null && cf >= needCF, cf == null ? 'Books needed' : usdS(cf) + ' a year', usdS(needCF) + ' a year', cfDate,
      cf != null && cf < needCF ? 'About ' + usdS((needCF - cf) / 12) + ' more cash flow a month' + (cfAt != null && g > 0 ? '. At this year\'s growth you\'d have ' + usdS(cfAt) + ' by your date.' : '. Sales are flat or falling, so it won\'t close on its own.') : 'Covered at today\'s numbers.',
      [p.evidence && p.evidence.salesMonths ? p.evidence.salesMonths + ' months of sales from your register (Shopify)' : 'Sales from your register', 'Cash flow from Tax year']);
    // 4. cushion after the loan's first payments: 60 days of costs
    const needCash = p.costsMonth > 0 ? p.costsMonth * 2 : null;
    mk('cushion', 'Two months of costs in the bank', needCash != null && p.cash != null && p.cash >= needCash, p.cash == null ? 'Bank balance not entered' : usdS(p.cash), needCash == null ? 'Books needed' : usdS(needCash), null,
      'The typical small business keeps about 27 days; lenders read a thin cushion as risk. Set aside a little from each week\'s sales.', ['Bank balance from Can I pay my bills?']);
    // 5. leverage after the loan
    const lev = p.ebitda > 0 ? ((p.debt || 0) + p.amount) / p.ebitda : null;
    mk('lev', 'Debt under 3 years of earnings, with the loan', lev != null && lev <= 3, lev == null ? 'Books needed' : lev.toFixed(1) + 'x', '3x or less (rule of thumb)', null, 'Pay down costly debt first, or grow earnings, before a bigger loan.', ['Debts from Loans and capital']);
    // 6. records a lender trusts
    const t = p.ticks || {}, rec = ['current','statements','nsf'].filter(k => t[k]).length;
    mk('records', 'Books current, statements in hand, no overdrafts in 12 months', rec === 3, rec + ' of 3', '3 of 3', null, 'Close the books each month, keep 12 months of bank statements, and keep the account above zero.', ['Tick below as each is true']);
    // 7. structure the size asks for
    const sk = big ? ['entity','account','ein','annual','cpa'] : p.amount > 50000 ? ['entity','account','ein','plan'] : ['account','ein'];
    const sDone = sk.filter(k => t[k]).length;
    mk('structure', 'Set up the way lenders expect at this size', sDone === sk.length, sDone + ' of ' + sk.length, sk.length + ' of ' + sk.length, null, tier.asks.join(' · '), ['Tick below']);
    // 8. runs well without you: proof from the staff side
    const ev = p.evidence || {}, runs = (ev.handoff90 || 0) >= 20 && (ev.knowhow || 0) >= 10;
    mk('runs', 'Proof the store runs well without you', runs, (ev.handoff90 || 0) + ' shift notes in 90 days, ' + (ev.knowhow || 0) + ' how-we-do-it entries', '20 shift notes, 10 how-to entries', null,
      'A lender weighs who runs it if you\'re sick. Staff shift notes and written how-tos show the store doesn\'t depend on one person.', ['Shift handover notes', 'Teach your store']);
    return {tier, list:out, done:out.filter(x => x.done).length, newYr, needCF};
  }
  function isoOf(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  // ---------- pure: the AI sign-off ladder (plain rules, no AI) ----------
  const kindOf = id => D().kinds.find(k => k.id === id);
  function policyFor(L, id){ const k = kindOf(id); return Object.assign({}, k ? k.def : {mode:'signoff', need:20, rate:95}, (L.policy || {})[id] || {}); }
  // The last `n` sign-offs of a kind: how many, and the share where the person agreed with the AI's call.
  function stats(L, id, n){
    const hx = ((L.hist || {})[id] || []).slice(-(n || 20)); const agree = hx.filter(x => x.agreed).length;
    return {count:((L.hist || {})[id] || []).length, last:hx.length, agree, rate:hx.length ? agree / hx.length * 100 : null};
  }
  // Ready for auto: enough sign-offs overall and the recent agreement at or above the policy's rate.
  function ready(L, id){
    const k = kindOf(id), p = policyFor(L, id), s = stats(L, id, Math.max(10, p.need || 20));
    if (k && k.lockAuto) return {ok:false, why:k.lockAuto};
    if (s.count < (p.need || 0)) return {ok:false, why:(p.need - s.count) + ' more sign-offs before auto (' + s.count + ' of ' + p.need + ')'};
    if (s.rate != null && s.rate < (p.rate || 95)) return {ok:false, why:'You agreed with ' + Math.round(s.rate) + '% of the last ' + s.last + '; auto needs ' + (p.rate || 95) + '%'};
    return {ok:true, why:'Ready: ' + s.count + ' sign-offs, ' + (s.rate == null ? 0 : Math.round(s.rate)) + '% agreed'};
  }
  // The policy check for one AI call. item: {amount}. Plain rules, in this order:
  //   over the hard cap -> outside policy (accepting it is an exception with a reason)
  //   mode auto, ready, within the limit -> approved automatically
  //   otherwise -> waits for a person's sign-off (or, mode suggest, a person's decision)
  function check(L, id, item){
    const k = kindOf(id), p = policyFor(L, id), amt = num(item && item.amount);
    if (p.cap != null && amt != null && amt > p.cap) return {auto:false, outside:true, why:'Over your hard cap of ' + unitTxt(k, p.cap) + ': outside your policy. Accepting it is an exception; say why.'};
    if (p.mode !== 'auto') return {auto:false, why:p.mode === 'suggest' ? 'Your policy: AI suggests, you decide.' : 'Your policy: AI decides, you sign off.'};
    if (k && k.lockAuto) return {auto:false, why:k.lockAuto};
    const rd = ready(L, id); if (!rd.ok) return {auto:false, why:rd.why};
    if (p.limit != null && amt != null && amt > p.limit) return {auto:false, why:'Over your auto limit of ' + unitTxt(k, p.limit) + ': waits for your sign-off.'};
    if (p.limit != null && amt == null && k && k.unit) return {auto:false, why:'No amount to check against your limit: waits for your sign-off.'};
    return {auto:true, why:'Inside your policy: ' + (p.limit != null ? 'up to ' + unitTxt(k, p.limit) + ', ' : '') + 'auto-approve is on.'};
  }
  const unitTxt = (k, x) => k && k.unit === '$' ? usdS(x) : k && k.unit ? x + ' ' + k.unit : String(x);
  // Record a call's outcome. A change after an automatic yes drops the kind back to sign-off (logged).
  function record(L, id, o){
    L.hist = L.hist || {}; L.log = L.log || []; L.policy = L.policy || {};
    const at = o.at || new Date().toISOString();
    if (o.auto == null || !o.auto){ (L.hist[id] = L.hist[id] || []).push({at, agreed:!!o.agreed}); if (L.hist[id].length > 200) L.hist[id] = L.hist[id].slice(-200); }
    L.log.unshift({at, kind:id, what:String(o.what || '').slice(0, 140), res:o.auto ? 'auto' : o.exception ? 'exception' : o.agreed ? 'signed' : 'changed', reason:o.reason || '', by:o.by || ''});
    if (o.undone){ const p = L.policy[id] = Object.assign(policyFor(L, id), L.policy[id] || {}); if (p.mode === 'auto'){ p.mode = 'signoff'; L.log.unshift({at, kind:id, what:'Moved back to sign-off: a call made automatically was changed', res:'demoted', reason:'', by:o.by || ''}); } }
    if (L.log.length > 500) L.log.length = 500;
    return L;
  }
  // The written policy in plain words: what a person reads and what an auditor checks against.
  function policyText(L){
    return D().kinds.map(k => { const p = policyFor(L, k.id);
      const md = D().modes[p.mode]; let s = k.t + ': ' + (md.startsWith('AI') ? md : md.charAt(0).toLowerCase() + md.slice(1));
      if (p.mode === 'auto') s += p.limit != null ? ', up to ' + unitTxt(k, p.limit) + ' each' : '';
      if (p.cap != null) s += '; never over ' + unitTxt(k, p.cap) + ' without a written reason';
      if (!k.lockAuto) s += '. Auto only after ' + p.need + ' sign-offs at ' + p.rate + '% agreement'; else s += '. ' + k.lockAuto.replace(/\.$/, '');
      return s + '.'; });
  }


  // ---------- pure: pay off, consolidate or wait (Christian, Dec 14: "walk me through ... consolidation of loans at some
  // point or ... when I completely pay off my current debt"; "maybe doing something counterproductive that is an easy fix") ----------
  // Months and total interest to pay off `owed` at `apr`% with `pay` a month (null when the payment never covers the interest).
  function payoff(owed, apr, pay){
    let b = +owed || 0, n = 0, int = 0; const i = (+apr || 0) / 1200;
    if (b <= 0) return {months:0, interest:0};
    if (!(pay > b * i)) return {months:null, interest:null};
    while (b > 0.005 && n < 600){ const it = b * i; int += it; b = b + it - pay; n++; }
    return {months:n, interest:int};
  }
  // debts: [{id, name, kind ('capital' fixed fee | 'loan' | 'line' | 'card' | 'terms'), owed, apr, pay (a month)}]
  // o: {cash, costsMonth, newRate, newYears, newFeePct, accountSeparate}
  function debtPlan(debts, o){
    o = o || {};
    const live = (debts || []).filter(d => d.owed > 0.5);
    // A fixed-fee advance's fee is owed whatever you do, so paying it off sooner saves nothing: its cost from here is 0%.
    const costNow = d => d.kind === 'capital' || d.kind === 'terms' ? 0 : +d.apr || 0;
    const order = live.slice().sort((a, b) => costNow(b) - costNow(a) || a.owed - b.owed).map(d => ({d, rate:costNow(d)}));
    const nowMonthly = live.reduce((a, d) => a + (+d.pay || 0), 0), owed = live.reduce((a, d) => a + d.owed, 0);
    const nowInt = live.reduce((a, d) => { if (costNow(d) === 0) return a; const p = payoff(d.owed, d.apr, d.pay); return p.interest == null ? Infinity : a + p.interest; }, 0);
    const longest = live.reduce((a, d) => { const p = d.kind === 'capital' || d.kind === 'terms' ? {months:d.pay ? Math.ceil(d.owed / d.pay) : null} : payoff(d.owed, d.apr, d.pay); return Math.max(a, p.months == null ? Infinity : p.months); }, 0);
    // Consolidating only the debts that cost interest; fixed fees and vendor terms stay as they are.
    const pool = live.filter(d => costNow(d) > 0), poolOwed = pool.reduce((a, d) => a + d.owed, 0);
    const pr = +o.newRate || 0, yrs = +o.newYears || 5, fee = poolOwed * (+o.newFeePct || 0) / 100, n = yrs * 12, ii = pr / 1200;
    const newPay = poolOwed ? (ii ? (poolOwed + fee) * ii / (1 - Math.pow(1 + ii, -n)) : (poolOwed + fee) / n) : 0;
    const newInt = poolOwed ? newPay * n - poolOwed : 0;
    const poolInt = pool.reduce((a, d) => { const p = payoff(d.owed, d.apr, d.pay); return p.interest == null ? Infinity : a + p.interest; }, 0);
    const poolPay = pool.reduce((a, d) => a + (+d.pay || 0), 0);
    const avg = poolOwed ? pool.reduce((a, d) => a + d.owed * d.apr, 0) / poolOwed : 0;
    const under = pool.filter(d => payoff(d.owed, d.apr, d.pay).months == null);
    let verdict, why;
    if (under.length){ const d = under[0]; verdict = 'pay'; why = 'The payment on ' + d.name + ' (' + usdS(d.pay) + ' a month) doesn\'t cover its interest (' + usdS(d.owed * d.apr / 1200) + ' a month), so the balance grows. Fix that first: pay at least ' + usdS(d.owed * d.apr / 1200 + d.owed * 0.01) + ' a month, or move it to a lower rate.'; }
    else if (!live.length){ verdict = 'none'; why = 'No open business debts. Keep it that way unless a loan clearly pays for itself.'; }
    else if (!pool.length){ verdict = 'wait'; why = 'What you owe is a fixed fee or vendor terms: the cost is already set, so a new loan would only add interest. Pay them down as planned; borrow fresh later, after they\'re paid.'; }
    else if (longest <= 6){ verdict = 'wait'; why = 'Everything is paid off within about ' + longest + ' months. A new loan\'s fees and paperwork cost more than the little interest left.'; }
    else if (pr < avg - 2 && newInt + fee < poolInt){ verdict = 'consolidate'; why = 'One loan at ' + pr + '% instead of an average of ' + Math.round(avg * 10) / 10 + '% saves about ' + usdS(poolInt - newInt - fee) + ' in interest' + (newPay < poolPay ? ' and lowers the monthly payment by ' + usdS(poolPay - newPay) : '') + '.'; }
    else if (newPay < poolPay && !(newInt + fee < poolInt)){ verdict = 'maybe'; why = 'A longer loan lowers the payment by ' + usdS(poolPay - newPay) + ' a month but costs ' + usdS(newInt + fee - poolInt) + ' more in interest. Worth it only if the monthly room is what you need right now.'; }
    else { verdict = 'pay'; why = 'Your current rates are about as good as a new loan. Put extra money on the top debt in the list below.'; }
    // Easy fixes: things that cost money for no reason, each from the numbers above.
    const fixes = under.map(d => ({id:'under', t:'Pay more than the minimum on ' + d.name, why:'At ' + d.apr + '% the minimum barely touches the balance. Every extra dollar here saves ' + d.apr + ' cents a year.'}));
    const cards = live.filter(d => d.kind === 'card'), cardOwed = cards.reduce((a, d) => a + d.owed, 0);
    if (cardOwed > 0 && o.cash != null && o.costsMonth > 0 && o.cash - cardOwed >= o.costsMonth * 1.5) fixes.push({id:'cardcash', t:'Pay the card balance from cash', why:'You carry ' + usdS(cardOwed) + ' on cards at about ' + Math.round(cards[0].apr) + '% while the bank still holds more than six weeks of costs after paying it. Cash earns almost nothing; the card costs about ' + usdS(cardOwed * (cards[0].apr || 0) / 100) + ' a year.'});
    const caps = live.filter(d => d.kind === 'capital');
    if (caps.length >= 2) fixes.push({id:'stack', t:'Don\'t take another advance until these are paid', why:'Two advances at once (stacking) is a stop sign for most lenders and squeezes every sale.'});
    else if (caps.length) fixes.push({id:'capearly', t:'Paying the advance early saves nothing', why:'Its fee is fixed. Put spare cash on anything that charges interest first, or keep it as cushion.'});
    if (order.length >= 2 && order[0].rate > order[order.length - 1].rate + 3) fixes.push({id:'order', t:'Extra money goes to ' + order[0].d.name + ' first', why:'It costs ' + order[0].rate + '% a year, the most of anything you owe. Pay the minimum on the rest (highest rate first saves the most interest).'});
    if (o.cash != null && o.costsMonth > 0 && o.cash < o.costsMonth && pool.length) fixes.push({id:'cushion', t:'Build a cushion before paying extra on loans', why:'Under a month of costs in the bank. One slow month would push the next bill onto a card at 20% or more.'});
    if (o.accountSeparate === false) fixes.push({id:'separate', t:'Pay store debts from the store\'s own account', why:'Paying from a personal account muddies the books a lender reads and builds no business credit.'});
    fixes.push({id:'terms', t:'Use vendor terms before a card', why:'Net-30 or net-60 terms (Faire, publishers) are free money for a month or two; a card costs interest from the statement date.'});
    fixes.push({id:'shop', t:'Ask for a soft check before you apply', why:'Prequalification usually uses a soft credit check that doesn\'t touch your score. Each full application is a hard inquiry, so apply only where the prequalified offer is worth it.'});
    return {order, verdict, why, nowMonthly, owed, nowInt, newPay, newInt, fee, pool, poolOwed, poolPay, poolInt, avg, longest, fixes};
  }

  const PURE = {payoff, debtPlan, monthsOpen, dateAt, groupLines, spreadCol, grade, swing, riskCheck, exposure, milestones, policyFor, stats, ready, check, record, policyText};
  if (!W.SSApp || !W.document){ W.SSLender = PURE; if (typeof module !== 'undefined') module.exports = PURE; return; }

  // ======================================================================================================
  // the screens
  const A = W.SSApp, {h} = A;
  const S = () => A.state();
  const usd = n => n == null || !isFinite(n) ? '—' : usdS(n);
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.sb || A.myRole === 'owner');
  const LS = () => { const s = S(); s.lender = s.lender || {}; const m = s.lender[s.site] = s.lender[s.site] || {};
    ['docs','adj','bal','ticks','filed','grow'].forEach(k => m[k] = m[k] || {}); return m; };
  const LL = () => { const s = S(); return s.ailadder = s.ailadder || {policy:{}, hist:{}, log:[]}; };
  const save = () => A.save(true);
  const src = id => { const x = D().sources[id]; return x ? h('a', {class:'chip grey', href:x[1], target:'_blank', rel:'noopener', title:x[0]}, 'Source') : null; };
  const thumb = () => h('span', {class:'chip grey', title:'No rule sets this level; it is a common one.'}, 'Rule of thumb');
  const me = () => (A.me ? A.me() : '') || 'owner';

  // When the store opened: the year from Your store, once (facts); the month kept here.
  function started(){
    const y = A.facts && A.facts.get ? num(A.facts.get('business.year_started')) : null, m = LS().openMonth;
    return y ? {year:y, month:m || null} : null;
  }
  function yearsOpen(){ const st = started(); if (!st) return null; const mo = monthsOpen(st.year, st.month || 7, new Date()); return mo == null ? null : mo / 12; }

  // The store's numbers, from the same place Get loan-ready reads them. Cached a minute (Risk check redraws on every slider).
  let prof = null, profAt = 0;
  async function profile(force){
    if (!force && prof && Date.now() - profAt < 60000) return prof;
    const out = {};
    const st = started(); out.started = st; out.months = st ? monthsOpen(st.year, st.month || 7, new Date()) : null;
    const C = A.capital;
    if (C && C.storeNumbers){
      const N = await C.storeNumbers(); out.N = N;
      const ms = N.c ? N.c.months.filter(m => m.sales != null).map(m => m.sales) : [];
      out.bookMonths = (N.last ? 12 : 0) + (N.now ? N.now.months.filter(m => m.sales != null).length : 0);
      out.swing = swing(ms);
      if (N.sales != null && N.profit != null){
        out.costsMonth = Math.max(1, (N.sales - N.profit) / 12);
        out.cfYear = N.profit + (N.interest || 0) + (N.dep || 0); out.cfMonth = out.cfYear / 12;
      }
      const lm = (S().loanready || {})[S().site] || {pay:{}};
      out.debtYear = (N.loans || []).reduce((a, x) => a + C.debtYear(x, Object.assign({pay:{}}, lm), N.sales), 0);
      out.debt = (N.loans || []).reduce((a, x) => a + x.owed, 0);
      out.dscr = out.debtYear > 0 && out.cfYear != null ? out.cfYear / out.debtYear : null;
    }
    const cf = (S().cashflow || {})[S().site] || {};
    out.cash = cf.bank != null && cf.bank !== '' ? +cf.bank : null;
    out.cards = (cf.accounts || []).filter(a => a.kind === 'card' || a.kind === 'credit').reduce((a, x) => a + (+x.balance || 0), 0);
    prof = out; profAt = Date.now(); return out;
  }

  // ---------- Risk check element (Ripple panels and anywhere else) ----------
  const BANDCLS = {low:'calm', medium:'amber', high:'red'};
  function riskBox(p, d, title){
    const r = riskCheck(p, d);
    const box = h('div', {class:'rp-proof lr-risk', 'data-risk':r.band},
      h('h4', null, (title || 'Risk check for your store') + ': ', h('span', {class:'chip ' + (BANDCLS[r.band] || 'grey')}, r.t)),
      h('ul', {class:'small'}, ...r.factors.map(x => h('li', null, h('b', null, x.t + ': '), x.why + (x.id === 'cushion' && x.days != null ? ' (about ' + Math.max(0, x.days) + ' days)' : '')))),
      r.lower.length && r.band !== 'low' ? h('p', {class:'small'}, h('b', null, 'What would lower it: '), r.lower[0]) : null,
      h('p', {class:'small muted'}, 'How sure: ' + r.confidence + (r.confidence !== 'high' ? ((p.bookMonths || 0) < 12 ? ' (under a year of your own books, so it leans on general numbers)' : '') : '') +
        (r.missing.length ? '. Missing: ' + r.missing.join(', ') + '.' : '.') + ' It reads the business only: never a person\'s traits.'),
      r.missing.includes('when the store opened') ? h('p', {class:'small'}, h('a', {href:'#/spread'}, 'Set when the store opened')) : null);
    return box;
  }
  // The hook lib/ripple.js calls after each redraw: returns an element (filled once the store's numbers are in).
  function rippleRisk(kind, v, r){
    if (!isOwner()) return null;
    const d = exposure(kind, v, r); if (!d) return null;
    const slot = h('div');
    profile().then(p => { slot.replaceChildren(riskBox(p, d)); }).catch(() => {});
    return slot;
  }
  if (W.Ripple && W.Ripple.use) W.Ripple.use({riskCheck:rippleRisk});

  // ---------- #/spread: Your books, like a lender ----------
  async function spreadView(v){
    v.append(A.head('Money · ' + ((A.site() || {}).name || ''), 'Your books, like a lender', 'Every year on the standard sheet a lender uses, side by side, with the ratios they work out.'));
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'This is for the owner: it reads the books.'))); return; }
    const m = LS(), wait = h('p', {class:'small muted'}, 'Spreading your books…'); v.append(wait);
    const P = await profile(true); wait.remove();
    v.append(h('p', {class:'small muted'}, 'From your own books (Tax year, Loans, Can I pay my bills?). Any number can be typed over. Everything here stays on this device.'));
    v.append(openedCard(null));
    const y = new Date().getFullYear(), years = [y - 2, y - 1, y];
    const comp = {};
    for (const yy of years){ try { comp[yy] = A.books && A.books.compute ? await A.books.compute(yy, 'all') : null; } catch (e){ comp[yy] = null; } }
    const filled = c => c ? c.months.filter(x => x.sales != null).length : 0;
    let cols = [];
    const recols = () => { cols = years.filter(yy => filled(comp[yy]) >= (yy === y ? 1 : 10) || (m.docs[yy] && m.docs[yy].sales != null)); };
    recols();
    const box = h('div', {class:'card', id:'sp-sheet'}), ratiosBox = h('div', {class:'card', id:'sp-ratios'}), tieBox = h('div', {class:'card', id:'sp-ties'});
    v.append(box, ratiosBox, tieBox);
    function colInputs(yy, prevSales){
      const c = comp[yy], doc = m.docs[yy] || {}, adj = m.adj[yy] || {}, scale = yy === y && filled(c) ? 12 / filled(c) : 1;
      const g = c ? groupLines(c.lines) : {};
      const pick = (k, books) => doc[k] != null ? doc[k] : books;
      const o = {sales:pick('sales', c ? c.salesTotal * scale : null), cogs:pick('cogs', c ? c.cogs * scale : null), dep:pick('dep', c ? (g.dep || 0) * scale : null), interest:pick('interest', c ? (g.interest || 0) * scale : null),
        oneTime:adj.oneTime, personal:adj.personal, draws:pick('draws', c ? c.months.reduce((a, x) => a + (x.draws || 0), 0) * scale : null), prevSales, returnNet:doc.net, debtYear:P.debtYear};
      ['payroll','occupancy','selling','admin','operating'].forEach(k => o[k] = pick(k, c ? (g[k] || 0) * scale : null));
      if (yy === y){
        const N = P.N || {}, b = m.bal, bv = k => b[k] != null && b[k] !== '' ? +b[k] : null;
        const owed = P.debt || 0, cur = Math.min(owed, P.debtYear || 0);
        o.bal = {cash:bv('cash') != null ? bv('cash') : P.cash, recv:bv('recv'), inv:bv('inv') != null ? bv('inv') : N.inv, otherCA:bv('otherCA'), equip:bv('equip') != null ? bv('equip') : equipNow(N), otherA:bv('otherA'),
          cards:bv('cards') != null ? bv('cards') : P.cards || 0, payables:bv('payables'), curDebt:bv('curDebt') != null ? bv('curDebt') : cur, ltDebt:bv('ltDebt') != null ? bv('ltDebt') : Math.max(0, owed - cur), equityTyped:bv('equityTyped') != null ? bv('equityTyped') : doc.equityTyped};
      }
      o.label = yy === y ? yy + ' so far' + (scale !== 1 ? ', as a full year' : '') : String(yy);
      o.from = doc.sales != null ? 'From your ' + (D().docKinds[m.docKind && m.docKind[yy]] || 'document') + ', checked by you' : 'From your books';
      return o;
    }
    function draw(){
      let prev = null; const S2 = cols.map(yy => { const ci = colInputs(yy, prev); const sp = spreadCol(ci); prev = sp.v.sales; return {yy, ci, sp}; });
      if (!S2.length){ box.replaceChildren(h('h2', null, 'The spread'), h('p', null, 'No year has enough of the books yet. Fill in Tax year (sales and expenses by month), or add a tax return below and AI will read it.'), h('a', {class:'btn', href:'#/books'}, 'Open Tax year')); ratiosBox.replaceChildren(); tieBox.replaceChildren(); return; }
      const last = S2[S2.length - 1];
      const head = h('tr', null, h('th', null, ''), ...S2.map(c => h('th', {class:'num'}, c.ci.label)));
      const rows = [], adjRow = (k) => S2.map(c => { if (c.yy !== last.yy && !m.adj[c.yy]) m.adj[c.yy] = {}; const i = h('input', {type:'number', inputmode:'decimal', class:'sp-in', value:(m.adj[c.yy] || {})[k] != null ? m.adj[c.yy][k] : '', placeholder:'0', 'aria-label':(k === 'oneTime' ? 'One-time costs ' : 'Personal costs ') + c.yy});
        i.addEventListener('change', () => { (m.adj[c.yy] = m.adj[c.yy] || {})[k] = num(i.value); save(); later(draw); }); return h('td', {class:'num'}, i); });
      D().income.forEach(([k, t, kind]) => {
        if (k === 'oneTime' || k === 'personal'){ rows.push(h('tr', null, h('td', null, t), ...adjRow(k))); return; }
        rows.push(h('tr', {class:kind === 'sub' ? 'sub' : ''}, h('td', null, t), ...S2.map(c => h('td', {class:'num'}, usd(c.sp.v[k])))));
      });
      const balRows = D().balance.map(([k, t, kind]) => {
        const val = last.sp.v[k];
        if (kind === 'in'){ const i = h('input', {type:'number', inputmode:'decimal', class:'sp-in', value:m.bal[k] != null && m.bal[k] !== '' ? m.bal[k] : '', placeholder:val == null ? '—' : String(Math.round(val)), 'aria-label':t});
          i.addEventListener('change', () => { m.bal[k] = i.value === '' ? null : +i.value; save(); later(draw); }); return h('tr', null, h('td', null, t), h('td', {class:'num'}, i)); }
        return h('tr', {class:'sub'}, h('td', null, t), h('td', {class:'num'}, usd(val)));
      });
      const eqIn = h('input', {type:'number', inputmode:'decimal', class:'sp-in', value:m.bal.equityTyped != null ? m.bal.equityTyped : '', placeholder:'e.g. 39000', 'aria-label':'Equity from your balance sheet'});
      eqIn.addEventListener('change', () => { m.bal.equityTyped = eqIn.value === '' ? null : +eqIn.value; save(); later(draw); });
      refill(box, h('h2', null, 'The spread'),
        h('p', {class:'small'}, 'Each year on the same lines, the way a credit analyst lays them out. ' + S2.map(c => c.ci.label + ': ' + c.ci.from.charAt(0).toLowerCase() + c.ci.from.slice(1)).join(' · ') + '.'),
        h('div', {class:'lr-scroll'}, h('table', {class:'sp-table'}, h('thead', null, head), h('tbody', null, ...rows))),
        h('p', {class:'small muted'}, 'Add-backs count only with proof a lender can see (an invoice for the one-time repair, statements for personal costs).'),
        h('h3', null, 'Balance sheet, today'),
        h('div', {class:'lr-scroll'}, h('table', {class:'sp-table'}, h('tbody', null, ...balRows, h('tr', null, h('td', null, 'Equity on your balance sheet or return (to check it balances)'), h('td', {class:'num'}, eqIn))))));
      // ratios
      const fmt = (r, x) => x == null || isNaN(x) ? '—' : !isFinite(x) ? 'no earnings' : r.fmt === '%' ? Math.round(x * 1000) / 10 + '%' : r.fmt === '$' ? usd(x) : r.fmt === 'd' ? Math.round(x) + ' days' : x.toFixed(2) + 'x';
      const GR = {good:['calm','Good'], ok:['amber','Watch'], bad:['red','Weak']};
      refill(ratiosBox, h('h2', null, 'What a lender works out'),
        h('p', {class:'small'}, 'The ratios a credit memo rests on, for each year. ' + (P.debtYear ? 'Coverage uses your current loan payments (' + usd(P.debtYear) + ' a year).' : 'No loan payments found, so coverage shows once you have debt (see Get loan-ready to test a new loan).')),
        h('ul', {class:'sp-ratios'}, ...D().ratios.map(r => h('li', null,
          h('div', null, h('b', null, r.t), ' ', r.thumb ? thumb() : src(r.src)),
          h('div', {class:'sp-vals'}, ...(S2.some(c => c.sp.R[r.id] != null) ? S2.filter(c => c.sp.R[r.id] != null) : [S2[S2.length - 1]]).map(c => { const x = c.sp.R[r.id], gr = grade(r.id, x); return h('span', {class:'sp-val'}, h('span', {class:'small muted'}, c.ci.label + ' '), h('b', null, fmt(r, x)), gr ? h('span', {class:'chip ' + GR[gr][0]}, GR[gr][1]) : null); })),
          h('div', {class:'small muted'}, r.what)))));
      const ties = S2.flatMap(c => c.sp.ties.map(t => Object.assign({yy:c.ci.label}, t)));
      const bad = ties.filter(t => t.ok === false);
      refill(tieBox, h('h2', null, bad.length ? 'Doesn\'t tie out yet (' + bad.length + ')' : 'Does it tie out?'),
        h('ul', {class:'small'}, ...ties.map(t => h('li', null, (t.ok === true ? '✅ ' : t.ok === false ? '⚠️ ' : '○ ') + t.yy + ': ' + t.t))),
        !ties.some(t => /tax return/.test(t.t)) ? h('p', {class:'small'}, 'Add a tax return below to check the books against it.') : null,
        h('div', {class:'row'}, h('button', {class:'btn ghost', type:'button', onclick:() => W.print()}, 'Print the spread'), h('a', {class:'btn ghost', href:'#/loanready'}, 'Get loan-ready'), h('a', {class:'btn ghost', href:'#/growloan'}, 'Grow toward a bigger loan')));
    }
    draw();
    v.append(readCard(years, () => { recols(); draw(); }));
    v.append(h('div', {class:'card'}, h('h2', null, 'What the score leaves out, on purpose'),
      h('p', {class:'small'}, 'US fair-lending law (the Equal Credit Opportunity Act and Regulation B) bars lenders from weighing race, color, religion, national origin, sex, marital status, age, or public assistance, for business loans too. Scoring people on personality carries the same legal and bias risk. Everything here reads the business and its records only. ', src('ecoa'))));
  }
  function equipNow(N){
    if (!N || !N.assets || !A.books || !A.books.depFor) return null;
    return N.assets.filter(a => !a.sold_on).reduce((s, a) => { let acc = 0; const y0 = +String(a.in_service).slice(0, 4), y1 = new Date().getFullYear(); for (let y = y0; y <= y1; y++){ try { acc += A.books.depFor(a, y).fed || 0; } catch (e){} } return s + Math.max(0, (+a.cost * (+a.business_pct || 100) / 100) - acc); }, 0);
  }
  // When the store opened: year (shared store fact) and month (kept here).
  function openedCard(after){
    const m = LS(), st = started();
    const yIn = h('input', {type:'number', inputmode:'numeric', min:'1900', max:String(new Date().getFullYear()), value:st ? st.year : '', placeholder:'e.g. 2022', 'aria-label':'Year the store opened', class:'lr-nin'});
    const mSel = h('select', {'aria-label':'Month the store opened'}, h('option', {value:''}, 'Month'), ...['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((t, i) => h('option', {value:String(i + 1), selected:m.openMonth === i + 1}, t)));
    const out = h('span', {class:'small'});
    const say = () => { const s2 = started(), mo = s2 ? monthsOpen(s2.year, s2.month || 7, new Date()) : null; out.textContent = mo == null ? ' Not set yet.' : ' Open ' + Math.floor(mo / 12) + ' years ' + (mo % 12) + ' months' + (s2.month ? '' : ' (pick the month to be exact)') + '.'; };
    yIn.addEventListener('change', async () => { const yy = num(yIn.value); if (yy && A.facts && A.facts.set){ try { await A.facts.set('business.year_started', yy, {source:'typed'}); } catch (e){ A.toast && A.toast('Couldn\'t save the year: ' + (e.message || e)); } } prof = null; say(); if (after) later(after); });
    mSel.onchange = () => { m.openMonth = mSel.value ? +mSel.value : null; save(); prof = null; say(); if (after) later(after); };
    say();
    return h('div', {class:'card', id:'sp-opened'}, h('h2', null, 'Time in business'),
      h('p', {class:'small'}, 'Lenders weigh it first: about 1 in 5 new places close in their first year, and about half are gone by year five. ', src('bls')),
      h('div', {class:'row'}, h('label', {class:'small'}, 'Opened ', mSel, ' ', yIn)), out);
  }
  // Add a tax return or statement: AI reads it, the owner checks every line before it counts.
  function readCard(years, after){
    const m = LS(), L = LL();
    const card = h('div', {class:'card', id:'sp-read'}, h('h2', null, 'Add a tax return or statement'),
      h('p', {class:'small'}, 'A photo or PDF of your Schedule C, business return, profit and loss or balance sheet. AI reads the numbers onto the spread\'s lines and shows the words it read each one from. You check every line; nothing counts until you save it. This is what lenders call AI-assisted spreading.'));
    const ySel = h('select', {'aria-label':'Which year'}, ...years.slice().reverse().map(yy => h('option', {value:String(yy)}, String(yy))));
    ySel.value = String(years[1]);
    const file = h('input', {type:'file', accept:'application/pdf,image/*', 'aria-label':'Tax return or statement'});
    const res = h('div');
    const go = h('button', {class:'btn', type:'button'}, 'Read it');
    const sample = h('button', {class:'btn ghost', type:'button'}, 'Try a sample return');
    card.append(h('div', {class:'row'}, h('label', {class:'small'}, 'Year ', ySel), file), h('div', {class:'row'}, go, A.demo || !A.sb ? sample : null), res);
    go.onclick = async () => {
      const f = file.files && file.files[0]; if (!f) return A.toast('Pick a photo or PDF first');
      if (A.demo || !A.sb){ res.replaceChildren(h('p', {class:'small'}, 'In the demo nothing is sent anywhere. Tap "Try a sample return" to see how checking works.')); return; }
      go.disabled = true; res.replaceChildren(h('p', {class:'small muted'}, 'Reading… (about 20 seconds)'));
      try {
        const body = /pdf/.test(f.type) ? {mode:'spread', text:await pdfText(f)} : {mode:'spread', image:await shrink(f)};
        const {data, error} = await A.sb.functions.invoke('doc-import', {body});
        if (error || !data || data.error) throw new Error((data && (data.hint || data.error)) || (error && error.message) || 'no answer');
        showRead(data);
      } catch (e){ res.replaceChildren(h('p', {class:'msg small'}, 'Couldn\'t read it: ' + (e.message || e) + '. Try a clearer photo, one page at a time, or type the numbers into the spread.')); }
      go.disabled = false;
    };
    sample.onclick = () => showRead(SAMPLE_READ(+ySel.value));
    function showRead(data){
      const yy = +ySel.value, lines = (data.lines || []).filter(x => D().readKeys.includes(x.key) && x.amount != null);
      const label = k => ((D().income.concat(D().balance)).find(r => r[0] === k) || [k, k === 'equityTyped' ? 'Owner\'s equity on the return' : k === 'net' ? 'Net profit' : k])[1];
      const rows = lines.map(x => { const use = h('input', {type:'checkbox', checked:true, 'aria-label':'Use ' + label(x.key)}), amt = h('input', {type:'number', inputmode:'decimal', class:'sp-in', value:String(x.amount), 'aria-label':label(x.key) + ' amount'});
        return {x, use, amt, el:h('tr', null, h('td', null, use), h('td', null, label(x.key), x.quote ? h('div', {class:'small muted'}, '"' + x.quote + '"') : null), h('td', {class:'num'}, amt))}; });
      const ok = h('button', {class:'btn', type:'button'}, 'Save the checked lines to ' + yy);
      ok.onclick = () => {
        const d = m.docs[yy] = m.docs[yy] || {}; let n = 0;
        rows.forEach(r => { const val = num(r.amt.value), same = val === r.x.amount;
          if (r.use.checked && val != null){ d[r.x.key] = val; n++; }
          record(L, 'spread_line', {agreed:r.use.checked && same, what:label(r.x.key) + ' ' + yy + ': read ' + usd(r.x.amount) + (r.use.checked ? (same ? '' : ', changed to ' + usd(val)) : ', not used'), by:me()}); });
        (m.docKind = m.docKind || {})[yy] = data.doc_kind || 'other';
        save(); res.replaceChildren(h('p', {class:'small'}, n + ' lines saved to ' + yy + '. They now lead that column of the spread.')); after();
      };
      res.replaceChildren(h('p', {class:'small'}, h('b', null, D().docKinds[data.doc_kind] || 'Document'), data.period ? ' · ' + data.period : '', ' · read with ' + (data.sure || 'low') + ' confidence. Check each line against the paper; untick or fix any that are wrong.'),
        data.note ? h('p', {class:'small muted'}, data.note) : null,
        h('div', {class:'lr-scroll'}, h('table', {class:'sp-table'}, h('tbody', null, ...rows.map(r => r.el)))), ok);
    };
    return card;
  }
  const SAMPLE_READ = yy => ({doc_kind:'schedule_c', period:'Tax year ' + yy + ' (sample)', sure:'high', note:'Sample numbers, not your store.', lines:[
    {key:'sales', amount:158400, quote:'1 Gross receipts or sales 158,400'}, {key:'cogs', amount:83900, quote:'42 Cost of goods sold 83,900'}, {key:'occupancy', amount:14400, quote:'20b Rent ... 14,400'},
    {key:'payroll', amount:21000, quote:'26 Wages 21,000'}, {key:'selling', amount:3100, quote:'8 Advertising 3,100'}, {key:'admin', amount:4800, quote:'15 Insurance 2,300 · 17 Legal 900 · 18 Office 1,600'},
    {key:'operating', amount:5200, quote:'22 Supplies 3,400 · 27a Other 1,800'}, {key:'dep', amount:2400, quote:'13 Depreciation 2,400'}, {key:'interest', amount:1600, quote:'16b Other interest 1,600'},
    {key:'net', amount:22000, quote:'31 Net profit or (loss) 22,000'}]});
  // PDF text (pdf.js, loaded only when needed) and photos shrunk on the phone before sending.
  let pdfReady = null;
  function pdfText(file){
    pdfReady = pdfReady || new Promise((ok, no) => { if (W.pdfjsLib) return ok(); const sc = W.document.createElement('script'); sc.src = 'vendor/pdf.min.js'; sc.onload = () => { W.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; ok(); }; sc.onerror = () => no(new Error('Could not load the PDF reader')); W.document.head.append(sc); });
    return pdfReady.then(async () => { const doc = await W.pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise; let t = ''; for (let i = 1; i <= Math.min(doc.numPages, 8); i++){ const pg = await doc.getPage(i); t += (await pg.getTextContent()).items.map(x => x.str).join(' ') + '\n'; } return t; });
  }
  function shrink(file){
    return new Promise((ok, no) => { const img = new Image(), u = URL.createObjectURL(file); img.onload = () => { const sc = Math.min(1, 1800 / Math.max(img.width, img.height)), c = W.document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.85)); }; img.onerror = () => no(new Error('Not a photo')); img.src = u; });
  }

  // ---------- #/growloan: growth checkmarks ----------
  async function growView(v){
    v.append(A.head('Money · ' + ((A.site() || {}).name || ''), 'Grow toward a bigger loan', 'Pick the loan and the date. These are the checkmarks a lender wants at that size, ticked from your own records.'));
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'This is for the owner: it reads the books.'))); return; }
    const m = LS(), g = m.grow, wait = h('p', {class:'small muted'}, 'Reading your books…'); v.append(wait);
    const P = await profile(true); wait.remove();
    const CD = W.SSCapitalData;
    g.amount = g.amount || 100000; g.years = g.years || 10; g.rate = g.rate || (CD ? Math.round((CD.prime.rate + 2.75) * 100) / 100 : 10);
    if (!g.by){ const d = new Date(); d.setFullYear(d.getFullYear() + 2); g.by = isoOf(d).slice(0, 7) + '-01'; }
    v.append(openedCard(() => draw()));
    const amt = h('input', {type:'number', inputmode:'numeric', min:'1000', step:'5000', value:String(g.amount), 'aria-label':'Loan amount', class:'lr-amt'});
    const by = h('input', {type:'month', value:g.by.slice(0, 7), 'aria-label':'By when'});
    const yrs = h('input', {type:'number', min:'1', max:'25', value:String(g.years), 'aria-label':'Years to repay', class:'lr-nin'});
    const rate = h('input', {type:'number', min:'0', max:'30', step:'0.25', value:String(g.rate), 'aria-label':'Rate', class:'lr-nin'});
    const upd = () => { g.amount = Math.max(1000, +amt.value || 0); g.by = (by.value || g.by.slice(0, 7)) + '-01'; g.years = Math.max(1, +yrs.value || 10); g.rate = Math.max(0, +rate.value || 0); save(); draw(); };
    [amt, by, yrs, rate].forEach(i => i.addEventListener('change', upd));
    v.append(h('div', {class:'card'}, h('h2', null, 'The loan you\'re growing toward'),
      h('div', {class:'row'}, h('label', {class:'small'}, 'Amount $', amt), h('label', {class:'small'}, 'By ', by)),
      h('div', {class:'row'}, h('label', {class:'small'}, 'Repaid over ', yrs, ' years'), h('label', {class:'small'}, 'at about ', rate, '%')),
      h('p', {class:'small muted'}, 'A starting guess for the rate; your lender sets the real one.')));
    const out = h('div', {class:'card', id:'gl-list'}), ticks = h('div', {class:'card', id:'gl-ticks'});
    v.append(out, ticks);
    function draw(){
      const N = P.N || {}, st = started(), sNow = N.now, sLast = N.last;
      const growth = sNow && sLast ? (() => { const n = sNow.months.filter(x => x.sales != null).length; return n ? (sNow.salesTotal * 12 / n) / sLast.salesTotal - 1 : null; })() : null;
      const ho = (S().handoff || []).filter(x => x.site === S().site && x.at >= A.addDays(A.isoDay(new Date()), -90)).length;
      const kh = ((S().knowhow || {}).items || []).filter(x => x.site === S().site).length;
      const filedYears = Object.values(m.filed).filter(Boolean).length;
      const r = milestones({amount:g.amount, by:g.by, years:g.years, rate:g.rate, started:st ? {year:st.year, month:st.month || 7} : null, filedYears, cf:P.cfYear, debtYear:P.debtYear, sales:N.sales, costsMonth:P.costsMonth,
        cash:P.cash, debt:P.debt, ebitda:P.cfYear != null ? P.cfYear : null, growth, ticks:m.ticks, evidence:{salesMonths:P.bookMonths, handoff90:ho, knowhow:kh}});
      const fd = d => A.fmtDate ? A.fmtDate(d) : d;
      refill(out, h('h2', null, r.done + ' of ' + r.list.length + ' checkmarks for ' + usd(g.amount) + ' by ' + fd(g.by)),
        h('p', {class:'small'}, h('b', null, r.tier.t + ': '), 'usually from: ' + r.tier.fits + '. Payment about ' + usd(r.newYr / 12) + ' a month. ', src(r.tier.src)),
        h('ol', {class:'gl-steps'}, ...r.list.map(x => h('li', {class:x.done ? 'done' : ''},
          h('div', null, x.done ? '✅ ' : x.onTrack === false ? '⚠️ ' : '○ ', h('b', null, x.t)),
          h('div', {class:'small'}, 'Now: ' + x.have + ' · Needed: ' + x.need + (x.at ? ' · ' + (x.onTrack ? 'on track for ' : 'not until ') + fd(x.at) : '')),
          x.done ? null : h('div', {class:'small muted'}, x.how),
          x.ev.length ? h('div', {class:'small muted'}, 'Proof: ' + x.ev.join(' · ')) : null))),
        h('p', {class:'small muted'}, 'It updates from your books, register, cash and staff notes each time you open it. A checklist doesn\'t promise a yes; each lender has its own policy.'));
      const tk = (k, t) => { const b = h('input', {type:'checkbox', checked:!!m.ticks[k]}); b.onchange = () => { m.ticks[k] = b.checked; save(); draw(); }; return h('li', null, h('label', null, b, ' ' + t)); };
      const fy = new Date().getFullYear(), fl = yy => { const b = h('input', {type:'checkbox', checked:!!m.filed[yy]}); b.onchange = () => { m.filed[yy] = b.checked; save(); draw(); }; return h('label', {class:'small'}, b, ' ' + yy + ' return filed'); };
      refill(ticks, h('h2', null, 'Tick what\'s true'),
        h('div', {class:'row'}, fl(fy - 3), fl(fy - 2), fl(fy - 1)),
        h('ul', {class:'ticklist'}, tk('current', 'Books closed every month (not just at tax time)'), tk('statements', '12 months of bank statements in hand'), tk('nsf', 'No overdrafts or bounced payments in 12 months'),
          tk('account', 'A business bank account, used only for the store'), tk('ein', 'An EIN, the same name and address on every account'), tk('entity', 'An LLC or corporation, with its annual report filed'),
          tk('plan', 'A written business plan with use of funds'), tk('cpa', 'Statements prepared or reviewed by a CPA')),
        h('p', {class:'small'}, h('a', {href:'#/spread'}, 'Your books, like a lender'), ' · ', h('a', {href:'#/loanready'}, 'Get loan-ready'), ' · ', h('a', {href:'#/handoff'}, 'Shift notes'), ' · ', h('a', {href:'#/knowhow'}, 'Teach your store')));
    }
    draw();
  }

  // ---------- #/aidecide: the written policy, the ladder, the log ----------
  function aiView(v){
    v.append(A.head('Settings · ' + ((A.site() || {}).name || ''), 'What AI decides', 'Your written policy for AI calls: sign-off first, auto only when it has earned it, inside rules you set.'));
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'The owner sets this policy.'))); return; }
    const L = LL(); L.note = L.note || '';
    const pol = h('div', {class:'card', id:'ai-policy'}), kinds = h('div', {id:'ai-kinds'}), log = h('div', {class:'card', id:'ai-log'});
    v.append(pol, kinds, log);
    function draw(){
      const note = h('textarea', {rows:'3', 'aria-label':'Your own rules', placeholder:'e.g. Never order more than 2 copies of a book nobody asked for. Expenses over $200 always come to me.'}, L.note);
      note.addEventListener('change', () => { L.note = note.value; save(); });
      refill(pol, h('h2', null, 'Your policy'),
        h('p', {class:'small'}, 'Checked by plain rules in the app, never by AI: every automatic yes traces back to a line here. AI only makes the calls. Anything outside the policy is an exception, logged with a reason and a name, the way lenders document policy exceptions. ', src('ncua')),
        h('ol', {class:'small'}, ...policyText(L).map(t => h('li', null, t))),
        h('label', {class:'f'}, h('b', null, 'Your own rules, in your words'), h('span', {class:'small muted'}, 'Printed with the policy. Tell staff and AI these too.'), note),
        h('p', {class:'small'}, h('b', null, 'Never automatic: '), D().never.join(' · ') + '.'),
        h('div', {class:'row'}, h('button', {class:'btn ghost', type:'button', onclick:() => W.print()}, 'Print the policy and log')));
      refill(kinds, ...D().kinds.map(k => kindCard(k)));
      const items = (L.log || []).slice(0, 60), RES = {auto:'Auto-approved', signed:'Signed off', changed:'Changed or turned down', exception:'Exception', demoted:'Back to sign-off', promoted:'Moved to auto', policy:'Policy changed'};
      refill(log, h('h2', null, 'The log'), h('p', {class:'small'}, 'Every AI call and what happened to it, newest first. Exceptions carry the reason given.'),
        items.length ? h('ul', {class:'small ai-log'}, ...items.map(x => h('li', {class:'ai-' + x.res}, h('b', null, RES[x.res] || x.res), ' · ' + ((kindOf(x.kind) || {}).t || x.kind) + ' · ' + x.what + (x.reason ? ' · Reason: ' + x.reason : '') + (x.by ? ' · ' + x.by : '') + ' · ' + (A.fmtTime ? A.fmtTime(x.at) : x.at)))) : h('p', {class:'small muted'}, 'Nothing yet. Calls show up here as AI makes them.'));
    }
    function kindCard(k){
      const p = policyFor(L, k.id), s = stats(L, k.id, Math.max(10, p.need || 20)), rd = ready(L, k.id);
      const set = (key, val, what) => { const cur = L.policy[k.id] = Object.assign({}, L.policy[k.id] || {}); cur[key] = val; L.log.unshift({at:new Date().toISOString(), kind:k.id, what, res:key === 'mode' && val === 'auto' ? 'promoted' : 'policy', reason:'', by:me()}); save(); draw(); };
      const mode = h('select', {'aria-label':'Mode for ' + k.t}, ...Object.entries(D().modes).map(([key, t]) => h('option', {value:key, selected:p.mode === key, disabled:key === 'auto' && !rd.ok && p.mode !== 'auto'}, t + (key === 'auto' && !rd.ok ? ' (not yet)' : ''))));
      mode.onchange = () => set('mode', mode.value, 'Mode: ' + D().modes[mode.value]);
      const numIn = (key, label) => { const i = h('input', {type:'number', min:'0', value:p[key] != null ? p[key] : '', class:'lr-nin', 'aria-label':label + ' for ' + k.t}); i.addEventListener('change', () => set(key, i.value === '' ? null : +i.value, label + ': ' + (i.value === '' ? 'none' : unitTxt(k, +i.value)))); return h('label', {class:'small'}, label + ' ', i); };
      return h('div', {class:'card ai-kind', id:'ai-' + k.id},
        h('div', {class:'row'}, h('h3', null, k.t), h('span', {class:'chip ' + (p.mode === 'auto' ? 'calm' : rd.ok ? 'amber' : 'grey')}, p.mode === 'auto' ? 'Auto' : rd.ok ? 'Ready for auto' : 'Sign-off')),
        h('p', {class:'small'}, s.count ? s.count + ' sign-offs so far; agreed with ' + Math.round(s.rate) + '% of the last ' + s.last + '.' : 'No sign-offs yet.', ' ', rd.ok ? '' : rd.why + '.'),
        h('div', {class:'row'}, mode),
        k.lockAuto ? h('p', {class:'small muted'}, k.lockAuto) : h('details', {class:'ai-limits'}, h('summary', {class:'small'}, 'Limits' + (p.limit != null ? ': auto up to ' + unitTxt(k, p.limit) : '') + (p.cap != null ? ', hard cap ' + unitTxt(k, p.cap) : '') + ', ' + p.need + ' sign-offs at ' + p.rate + '%'),
          h('div', {class:'ai-grid'}, k.unit ? numIn('limit', 'Auto limit (' + k.unit + ')') : null, k.unit === '$' ? numIn('cap', 'Hard cap ($)') : null, numIn('need', 'Sign-offs first'), numIn('rate', 'Agreement %'))),
        k.autoVia && p.mode === 'auto' ? h('p', {class:'small'}, k.autoVia) : null,
        h('p', {class:'small'}, 'Calls come from ', h('a', {href:k.src}, k.srcT), '.'));
    }
    draw();
  }


  // ---------- #/debtplan: pay off, consolidate or wait ----------
  async function debtView(v){
    v.append(A.head('Money · ' + ((A.site() || {}).name || ''), 'Pay off, consolidate or wait', 'Everything the store owes, what it really costs, the order to pay it, and whether one new loan would help.'));
    if (!isOwner()){ v.append(h('div', {class:'card'}, h('p', null, 'This is for the owner: it reads the store\'s debts.'))); return; }
    const m = LS(); m.debtRate = m.debtRate || {}; m.consol = m.consol || {};
    const wait = h('p', {class:'small muted'}, 'Reading what the store owes…'); v.append(wait);
    const P = await profile(true); wait.remove();
    const C = A.capital, N = P.N || {}, lm = Object.assign({pay:{}}, (S().loanready || {})[S().site] || {});
    const CD = W.SSCapitalData;
    if (m.consol.rate == null) m.consol.rate = CD ? Math.round((CD.prime.rate + 2) * 100) / 100 : 9;
    if (m.consol.years == null) m.consol.years = 5; if (m.consol.fee == null) m.consol.fee = 1;
    const debts = () => {
      const out = (N.loans || []).map(x => ({id:'l' + x.l.id, name:x.l.lender || 'Loan', kind:x.l.kind === 'capital' ? 'capital' : x.l.kind === 'card' ? 'card' : x.l.kind === 'line' ? 'line' : 'loan', owed:x.owed,
        apr:m.debtRate['l' + x.l.id] != null ? +m.debtRate['l' + x.l.id] : (x.l.kind === 'card' ? 22 : +x.l.rate || 0), pay:C ? C.debtYear(x, lm, N.sales) / 12 : 0, fee:x.l.fee}));
      const cf = (S().cashflow || {})[S().site] || {};
      (cf.accounts || []).filter(a => (a.kind === 'card' || a.kind === 'credit') && +a.balance > 0).forEach(a => {
        const card = a.kind === 'card', id = 'a' + a.id;
        out.push({id, name:a.name || (card ? 'Credit card' : 'Vendor terms'), kind:card ? 'card' : 'terms', owed:+a.balance, apr:m.debtRate[id] != null ? +m.debtRate[id] : a.apr != null && a.apr !== '' ? +a.apr : card ? 22 : 0, pay:+a.plan || +a.min || (card ? Math.max(25, +a.balance * 0.02) : +a.balance / 2)});
      });
      return out;
    };
    const top = h('div', {class:'card', id:'dp-answer'}), list = h('div', {class:'card', id:'dp-list'}), cons = h('div', {class:'card', id:'dp-consol'}), fix = h('div', {class:'card', id:'dp-fixes'}), learn = h('div', {class:'card'});
    v.append(top, list, cons, fix, learn);
    const VERD = {consolidate:['calm','Consolidate'], wait:['grey','Wait: pay these off first'], maybe:['amber','Only if you need the monthly room'], pay:['grey','Keep paying, top of the list first'], none:['calm','No debt']};
    function draw(){
      const ds = debts(), r = debtPlan(ds, {cash:P.cash, costsMonth:P.costsMonth, newRate:m.consol.rate, newYears:m.consol.years, newFeePct:m.consol.fee, accountSeparate:m.ticks.account === undefined ? undefined : !!m.ticks.account});
      refill(top, h('h2', null, 'What to do: ', h('span', {class:'chip ' + VERD[r.verdict][0]}, VERD[r.verdict][1])), h('p', null, r.why),
        r.owed ? h('p', {class:'small'}, 'The store owes ' + usd(r.owed) + ', paying about ' + usd(r.nowMonthly) + ' a month' + (r.nowInt > 0 && isFinite(r.nowInt) ? ', with about ' + usd(r.nowInt) + ' of interest still to come at today\'s payments' : '') + '.') : null,
        h('p', {class:'small muted'}, 'From Loans and capital and Bills and accounts. A starting point for a talk with your credit union, not advice on your personal debts.'));
      refill(list, h('h2', null, 'The order to pay it'), h('p', {class:'small'}, 'Highest real cost first. Pay the minimum on the rest and put anything extra on the top one.'),
        r.order.length ? h('ol', {class:'gl-steps'}, ...r.order.map(({d, rate}) => { const i = h('input', {type:'number', step:'0.1', min:'0', max:'99', class:'lr-nin', value:String(d.apr), 'aria-label':'Yearly rate for ' + d.name});
          i.addEventListener('change', () => { m.debtRate[d.id] = i.value === '' ? null : +i.value; save(); later(draw); });
          return h('li', null, h('b', null, d.name), h('div', {class:'small'}, usd(d.owed) + ' owed · about ' + usd(d.pay) + ' a month · ' + (d.kind === 'capital' ? 'fixed fee: paying early saves nothing' : d.kind === 'terms' ? 'vendor terms: no interest if paid on time' : 'costs ' + rate + '% a year')),
            d.kind === 'capital' || d.kind === 'terms' ? null : h('label', {class:'small'}, 'Rate % ', i)); })) : h('p', {class:'small'}, 'Nothing owed. Add a loan in Loans and capital, or a card in Bills and accounts, to see it here.'),
        h('p', {class:'small'}, h('a', {href:'#/loans'}, 'Loans and capital'), ' · ', h('a', {href:'#/bills'}, 'Bills and accounts')));
      const num2 = (k, label, step) => { const i = h('input', {type:'number', step:step || '0.25', min:'0', class:'lr-nin', value:String(m.consol[k]), 'aria-label':label}); i.addEventListener('change', () => { m.consol[k] = +i.value || 0; save(); later(draw); }); return h('label', {class:'small'}, label + ' ', i); };
      refill(cons, h('h2', null, 'One new loan instead?'),
        h('p', {class:'small'}, 'Consolidating means one new loan pays off the debts that charge interest, so you have one payment at one rate. Fixed-fee advances and vendor terms stay out: their cost is already set.'),
        h('div', {class:'ai-grid'}, num2('rate', 'New rate %'), num2('years', 'Years', '1'), num2('fee', 'Fees %')),
        r.pool.length ? h('ul', {class:'small'}, h('li', null, 'Debts it would pay off: ' + usd(r.poolOwed) + ' at an average ' + Math.round(r.avg * 10) / 10 + '%'),
          h('li', null, 'Payment now: ' + usd(r.poolPay) + ' a month · with one loan: ' + usd(r.newPay) + ' a month'),
          h('li', null, 'Interest still to pay now: ' + (isFinite(r.poolInt) ? usd(r.poolInt) : 'the payment doesn\'t cover the interest') + ' · with one loan: ' + usd(r.newInt) + (r.fee ? ' plus ' + usd(r.fee) + ' in fees' : ''))) : h('p', {class:'small muted'}, 'Nothing here charges interest, so there is nothing to consolidate.'),
        h('p', {class:'small muted'}, 'The rate is a starting guess (prime plus 2). Ask your credit union for a prequalified offer, then type its real rate and fees.'));
      refill(fix, h('h2', null, 'Easy fixes'), h('p', {class:'small'}, 'Small habits that cost money for no reason. The first ones come from your own numbers.'),
        h('ul', {class:'small'}, ...r.fixes.map(f => h('li', null, h('b', null, f.t + '. '), f.why))));
      refill(learn, h('h2', null, 'Kinds of loans, in plain words'),
        h('ul', {class:'small'},
          h('li', null, h('b', null, 'Term loan: '), 'a set amount, a set time (say 5 years), the same payment every month. Good for something that pays back over years.'),
          h('li', null, h('b', null, 'Line of credit: '), 'borrow up to a limit when you need it and pay interest only on what you use. Good for slow seasons, if you pay it back to zero each year.'),
          h('li', null, h('b', null, 'Savings-secured loan: '), 'borrow against money you keep in a share or certificate at the credit union. Low rate and low risk for the lender, because your savings back it; it also builds a payment record.'),
          h('li', null, h('b', null, 'Fixed-fee advance (Shopify Capital): '), 'one fee, paid from a share of sales. Fast and honest about the price, but often costly once you work out the yearly rate.'),
          h('li', null, h('b', null, 'Consolidation: '), 'a new loan that pays off several old ones. It helps when the new rate is clearly lower, or when you need a smaller payment and accept paying longer.')),
        h('p', {class:'small'}, h('a', {href:'#/lesson/fundingpaths'}, 'The true cost of money'), ' · ', h('a', {href:'#/lesson/paycash'}, 'Why paying cash is often better'), ' · ', h('a', {href:'#/loanready'}, 'Get loan-ready')));
    }
    draw();
  }

  // ---------- small helpers (same as capital.js) ----------
  const later = f => setTimeout(f, 0);
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
  function refill(el, ...kids){
    const open = new Set([...el.querySelectorAll('details[open] summary')].map(s => s.textContent.trim()));
    const act = W.document.activeElement, key = act && el.contains(act) ? act.getAttribute('aria-label') : null;
    fill(el, ...kids);
    el.querySelectorAll('details summary').forEach(s => { if (open.has(s.textContent.trim())) s.parentElement.open = true; });
    if (key){ const nx = el.querySelector('[aria-label="' + key.replace(/"/g, '\\"') + '"]'); if (nx) nx.focus({preventScroll:true}); }
  }

  // ---------- the ladder, for other screens (connectai.js, fix.js) ----------
  A.aiLadder = {
    check:(id, item) => check(LL(), id, item),
    record:(id, o) => { record(LL(), id, Object.assign({by:me()}, o)); save(); },
    policy:id => policyFor(LL(), id)
  };
  A.lender = {yearsOpen, monthsOpen:() => { const st = started(); return st ? monthsOpen(st.year, st.month || 7, new Date()) : null; }, profile, riskBox, riskCheck};

  A.register({id:'lender', name:'Lender-style money tools', what:'Owner only. Your books spread the way a lender does it, growth checkmarks toward a bigger loan, the Risk check on money decisions, and the written policy for what AI may decide.', tiers:['owner'],
    views:{spread:{t:'Your books, like a lender', ic:'🧮', render:spreadView, min:'owner'}, growloan:{t:'Grow toward a bigger loan', ic:'🪜', render:growView, min:'owner'}, aidecide:{t:'What AI decides', ic:'✅', render:aiView, min:'owner'}, debtplan:{t:'Pay off, consolidate or wait', ic:'🧾', render:debtView, min:'owner'}}});
  Object.values((A.D && A.D.BUSINESS_TYPES) || {}).forEach(t => { if (t.modules && !t.modules.includes('lender')) t.modules.push('lender'); });
  W.SSLender = PURE;
})();
