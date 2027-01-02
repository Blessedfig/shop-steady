// Weekly money summary (store manager and owner), meant for Monday morning: how last week really went.
//   sales (Shopify, after discounts, before tax)
//   - cost of the items sold (Shopify unit costs; lines without a cost are counted and flagged)
//   = gross profit and margin
//   - labor (time clock hours x pay rates, overtime included, plus about 11% payroll taxes)
//   - other costs logged in Expenses that week (not inventory purchases or payroll, which are counted above)
//   = what the week really left over, with labor as a % of sales, next to the week before.
// Everything is read with the viewer's own rights: sales and costs are manager+ in the database, pay is a private area.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, money, isoDay, addDays} = A;
  const S = () => A.state();
  const shopReg = () => !A.usesShopify || A.usesShopify(); // Wave 5 (zv287): Shopify links only for a Shopify POS store
  const MGR = ['manager','owner'];
  const isMgr = () => MGR.includes(S().tier) && (A.demo || MGR.includes(A.myRole));
  const RENT = 'Rent or mortgage', COGS_EXP = ['Inventory purchases','Food and ingredients'], SKIP_EXP = COGS_EXP.concat(['Payroll','Payroll taxes',RENT]);
  const weekStart = iso => { const d = new Date(iso+'T12:00:00'); return addDays(iso, -d.getDay()); }; // Sunday, like the timesheets
  const pct = (a, b) => b ? Math.round(1000*a/b)/10+'%' : '—';

  async function sales(wk, end){
    end = end || addDays(wk, 7);
    const mix = x => A.daySales ? A.daySales.mix(x, wk, end) : x; // plus the days typed on Today's sales that Shopify doesn't have
    if (A.demo){ // the demo's made-up store, so the summary reads like a real week (none when Quick start said "no Shopify")
      const sd = A.daySales ? await A.daySales.shopDays(wk, end) : null;
      const x = sd && !sd.days.size ? {net:0, cogs:0, covered:0, missing:0, orders:0, lines:0} : A.demoSales(wk, end);
      x.days = sd ? [...sd.days] : []; return mix(x); }
    if (!A.sb || !A.shopHere(S().site)) return mix(null); // two places: Shopify's sales count at the first
    const r = await A.sb.from('shopify_order_lines').select('day,order_id,variant_id,qty,net').gte('day', wk).lt('day', end).eq('cancelled', false).limit(5000);
    if (r.error) throw r.error;
    const lines = r.data || [], ids = [...new Set(lines.map(l => l.variant_id).filter(Boolean))];
    const costOf = {};
    for (let i = 0; i < ids.length; i += 200){
      const v = await A.sb.from('shopify_variants').select('variant_id,inventory_item_id').in('variant_id', ids.slice(i, i+200));
      const inv = (v.data || []).map(x => x.inventory_item_id).filter(Boolean);
      const c = inv.length ? await A.sb.from('shopify_costs').select('inventory_item_id,cost').in('inventory_item_id', inv) : {data:[]};
      const byInv = {}; (c.data || []).forEach(x => byInv[x.inventory_item_id] = +x.cost || 0);
      (v.data || []).forEach(x => { if (byInv[x.inventory_item_id] > 0) costOf[x.variant_id] = byInv[x.inventory_item_id]; });
    }
    let net = 0, cogs = 0, covered = 0, missing = 0;
    lines.forEach(l => { const n = +l.net || 0; net += n; const c = costOf[l.variant_id];
      if (c){ cogs += c * (l.qty || 0); covered += n; } else if (n) missing++; });
    return mix({net, cogs, covered, missing, orders:new Set(lines.map(l => l.order_id)).size, lines:lines.length, days:[...new Set(lines.map(l => String(l.day).slice(0,10)))]});
  }
  // Wave 8 (zv315 #2, zv322 #2): a paid person with no clock-ins that week counts at scheduled hours x hourly pay,
  // marked as an estimate. Once they clock in, their clock-ins count instead (never both). Commission is in neither.
  // lo/hi: the schedule days to count (Money's "so far" counts shifts up to today only).
  const shiftMin = s => { const t = x => { const [a, b] = String(x || '0:0').split(':').map(Number); return a*60 + (b || 0); };
    let d = t(s.end) - t(s.start); if (d <= 0) d += 1440; return d; };
  // Anchor 2 (a04): the empty answer has every list, clockWho too (Money threw on a store with no clock-ins yet)
  // w16 (a05): clocked pay is Timesheets' own figure per person (SSShifts.weekPay: the same rate, paid time off, rounding),
  // so the two screens never differ by cents; hours to the minute, as Timesheets shows them (anchor 7).
  // w16 (a03): skip: people whose pay is logged in Expenses this week (ids), or 'all'; their pay counts from there.
  function labor(wk, lo, hi, skip){
    const sh = window.SSShifts; if (!sh || !S().shifts) return {cost:0, hours:0, by:{}, unknown:[], clock:0, clockHours:0, clockWho:[], est:0, estHours:0, estWho:[], noPay:[], noPayP:[], noPayHot:[], plan:0, planWho:[]};
    const byWho = sh.weekHours(S().site, wk), team = (S().shifts.team && S().shifts.team[S().site]) || [], pay = (S().pay && S().pay.people) || {};
    const out = p => skip === 'all' || (skip && skip.has(p.id));
    let wage = 0, cost = 0, hrs = 0; const unknown = [], who = [], ids = new Set(), by = {}; // by: each staff person's wages, for payKinds
    (sh.weekPay ? sh.weekPay(wk, byWho) : []).forEach(r => { if (!r.m && !r.off) return; hrs += r.m/60; who.push(r.p.n); ids.add(r.p.id);
      if (out(r.p)) return; if (!r.rate && r.m) unknown.push(r.p.n); wage += r.x.pay; by[r.p.id] = r.x.pay; });
    // an owner with an hourly rate who clocks in (Timesheets leaves owners out)
    const dm = sh.dayMins ? sh.dayMins(S().site, wk) : {}, wkPay = (p, days, m) => sh.payDays ? sh.payDays(p, days, wk).pay : sh.payFor(+A.rateOn(p), m).pay;
    team.filter(p => p.tier === 'owner' && byWho[sh.keyOf(p)] && pay[p.id] && +pay[p.id].rate > 0).forEach(p => { const m = byWho[sh.keyOf(p)];
      hrs += m/60; who.push(p.n); wage += wkPay(p, dm[sh.keyOf(p)], m); });
    const min = hrs * 60;
    if (A.payroll && !A.laborNoOwner) wage += A.payroll.ownerWeekly(); // an owner on salary (Payroll > Owner pay), owner's device only
    cost = A.withTax(wage); // one rounding, the same as Timesheets
    let est = 0, estW = 0, estMin = 0, plan = 0; const estWho = [], noPay = [], noPayP = [], noPayHot = [], planWho = [], P = sh.plan;
    lo = lo || wk; hi = hi || addDays(wk, 6);
    // Anchor 9 (a04): a shift later today counted as spent at 7:30 AM. Only shifts that have ended count; the rest is
    // planned pay (not yet worked), said on its own and left out of labor and Left over.
    const now = new Date(), t = isoDay(now), nm = now.getHours()*60 + now.getMinutes(), endM = s => { const [a, b] = String(s.end || '0:0').split(':').map(Number); return a*60 + (b || 0); };
    const ended = s => s.date < t || (s.date === t && s.end > s.start && endM(s) <= nm);
    // w22 (a04): the "⚠ pay missing" warning only for someone who has worked here before (a clock-in or a shift up to this week),
    // or when a pay run for the week is due (payday passed or within a week); not for a new team before anyone's first shift
    const PP = A.payPeriods, due = !!(PP && PP.isSet && PP.isSet() && PP.payday(PP.periodOf(hi)) <= addDays(t, 7));
    const pun = (S().shifts.punches || {})[S().site] || [], same = (a, b) => A.samePerson ? A.samePerson(a, b) : a === b;
    const worked = (p, end) => pun.some(q => q.in && isoDay(new Date(q.in)) <= end && (q.pid ? q.pid === p.id : same(q.who, p.n))) || P.sched().some(s => s.date <= end && s.who === p.n);
    // w31 (a06, a08): in a week still going, "pay missing" waits until a weekday they usually work has come (today
    // counts); never for someone out sick or off that week
    const wdOf = d => new Date(d+'T12:00:00').getDay(), offWk = p => (((S().shifts.away || {})[S().site]) || []).some(r => r.date >= lo && r.date <= hi && (sh.awayFor ? sh.awayFor(r, p) : r.who === p.n));
    const usual = p => { const wd = new Set(pun.filter(q => q.in && isoDay(new Date(q.in)) < lo && (q.pid ? q.pid === p.id : same(q.who, p.n))).map(q => new Date(q.in).getDay())
      .concat(P.sched().filter(s => s.who === p.n && s.date < lo).map(s => wdOf(s.date))));
      for (let d = lo; d <= hi && d <= t; d = addDays(d, 1)) if (wd.has(wdOf(d))) return true;
      return false; };
    const hot = p => (due || worked(p, hi)) && !offWk(p) && (hi < t || usual(p));
    // fixw37 (a05): someone with a missed clock-out is said once, on the "Not counted" line, not as no clock-ins too
    const mw = A.missedWho ? A.missedWho(lo, hi) : [], openP = p => mw.some(q => q.pid ? q.pid === p.id : same(q.who, p.n));
    if (P) P.active().filter(p => p.tier !== 'owner' && !byWho[sh.keyOf(p)] && !ids.has(p.id) && !out(p) && +P.rateOf(p) > 0).forEach(p => {
      const L = P.sched().filter(s => s.who === p.n && s.date >= lo && s.date <= hi), m = L.filter(ended).reduce((a, s) => a + shiftMin(s), 0), all = L.reduce((a, s) => a + shiftMin(s), 0);
      // Dec 28 (a09): each shift at the rate in force on its day
      const byDay = list => list.reduce((o, s) => (o[s.date] = (o[s.date] || 0) + shiftMin(s), o), {}), dAll = byDay(L), dEnd = byDay(L.filter(ended));
      if (all > m){ plan += (wkPay(p, dAll, all) - wkPay(p, dEnd, m)) * (1 + A.PAYROLL_TAX); planWho.push(p.n); }
      if (!m){ if (!L.length && !openP(p)){ noPay.push(p.n); noPayP.push(p); if (hot(p)) noPayHot.push(p.n); } return; }
      estW += by[p.id] = wkPay(p, dEnd, m); estMin += m; estWho.push(p.n); });
    // fixw36 (anchor 24, a08): fixing Sam's Sunday clock-out gave him clock-in hours, and his shifts still to come left
    // Planned pay. Someone with clock-ins this week keeps planned pay for shifts not ended yet on days with no clock-in.
    if (P) P.active().filter(p => p.tier !== 'owner' && (byWho[sh.keyOf(p)] || ids.has(p.id)) && !out(p) && +P.rateOf(p) > 0).forEach(p => {
      const wd = dm[sh.keyOf(p)] || {}, L = P.sched().filter(s => s.who === p.n && s.date >= lo && s.date <= hi && s.date >= wk && s.date <= addDays(wk, 6) && !ended(s) && !wd[s.date]);
      if (!L.length) return;
      const m0 = byWho[sh.keyOf(p)] || 0, d2 = Object.assign({}, wd); let add = 0;
      L.forEach(s => { d2[s.date] = (d2[s.date] || 0) + shiftMin(s); add += shiftMin(s); });
      plan += (wkPay(p, d2, m0 + add) - wkPay(p, wd, m0)) * (1 + A.PAYROLL_TAX); planWho.push(p.n); });
    est = A.withTax(estW);
    // Shifts that ended with no clock-in, for someone who clocked in on other days that week: their hours left labor with
    // no word, so Left over went up. Counted here to say so; never added to labor (they may not have come in).
    const gone = {n:0, min:0, cost:0};
    if (P) P.active().filter(p => p.tier !== 'owner' && (byWho[sh.keyOf(p)] || ids.has(p.id)) && !out(p) && !pun.some(q => q.typedWk && q.in && isoDay(new Date(q.in)) >= wk && isoDay(new Date(q.in)) <= addDays(wk, 6) && (q.pid ? q.pid === p.id : same(q.who, p.n)))).forEach(p => {
      const wd = dm[sh.keyOf(p)] || {}, off = ((S().shifts.away || {})[S().site]) || [], mine = x => sh.awayFor ? sh.awayFor(x, p) : x.who === p.n,
        L = P.sched().filter(s => s.who === p.n && s.date >= lo && s.date <= hi && s.date >= wk && s.date <= addDays(wk, 6) && ended(s) && !wd[s.date] && !off.some(r => r.date === s.date && mine(r))
          && !pun.some(q => q.in && (sh.dayOf ? sh.dayOf(q.in) : isoDay(new Date(q.in))) === s.date && (q.pid ? q.pid === p.id : same(q.who, p.n))));
      L.forEach(s => { const m = shiftMin(s); gone.n++; gone.min += m; gone.cost += m/60 * (A.rateOn(p, s.date) || 0) * (1 + A.PAYROLL_TAX); }); });
    // fixw38 (a03): someone on Team with no pay set was never named (Team's "No pay yet")
    const noRate = P ? P.active().filter(p => p.tier !== 'owner' && !out(p) && !(+P.rateOf(p) > 0)).map(p => p.n) : [];
    return {by, cost:cost + est, hours:(min + estMin)/60, unknown, noRate, clock:cost, clockHours:min/60, clockWho:who, est, estHours:estMin/60, estWho, noPay, noPayP, noPayHot, plan, planWho, gone};
  }
  // "2 scheduled shifts have no clock-in (17 h, about $415 with employer taxes)", with what it does to the number
  A.goneSay = g => g && g.n ? (g.n === 1 ? '1 scheduled shift has' : g.n+' scheduled shifts have')+' no clock-in ('+Math.round(g.min / 6) / 10+' h'+(g.cost >= 1 ? ', about '+whole(g.cost)+' with employer taxes' : '')+'). '+(g.n === 1 ? 'Its' : 'Their')+' pay is not taken off here. ' : '';
  function other(wk){
    const end = addDays(wk, 7);
    return (S().exp || []).filter(x => x.site === S().site && x.date >= wk && x.date < end && !SKIP_EXP.includes(x.cat) && !spread(x)).reduce((a, x) => a + (+x.amt || 0), 0);
  }
  // fixp1 (p03): an owner draw is cash out, not a cost, and staff never see it. fixp12 (p28): never in Left over either
  const DRAW = 'Owner draw or personal';
  const draws = wk => { const end = addDays(wk, 7);
    return (S().exp || []).filter(x => x.site === S().site && x.date >= wk && x.date < end && x.cat === DRAW && !spread(x)).reduce((a, x) => a + (+x.amt || 0), 0); };
  // Anchor 9 (a03, a04): an expense can say the month it covers (x.covers, "2027-01"; else its own month). Rent, and a
  // bill marked for another month, spread over the days of the month covered, never before the opening day.
  // Anchor 15: Money and Tax year's months count it in that month too; the tax return counts it when paid.
  const covers = x => /^\d{4}-\d\d$/.test(x.covers || '') ? x.covers : String(x.date || '').slice(0, 7);
  const spread = x => x.cat === RENT || covers(x) !== String(x.date || '').slice(0, 7);
  // Dec 27 (a03): opening day not given yet: the store's first record (a sales day, clock-in or expense), so a bill
  // typed on day one is never spread into the weeks before it
  const firstRec = () => { const site = S().site, pu = ((S().shifts || {}).punches || {})[site] || [];
    return [...(A.daySales ? A.daySales.typed('2000-01-01', addDays(isoDay(new Date()), 1), site).map(x => x.d) : []),
      ...pu.filter(q => q.in).map(q => isoDay(new Date(q.in))), ...(S().exp || []).filter(x => x.site === site && x.date).map(x => x.date)].sort()[0] || ''; };
  const openDay = (y, fr) => { try { return (A.books && A.books.openedFor ? A.books.openedFor(y) : (S().tax || {}).opened) || (fr ? fr() : firstRec()); } catch(e){ return ''; } };
  const moName = k => new Date(k+'-15T12:00:00').toLocaleString('en-US', {month:'long'});
  // Wave 10 (zv337 #3): rent is for the month, so a week takes its share of the rent logged in that month (each day
  // 1/days-in-month), not the whole month in the week it was paid. {amt, of: rent logged in those months}.
  function rentShare(wk){
    const ex = (S().exp || []).filter(x => x.site === S().site && spread(x)), byMo = {}, moved = []; let amt = 0;
    ex.forEach(x => { const k = covers(x); byMo[k] = (byMo[k] || 0) + (+x.amt || 0); });
    const of = new Set(), parts = []; let f1 = null; const fr = () => (f1 = f1 != null ? f1 : firstRec());
    for (let i = 0; i < 7; i++){ const d = addDays(wk, i), k = d.slice(0, 7); if (!byMo[k]) continue;
      // Dec 27 (a03): each day is 1/days-in-month of the rent; days before opening are dropped, not moved onto open days
      const op = openDay(+k.slice(0, 4), fr), dim = new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate();
      if (op && d < op) continue;
      amt += byMo[k] / dim; of.add(k);
      const pt = parts.find(q => q.k === k); if (pt){ pt.to = d; pt.n++; pt.amt += byMo[k] / dim; } else parts.push({k, from:d, to:d, n:1, amt:byMo[k] / dim}); }
    // a bill paid in one month for another, paid this week or counted in this week: said in one line
    ex.forEach(x => { const k = covers(x); if (k !== String(x.date).slice(0, 7) && ((x.date >= wk && x.date < addDays(wk, 7)) || of.has(k))) moved.push(x); });
    // anchor 18 (a04): the days each month's share is for ("the Jan 1–2 share of January rent"), when not a whole week
    const md = d => new Date(d+'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric'}),
      span = q => md(q.from)+(q.to > q.from ? '–'+q.to.slice(8).replace(/^0/, '') : ''),
      part = parts.length && !(parts.length === 1 && parts[0].n === 7) ? parts.map(q => money(Math.round(q.amt*100)/100)+' = the '+span(q)+' share of '+moName(q.k)+' rent ('+money(byMo[q.k])+')').join(' + ') : '';
    return {amt:Math.round(amt*100)/100, of:[...of].reduce((a, k) => a + byMo[k], 0), moved, part, parts, byMo, spans:parts.map(span).join(' + ')};
  }
  // Anchor 9 (a01): supplier bills on terms not paid yet (Bills and accounts), next to Left over
  function owedStock(){
    const l = ((((S().cashflow || {})[S().site] || {}).accounts) || []).filter(a => ['vendor', 'credit'].includes(a.kind) && +a.balance > 0)
      .sort((x, y) => String(x.due || '9').localeCompare(String(y.due || '9')));
    if (!l.length) return '';
    const tot = l.reduce((a, x) => a + (+x.balance || 0), 0), each = l.slice(0, 2).map(x => (x.name || 'A supplier')+(x.due ? ', due '+A.fmtDate(x.due).replace(/, \d{4}$/, '') : ''));
    return h('p',{class:'small owedstock'}, h('a',{href:'#/bills'},'Owed for stock, not yet paid'), ': '+money(tot)+' ('+each.join('; ')+(l.length > 2 ? '; and '+(l.length - 2)+' more' : '')+'). Not in Left over until you pay it.');
  }
  // w16 (a03): pay typed in Expenses (Payroll, not a pay run marked paid, which the clock already counts) is labor in the
  // week it was paid. What it does to the clocked pay (ns4: $30 from the drawer stood in for $603.69 of clocked labor):
  //   same   the owner said these hours are on the clock already: the clock counts them, so it is not added
  //   extra  the owner said it is other pay, or it is under half of the clocked wages it could stand for: added on top
  //   one/all  about the size of the pay itself, or nothing is on the clock: it stands for that person's pay, or for
  //          everyone's (a store that only types its payroll), and the clock and schedule are left out
  // mo: for a whole month, where a light or unfinished week is not the one to measure against.
  const isHand = x => x.site === S().site && x.cat === 'Payroll' && !!x.date && !/^payroll:/.test(x.src || '');
  const wordIn = (t, w) => w.length > 1 && (' '+String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')+' ').includes(' '+w.toLowerCase()+' ');
  function payKinds(wk, mo){
    const ex = (S().exp || []).filter(x => isHand(x) && x.date >= wk && x.date < addDays(wk, 7)), out = {same:[], extra:[], all:[], one:[], ask:[]};
    if (!ex.length) return out;
    const team = (((S().shifts || {}).team || {})[S().site] || []).filter(p => p.tier !== 'owner'), said = new Set((((S().payroll || {}).runs) || []).flatMap(r => r.notPay || [])),
      memo = {}, by = w => memo[w] = memo[w] || (() => { try { return labor(w).by || {}; } catch(e){ return {}; } })(), last = addDays(wk, -7), cents = v => Math.round(v * 100),
      bare = n => String(n || '').replace(/ \(sample\)$/, ''), first = p => bare(p.n).split(' ')[0], lone = p => team.filter(q => first(q).toLowerCase() === first(p).toLowerCase()).length === 1;
    const who = x => { const l = team.filter(p => [x.payee, x.note].some(n => n && ((A.samePerson && A.samePerson(p.n, n)) || wordIn(n, bare(p.n)) || (lone(p) && wordIn(n, first(p))))));
      if (l.length) return l.length === 1 ? l[0] : null;
      const m = team.filter(p => [wk, last].some(w => by(w)[p.id] > 0 && cents(by(w)[p.id]) === cents(+x.amt))); return m.length === 1 ? m[0] : null; };
    const wages = (w, p) => p ? by(w)[p.id] || 0 : Object.values(by(w)).reduce((a, v) => a + v, 0);
    const base = p => { const a = wages(wk, p), b = wages(last, p); let v = mo || addDays(wk, 6) >= isoDay(new Date()) ? Math.max(a, b) : a || b;
      for (let w = weekStart(wk.slice(0, 8)+'01'); mo && !v && w.slice(0, 7) <= wk.slice(0, 7); w = addDays(w, 7)) v = wages(w, p);
      return v; };
    const open = new Map();
    ex.forEach(x => { if (x.payIs === 'same') return out.same.push(x); if (x.payIs === 'extra' || said.has(x.id)) return out.extra.push(x);
      const p = who(x), k = p ? p.id : ''; if (!open.has(k)) open.set(k, {p, l:[]}); open.get(k).l.push(x); });
    open.forEach(({p, l}) => { const v = base(p), sum = l.reduce((a, x) => a + (+x.amt || 0), 0);
      if (v > 0) out.ask.push(...l);
      if (v > 0 && sum * 2 < v) out.extra.push(...l); else if (p) out.one.push(...l.map(x => ({x, p}))); else out.all.push(...l); });
    return out;
  }
  const sumOf = l => Math.round(l.reduce((a, x) => a + (+x.amt || 0), 0) * 100) / 100;
  // skip: whose clock and schedule pay is left out ('all', ids or null)
  const skipOf = k => k.all.length ? 'all' : k.one.length ? new Set(k.one.map(q => q.p.id)) : null;
  // the same for Money's month (daysales.js monthPay): {skip, same: what the clock already has in it}
  // one screen asks for the same year several times while it draws: kept until that draw is over
  let typedMemo = null;
  A.typedPay = (from, to) => { const k = JSON.stringify([from, to, S().site, (S().exp || []).filter(isHand).map(x => [x.id, x.date, x.amt, x.payIs]), (((S().payroll || {}).runs) || []).map(r => r.notPay || 0)]);
    if (!typedMemo){ typedMemo = new Map(); setTimeout(() => { typedMemo = null; }, 0); }
    if (!typedMemo.has(k)) typedMemo.set(k, typedPayOf(from, to));
    return typedMemo.get(k); };
  const typedPayOf = (from, to) => { const m = {skip:null, same:0, extra:[]}, ids = new Set(); let all = false;
    for (let wk = weekStart(from); wk <= to; wk = addDays(wk, 7)){ const k = payKinds(wk, true), mine = x => x.date >= from && x.date <= to;
      all = all || k.all.some(mine); k.one.filter(q => mine(q.x)).forEach(q => ids.add(q.p.id)); m.same += sumOf(k.same.filter(mine)); m.extra.push(...k.extra.filter(mine)); }
    m.skip = all ? 'all' : ids.size ? ids : null; m.same = Math.round(m.same * 100) / 100; return m; };
  function payExp(wk){
    const k = payKinds(wk), on = k.all.concat(k.one.map(q => q.x), k.extra);
    return {amt:sumOf(on), n:on.length + k.same.length, skip:skipOf(k), names:k.all.length ? [] : k.one.map(q => q.p.n), k};
  }
  // what the pay logged in Expenses did to labor, with the one question only the owner can answer
  function payExpSay(pe){
    const k = pe.k, names = l => l.join(', ').replace(/, ([^,]*)$/, ' and $1'), x1 = l => money(sumOf(l)), set = (x, v) => { if (v) x.payIs = v; else delete x.payIs; A.save(); A.route(); },
      btn = (t, c, on) => h('button',{class:c,type:'button',onclick:on}, t);
    const say = [k.extra.length ? x1(k.extra)+' is added on top of the time clock.' : '', k.one.length ? x1(k.one.map(q => q.x))+' counts as the pay for '+names([...new Set(k.one.map(q => q.p.n))])+', in place of their clock-ins.' : '',
      k.all.length ? x1(k.all)+' counts as everyone\'s pay, in place of the time clock and schedule this week.' : '', k.same.length ? x1(k.same)+' is pay for hours on the time clock, so it is not added again.' : ''].filter(Boolean).join(' ');
    return h('span',{class:'payexpsay'}, 'Pay logged in Expenses (Payroll) this week: '+x1(pe.k.same.concat(pe.k.extra, pe.k.all, pe.k.one.map(q => q.x)))+'. '+say,
      k.ask.map(x => h('span',{class:'row small payask'}, 'Is the '+money(+x.amt)+' on '+A.fmtDate(x.date).replace(/, \d{4}$/, '')+' pay for hours already on the time clock? ', btn('Yes, same pay', 'btn ghost sm', () => set(x, 'same')), ' ', btn('No, it is other pay', 'btn ghost sm', () => set(x, 'extra')))),
      k.same.concat(k.extra).filter(x => x.payIs).map(x => h('span',{class:'row small'}, 'You said the '+money(+x.amt)+' is '+(x.payIs === 'same' ? 'the same pay' : 'other pay')+'. ', btn('Undo', 'linkbtn', () => set(x, '')))));
  }
  // Dec 27 (a05, a06): sales with no item costs showed gross profit = sales ("left over $5,009" on $6,293). Then item
  // costs are an estimate from the usual margin for the store's kind (the checked figure How you compare uses,
  // compare-data.js). The Weekly summary, Today and Money use this one rule. No checked margin for the kind: null.
  A.cogsGuess = sales => {
    const CD = window.SSCompareData, w = A.words ? A.words() : {}, k = w.kind === 'food' ? 'cafe' : w.kind || 'bookstore';
    const b = CD && sales > 0 ? CD.BENCH.find(x => x.metric === 'gm' && x.types[k] === 'close') : null;
    if (!b) return null;
    const who = b.label.replace(/\s*\(.*$/, '').replace(/^T/, 't');
    return {amt:Math.round(sales * (1 - b.v / 100) * 100) / 100, pct:b.v, say:'the '+b.v+'% a '+who+' keeps ('+b.year+' data)', kind:who.replace(/^typical (independent )?/, '')};
  };
  const prodOf = s => Math.max(0, s.net - (s.typedUntaxed || 0));
  // w18 (a03, a05, a06): one yardstick for both weeks. If either week's item costs are the estimate, the other week's
  // stock bought moves to its own row and that week uses the estimate too, so Left over compares like with like.
  function align(a, b){
    const xs = [a, b].filter(x => x.s);
    if (!xs.some(x => x.s.cogsEst) || !xs.some(x => x.s.cogsFrom === 'exp' && !x.s.cogsEst && x.s.cogs > 0)) return;
    xs.forEach(x => { const s = x.s; if (s.cogsFrom !== 'exp') return;
      s.bought = s.cogsEst ? 0 : s.cogs;
      if (!s.cogsEst){ const g = A.cogsGuess(prodOf(s)); s.cogs = g ? g.amt : 0; s.cogsEst = g || null; }
      x.gross = s.net - s.cogs; x.left = x.gross - x.l.cost - x.o; });
    a.same = b.same = true;
  }
  async function week(wk){
    const pe = payExp(wk), s = await sales(wk), l = labor(wk, null, null, pe.skip), rent = rentShare(wk), dr = S().tier === 'owner' ? draws(wk) : 0, o = other(wk) - draws(wk) + rent.amt;
    if (pe.n){ l.exp = pe; l.cost += pe.amt; }
    // Only typed sales (no Shopify lines): there are no item costs, so stock bought that week (Expenses) stands in for them.
    if (s && s.typedNet && !s.shopLines){ const end = addDays(wk, 7);
      s.cogs = (S().exp || []).filter(x => x.site === S().site && x.date >= wk && x.date < end && COGS_EXP.includes(x.cat)).reduce((a, x) => a + (+x.amt || 0), 0);
      s.cogsFrom = 'exp'; }
    // hours brought in from an old system and not paid here yet: an estimate, the same one Money takes off its month
    const old = A.books && A.books.oldPay && !pe.skip ? await A.books.oldPay(wk, addDays(wk, 6), S().site).catch(() => null) : null;
    if (old){ l.old = old; l.cost += old.cost; l.hours += old.hours; const no = n => !old.who.some(w => A.samePerson ? A.samePerson(w, n) : w === n);
      l.noPay = l.noPay.filter(no); l.noPayHot = l.noPayHot.filter(no); l.noPayP = l.noPayP.filter(p => no(p.n)); }
    // Dec 27 (a05, a06): no item costs at all (no stock bought, none in Shopify): estimated from the usual margin
    // w18 (a03): the part not taxed (services, classes) has no item cost, so the estimate is on the products part only
    if (s && s.net > 0 && !s.covered && !(s.cogs > 0)){ const g = A.cogsGuess(prodOf(s)); if (g){ s.cogs = g.amt; s.cogsEst = g; } }
    const gross = s ? s.net - s.cogs : null;
    // Anchor 8 (a04): typed sales only: labor % waits until every open day so far has its sales (it compared a week
    // of pay with one typed day). open: days the store was open up to yesterday (today too once it is typed).
    if (s && s.typedNet && !s.shopLines && A.daySales && A.daySales.openDay){ const t = isoDay(new Date()), have = new Set(A.daySales.typed(wk, addDays(wk, 7), S().site).map(x => x.d));
      // Dec 27 (a04, a06, a08): with the time clock in use that week, a day with no clock-ins and no sales counts as closed
      // for labor % (Christmas, closed Sundays). It is not saved as closed: Money, the Close card and the drawer log keep their rules.
      const sh = window.SSShifts, worked = new Set(((((S().shifts || {}).punches) || {})[S().site] || []).filter(p => p.in).map(p => sh && sh.dayOf ? sh.dayOf(p.in) : String(p.in).slice(0, 10)).filter(d => d >= wk && d < addDays(wk, 7)));
      for (let d = wk; d < addDays(wk, 7) && (d < t || (d === t && have.has(d))); d = addDays(d, 1)) if (!have.has(d) && A.daySales.openDay(d) && (!worked.size || worked.has(d))){ s.salesMiss = (s.salesMiss || 0) + 1; (s.missDays = s.missDays || []).push(d); } }
    return {wk, s, l, o, rent, gross, dr, left: s ? gross - l.cost - o : null};
  }
  // w31 (a05): a week and the week before on one yardstick (align). The Weekly summary, Today and Money all use this,
  // so one week never has two Left overs.
  const pair = wk => Promise.all([week(wk), week(addDays(wk, -7))]).then(([a, b]) => { align(a, b); return [a, b]; });
  const salesDays = a => a.s ? (a.s.days || []).length + (a.s.typedDays || 0) : 0;

  // noShop: Shopify isn't connected, so the sales rows say so instead of showing $0.00 (Christian, Dec 9 2026).
  function table(a, b, noShop){
    const row = (t, x, y, strong) => h('tr',null, h('td',null, strong ? h('b',null,t) : t), h('td',null, strong ? h('b',null,x) : x), h('td',{class:'muted'}, y));
    const m = v => v == null ? '—' : money(v);
    // Wave 8 (zv316 #6): a dash always says why, so an empty row never looks like lost numbers
    const dash = why => [h('span',null,'—'), ' ', h('span',{class:'small muted'}, why)];
    const gp = x => x.gross == null ? dash('no sales in') : m(x.gross);
    const est = (v, x) => x && x.s && x.s.cogsEst ? [v, h('br'), h('span',{class:'small muted cogsest'},'estimate')] : v;
    // fixw35 (a05, a07): the estimate says how to make it real, right on its row (owner: the shelf box on Tax year)
    const shelfA = () => A.books && A.books.toShelf && A.books.isOwner && A.books.isOwner() ? [h('br'), h('a',{class:'small shelflink',href:'#/books',onclick:A.books.toShelf},'Make this real: type your shelf value ›')] : null;
    const estC = (v, x) => x === a && x.s && x.s.cogsEst ? [est(v, x), shelfA()] : est(v, x);
    // Anchor 10 (a05): the estimate is the usual margin for the kind of store, so it says so (never a bare big percent)
    const gmEst = x => [pct(prodOf(x.s) - x.s.cogs, prodOf(x.s))+': ', h('span',{class:'small cogsest'}, 'typical '+(x.s.cogsEst.kind || 'store')+', not yours yet ('), h('a',{href:'#/receiving',class:'small'},'add item costs'), h('span',{class:'small'},')')];
    const gm = x => !x.s ? dash('no sales in') : x.s.cogsEst ? gmEst(x) : !x.s.covered ? dash(x.s.cogsFrom === 'exp' ? 'no item costs' : x.s.net ? 'no item costs in Shopify' : 'no sales') : pct(x.s.covered - x.s.cogs, x.s.covered);
    // Wave 8 (zv315 #2, zv322 #2): scheduled pay is marked as an estimate; missing pay is said next to Left over
    // Wave 9 (zv325 #4, zv324 #6): labor has the employer taxes in it, so say the pay and the taxes apart
    const split = x => { const c = x.l.cost - (x.l.exp ? x.l.exp.amt : 0);
      return [c > 0 ? [h('br'), h('span',{class:'small muted'}, A.payTax(c))] : null, x.l.exp && x.l.exp.amt ? [h('br'), h('span',{class:'small muted payexp'}, 'pay logged in Expenses: '+money(x.l.exp.amt))] : null]; };
    const lab = x => x.l.est ? [m(x.l.cost), ...split(x), h('br'), h('span',{class:'small muted'}, x.l.clock ? 'part is an estimate from the schedule' : 'estimate from the schedule')] : [m(x.l.cost), ...split(x)];
    const labOld = x => x.l.old ? [lab(x), h('br'), h('span',{class:'small muted payold'}, 'estimate: '+A.oldPaySay(x.l.old))] : lab(x);
    const warn = x => (x.l.noPayHot || []).length ? '⚠ pay missing for '+x.l.noPayHot.length+(x.l.noPayHot.length > 1 ? ' people' : ' person') : (x.l.unknown || []).length ? '⚠ no pay rate for '+x.l.unknown.length+(x.l.unknown.length > 1 ? ' people' : ' person') : x.l.est ? '⚠ uses scheduled pay' : '';
    // w23 (a03): hourly people with no hours or shifts that week (a store with no time clock): said on Left over itself,
    // with Type their hours. ⚠ in bold once they have worked here or pay is due (w22); before that a calm line.
    const nm = l => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
    const hrsGo = e => { const d = document.querySelector('details.weekhrsbox'); if (!d) return; e.preventDefault(); d.open = true; d.scrollIntoView({block:'center'}); };
    const hrsA = () => h('a',{href:'#/timesheets',onclick:hrsGo},'Type their hours ›');
    const noHrs = x => { const hot = x.l.noPayHot || [], all = x.l.noPay || [];
      // fixw37 (a05): in the week still going it is "not clocked in yet", not "pay missing"
      if (hot.length) return h('b',{class:'small warnc nohrsleft'}, (x === a && now ? '⚠ Not clocked in yet this week: '+nm(hot)+'. Their pay is not in Left over. ' : '⚠ pay missing for '+hot.length+(hot.length > 1 ? ' people' : ' person')+' ('+nm(hot)+'): not in Left over. '), hrsA());
      return all.length && x.s && x.s.net > 0 && !x.l.clockHours && !x.l.est ? h('span',{class:'small nohrsleft'}, 'Not in this: pay for '+nm(all)+' (no hours yet). ', hrsA()) : null; };
    // fixw35 (a04): "after bills due" left this cell: Free to spend above is the one figure after bills
    const left = x => { const n = noHrs(x), w = n && (x.l.noPayHot || []).length ? '' : warn(x), v = est(h('b',null,m(x.left)), x);
      return [v, n ? [h('br'), n] : null, w ? [h('br'), h('span',{class:'small warnc'}, w)] : null, goneA(x)]; };
    const ns = noShop ? h('span',{class:'small'}, shopReg() ? [h('a',{href:'#/shopify'},'Connect Shopify'), ' or ', h('a',{href:'#/sales'},'type your sales')] : h('a',{href:'#/sales'},'Type your sales')) : null, sh = (x, y) => noShop ? [ns.cloneNode(true), h('span',{class:'small muted'},'—')] : [x, y];
    const r = (t, pair, strong) => row(t, pair[0], pair[1], strong);
    // w24 (a05, a06, a08): "Closed that day" right next to each day it waits for (same rule as Today's sales)
    const shutBtns = x => { const D = A.daySales, f = firstSale(x.s.missDays || []), l = (x.s.missDays || []).filter(d => !f || d >= f);
      if (f) return [h('br'), openedBtn(f)].concat(l.length && l.length < 3 && D.canShut && D.canShut() ? l.map(d => [h('br'), h('button',{class:'linkbtn small weekshut',type:'button','data-day':d,onclick:() => D.markShut(d, true)},'Closed '+dayShort(d)+'?')]) : []);
      return l.length && l.length < 3 && D.canShut && D.canShut() ? l.map(d => [h('br'), h('button',{class:'linkbtn small weekshut',type:'button','data-day':d,onclick:() => D.markShut(d, true)},'Closed '+dayShort(d)+'?')]) : null; };
    const lp = x => !x.s ? '—' : x.s.salesMiss ? [dash(laborWait(x)), shutBtns(x)] : pct(x.l.cost, x.s.net);
    // w18 (a03): every column says its week; services (the part not taxed) and products on lines of their own
    const now = a.wk === weekStart(isoDay(new Date())), wkOf = x => 'Week of '+A.fmtDate(x.wk), wkof = x => 'week of '+A.fmtDate(x.wk); // w33 (a08): not "dec 13"
    const tag = (v, x) => [v, h('br'), h('span',{class:'small muted wktag'}, x === a && now ? 'this week' : wkof(x))];
    const unt = x => (x.s && x.s.typedUntaxed) || 0, split2 = unt(a) > 0 || unt(b) > 0;
    const goneA = x => x.l.gone && x.l.gone.n ? [h('br'), h('span',{class:'small warnc noclockin'}, A.goneSay(x.l.gone), x === a ? h('a',{href:'#/timesheets/wk.'+x.wk},'Fix on Timesheets ›') : null)] : null;
    return h('table',{class:'tbl'}, h('thead',null, h('tr',null, h('th',null,''), h('th',null, now ? 'This week so far ('+wkof(a)+')' : wkOf(a)), h('th',null,'Week before ('+wkof(b)+')'))),
      h('tbody',null,
        r('Sales', sh(m(a.s && a.s.net), m(b.s && b.s.net)), true),
        // fixw38 (a01): Today's sales shows the day's products with tax in; here they are before tax, so each says which
        split2 ? r('· Products (before tax)', sh(m(a.s && prodOf(a.s)), m(b.s && prodOf(b.s)))) : null,
        split2 ? r(A.untaxedName && A.untaxedName() ? '· ' + A.untaxedName() + ' (not taxed)' : A.words().kind === 'services' ? '· Services (part not taxed)' : '· Part not taxed', sh(m(unt(a)), m(unt(b)))) : null,
        // fixp14 (p31): typed sales have no order count, so the row only showed a dash: it shows when Shopify sent a count
        (a.s && a.s.orders) || (b.s && b.s.orders) ? r('Orders', sh(a.s && a.s.orders ? String(a.s.orders) : '—', b.s && b.s.orders ? String(b.s.orders) : '—')) : null,
        r(a.same ? 'Cost of items sold (estimate, both weeks)' : a.s && a.s.cogsFrom === 'exp' && !a.s.cogsEst ? 'Stock bought this week (Expenses)' : 'Cost of items sold' + (split2 ? ' (products only)' : ''), sh(estC(m(a.s && a.s.cogs), a), est(m(b.s && b.s.cogs), b))),
        a.same ? r('Stock bought (Expenses), not taken off above', sh(m(a.s && a.s.bought), m(b.s && b.s.bought))) : null,
        // w33 (a03): with stock bought standing in for item costs, say what the row really is
        r(a.s && a.s.cogsFrom === 'exp' && !a.s.cogsEst && !a.same ? 'Sales minus stock bought this week' : 'Gross profit', sh(est(gp(a), a), est(gp(b), b))),
        r(split2 ? 'Gross margin on products' : 'Gross margin', sh(gm(a), gm(b))),
        // fixw36 (a05): the Labor row opens Timesheets on that week
        row(h('a',{class:'weeklabor',href:'#/timesheets/wk.'+a.wk},'Labor ('+A.fmtHrs(a.l.hours*60)+')'), labOld(a), labOld(b)),
        // Dec 27 (a04): the employer taxes are inside it, so say them apart as Labor and Timesheets do
        a.l.plan > 0 ? row('Planned pay (not yet worked)', [m(a.l.plan), h('br'), h('span',{class:'small muted plansplit'}, A.payTax(a.l.plan)+' (estimate)'), h('br'), h('span',{class:'small muted planpay'},'shifts still to come; not in Labor or Left over')], '—') : null,
        r('Labor as % of sales', sh(lp(a), lp(b)), true),
        row('Other costs (Expenses)', a.rent.amt ? [m(a.o), h('br'), h('span',{class:'small muted rentshare'},'with rent: '+(a.rent.part ? 'the '+a.rent.spans+' share' : 'this week\'s share')+', '+money(a.rent.amt))] : m(a.o), m(b.o)),
        // fixp12 (p28 #1): owner draws are cash out, not a cost: their own row, not in Left over (owner only: dr)
        a.dr > 0 || b.dr > 0 ? row('Owner draws (not a cost)', [m(a.dr), h('br'), h('span',{class:'small muted drawrow'},'cash you took out; not in Left over')], m(b.dr)) : null,
        noShop ? r('Left over', ['—', h('span',{class:'small muted'},'—')], true) : h('tr',null, h('td',null, h('b',null, now ? 'Left over this week' : 'Left over'), a.rent.amt || b.rent.amt ? [h('br'), h('span',{class:'small muted leftrent'},'(rent counted as this week\'s share)')] : null), h('td',null, tag(left(a), a)), h('td',{class:'muted'}, tag(est(h('b',null,m(b.left)), b), b)))));
  }
  // A made-up week, only behind a tap and labelled, so the rows make sense before your own numbers come in.
  function example(){
    const x = (window.SSFillIn.sections.week || {}).example; if (!x || !A.words().isBook) return null; // Wave 8 (zv315 #10): a bookstore's week, so bookstores only
    const v = Object.fromEntries(x.rows), gross = v['Sales'] - v['Cost of items sold'], left = gross - v['Labor (40 h)'] - v['Other costs (Expenses)'];
    const row = (t, val, strong) => h('tr',null, h('td',null, strong ? h('b',null,t) : t), h('td',null, strong ? h('b',null,val) : val));
    return h('details',{class:'card gbox'}, h('summary',null, h('b',null,'See an example week'), h('span',{class:'chip grey'},'Example, not your store')),
      h('p',{class:'small muted'}, x.note),
      h('table',{class:'tbl'}, h('tbody',null,
        row('Sales', money(v['Sales']), true), row('Orders', String(v['Orders'])), row('Cost of items sold', money(v['Cost of items sold'])),
        row('Gross profit', money(gross)), row('Gross margin', pct(gross, v['Sales'])), row('Labor (40 h)', money(v['Labor (40 h)'])),
        row('Labor as % of sales', pct(v['Labor (40 h)'], v['Sales']), true), row('Other costs (Expenses)', money(v['Other costs (Expenses)'])),
        row('Left over', money(left), true))),
      h('p',{class:'small'}, A.ownWords('Read it top to bottom: what came in, minus what the books cost you, is gross profit. Take out pay and the bills, and what\'s left is the week\'s real result.')));
  }
  // w18 (a05, a06): with both weeks on the estimate, say so; the stock bought is on its own row
  const cogsSay = s => (s.bought > 0 ? 'Item costs are an estimate in both weeks, so the weeks compare like with like: '+s.cogsEst.say+'. The '+money(s.bought)+' of stock bought is on its own row.'
    : 'No item costs this week'+(s.cogsFrom === 'exp' ? ' (no stock bought)' : '')+', so they are an estimate'+(s.bought === 0 ? ' in both weeks, so the weeks compare like with like' : '')+': '+s.cogsEst.say+'.') + (s.typedUntaxed > 0 ? ' The part not taxed has no item cost.' : '');
  // w22 (a06): one labor % rule for this screen and Today: it waits for every open day's sales, and says which day
  const dayShort = d => new Date(d+'T12:00:00').toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'});
  const laborWait = x => { const l = x.s.missDays || []; return 'waits for sales on '+(l.length > 2 ? l.length+' days' : l.map(dayShort).join(' and ')); };
  const laborSay = x => x.s.salesMiss ? ' Labor % '+laborWait(x)+'.' : x.s.net ? ' Labor was '+pct(x.l.cost, x.s.net)+' of sales.' : '';
  // Dec 27 (a04): days before the store's first sales, with no opening day saved: "Opened Dec 23?" saves that day (owner)
  const firstSale = days => { const B = A.books, D = A.daySales;
    if (!B || !B.isOwner || !B.isOwner() || !B.saveOpened || !days.length || (S().tax || {}).opened || B.openedFor(+days[0].slice(0, 4))) return '';
    const f = (D.typed('2000-01-01', addDays(isoDay(new Date()), 1), S().site)[0] || {}).d || '';
    return f && days.some(d => d < f) ? f : ''; };
  const openedBtn = f => h('button',{class:'linkbtn small weekopened',type:'button',onclick:() => A.books.saveOpened(f)},'Opened '+dayShort(f).replace(/^\w+, /, '')+'?');
  // Dec 27 (a05, a06): name the days with no sales, each with Add sales and (owner, or a store with a schedule) "Closed that day"
  function missLine(days){
    const f = firstSale(days); if (f) days = days.filter(d => d >= f);
    const D = A.daySales, lbl = d => new Date(d+'T12:00:00').toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'})+(A.holidayName(d) ? ' ('+A.holidayName(d)+')' : '');
    return ['Labor as % of sales waits until every open day has its sales typed, so it doesn\'t compare a week of pay with a few days of sales.',
      f ? [' Days before your first sales may be before you opened. ', openedBtn(f)] : '', days.length ? ' No sales typed:' : '',
      days.length ? h('ul',{class:'weekmiss'}, days.map(d => h('li',{'data-day':d}, lbl(d)+' ', h('a',{href:'#/sales/'+d},'Add sales'),
        D.canShut && D.canShut() ? [' · ', h('button',{class:'linkbtn',type:'button',onclick:() => D.markShut(d, true)},'Closed that day')] : null))) : '',
      D.noHours && D.noHours() ? h('a',{class:'hourslink',href:'#/facts/closed'},'Closed the same day every week? Set regular closed days ›') : null];
  }
  // fixw34 (a03): "Labor is over 25%" fired at 35.5% for a salon. The usual range by kind of store, from the sources in
  // docs/improve/labor-sources.md; a kind with no checked figure keeps the 25% line and says so.
  A.laborBench = () => laborBench(); // fixw34 test hook
  function laborBench(){
    const w = A.words(), t = (A.site() || {}).type;
    if (w.isBook) return {hi:25, say:'Typical for an independent bookstore: about 24% (ABA ABACUS study, 2018 data).'};
    if (t === 'salon') return {hi:50, say:'Typical for a salon: 40-50% (pay and commissions).'};
    if (w.kind === 'food') return {hi:35, say:'Typical for a restaurant or café: 25-35%.'};
    if (w.kind === 'retail' && t !== 'carlot') return {hi:17, say:'Typical for a shop: 13-17%.'};
    return {hi:25, say:'Over 25%: check it next to your own weeks before (the app has no checked figure for your kind of store yet).'};
  }
  function notes(a){
    const out = [];
    if (a.s && a.s.typedNet) out.push(a.s.shopLines ? a.s.typedDays+' typed day'+(a.s.typedDays > 1 ? 's' : '')+' ('+money(a.s.typedNet)+') are added to Shopify\'s sales. They have no item costs, so margin is for the Shopify days.'
      : 'Sales are the '+a.s.typedDays+' day'+(a.s.typedDays > 1 ? 's' : '')+(A.registerKind && A.registerKind() === 'none' ? ' rung up in this app or typed' : ' typed on Today\'s sales')+'. '+(a.s.cogsEst ? cogsSay(a.s) : 'With no item costs, the stock you bought that week (Expenses) stands in for them.'));
    else if (a.s && a.s.cogsEst) out.push(cogsSay(a.s));
    // Wave 7 (zv313 #3, zv310 #2): returns and tips from the typed days, on their own (never taken off twice)
    // Anchor 10 (a08): how people paid, from the cash and card typed on Today's sales (tips are in them)
    // Dec 27 (a06): cash + card is more than Sales; say what is in it (sales tax, refunds, tips) on those days
    const cc = (a.s && a.s.cc) || {}, ccIn = [cc.tax > 0 && money(cc.tax)+' sales tax', cc.refunds + cc.returned > 0 && money(cc.refunds + cc.returned)+' refunds', cc.tips > 0 && money(cc.tips)+' tips', cc.gcSold > 0 && money(cc.gcSold)+' gift cards sold (not sales)'].filter(Boolean);
    if (a.s && a.s.ccDays) out.push('How people paid this week: cash '+money(a.s.typedCash)+' · card '+money(a.s.typedCard)+(a.s.typedGc ? ' · gift cards '+money(a.s.typedGc) : '')+(a.s.ccDays < a.s.typedDays || a.s.shopLines ? ' ('+a.s.ccDays+(a.s.ccDays === 1 ? ' day' : ' days')+' with cash and card typed)' : '')+'.'
      +(ccIn.length ? ' Customers paid '+money(a.s.typedCash + a.s.typedCard)+' (includes '+ccIn.join(', ').replace(/, ([^,]*)$/, ' and $1')+').' : ''));
    if (a.s && a.s.typedRet) out.push('Refunds and returns on the typed days: '+money(a.s.typedRet)+'. They are already taken out of the sales above.');
    // Anchor 8 (a04): tips are pay too: the total to hand out and report (the split per person waits on the owner)
    if (a.s && a.s.typedTips) out.push('Tips to hand out and report this week: '+money(a.s.typedTips)+'. Not sales, so not in the numbers above. Tips count as wages for payroll taxes. Give your payroll service the tips per person.');
    if (a.s && a.s.salesMiss) out.push(missLine(a.s.missDays || []));
    if (a.s && a.s.missing) out.push(a.s.missing+' sales lines had no cost in Shopify, so cost and margin are only for the rest. Receiving fills costs in.');
    const names = l => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
    if (a.l.est) out.push(['Pay for '+names(a.l.estWho)+' is an estimate from the schedule: '+Math.round(a.l.estHours*10)/10+' scheduled hours x hourly pay, plus about '+Math.round(A.PAYROLL_TAX*100)+'% payroll taxes. Once they clock in, their clock-ins count instead. Commission or other pay is not in it.']);
    if (a.l.exp) out.push([payExpSay(a.l.exp)]);
    // fixw37 (a05): one list of names. Those on Left over's warning are not named again here; in the week still going
    // the rest are "not clocked in yet"
    const hotS = new Set(a.l.noPayHot || []), cur = a.wk === weekStart(isoDay(new Date())),
      np = A.noPaySay((a.l.noPay || []).filter(n => !hotS.has(n)), addDays(a.wk, 6), 'this week');
    if (np.later) out.push(np.later);
    const npT = np.none && cur ? names(np.who)+': not clocked in yet this week, so their pay is not in Left over.' : np.none;
    if (npT || hotS.size) out.push([npT ? npT+' ' : '', h('a',{href:'#/schedule'},'Add shifts'), ' or ', h('a',{href:'#/timesheets'},'fix hours'), '.', hoursBox(a)]);
    const miss = A.missedNote && A.missedNote(a.wk, addDays(a.wk, 6)); if (miss) out.push([...miss.childNodes]); // Dec 27 (a05): an open clock-in counts 0 h until fixed
    const nr = [...new Set(a.l.unknown.concat(a.l.noRate || []))];
    if (nr.length) out.push([names(nr)+(nr.length > 1 ? ' have' : ' has')+' no pay set, so their pay is not counted. ', h('a',{href:'#/team'},'Set pay on Team ›')]);
    const lb = laborBench(), lpct = a.s && a.s.net ? a.l.cost / a.s.net * 100 : 0;
    if (lpct > lb.hi) out.push('Labor was '+Math.round(lpct)+'% of sales. '+lb.say);
    // wave 10 (zv337 #3): say what the numbers do. Stock is money out the week it is paid; rent is spread over its month.
    // fixw35 (a05): the same words as Money and Tax year (A.books.stockSay), by how Tax year counts it this year
    if (a.s && a.s.cogsFrom === 'exp' && a.s.cogs && !a.same) out.push(a.stockSrc != null && A.books && A.books.stockSay ? A.books.stockSay(a.stockSrc) : 'Stock bought counts here the week you pay for it.');
    // roadmap step 2 (a04): Money counts the month's rent in full, so say why the two differ and link there
    // fixw36 (a03): one plain sentence each (it read as if Money counted rent two ways)
    // fixw37 (a04, a05): one method sentence, with the dollar difference counted as cash (rent in full on the day paid)
    const pe = paidEarly(a), stk = stockCash(a), diff = Math.round((pe.amt - pe.back + stk.out - stk.back)*100)/100,
      diffT = Math.abs(diff) >= 1 ? ' Counted as cash (rent'+(stk.out ? ' and stock' : '')+' in full on the day paid), this week comes out '+whole(Math.abs(diff))+(diff > 0 ? ' lower: that is Free to spend.' : ' higher: that is Free to spend.') : '';
    if (a.rent.amt) out.push(['Rent is this week\'s share: '+(a.rent.part ? a.rent.part+'.' : money(a.rent.amt)+' of the '+money(a.rent.of)+' rent for the month.')+' Money takes the whole month\'s rent off that month instead.'+diffT+' ', h('a',{href:'#/money'},'Money ›')]);
    // Anchor 9 (a03, a04): "January rent, paid Dec 27: counts in January's weeks" (Money counts it on Dec 27)
    a.rent.moved.slice(0, 2).forEach(x => out.push(moName(covers(x))+' '+(x.cat === RENT ? 'rent' : x.cat.toLowerCase())+', paid '+A.fmtDate(x.date).replace(/, \d{4}$/, '')+': counts in '+moName(covers(x))+'\'s weeks here and in '+moName(covers(x))+' on Money. Your tax return counts it the day you paid.'));
    out.push((a.rent.amt ? '' : 'Rent counts as a share of the month it covers. ')+'Utilities and other monthly bills count in the week you log them in Expenses.');
    return h('ul',{class:'small muted'}, out.map(x => h('li',null,x)));
  }

  // Wave 10 (zv337 #4): from "pay missing", type the hours each person worked that week. Saved as added clock-ins (the
  // same kind as "Add a missed clock-in" on Timesheets), marked as typed here (typedWk), up to 8 hours a day from 9:00.
  // Your own hours go through Timesheets (they wait for the owner's OK).
  // w31 (a03): one Save for every box (a Save per person threw away the next person's typed hours), and the hours go on
  // the week's days with sales, never before the store opened (they landed the Sunday before opening day).
  function hoursBox(a){
    const ppl = a.l.noPayP || [], sh = window.SSShifts, t = isoDay(new Date()), D = A.daySales, site = S().site;
    const op = openDay(+a.wk.slice(0, 4)), open = d => (!op || d >= op) && (!D || !D.openDay || D.openDay(d));
    const week = [0,1,2,3,4,5,6].map(i => addDays(a.wk, i)).filter(d => d <= t && open(d));
    const sold = new Set(D ? D.typed(a.wk, addDays(a.wk, 7), site).filter(x => +x.total > 0).map(x => x.d) : []);
    // w33 (a06): only days already past (today once its sales are in), and only days with sales; with none, ask which days
    const past = week.filter(d => d < t || sold.has(d)), sDays = past.filter(d => sold.has(d)), ask = !sDays.length;
    if (!ppl.length || !past.length) return null;
    const ticks = ask ? past.map(d => ({d, inp:h('input',{type:'checkbox',value:d})})) : [];
    const me = S().tier !== 'owner' && sh && sh.meName ? sh.meName() : null, boxes = [];
    const row = p => { const own = me && A.samePerson && A.samePerson(me, p.n), nm = p.n.replace(' (sample)', '');
      if (own) return h('p',{class:'small'}, nm+': your own hours go on ', h('a',{href:'#/timesheets'},'Timesheets'), ' (they wait for the owner\'s OK).');
      const inp = h('input',{type:'number',min:'0',max:'80',step:'0.25',inputmode:'decimal','aria-label':'Hours '+nm+' worked that week'});
      boxes.push({p, nm, inp});
      return h('div',{class:'row weekhrs'}, h('label',{class:'small'}, nm+': hours worked ', inp)); };
    const save = () => {
      const days = ask ? ticks.filter(x => x.inp.checked).map(x => x.d) : sDays, n = days.length, cap = Math.min(80, n * 12);
      const got = boxes.filter(b => b.inp.value !== '').map(b => Object.assign({hrs:Math.round((+b.inp.value || 0) * 4) / 4}, b));
      if (!got.length) return A.toast('Type the hours each person worked that week.');
      if (!n) return A.toast('Tick the days they worked.');
      const bad = got.find(b => !(b.hrs > 0) || b.hrs > cap);
      if (bad) return A.toast(bad.nm+': '+(bad.hrs > 0 ? 'more than '+cap+' hours in the '+n+' day'+(n > 1 ? 's' : '')+' open so far. Check the number.' : 'type the hours worked.'));
      const X = S().shifts; X.punches = X.punches || {}; const list = X.punches[site] = X.punches[site] || [];
      const by = (A.me && A.me()) || S().tier, at = new Date().toISOString();
      got.forEach(({p, hrs}) => {
        const per = Math.max(8, Math.ceil(hrs / n * 4) / 4), why = 'Hours typed on the Weekly summary: '+hrs+' h for the week of '+A.fmtDate(a.wk)+', not real clock times';
        let left = hrs * 60;
        for (const d of days){ if (left <= 0) break; const m = Math.min(left, per * 60), tin = new Date(d+'T09:00:00');
          list.push({id:A.uid(), pid:p.id, who:p.n, in:tin.toISOString(), out:new Date(tin.getTime() + m * 60000).toISOString(), brk:0, via:'added', typedWk:true, by:(!A.demo && A.myEmail) || null, added:{by, at, why}});
          left -= m; } });
      // w33 (a03): the toast names every row saved, and any row left empty
      const skip = boxes.filter(b => b.inp.value === '').map(b => b.nm);
      A.save(); A.toast('Saved: '+got.map(b => b.nm+' '+b.hrs+' h').join(', ')+'. It shows on Timesheets as added, typed here, and counts in pay.'+(skip.length ? ' Not saved (no hours typed): '+skip.join(', ')+'.' : '')); A.route(); };
    const rows = ppl.map(row);
    return h('details',{class:'weekhrsbox'}, h('summary',null,'Type their hours for this week'),
      h('p',{class:'small muted'},'For when nobody clocked in. Each total is saved as added clock-ins on '+(ask ? 'the days you tick' : sDays.length === 1 ? dayShort(sDays[0]) : 'the '+sDays.length+' days with sales')+' (up to 8 hours a day), marked as typed here.'),
      ask ? h('div',{class:'row weekhrsdays'}, h('span',{class:'small'},'Which days did they work? '), ticks.map(x => h('label',{class:'small'}, x.inp, ' '+dayShort(x.d)))) : null,
      rows, boxes.length ? h('button',{class:'btn sm',type:'button',onclick:save},'Save hours') : null);
  }
  // Wave 8 (zv315 #3, zv316 #6, zv318 #6, zv319 #4, zv321 #9): open on this week if it has anything in, else the newest
  // week that does (up to 8 back), else last week. Scheduled pay alone doesn't count as something in.
  // w31 (a06, a08): on Sunday and Monday, or while this week has fewer than 2 days of sales, it opens on the last full
  // week ("Best read on Monday"); "This week so far ›" switches.
  async function startWeek(){
    const cur = weekStart(isoDay(new Date()));
    try { if (new Date().getDay() > 1 && salesDays(await week(cur)) >= 2) return cur; } catch(e){}
    for (let i = 1; i < 9; i++){ const wk = addDays(cur, -7*i);
      try { const a = await week(wk); if ((a.s && a.s.lines) || a.l.clockHours || a.o - a.rent.amt > 0.005) return wk; } catch(e){ break; } }
    // w32 (a01, a03): nothing in the weeks before (a new store): this week, when it has any sales or hours
    try { const a = await week(cur); if ((a.s && a.s.lines) || a.l.clockHours) return cur; } catch(e){}
    return addDays(cur, -7);
  }
  // Anchor 10 (a06): the owner's income tax on the week's left over, at the Tax year rate (books.js). Nothing at or under 0.
  async function taxBits(a){
    const B = A.books;
    if (!B || !B.isOwner || !B.isOwner()) return null;
    const Y = await B.DB.year(+a.wk.slice(0, 4)).catch(() => ({})), r = Y && Y.rate != null ? +Y.rate : B.defaultRate();
    // Dec 27 (a03, a04): the sales tax collected that week is the state's money, so it is in the set-aside too
    // anchor 16 (a03, a05): the same rule as Money's headline (daysales.js monthInc): capped at what the year still
    // needs, and nothing while the year has no income tax so far
    const D = A.daySales, cap = D && D.incCapNow ? await D.incCapNow() : null,
      st = (a.s && a.s.typedTax) || 0, inc = D && D.monthInc ? D.monthInc(a.left, r, cap) : 0;
    return {st, inc, r};
  }
  // fixw34 (a03): the employer taxes on this week's pay are taken off Left over with labor, but the money only leaves
  // on payday (or the tax deposit): said on the set-aside line so it isn't read as left out
  const empTax = a => { const c = a.l.cost - (a.l.exp ? a.l.exp.amt : 0); return c > 0 ? Math.round((c - c / (1 + A.PAYROLL_TAX)) * 100) / 100 : 0; };
  // fixw39 (a03): tips on days staff clocked in are wages, so payroll tax is owed on them too (Money's tipsWho rule)
  const tipTax = a => { const D = A.daySales, t = isoDay(new Date()), z = addDays(a.wk, 6) < t ? addDays(a.wk, 6) : t;
    try { return D && D.tipsWho && z >= a.wk ? Math.round(D.tipsWho(a.wk, z).w * A.PAYROLL_TAX * 100) / 100 : 0; } catch(e){ return 0; } };
  function taxLine(a, t){
    if (!t || !(t.st + t.inc > 0)) return '';
    // fixw39 (a03): one set-aside, the way Money's "Move $X to taxes" adds it: the payroll tax (tips that count as wages
    // too) is in the figure, not a line "already taken off" beside it ($12.04 here, $56 on Money)
    const {st, inc, r} = t, et = empTax(a.l.old ? {l:Object.assign({}, a.l, {cost:a.l.cost - a.l.old.cost})} : a) + tipTax(a), plus = et >= 1 ? ' Plus payroll taxes: about '+money(et)+' on this week\'s pay'+(tipTax(a) >= 0.005 ? ' and tips' : '')+' (in the figure; Left over already counts it with labor; keep it until payday).' : '',
      all = Math.round((st + inc + (et >= 1 ? et : 0)) * 100) / 100;
    // Anchor 12 (a06, a07): "this week's share", and the link goes to the one set-aside sum on Money, not Owner pay
    // anchor 17 (a04): capped at what the year still needs, "23% of this week's left over" did not match the figure
    // anchor 18 (a04): "this week's part", so it is not read as the year's figure Money shows
    // fixw37 (a04): each figure says which rent rule it uses (Money: in full; here: the week's share)
    const capped = inc > 0 && inc < Math.round(a.left * r * 100) / 100 - 0.005,
      rateSay = capped ? ' (all that '+a.wk.slice(0, 4)+' income tax still needs, from Money, where rent counts in full)' : ' (this week\'s part: '+Math.round(r * 100)+'% of this week\'s left over, your Tax year rate)';
    // fixw38 (a01): each amount with its due date, as Money says them
    const end = [addDays(a.wk, 6), isoDay(new Date())].sort()[0], D = A.daySales, B = A.books;
    // fixp10 (p24): sales tax is due by the month it was collected in (Dec 27-31 is due with December, Feb 1 for a
    // monthly filer, not with January's Mar 1). A week across two months names both.
    const stMos = st && D && D.typed ? [...new Set(D.typed(a.wk, addDays(end, 1), S().site).filter(x => +x.tax > 0).map(x => x.d.slice(0, 8)+'01'))].sort() : [],
      stDs = stMos.map(m => D.stDueOn(m)).filter(Boolean), stMo = m => new Date(m+'T12:00:00').toLocaleString('en-US', {month:'short'});
    const stD = !(st && D && D.stDueOn) ? '' : stMos.length ? stDs[stDs.length - 1] || '' : D.stDueOn(end), incD = inc && B && B.nextTaxDate ? (B.nextTaxDate(end) || {}).date : '';
    const by = d => d ? ', due '+mdy(d) : '';
    const stBy = () => stDs.length > 1 && stDs.length === stMos.length && new Set(stDs).size > 1 ? ', due '+stMos.map((m, i) => mdy(stDs[i])+' for '+stMo(m)).join(', ') : by(stD);
    if (!st && !(et >= 1)) return h('p',{class:'small weektax'}, h('a',{href:'#/money/setaside'}, 'Set aside about '+money(inc)+' income tax'+by(incD)), rateSay+'.');
    if (!st) return h('p',{class:'small weektax'}, h('a',{href:'#/money/setaside'}, 'Set aside about '+money(all)+' for this week'), ': '+money(inc)+' income tax'+by(incD)+rateSay+'.'+plus);
    return h('p',{class:'small weektax'}, h('a',{href:'#/money/setaside'}, 'Set aside about '+money(all)+' for this week'),
      ': '+money(st)+' sales tax collected (not yours'+(stD || !(D && D.stDayKnown) || D.stDayKnown() ? stBy() : '; due date: see your permit letter')+')'+(a.s.taxAsk ? ', some days have no sales tax typed' : '')+(inc ? ' + '+money(inc)+' income tax'+by(incD)+rateSay : '')+'.'+plus);
  }
  // Dec 27 anchor 18 (a01): one "Free to spend" figure first (Left over less bills due and the income tax set-aside, the
  // same parts as Money's headline), the parts under it. Sales tax is not in Left over, so it is not taken off again.
  // w31 (a01): only bills due in the next 7 days come off (a bill due in a month came off one day's sales); later ones
  // are named on one line. w31 (a04): this week's planned pay still to come (with employer taxes) comes off too.
  const LEFT_RS = 'Left over (rent as the week\'s share)';
  const leftName = a => a.rent && a.rent.amt ? LEFT_RS : 'Left over';
  const SOON = 7, soonDay = () => addDays(isoDay(new Date()), SOON), sum2 = l => Math.round(l.reduce((x, y) => x + y.amt, 0)*100)/100;
  const billsSoon = () => A.billsOwed ? A.billsOwed(SOON) : [];
  // fixw34 (a04): a bill paid this week for another month (January rent paid Dec 28) left the bank this week, but
  // Left over counts it in the month it covers.
  // fixw37 (anchor 25, a04): "Free to spend: $2,417" the week a $2,400 rent check was paid. Free to spend is cash now:
  // rent and other month bills count in full on the day paid (the week's share is put back), so it matches the bank.
  // Left over keeps the share: "Left over (rent as the week's share)", with where the rest of the rent went.
  function paidEarly(a){
    const r = a.rent, end = addDays(a.wk, 7), mine = (S().exp || []).filter(x => x.site === S().site && spread(x) && x.date >= a.wk && x.date < end);
    const l = mine.map(x => { const k = covers(x), ds = String(x.date).slice(0, 7);
      return {amt:Math.round((+x.amt || 0)*100)/100, k, t:moName(k)+' '+(x.cat === RENT ? 'rent' : String(x.cat || 'bill').toLowerCase())+(k > ds ? ', paid early' : k < ds ? ', paid late' : '')}; }).filter(x => x.amt >= 1);
    const amt = sum2(l), back = Math.round((r.amt || 0)*100)/100;
    return {amt, l, back, gap:Math.round((back - amt)*100)/100};
  }
  // where the rent paid this week counts: this week, before opening, before or after this week
  function restSay(a, pe){
    const r = a.rent, by = {};
    pe.l.forEach(x => (by[x.k] = by[x.k] || 0, by[x.k] += x.amt));
    // fixw38 (a04): the parts always add up to the bill: "December rent $2,400.00 = $464.52 this week + $77.42 for days
    // before you opened + ..." (Dec 20, before opening, was in no part)
    const out = Object.keys(by).sort().map(k => { const y = +k.slice(0, 4), m = +k.slice(5, 7), dim = new Date(y, m, 0).getDate(), op = openDay(y), n = [0, 0, 0, 0];
      for (let i = 1; i <= dim; i++){ const d = k+'-'+String(i).padStart(2, '0'); n[op && d < op ? 1 : d < a.wk ? 2 : d > addDays(a.wk, 6) ? 3 : 0]++; }
      const v = n.map(c => Math.round(by[k] * c / dim * 100) / 100), big = v.indexOf(Math.max(...v));
      v[big] = Math.round((by[k] - v.reduce((x, y2, i) => i === big ? x : x + y2, 0)) * 100) / 100;
      const say = ['this week', 'for days before you opened', 'before this week', 'after this week'];
      if (v.filter(x => x > 0).length < 2 && v[0] > 0) return '';
      return moName(k)+' rent '+money(by[k])+' = '+[1, 2, 0, 3].map(i => v[i] > 0 && money(v[i])+' '+say[i]).filter(Boolean).join(' + '); }).filter(Boolean);
    // rent counted this week but paid in another week: said by when it was paid
    if (!pe.l.length && r.amt > 0){ const ks = new Set((r.parts || []).map(q => q.k)), end = addDays(a.wk, 6),
        ps = (S().exp || []).filter(x => x.site === S().site && spread(x) && ks.has(covers(x))).map(x => x.date).sort();
      if (ps.length) out.push([...ks].map(moName).join(' and ')+' rent was paid '+(ps[0] > end ? 'after this week, on '+mdy(ps[0]) : 'before this week')); }
    return out.join('; ');
  }
  // fixw35 (a04, a05): the one weekly figure and its parts (Money's "This week" line shows this same figure)
  // fixw37 (a06): in the week still going, pay still to come is only for days up to today (Monday's "−$796" took
  // off the whole week's planned pay against one day of sales)
  // Next to a week with no stock bought, Left over swaps the stock bought for an estimate (align), and Free to spend took
  // that: $2,300 to a supplier was in neither. Free to spend is cash, so the estimate goes back in and the stock paid
  // for comes off, as Expenses and Tax year say the week counts it.
  const stockCash = a => a.same && a.s && a.s.bought > 0 ? {back:Math.round(a.s.cogs*100)/100, out:Math.round(a.s.bought*100)/100} : {back:0, out:0};
  function freeCalc(a, t){
    if (!t || a.left == null || a.wk < addDays(weekStart(isoDay(new Date())), -7)) return null;
    const td = isoDay(new Date()), now = a.wk === weekStart(td);
    const lim = soonDay(), later = A.billsOwed ? A.billsOwed(45).filter(x => x.due > lim) : [], owe = sum2(billsSoon()), inc = t.inc || 0,
      pay = now ? Math.round((((() => { try { return labor(a.wk, a.wk, td, payExp(a.wk).skip); } catch(e){ return a.l; } })()).plan || 0)*100)/100 : 0, pe = paidEarly(a), stk = stockCash(a), out = Math.round((pe.amt + stk.out)*100)/100, back = pe.back;
    if (!(owe > 0 || inc > 0 || pay > 0 || out > 0 || back > 0 || later.length)) return null;
    const v = Math.round((a.left + back + stk.back - owe - pay - inc - out)*100)/100,
      what = [out > 0 && 'what you paid out this week', owe > 0 && 'bills due by '+mdy(lim), pay > 0 && 'pay still to come', inc > 0 && 'income tax set-aside'].filter(Boolean);
    const rest = A.billsOwed ? sum2(A.billsOwed(3650).filter(x => x.due > lim)) : 0;
    return {v, what, lim, later, owe, inc, pay, pe, stk, out, back, rest, all:Math.round((v - rest)*100)/100};
  }
  // fixw37 (a01): bills due after the 7 days, said under Free to spend at the same size: "You also owe $640 (Yarn Co, due Jan 27)"
  A.alsoOwe = (lim, cls) => { lim = lim || soonDay();
    const l = A.billsOwed ? A.billsOwed(3650).filter(x => x.due > lim) : [];
    if (!l.length) return null;
    const md = d => A.fmtDate(d).replace(/, \d{4}$/, ''), tot = sum2(l);
    return h('p',{class:cls || 'alsoowe'}, 'You also owe '+whole(tot)+' ('+l.slice(0, 2).map(x => (l.length > 1 ? whole(x.amt)+' ' : '')+x.t+', due '+md(x.due)).join('; ')+(l.length > 2 ? '; and '+(l.length - 2)+' more' : '')+').'); };
  const mdy = d => A.fmtDate(d).replace(/, \d{4}$/, '');
  // "this week so far (Dec 27–28)" / "the week of Dec 20 (Dec 20–26)": the span every weekly figure is for
  const spanOf = wk => { const t = isoDay(new Date()), now = wk === weekStart(t), z = now ? t : addDays(wk, 6),
    sp = mdy(wk)+'–'+(z.slice(5, 7) === wk.slice(5, 7) ? +z.slice(8) : mdy(z));
    return (now ? 'this week so far' : 'the week of '+mdy(wk))+' ('+(z === wk ? mdy(wk) : sp)+')'; };
  function freeLine(a, t){
    const c = freeCalc(a, t);
    if (!c) return '';
    const {v, what, lim, later, owe, inc, pay, pe, stk, out, back, rest, all} = c, md = mdy;
    // fixw37 (a04): the rent share is put back and the rent paid this week taken off, so the steps say both
    const rentSt = back >= 0.005 || out > 0 ? (back >= 0.005 || !stk.out ? ' + rent share in it '+money(back) : '')+(stk.out ? ' + item cost estimate in it '+money(stk.back) : '')+(out > 0 ? ' − paid out this week '+money(out) : '') : '';
    // fixw35: one figure on top with its span and what it is after; every other figure under "How we got this ›"
    // fixw37 (a04): income tax is figured on Left over with the rent share, so it says so
    const how = h('details',{class:'weekhow small'}, h('summary',null,'How we got this ›'),
      h('p',{class:'small'}, 'Left over '+money(a.left)+rentSt+(owe > 0 ? ' − bills due by '+md(lim)+' '+money(owe) : '')+(pay > 0 ? ' − pay still to come this week '+money(pay) : '')+(inc > 0 ? ' − income tax '+money(inc) : '')+' = '+(v < 0 ? '−' : '')+money(Math.abs(v))+'.'+(t.st > 0 ? ' Sales tax collected ('+money(t.st)+') is not in Left over: keep it apart.' : '')+(inc > 0 && rentSt ? (inc < Math.round(a.left * (t.r || 0) * 100) / 100 - 0.005 ? ' Income tax is from Money, where rent counts in full.' : ' Income tax is figured on Left over (rent as the week\'s share).') : '')),
      out > 0 ? h('p',{class:'small weekpaidout'}, 'Paid out this week: '+money(out)+' ('+pe.l.map(x => x.t).concat(stk.out ? ['stock bought '+money(stk.out)] : []).join('; ')+').') : '',
      // fixw36 (a01): one rule. Free to spend takes off bills due in 7 days; the later ones are a line of their own, named so
      rest > 0 ? h('p',{class:'small weekallbills'}, 'If you also paid the bills due after '+md(lim)+' ('+whole(rest)+'): '+(all < 0 ? '−' : '')+whole(Math.abs(all))) : '',
      later.length ? h('p',{class:'small muted weeklater'}, 'Free to spend takes off only bills due in the next '+SOON+' days.') : '');
    // fixw37 (a04): Left over with the rent as the week's share, on a smaller line of its own
    const rs = rentSt ? restSay(a, pe) : '';
    const bp = !(a.l.cost > 0.005) && !(pay > 0) && A.payWaits(a.wk, addDays(a.wk, 6)) ? ', before staff pay' : '';
    return h('div',{class:'weekfree'}, h('p',null, h('b',null,'Free to spend: '+(v < 0 ? '−' : '')+whole(Math.abs(v))), ' '+spanOf(a.wk)+(what.length ? ', after '+what.join(', ').replace(/, ([^,]*)$/, ' and $1') : '')+bp),
      // fixw37 (a01): bills due later, at the same size, right under it
      A.alsoOwe(lim, 'alsoowe weekalso'),
      paidSince(a),
      // fixw38 (a04, a06): it is the week's Left over, not a cost
      rentSt ? h('p',{class:'small weektrue'}, leftName(a)+': '+(a.left < 0 ? '−' : '')+whole(Math.abs(a.left))+(rs ? ' ('+rs+')' : '')+'.') : '',
      missSales(a), how);
  }
  // fixw39 (a04): last week's Free to spend ($2,001) said nothing of the $2,200 rent paid Dec 28, after the week ended:
  // money that already left since then, by name, under the figure
  function paidSince(a){
    const t = isoDay(new Date()), end = addDays(a.wk, 6);
    if (end >= t) return '';
    const l = (S().exp || []).filter(x => x.site === S().site && x.date > end && x.date <= t && +x.amt >= 1 && (S().tier === 'owner' || x.cat !== DRAW)).sort((x, y) => x.date < y.date ? -1 : 1);
    if (!l.length) return '';
    const say = x => whole(+x.amt)+' '+(x.cat === RENT ? 'rent' : x.payee || String(x.cat || 'expense').toLowerCase())+' on '+mdy(x.date);
    return h('p',{class:'alsoowe weeksince'}, 'You also paid '+l.slice(0, 2).map(say).join(' and ')+(l.length > 2 ? ' and '+(l.length - 2)+' more' : '')+' after this week ended.');
  }
  // w33 (a06): a worked or open day this week with no sales typed is said right by Free to spend ("−$510" had no reason)
  function missSales(a){
    const D = A.daySales, t = isoDay(new Date()), end = addDays(a.wk, 7);
    let l = ((a.s && a.s.missDays) || []).slice();
    try { if (D && D.workedNoSales) D.workedNoSales().forEach(x => { if (x.d >= a.wk && x.d < end && !x.shut) l.push(x.d); }); } catch(e){}
    l = [...new Set(l)].filter(d => d <= t).sort();
    if (!l.length) return '';
    const wd = d => new Date(d+'T12:00:00').toLocaleDateString('en-US', {weekday:'long'});
    return h('p',{class:'weekmisssales'}, (l.length === 1 ? wd(l[0])+'\'s sales aren\'t in yet: ' : 'Sales for '+l.map(dayShort).join(', ').replace(/, ([^,]*)$/, ' and $1')+' aren\'t in yet: '), h('a',{href:'#/sales/'+l[0]},'Type them ›'));
  }
  // Dec 27 (a03, a04): Money's month-so-far figure (rent in full), one tap away, so the two screens point at each other
  // fixw35 (a04, a05): Money's top figure itself (A.daySales.headFig), with its span and words
  async function monthLine(a){
    const D = A.daySales;
    if (!D || !D.headFig || a.wk < addDays(weekStart(isoDay(new Date())), -7)) return '';
    const f = await D.headFig().catch(() => null);
    if (!f) return '';
    return h('p',{class:'small monthlink'}, h('a',{href:'#/money'}, 'Money, '+f.span+': '+(f.v < 0 ? '−' : '')+whole(Math.abs(f.v))+(f.v < 0 ? ' short' : ' left')+f.after+' ›'));
  }
  // fixw37 (a06): on Sunday and Monday this week has a day or so of sales, so this week's page leads with last week's result
  async function lastRes(wk){
    const cur = weekStart(isoDay(new Date()));
    if (wk !== cur || new Date().getDay() > 1) return '';
    const [p] = await pair(addDays(cur, -7));
    if (!p.s || !p.s.lines || p.left == null) return '';
    const c = freeCalc(p, await taxBits(p).catch(() => null)), v = c ? c.v : p.left;
    return h('p',{class:'weeklastres'}, h('b',null,'Last week'+(c ? ', free to spend: ' : ', left over: ')+(v < 0 ? '−' : '')+whole(Math.abs(v))), ' ('+(spanOf(p.wk).match(/\(([^)]*)\)$/) || ['', ''])[1]+'). ', h('a',{href:'#/week/'+p.wk},'See last week ›'));
  }
  async function view(v){
    v.append(head('Store manager and owner', 'Weekly money summary', 'Sales, what the items cost, labor and other costs, for a Sunday to Saturday week. Best read on Monday.'));
    if (!isMgr()){ v.append(A.needLevel('manager','The weekly summary')); return; }
    const pick = h('input',{type:'date',value:A.param() || await startWeek(),'aria-label':'Week starting',onchange:e=>{ location.hash = '#/week/'+weekStart(e.target.value); }});
    const cur = weekStart(isoDay(new Date()));
    v.append(h('div',{class:'row'}, h('span',null,'Week starting '), pick, weekStart(pick.value) < cur ? h('a',{class:'small weeknow',href:'#/week/'+cur},'This week so far ›')
      : h('a',{class:'small weeklast',href:'#/week/'+addDays(cur, -7)},'‹ Last week')));
    const box = h('div',{class:'card'}, h('p',{class:'muted'},'Adding it up…')); v.append(box);
    if (A.demo) v.insertBefore(h('p',{class:'small muted'},'Demo: made-up sales. Signed in, this uses your real Shopify sales.'), box);
    try {
      const wk = weekStart(pick.value), [a, b] = await pair(wk);
      const src = A.fillIn && !A.demo ? await A.fillIn.status('week') : [], shop = src.find(x => x.id === 'sales'), noShop = !!(shop && shop.state === 'missing');
      const empty = (!a.s || !a.s.lines) && !a.l.cost && !a.o && (!b.s || !b.s.lines) && !b.l.cost && !b.o;
      const away = !A.shopHere(S().site) && A.daySales && await A.daySales.shopOn() ? h('p',{class:'small shopaway'}, A.shopElse()) : '';
      if (empty && !A.demo){ // nothing in at all: say what fills it instead of a table of $0.00
        box.replaceChildren(h('h2',null,'Nothing to add up for this week yet'),
          h('p',null, noShop ? (shopReg() ? 'Sales come from Shopify, which isn\'t connected yet, or from the days you type on Today\'s sales.' : 'Sales come from the days you type on Today\'s sales.') + ' Labor comes from the time clock and other costs from Expenses. As soon as any of them is in, this fills itself.'
            : 'No sales, hours or expenses landed in the week of '+A.fmtDate(wk)+'. Pick another week above, or check that the store was open.'), away,
          noShop ? h('div',{class:'row'}, shopReg() ? h('a',{class:'btn', href:'#/shopify'},'Connect Shopify') : null, h('a',{class:shopReg() ? 'btn ghost' : 'btn', href:'#/sales'}, shopReg() ? 'Type your sales instead' : 'Type your sales'), h('a',{class:'btn ghost', href:'#/expenses'},'Add an expense')) : '');
        const ex = example(); if (ex) v.append(ex); return; }
      const tb = noShop ? null : await taxBits(a);
      if (a.s && a.s.cogsFrom === 'exp' && a.s.cogs && A.books && A.books.isOwner && A.books.isOwner()) a.stockSrc = await A.books.compute(+a.wk.slice(0, 4), S().site).then(c => c.cogsSrc || '').catch(() => null);
      box.replaceChildren(noShop ? '' : await lastRes(wk), freeLine(a, tb) || missSales(a), table(a, b, noShop), taxLine(a, tb), noShop ? '' : await monthLine(a), away, owedStock(), notes(a));
      // fixw35 (a03): from Money's "Pay not counted yet: Type hours ›", the hours box opens
      if (A.weekHrsOpen){ A.weekHrsOpen = false; const d = box.querySelector('details.weekhrsbox'); if (d){ d.open = true; setTimeout(() => d.scrollIntoView({block:'center'}), 0); } }
      if (noShop){ const ex = example(); if (ex) v.append(ex); }
    } catch(e){ box.replaceChildren(h('p',null,'Could not load sales: '+(e.message || e)+'. Is Shopify connected? ', h('a',{href:'#/shopify'},'Check Shopify'))); }
  }

  A.weekAlign = align; A.weekTable = table; A.weekRent = rentShare; // for tests (w18, w20)
  // w23 (a03, a04): this week's Left over, as the table shows it, for Money's headline (null: no sales in yet)
  A.weekLeft = () => A.weekLeftAt(weekStart(isoDay(new Date())));
  // w32 (a07): any week's Left over (null: no sales in), and the week a day is in, for "Last week's left over: $1,652 → $1,607"
  A.weekLeftAt = wk => pair(wk).then(([a]) => a.s && a.s.lines ? a.left : null);
  // fixw35 (a04, a05): this week's top figure as the Weekly summary shows it (Free to spend, else Left over), with its span
  A.weekFree = async () => { const wk = weekStart(isoDay(new Date())), [a] = await pair(wk);
    if (!a.s || !a.s.lines || a.left == null) return null;
    const c = freeCalc(a, await taxBits(a).catch(() => null));
    return {v:c ? c.v : a.left, free:!!c, wk, span:spanOf(wk)}; };
  A.weekOf = weekStart;
  A.register({id:'weekly', name:'Weekly money summary', what:'Every Monday: last week\'s sales, item costs, gross margin, labor % and what was left over, next to the week before.', tiers:['manager','owner'],
    views:{week:{t:'Weekly summary', ic:'📈', render:v => view(v), min:'manager'}}});
  // Pay from the time clock between two days (whole weeks; the first week counts only its days from `start`).
  // daysales.js uses it for Money's "This month" card and headline.
  // Wave 8 (zv322 #2): A.laborDetail also says how much is a schedule estimate and whose hourly pay is missing.
  A.laborDetail = (start, end, skip) => { // skip: people whose pay is typed in Expenses (A.typedPay)
    let lab = 0, est = 0, plan = 0; const gone = {n:0, min:0, cost:0}, estWho = new Set(), paid = new Set(), noPay = new Set();
    // wave 7 (zv308 F6): a past month's last week counts only its days up to `end` (Nov 30 left out Dec's hours)
    const past = end < isoDay(new Date());
    for (let wk = weekStart(start); wk <= end; wk = addDays(wk, 7)){ const from = wk < start ? start : wk, to = past && addDays(wk, 6) > end ? end : addDays(wk, 6);
      const l = labor(wk, from, to > end ? end : to, skip); // shifts count only from `start` up to `end` (today, this month)
      // fixw39 (a07): a week cut by the range counts its own days' punches (Payroll's rule), not a share of the week's pay
      lab += (from === wk && to === addDays(wk, 6) ? l.clock : clockDays(wk, from, to > end ? end : to, skip)) + l.est; est += l.est; plan += l.plan; if (l.gone) ['n', 'min', 'cost'].forEach(k => gone[k] += l.gone[k]);
      l.estWho.forEach(n => estWho.add(n)); l.clockWho.forEach(n => paid.add(n)); l.noPay.forEach(n => noPay.add(n)); }
    return {cost:lab, est, plan, gone, estWho:[...estWho], noPay:[...noPay].filter(n => !paid.has(n) && !estWho.has(n))};
  };
  // fixw39 (a07): Money said $1,340.58 pay for Dec 16-28 while Payroll's Dec 16-31 said $1,441.08: Money took 4/7 of
  // the Dec 13-19 week's pay. Clock pay for days `from` to `to` inside week `wk`, by the punches' own days
  // (SSShifts.rangeMins/rangePay, as Payroll counts), with paid time off on those days; owner salary by days.
  function clockDays(wk, from, to, skip){
    const sh = window.SSShifts; if (!sh || !sh.rangeMins || !S().shifts) return 0;
    const site = S().site, team = (S().shifts.team && S().shifts.team[site]) || [], pay = (S().pay && S().pay.people) || {},
      dm = sh.rangeMins(site, from, to), off = sh.awayIn ? sh.awayIn(wk).filter(r => r.date >= from && r.date <= to) : [];
    let c = 0;
    team.forEach(p => { const d = dm[sh.keyOf(p)];
      if (p.tier === 'owner'){ if (d && pay[p.id] && +pay[p.id].rate > 0) c += sh.rangePay(p, d).pay; return; }
      if (skip && (skip === 'all' || skip.has(p.id))) return;
      if (d) c += sh.rangePay(p, d).pay;
      c += Math.round(off.filter(r => sh.awayFor(r, p)).reduce((t, r) => t + (+r.hours || 0)*A.rateOn(p, r.date), 0)*100)/100; });
    const n = Math.round((new Date(to+'T12:00:00') - new Date(from+'T12:00:00'))/864e5) + 1;
    return A.withTax(c + (A.payroll && !A.laborNoOwner ? A.payroll.ownerWeekly() * n/7 : 0));
  }
  // Dec 27 (a04): hourly people with no clock-ins or shifts yet. Shifts scheduled after `after` are said as such (pay
  // comes once they clock in), not as missing. Money and the weekly summary both use these words.
  A.noPaySay = (noPay, after, when) => {
    const P = window.SSShifts && (A.state() || {}).shifts && window.SSShifts.plan, later = [], none = [], names = l => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
    let first = '';
    // Dec 27 (a04): a shift later today counts as scheduled (Money passes today, so it said the next day)
    const t = isoDay(new Date());
    (noPay || []).forEach(n => { const d = P ? P.sched().filter(s => s.who === n && (s.date > after || s.date === t)).map(s => s.date).sort()[0] : '';
      if (d){ later.push(n); if (!first || d < first) first = d; } else none.push(n); });
    const day = first && new Date(first+'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric'});
    return {later: later.length ? names(later)+': shifts are scheduled from '+day+'; their pay counts once they clock in.' : '',
      none: none.length ? names(none)+(none.length > 1 ? ' have' : ' has')+' hourly pay but no clock-ins or shifts '+when+', so that pay is not in Left over.' : '', who:none};
  };
  A.laborBetween = (start, end) => A.laborDetail(start, end).cost;
  // fixw37 (a03): staff have pay rates but no pay counts in these days yet: the headline says "before staff pay"
  A.payWaits = (start, end) => { const P = window.SSShifts && window.SSShifts.plan;
    if (!P || !S().shifts || !P.active().some(p => p.tier !== 'owner' && +P.rateOf(p) > 0)) return false;
    try { const d = A.laborDetail(start, end); return !(d.cost > 0.005) && !(d.plan > 0.005); } catch(e){ return false; } };
  // Dec 27 (a01): whole dollars rounded, as Money rounds ($607.55 is $608 on both, not $607 here)
  const whole = v => money(Math.round(+v || 0)).replace(/\.00$/, '');
  // Today's good-news line: yesterday's sales, once Shopify sales sync (managers and owners).
  async function yesterday(){
    const today = isoDay(new Date()), y = addDays(today, -1), s = await sales(y, today);
    const g = window.SSAreas.greeting ? window.SSAreas.greeting() : 'Hello';
    // Dec 27 (a06, a08): no register sending sales in: one line on what today has so far
    const sf = A.daySales && A.daySales.soFar ? await A.daySales.soFar().catch(() => null) : null;
    if (!s || !s.lines || !(s.net > 0)){
      if (sf && !sf.typed && !(A.quickStartLeft && A.quickStartLeft())) return A.expertOn && A.expertOn() ? {n:'', label:g+'.', teach:sf.t} : {n:'', label:g+'.', sub:sf.t}; // its button is the one on Today below (A.salesBtn), not twice
      // zv299 #4: no yesterday yet, but today typed in on Today's sales: show that, the same number Money shows
      const t = A.daySales ? A.daySales.typed(today, addDays(today, 1), A.state().site) : [], n = t.reduce((a, x) => a + x.net, 0);
      // fixw34 (a01): "$817 in sales today" when the register took $860: the money taken in first, then the part that is yours
      const got = t.reduce((a, x) => a + (+x.total || 0) - (+x.refunds || 0), 0), tx = got - n >= 0.5;
      const goods = !(A.btype && A.btype().base === 'services'), pays = A.payWaits(today, today), bp = !(t.length && n > 0) ? '' : goods ? ', before stock'+(pays ? ' and staff' : '')+' costs' : pays ? ', before staff pay' : '';
      return t.length && n > 0 ? {n:whole(tx ? got : n), label:tx ? 'taken in today ('+whole(n)+' after sales tax'+bp+')' : 'in sales today'+bp, sub:(t.every(x => x.rung) ? money(tx ? got : n)+' rung up in this app' : 'Typed in on Today\'s sales')+'. '+g+'.'} : null; }
    // Next to the same day last week (Christian, Dec 9: one line, how yesterday went), so a slow Tuesday isn't compared to a Saturday.
    const wk = await sales(addDays(y, -7), addDays(today, -7)), day = new Date(y+'T12:00:00').toLocaleDateString(undefined, {weekday:'long'});
    let vs = '';
    if (wk && wk.lines && wk.net > 0){ const pct = Math.round((s.net - wk.net) / wk.net * 100);
      vs = Math.abs(pct) < 3 ? 'About the same as last '+day : (pct > 0 ? 'Up ' : 'Down ')+Math.abs(pct)+'% from last '+day+' ('+whole(wk.net)+')'; }
    // Anchor 9 (a05): the register tape has sales tax in it; this is the net figure the books use, so say so
    // p2 (p07): Expert tucks the how-to words behind a "?" (the numbers stay)
    if (A.expertOn && A.expertOn()) return {n:whole(s.net), label:'in sales yesterday', sub:(vs ? vs+'. ' : '')+(sf && sf.typed ? sf.t+' ' : '')+g+'.', teach:'Sales without the tax.'+(sf && !sf.typed ? ' '+sf.t : '')};
    return {n:whole(s.net), label:'in sales yesterday', sub:'Sales without the tax. '+(vs ? vs+'. ' : '')+(sf ? sf.t+' ' : '')+g+'.'};
  }
  // Mondays (Christian, Dec 6): Today leads with how last week really went, next to the week before, one tap to the details.
  // A week that came out ahead leads with what was left over; a short week leads with sales and says the shortfall plainly.
  async function lastWeek(){
    const wk = addDays(weekStart(isoDay(new Date())), -7), [a, b] = await pair(wk);
    if (!a.s || !a.s.lines) return yesterday();
    const g = window.SSAreas.greeting ? window.SSAreas.greeting() : 'Hello', r = whole;
    const e = x => x.s.cogsEst ? ' (estimate)' : '';
    const before = b.s && b.s.lines ? ' The week before: sales '+r(b.s.net)+', left over '+r(b.left)+e(b)+'.' : '';
    const lab = laborSay(a);
    const act = {t:'See last week', href:'#/week/'+wk};
    // fixw36 (a05): say what the estimate is, by the store's kind; the labor % opens Timesheets on that week
    const est = a.s.cogsEst ? ' Item costs use a typical '+a.s.cogsEst.kind+'\'s '+a.s.cogsEst.pct+'% margin until you count your stock.' : '';
    const link = lab ? {t:'Labor on Timesheets', href:'#/timesheets/wk.'+wk, hiddenOk:true} : undefined;
    // fixw38 (a04, a06): Free to spend (cash) first, as the Weekly summary leads; Left over second, by the same name
    const c = freeCalc(a, await taxBits(a).catch(() => null));
    if (c) return {n:(c.v < 0 ? '−' : '')+r(Math.abs(c.v)), label:'free to spend last week'+e(a), sub:g+'. '+leftName(a)+': '+(a.left < 0 ? '−' : '')+r(Math.abs(a.left))+'. Sales '+r(a.s.net)+'.'+est+lab+before, act, link};
    if (a.left >= 0) return {n:r(a.left), label:'left over last week'+e(a), sub:g+'. Sales '+r(a.s.net)+'.'+est+lab+before, act, link};
    return {n:r(a.s.net), label:'in sales last week', sub:g+'. After item costs'+e(a)+', labor and other costs the week came out '+r(-a.left)+' short.'+lab+before, act, link};
  }
  const monday = () => new Date().getDay() === 1;
  if (window.SSAreas) window.SSAreas.headline('home', () => { if ((!A.demo && !A.sb) || !isMgr()) return null; return monday() ? lastWeek() : yesterday(); });

  A.ownerHooks.push(v => { if ((!A.demo && !A.sb) || monday()) return; // on Mondays it is Today's headline instead
    const wk = addDays(weekStart(isoDay(new Date())), -7), c = h('div',{class:'card'}, h('h2',null,'Last week'), h('p',{class:'muted small'},'Adding it up…')); v.append(c);
    pair(wk).then(([a]) => { c.lastChild.remove(); if (!a.s || !a.s.lines){ c.append(h('p',{class:'small muted'},'No sales in for last week yet. ', h('a',{href:'#/sales'},'Type them on Today\'s sales'), shopReg() ? [' or ', h('a',{href:'#/shopify'},'connect Shopify')] : null, '.')); return; }
      // fixw38 (a04, a06): Free to spend first, then Left over by the Weekly summary's names
      return taxBits(a).catch(() => null).then(t => { const f = freeCalc(a, t);
        c.append(h('p',null, f ? [h('b',null,'Free to spend: '+(f.v < 0 ? '−' : '')+whole(Math.abs(f.v))), ' · '] : '', 'Sales '+money(a.s.net)+' · ', h('a',{class:'wklabor',href:'#/timesheets/wk.'+wk}, a.s.salesMiss ? 'labor % '+laborWait(a) : 'labor '+pct(a.l.cost, a.s.net)+' of sales'), ' · '+leftName(a).toLowerCase()+' '+money(a.left)+(a.s.cogsEst ? ' (estimate: no item costs)' : '')+'. ', h('a',{href:'#/week/'+wk},'Details'))); }); })
      .catch(() => { c.lastChild.remove(); c.append(h('p',{class:'small muted'},'Could not load last week.')); }); });
})();
