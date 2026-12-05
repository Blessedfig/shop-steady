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
// this screen is ever used by the public website.
(function(){
  const A = window.SSApp, CD = window.SSCompareData; if (!A || !CD) return;
  const {h, head, toast} = A;
  const S = () => A.state();
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const C = () => { const s = S(); s.compare = s.compare || {}; const c = s.compare[s.site] = s.compare[s.site] || {}; c.over = c.over || {}; c.rental = c.rental || {}; c.own = c.own || []; return c; };
  const M = CD.METRICS;
  const thisYear = () => new Date().getFullYear();
  const whole = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString();
  const fmt = (k, v) => v == null || !isFinite(v) ? '—' : M[k] && M[k].fmt === 'pct' ? (Math.round(v * 10) / 10) + '%' : M[k] && M[k].fmt === 'x' ? (Math.round(v * 10) / 10) + '×'
    : k === 'avgsale' || k === 'adr' || k === 'sqft' ? '$' + (Math.round(v * 100) / 100).toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2}) : whole(v);
  const helpNew = () => !(A.helpLevel && A.helpLevel() === 'expert');
  const typeOf = () => { const st = A.setupOf ? A.setupOf(S().site) : {}; return st.type || (A.D.SITES.find(x => x.id === S().site) || {}).type || 'bookstore'; };
  const typeName = t => t === 'rental' ? 'Short-term rental' : ((A.D.BUSINESS_TYPES[t] || {}).name || t);
  const SRC = {real:['✓ Real', 'From Shopify or your own records'], typed:['✎ Typed by you', 'A number you typed on this screen'], est:['≈ Estimate', 'Worked out from part of the year or a rule of thumb'],
    sample:['Sample', 'Demo numbers, not a real store'], missing:['○ Missing', 'Not in the app yet']};

  // ---------- the store's own numbers ----------
  let profile = null; // business details (owner only, live): square feet, state
  async function loadProfile(){ if (profile || A.demo || !A.sb) return profile || {};
    try { const r = await A.sb.rpc('business_profile_get', {p_site:'app', p_purpose:'view'}); profile = (!r.error && r.data) || {}; } catch(e){ profile = {}; } return profile; }
  async function receipts(y){ if (A.demo || !A.sb) return null;
    try { const r = await A.sb.from('shopify_orders').select('order_id', {count:'exact', head:true}).gte('day', y+'-01-01').lte('day', y+'-12-31');
      return r.error ? null : r.count; } catch(e){ return null; } }
  async function yearOf(y){ try { return await A.books.compute(y, S().site); } catch(e){ return {err:String(e.message || e)}; } }

  // Demo: one made-up small bookstore, clearly marked as a sample.
  const SAMPLE = {sales:118000, prev:96000, gm:41.5, profit:21400, payroll:0, sqft:1400, turns:2.1, orders:5600, draws:18000, rental:{payout:9800, nights:84, open:300, costs:4200}};

  async function gather(y){
    const c = C(), out = {y, so:{}, notes:[], missing:[]};
    const set = (k, v, src, from, fix) => { if (c.over[k] != null && c.over[k] !== ''){ out[k] = +c.over[k]; out.so[k] = {src:'typed', from:'You typed it'}; return; }
      out[k] = v; out.so[k] = {src:v == null ? 'missing' : src, from, fix}; if (v == null && fix) out.missing.push([M[k] ? M[k].t : k, fix]); };
    const R = c.rental, rent = R.payout ? {payout:+R.payout, nights:+R.nights || 0, open:+R.open || 0, costs:+R.costs || 0} : null;
    if (A.demo){
      const s = SAMPLE; out.sample = true; const so = k => out.so[k] = {src:'sample', from:'Sample store'};
      Object.assign(out, {sales:s.sales, gm:s.gm, profit:s.profit, payroll:s.payroll, sqft:s.sales / s.sqft, turns:s.turns, avgsale:s.sales / s.orders, growth:(s.sales / s.prev - 1) * 100, net:s.profit / s.sales * 100, draws:s.draws});
      ['sales','gm','profit','payroll','sqft','turns','avgsale','growth','net'].forEach(so);
      const r = rent || s.rental; out.rent = r; out.occ = r.open ? r.nights / r.open * 100 : null; out.adr = r.nights ? r.payout / r.nights : null; so('occ'); so('adr');
      if (rent){ out.so.occ = out.so.adr = {src:'typed', from:'You typed it'}; }
      out.income = s.profit + (r.payout - r.costs); so('income');
      return out;
    }
    const [cur, prev, prof, nRec] = await Promise.all([yearOf(y), yearOf(y - 1), loadProfile(), receipts(y)]);
    out.cur = cur; out.state = (prof && prof.state) || '';
    if (cur.err){ out.err = cur.err; }
    const months = cur.months || [], now = new Date().toISOString().slice(0, 7), done = months.filter(m => m.k <= now);
    const synced = done.filter(m => m.synced != null && m.typed == null).length, typed = done.filter(m => m.typed != null).length, gaps = done.filter(m => m.sales == null);
    const partYear = y === thisYear(), haveM = done.length - gaps.length;
    // sales: the year so far, and for this year a full-year estimate (12 months at the average so far)
    const salesSoFar = cur.salesTotal || 0;
    out.salesSoFar = salesSoFar; out.monthsIn = haveM; out.gaps = gaps.map(m => m.n);
    const salesSrc = !haveM ? 'missing' : partYear || gaps.length ? 'est' : typed && !synced ? 'typed' : 'real';
    const salesFrom = !haveM ? '' : (synced ? synced + ' month' + (synced === 1 ? '' : 's') + ' from Shopify' : '') + (synced && typed ? ', ' : '') + (typed ? typed + ' typed or imported on Tax year' : '')
      + (partYear ? '. ' + whole(salesSoFar) + ' so far, times 12 months over ' + haveM + ' (December is usually bigger, so this runs low)' : '') + (gaps.length ? '. Missing: ' + gaps.map(m => m.n).join(', ') : '');
    set('sales', haveM ? (partYear ? salesSoFar / haveM * 12 : salesSoFar) : null, salesSrc, salesFrom, ['Connect Shopify, or type monthly sales on Tax year', '#/books']);
    // gross margin
    const cogsFrom = {books:'Dec 31 counts and purchases (Tax year)', shopify:'Shopify unit costs on what sold', purchases:'Inventory purchases only (no counts yet), so this is rough'}[cur.cogsSrc];
    const gm = salesSoFar > 0 && cur.cogs != null ? (salesSoFar - cur.cogs) / salesSoFar * 100 : null;
    set('gm', gm, cur.cogsSrc === 'books' || cur.cogsSrc === 'shopify' ? (cur.cogsSrc === 'shopify' && cur.shopCovered < salesSoFar * 0.8 ? 'est' : 'real') : 'est', cogsFrom || '', ['Add product costs in Shopify, or count stock on Dec 31', '#/books']);
    // profit (Schedule C line 31, from Tax year) and profit share
    const prof$ = salesSoFar > 0 ? cur.profit : null;
    set('profit', prof$ != null ? (partYear ? prof$ / haveM * 12 : prof$) : null, partYear ? 'est' : 'real', 'Tax year: sales minus cost of goods and every logged expense' + (partYear ? ', scaled to 12 months' : ''), ['Log expenses and import statements', '#/expenses']);
    set('net', salesSoFar > 0 ? prof$ / salesSoFar * 100 : null, partYear ? 'est' : 'real', 'Profit divided by sales on Tax year');
    // growth: same months this year vs last year
    const pm = (prev.months || []); const sameMonths = done.filter(m => m.sales != null && pm.find(p => p.k.slice(5) === m.k.slice(5) && p.sales != null));
    const a = sameMonths.reduce((s, m) => s + m.sales, 0), b = sameMonths.reduce((s, m) => s + pm.find(p => p.k.slice(5) === m.k.slice(5)).sales, 0);
    set('growth', b > 0 ? (a / b - 1) * 100 : null, sameMonths.length >= 12 ? 'real' : 'est', sameMonths.length ? sameMonths.length + ' matching month' + (sameMonths.length === 1 ? '' : 's') + ' against ' + (y - 1) : '', ['Type last year\'s monthly sales on Tax year (from your return or Shopify)', '#/books']);
    // payroll share: Payroll + Payroll taxes in Expenses (owner draws are not payroll)
    const pay = (cur.exp || []).filter(x => x.cat === 'Payroll' || x.cat === 'Payroll taxes').reduce((s, x) => s + (+x.amt || 0), 0);
    set('payroll', salesSoFar > 0 ? pay / salesSoFar * 100 : null, 'real', pay ? 'Payroll and payroll taxes in Expenses' : 'No payroll in Expenses this year');
    out.draws = months.reduce((s, m) => s + (m.draws || 0), 0);
    // sales per square foot
    const sq = +c.sqft || +(prof && prof.square_feet) || 0;
    set('sqft', sq && out.sales ? out.sales / sq : null, out.so.sales.src === 'real' ? 'real' : 'est', sq ? 'Sales over ' + sq.toLocaleString() + ' sq ft (' + (c.sqft ? 'typed here' : 'Business details') + ')' : '', ['Type your selling floor in square feet below', '#/compare']);
    // inventory turns: cost of goods / average stock at cost
    const invNow = (S().inv && S().inv[S().site] || []).reduce((s, r) => s + (+r.have || 0) * (+r.cost || 0), 0);
    const avgInv = cur.beg && cur.end ? (cur.beg.v + cur.end.v) / 2 : cur.end ? cur.end.v : cur.beg ? cur.beg.v : invNow || null;
    set('turns', avgInv && cur.cogs ? (partYear ? cur.cogs / haveM * 12 : cur.cogs) / avgInv : null, cur.beg && cur.end && !partYear ? 'real' : 'est',
      avgInv ? 'Cost of goods over ' + whole(avgInv) + ' of stock at cost (' + (cur.beg && cur.end ? 'Dec 31 values' : cur.end ? cur.end.src : cur.beg ? cur.beg.src : 'today\'s stock list') + ')' : '', ['Count stock on Dec 31 (Shelf count), or let Shopify\'s stock value sync', '#/books']);
    // average sale: sales / receipts
    const nOrders = c.over.orders ? +c.over.orders : nRec;
    set('avgsale', nOrders && salesSoFar ? salesSoFar / nOrders : null, c.over.orders ? 'typed' : 'real', nOrders ? nOrders.toLocaleString() + ' receipts ' + (c.over.orders ? '(typed)' : 'from Shopify') : '', ['Turn on Shopify Checkout, or type the number of receipts below', '#/compare']);
    // rental (typed: payouts and nights from Airbnb/Vrbo)
    out.rent = rent;
    set('occ', rent && rent.open ? rent.nights / rent.open * 100 : null, 'typed', rent ? rent.nights + ' of ' + rent.open + ' nights' : '', null);
    set('adr', rent && rent.nights ? rent.payout / rent.nights : null, 'typed', rent ? 'Payouts over nights booked (after the platform fee)' : '', null);
    // household income: store profit + rental profit (one earner)
    const inc = out.profit != null ? out.profit + (rent ? rent.payout - rent.costs : 0) : null;
    set('income', inc, out.so.profit && out.so.profit.src === 'real' && !rent ? 'real' : 'est', inc != null ? 'Store profit' + (rent ? ' plus rental payouts minus rental costs' : '') : '');
    return out;
  }

  // ---------- benchmarks for this store ----------
  const RANKM = {close:3, partial:2, loose:1};
  const regionScore = (b, st, county) => b.region === county ? 3 : b.region === st ? 2 : b.region === 'US' ? 1 : 0;
  function benchFor(metric, type, st, county){
    const own = C().own.filter(o => o.metric === metric).map(o => Object.assign({own:true, stat:'typical', region:'US', match:'close'}, o));
    const pub = CD.BENCH.filter(b => b.metric === metric && b.types[type] && regionScore(b, st, county))
      .map(b => Object.assign({match:b.types[type]}, b))
      .sort((a, b) => (RANKM[b.match] - RANKM[a.match]) || (regionScore(b, st, county) - regionScore(a, st, county)));
    return own.concat(pub).slice(0, 3);
  }
  // You vs them, in words. Returns {mark, word, cls, line}.
  function gap(k, you, b){
    const m = M[k], d = you - b, rel = b ? Math.abs(d) / Math.abs(b) : 0, isPct = m.fmt === 'pct';
    const near = isPct ? Math.abs(d) < 1.5 : rel < 0.05;
    const amt = isPct ? (Math.round(Math.abs(d) * 10) / 10) + ' points' : m.fmt === 'x' ? (Math.round(Math.abs(d) * 10) / 10) + ' turns' : fmt(k, Math.abs(d)) + ' (' + Math.round(rel * 100) + '%)';
    if (near) return {mark:'●', word:'About the same', cls:'calm', line:'Within ' + (isPct ? '1.5 points' : '5%') + '.'};
    const higher = d > 0;
    if (!m.dir) return {mark:higher ? '▲' : '▼', word:higher ? 'Higher' : 'Lower', cls:'grey', line:amt + (higher ? ' higher.' : ' lower.')};
    const ahead = (m.dir > 0) === higher;
    return {mark:ahead ? '▲' : '▼', word:ahead ? 'Ahead' : 'Behind', cls:ahead ? 'calm' : 'amber', line:amt + (higher ? ' higher.' : ' lower.')};
  }
  const MATCH = {close:'Close match', partial:'Partial match', loose:'Loose match'};
  const STAT = {typical:'typical store', mean:'average', share:'share'};
  function bars(k, you, them){
    const max = Math.max(Math.abs(you), Math.abs(them), 0.0001), w = v => Math.max(2, Math.round(Math.abs(v) / max * 100)) + '%';
    return h('div',{class:'cmpbars','aria-hidden':'true'},
      h('div',{class:'cmpbar you'}, h('span',null,'You'), h('i',{style:'width:' + w(you)})),
      h('div',{class:'cmpbar them'}, h('span',null,'Them'), h('i',{style:'width:' + w(them)})));
  }
  function srcChip(so){ if (!so) return null; const s = SRC[so.src] || SRC.missing;
    return h('span',{class:'chip cmpsrc ' + so.src, title:s[1]}, s[0]); }

  // ---------- income rank ----------
  function percentile(v){ const P = CD.INCOME.pct; if (v <= 0) return 0; if (v < P[0][1]) return Math.round(v / P[0][1] * P[0][0]);
    for (let i = 1; i < P.length; i++) if (v < P[i][1]) return Math.round(P[i-1][0] + (v - P[i-1][1]) / (P[i][1] - P[i-1][1]) * (P[i][0] - P[i-1][0]));
    return 99; }

  // ---------- view ----------
  async function view(v){
    v.append(head('Money · owner only', 'How you compare', 'Your year next to stores like yours, with where every number comes from. Shopify shows your own numbers; this shows what they mean.'));
    if (!isOwner()){ v.append(A.needLevel('owner', 'How you compare')); return; }
    const c = C(), y = c.year && c.year <= thisYear() ? +c.year : thisYear();
    v.append(h('p',{class:'small cmppriv'}, '🔒 Only you see this. Typed numbers stay on this device, and none of it ever goes on your website.'));
    const type0 = typeOf(), type = c.type || (type0 === 'services' && c.rental.payout ? 'rental' : type0);
    const st = c.state || 'WI', county = c.county || (st === 'WI' ? 'WI/Langlade' : '');
    // controls
    const ysel = h('select',{'aria-label':'Year'}, [thisYear(), thisYear() - 1, thisYear() - 2].map(x => h('option',{value:x, selected:x === y}, x === thisYear() ? x + ' (so far)' : String(x))));
    ysel.addEventListener('change', () => { c.year = +ysel.value; A.save(true); A.route(); });
    const tsel = h('select',{'aria-label':'Kind of business'}, Object.keys(A.D.BUSINESS_TYPES).concat(['rental']).map(k => h('option',{value:k, selected:k === type}, typeName(k))));
    tsel.addEventListener('change', () => { c.type = tsel.value; A.save(true); A.route(); });
    const rsel = h('select',{'aria-label':'Region'}, Object.entries(CD.PLACES.states).map(([k, t]) => h('option',{value:k, selected:k === st}, t)));
    rsel.addEventListener('change', () => { c.state = rsel.value; c.county = ''; A.save(true); A.route(); });
    const csel = h('select',{'aria-label':'County'}, h('option',{value:''},'No county'), Object.entries(CD.PLACES.counties).filter(([k]) => k.startsWith(st + '/')).map(([k, t]) => h('option',{value:k, selected:k === county}, t)));
    csel.addEventListener('change', () => { c.county = csel.value || 'none'; A.save(true); A.route(); });
    v.append(h('div',{class:'row cmpctl'}, h('label',{class:'f'},'Year', ysel), h('label',{class:'f'},'Compare with', tsel), h('label',{class:'f'},'Region', rsel), h('label',{class:'f'},'County', csel)));
    const box = h('div',{class:'grid'}, h('p',{class:'muted'},'Adding up your year…')); v.append(box);
    let me; try { me = await gather(y); } catch(e){ box.replaceChildren(h('div',{class:'card'}, h('p',null,'Couldn\'t add up the year: ' + (e.message || e)))); return; }
    const cty = county === 'none' ? '' : county;
    box.replaceChildren();
    if (me.err) box.append(h('div',{class:'card warn'}, h('p',null,'The Tax year numbers didn\'t load, so most of this is empty. ', h('a',{href:'#/books'},'Open Tax year'), ' to see why.'), h('p',{class:'small muted'}, me.err)));
    if (me.sample) box.append(h('div',{class:'card'}, h('p',null, h('b',null,'Sample numbers. '), 'This demo shows a made-up small bookstore. Signed in to your store, the numbers come from your Shopify sales and your records.')));
    else if (!(me.cur && me.cur.shopSynced)) box.append(h('div',{class:'card cmpwarn'}, h('h2',null,'Shopify isn\'t sending sales yet'),
      h('p',null,'Until it is, sales and margins come only from what\'s typed or imported on Tax year. Two steps turn it on (owner, about 5 minutes):'),
      h('ol',null, h('li',null,'In Supabase, open the SQL editor and run ', h('code',null,'supabase/server-access.sql'), ' once. It lets the app\'s server read and save your Shopify data.'),
        h('li',null,'In the Shopify Dev Dashboard, open the Downtown Stube app, Settings, and allow bulk queries (it asks for your passkey). Then press Connect on ', h('a',{href:'#/shopify'},'Shopify'), '.')),
      helpNew() ? h('p',{class:'small muted'},'Why it matters: every number below gets better by itself once sales and costs flow in, with no typing.') : null));

    const tfor = k => ['occ','adr'].includes(k) ? 'rental' : type === 'rental' ? type0 : type;
    const rows = ['sales','growth','gm','net','profit','payroll','sqft','turns','avgsale'].concat(type === 'rental' || me.rent ? ['occ','adr'] : []);
    // ---- headline: where you stand ----
    const scored = [];
    rows.forEach(k => { if (me[k] == null) return; const b = benchFor(k, tfor(k), st, cty)[0]; if (!b || !M[k].dir || b.match !== 'close') return; // only fair tests make the headline
      const g = gap(k, me[k], b.v); const rel = Math.max(-2, Math.min(2, M[k].fmt === 'pct' ? (me[k] - b.v) / 10 : (me[k] - b.v) / Math.abs(b.v))); scored.push({k, b, g, rel: rel * M[k].dir}); });
    const best = scored.slice().sort((a, b) => b.rel - a.rel)[0], worst = scored.slice().sort((a, b) => a.rel - b.rel)[0];
    const pctl = me.income != null ? percentile(me.income) : null;
    box.append(h('div',{class:'card cmphead'}, h('h2',null,'Where you stand' + (y === thisYear() ? ' this year so far' : ' in ' + y)),
      h('ul',{class:'cmplist'},
        best && best.rel > 0 ? h('li',null, '▲ Strongest: ', h('b',null, M[best.k].t), ' (' + fmt(best.k, me[best.k]) + ' against ' + fmt(best.k, best.b.v) + ').') : null,
        worst && worst.rel < 0 ? h('li',null, '▼ Biggest gap: ', h('b',null, M[worst.k].t), ' (' + fmt(worst.k, me[worst.k]) + ' against ' + fmt(worst.k, worst.b.v) + '). ', CD.TRY[worst.k] ? h('span',null,'Try this: ' + CD.TRY[worst.k]) : null) : null,
        pctl != null ? h('li',null, '🏠 As a household income, about ', h('b',null, ordinal(pctl) + ' percentile'), ' in the U.S. (', h('a',{href:'#cmp-income'},'details'), ').') : null,
        me.missing.length ? h('li',null, '○ ' + me.missing.length + ' number' + (me.missing.length === 1 ? ' is' : 's are') + ' missing. ', h('a',{href:'#cmp-real'},'See what\'s real and how to fill in the rest'), '.') : h('li',null,'✓ Every number has a source.')),
      !scored.length ? h('p',{class:'muted'},'Nothing to compare yet. Fill in the missing numbers below.') : null));

    // ---- each comparison ----
    rows.forEach(k => box.append(metricCard(k, me, tfor(k), st, cty)));
    box.append(incomeCard(me, st, cty));
    box.append(realCard(me), inputsCard(me), ownCard(), h('p',{class:'small muted'},'Benchmarks were checked on their source pages on ' + A.fmtDate(CD.CHECKED) + '. They describe other stores, not a goal you must hit. Estimates are best guesses from part of the year; not tax or investment advice.'));
  }
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th','st','nd','rd'][n % 10] || 'th');

  function metricCard(k, me, type, st, cty){
    const m = M[k], you = me[k], bs = benchFor(k, type, st, cty), so = me.so[k];
    const card = h('details',{class:'card cmpcard', open:helpNew() || null},
      h('summary',null, h('b',null, m.t), ' ', h('span',{class:'cmpyou'}, fmt(k, you)), ' ', srcChip(so),
        you != null && bs[0] ? (g => h('span',{class:'chip ' + g.cls}, g.mark + ' ' + g.word))(gap(k, you, bs[0].v)) : null));
    const body = h('div',{class:'grid'});
    body.append(h('p',{class:'small muted'}, m.what, so && so.from ? ' Yours: ' + so.from + '.' : ''));
    if (you == null && so && so.fix) body.append(h('p',null,'○ Not in the app yet. ', h('a',{href:so.fix[1]}, so.fix[0]), '.'));
    if (!bs.length) body.append(h('p',{class:'small'},'No checked public number for a ' + typeName(type).toLowerCase() + ' yet. Compare with yourself year to year, or ', h('a',{href:'#cmp-own'},'add your trade group\'s number'), '.'));
    bs.forEach(b => {
      const g = you != null ? gap(k, you, b.v) : null;
      body.append(h('div',{class:'cmpbench'},
        h('p',null, h('b',null, fmt(k, b.v)), ' · ' + b.label + (b.near ? ' (' + b.near + ')' : '') + ', ' + (STAT[b.stat] || b.stat) + '. ',
          h('span',{class:'chip ' + (b.match === 'close' ? 'calm' : b.match === 'partial' ? 'amber' : 'grey')}, b.own ? 'Added by you' : MATCH[b.match])),
        g ? bars(k, you, b.v) : null,
        g ? h('p',{class:'small'}, g.mark + ' ' + g.word + ': ' + g.line) : null,
        h('p',{class:'small muted'}, b.why ? b.why + ' ' : '', 'Source: ', b.url ? h('a',{href:b.url, target:'_blank', rel:'noopener'}, b.src) : (b.src || 'your note'), ' (' + (b.year || 'year not given') + ').')));
    });
    const firstGap = you != null && bs[0] ? gap(k, you, bs[0].v) : null;
    if (CD.TRY[k] && (k === 'payroll' || (firstGap && firstGap.word === 'Behind'))) body.append(h('p',{class:'cmptry'}, '💡 One thing to try: ' + CD.TRY[k]));
    card.append(body); return card;
  }

  function incomeCard(me, st, cty){
    const v = me.income, card = h('div',{class:'card', id:'cmp-income'}, h('h2',null,'Your household income rank'));
    if (v == null){ card.append(h('p',null,'Needs this year\'s profit first (sales and expenses on Tax year).')); return card; }
    const p = percentile(v);
    card.append(h('p',null, 'Store profit', me.rent ? ' plus rental profit' : '', ', as one earner: ', h('b',null, whole(v)), ' ', srcChip(me.so.income), '. That\'s about the ', h('b',null, ordinal(p) + ' percentile'), ' of U.S. households (higher than ' + p + ' in 100).'));
    const meds = CD.INCOME.medians.filter(m => m.region === 'US' || m.region === st || m.region === cty);
    card.append(h('ul',{class:'cmplist'}, meds.map(m => { const d = v - m.v;
      return h('li',null, m.t + ' median household: ', h('b',null, whole(m.v)), ' (' + m.year + '). You\'re ' + whole(Math.abs(d)) + (d >= 0 ? ' above' : ' below') + '. ',
        h('a',{href:m.url, target:'_blank', rel:'noopener', class:'small'}, 'Source')); })));
    if (helpNew()) card.append(h('p',{class:'small muted'},'Household income counts everyone in a home; a two-earner home has a head start. It is before tax. Owning your building, your stock and a growing store is wealth this number doesn\'t show, and a small town\'s lower costs make the same dollars go further. Percentiles: ',
      h('a',{href:CD.INCOME.pctSrc.url, target:'_blank', rel:'noopener'}, CD.INCOME.pctSrc.src), '.'));
    return card;
  }

  function realCard(me){
    const card = h('div',{class:'card', id:'cmp-real'}, h('h2',null,'What\'s real, and what\'s missing'));
    card.append(h('div',{class:'tablewrap'}, h('table',{class:'t'}, h('thead',null, h('tr',null, h('th',null,'Number'), h('th',null,'Yours'), h('th',null,'Where it comes from'))),
      h('tbody',null, Object.keys(me.so).filter(k => M[k]).map(k => h('tr',null, h('td',null, M[k].t), h('td',null, fmt(k, me[k]), ' ', srcChip(me.so[k])),
        h('td',{class:'small'}, me.so[k].from || '', me[k] == null && me.so[k].fix ? [' ', h('a',{href:me.so[k].fix[1]}, me.so[k].fix[0])] : null)))))));
    if (!me.sample) card.append(h('p',{class:'small muted'},'Feeds: Shopify sales and product costs (shopify-sync), Expenses (receipts, Bills and accounts, imported bank and card statements), owner draws, loans and Shopify Capital fees, Dec 31 counts, and the rental numbers you type below. ',
      h('a',{href:'#/importrec'},'Import statements'), ' · ', h('a',{href:'#/expenses'},'Expenses'), ' · ', h('a',{href:'#/books'},'Tax year')));
    return card;
  }

  function inputsCard(me){
    const c = C();
    const num = (label, val, onset, help, attrs) => { const i = h('input', Object.assign({type:'number', min:'0', step:'any', value:val != null ? val : '', 'aria-label':label}, attrs || {}));
      i.addEventListener('change', () => { onset(i.value === '' ? null : +i.value); A.save(true); A.route(); });
      return h('label',{class:'f'}, label, i, help ? h('span',{class:'small muted'}, help) : null); };
    const R = c.rental;
    return h('details',{class:'card', open:me.missing.length && helpNew() || null}, h('summary',null, h('b',null,'Type in what the app can\'t see'), h('span',{class:'small muted'},' · stays on this device')),
      h('div',{class:'grid'},
        num('Selling floor (square feet)', c.sqft, x => c.sqft = x, 'The space customers shop in, not storage or apartments.'),
        num('Receipts this year (number of sales)', c.over.orders, x => c.over.orders = x, 'Shopify > Analytics > Orders, if Checkout isn\'t connected.'),
        h('h3',null,'Short-term rental (Airbnb, Vrbo)'),
        num('Payouts this year ($)', R.payout, x => R.payout = x, 'What landed in the bank, after the platform fee.'),
        num('Nights booked', R.nights, x => R.nights = x),
        num('Nights open for booking', R.open, x => R.open = x, 'Leave out nights you blocked for yourself.'),
        num('Rental costs this year ($)', R.costs, x => R.costs = x, 'Cleaning, supplies, utilities share, room tax, insurance share.'),
        h('h3',null,'Use your own number instead'),
        h('p',{class:'small muted'},'If a number above is wrong, type the right one. It shows as "Typed by you". Clear the box to go back.'),
        ...['sales','gm','profit'].map(k => num(M[k].t + (M[k].fmt === 'pct' ? ' (%)' : ' ($)'), c.over[k], x => { if (x == null) delete c.over[k]; else c.over[k] = x; }))));
  }

  function ownCard(){
    const c = C();
    const f = h('form',{class:'grid'},
      h('label',{class:'f'},'Number', h('select',{name:'metric'}, Object.entries(M).filter(([k]) => k !== 'income').map(([k, m]) => h('option',{value:k}, m.t)))),
      h('label',{class:'f'},'Their figure', h('input',{name:'v', type:'number', step:'any', required:true})),
      h('label',{class:'f'},'Who it describes', h('input',{name:'label', required:true, maxlength:'80', placeholder:'ABACUS stores under $500k in sales'})),
      h('label',{class:'f'},'Source and year', h('input',{name:'src', required:true, maxlength:'80', placeholder:'ABA ABACUS 2025 report'})),
      h('button',{class:'btn sm', type:'submit'},'Add'));
    f.addEventListener('submit', e => { e.preventDefault(); const d = new FormData(f);
      c.own.push({id:A.uid(), metric:d.get('metric'), v:+d.get('v'), label:String(d.get('label')).trim(), src:String(d.get('src')).trim(), year:''}); A.save(true); toast('Added'); A.route(); });
    return h('details',{class:'card', id:'cmp-own'}, h('summary',null, h('b',null,'Add a benchmark from your trade group'), h('span',{class:'small muted'},' · for example your ABACUS report')),
      h('p',{class:'small muted'},'Trade groups share fuller numbers with members (sales per square foot, turns, average sale by store size). Add one and it shows first, marked "Added by you".'),
      c.own.length ? h('ul',{class:'cmplist'}, c.own.map(o => h('li',null, M[o.metric].t + ': ' + fmt(o.metric, o.v) + ' · ' + o.label + ' (' + o.src + ') ',
        h('button',{class:'linkbtn small', type:'button', onclick:() => { c.own = c.own.filter(x => x !== o); A.save(true); A.route(); }}, 'Remove')))) : null, f);
  }

  A.register({id:'compare', name:'How you compare', what:'Owner only. Your sales, margin, profit, growth, turns and income rank next to public numbers for stores like yours, with the source of every number.', tiers:['owner'],
    views:{compare:{t:'How you compare', ic:'📊', render:view, area:'money', group:'How it\'s going'}}});
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('compare')) t.modules.push('compare'); });
  A.compare = {gather, percentile, benchFor, gap};
})();
