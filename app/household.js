// Household money (#/household), OWNER ONLY. The owner's own money questions, answered in one place:
//   Bare minimum  : what it costs each month to keep the business and your life running, business and personal lines,
//                   with a one-tap fill from Bills and accounts.
//   Real income   : store profit at this pace (Tax year, from Shopify sales), rentals and other income, minus the tax
//                   set-aside, against the bare minimum. What's left, and when the debts on Bills are paid off at that pace.
//   Together      : a partner's income and basics next to yours. Money that moves between you (child support, help with
//                   bills) is counted once. Donut charts you can save as a picture and share, with amounts or percents only.
//   Taxes         : the year-end estimate from live sales and write-offs (Year-end plan math), with the ways to lower it.
//   What if       : rentals half or 3/4 booked, the store growing by a share, another child; take-home, what's left
//                   and the year's tax for each, side by side.
//   Life events   : filing status by where things stand on Dec 31 (single, joint, separate, head of household), a new
//                   child (who claims, child tax credit), and benefit cliffs (Wisconsin BadgerCare, Marketplace help).
// Data lives in the owner-only private area 'household' (supabase/household.sql); until the database confirms it is
// owner-only, it stays on this device. General information from public IRS and state figures, not tax or legal advice.
(function(){
  const A = window.SSApp; if (!A) return;
  const {h, head, uid, toast} = A;
  const S = () => A.state();
  Object.values(A.D.BUSINESS_TYPES).forEach(t => { if (t.modules && !t.modules.includes('household')) t.modules.push('household'); });
  const isOwner = () => S().tier === 'owner' && (A.demo || !A.myRole || A.myRole === 'owner');
  const usd = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(+n || 0)).toLocaleString();
  const PER = {month:'a month', year:'a year', week:'a week'};
  const monthly = x => { const a = +x.amt || 0; return x.per === 'year' ? a / 12 : x.per === 'week' ? a * 52 / 12 : a; };
  const COLORS = ['#1f7a4d','#d99a1c','#1d7fa8','#c0562a'], OTHER = '#9a948a'; // checked with the dataviz validator, labels always shown

  // ---------- yearly figures (check each January; the Year-end plan's TAX table holds the tax brackets) ----------
  // Federal poverty guidelines 2026 (HHS, used Feb 1 2026 to Jan 31 2027 by Wisconsin): $15,960 for 1, +$5,680 each.
  const FPL = {2025:{base:15650, add:5500}, 2026:{base:15960, add:5680}};
  const fpl = (n, y) => { const f = FPL[y] || FPL[2026]; return f.base + f.add * Math.max(0, n - 1); };
  const ctcOf = y => (A.yearend ? A.yearend.T(y).ctc : +y >= 2027 ? 2300 : 2200); // child tax credit, each child
  const BADGER = {adult:1.00, kids:3.06, kidPremium:2.01, market:4.00}; // share of the poverty line

  const H = () => { const s = S(); const d = s.household = s.household || {};
    d.costs = d.costs || []; d.incomes = d.incomes || []; d.partner = d.partner || {on:false, name:''}; d.store = d.store || {mode:'books', typed:''};
    d.life = d.life || {married:'no', kids:[], payHome:true, partnerSE:false}; d.life.kids = d.life.kids || []; d.chart = d.chart || {}; return d; };
  const save = () => A.save();

  // Starter lines: the usual bare-minimum costs, amounts left blank for the owner to fill.
  // w27 (a02): lines start on Personal unless they are a store bill (Side can be changed on each line)
  // w36 (a02): home first (rent, food, health, car); store lines last, filled from the books when they have them
  const STARTER = [
    ['Rent or mortgage (home)','home'], ['Food and gas','home'], ['Health insurance','home'], ['Vehicle insurance','home'],
    ['Utilities (heat, electric, water)','home'], ['Phone and internet','home'], ['Card and loan minimums','home'], ['Child support or family help','home', true],
    ['Store rent','biz','Rent or mortgage'], ['Building insurance','biz','Insurance'], ['Store software (POS, apps)','biz','Software and subscriptions'], ['Property tax set-aside','biz']];
  // a month of the store's expenses in that category: the last 3 full months, averaged ('' when none)
  const fromBooks = cat => { if (!cat) return '';
    const t = new Date(), to = A.isoDay(new Date(t.getFullYear(), t.getMonth(), 1)), from = A.isoDay(new Date(t.getFullYear(), t.getMonth() - 3, 1));
    const sum = (S().exp || []).filter(x => x.site === S().site && !x.notStore && x.cat === cat && x.date >= from && x.date < to).reduce((a, x) => a + (+x.amt || 0), 0);
    return sum > 0 ? Math.round(sum / 3) : ''; };
  const starter = d => STARTER.forEach(([t, side, cat]) => { const sup = cat === true, a = sup ? '' : fromBooks(cat);
    d.costs.push(Object.assign({id:uid(), t, amt:a, per:'month', who:'me', side, support:sup}, a !== '' ? {src:'books'} : {})); });

  // ---------- the store's real profit (Tax year math: Shopify sales, cost of goods, write-offs) ----------
  let booksCache = null, booksAt = 0;
  async function storeYear(){
    if (!A.books || !A.books.isOwner()) return null;
    if (booksCache && Date.now() - booksAt < 60000) return booksCache;
    try { const c = await A.books.compute(new Date().getFullYear()); booksCache = c; booksAt = Date.now(); return c; } catch(e){ return null; }
  }
  function storeMonthly(c){
    const d = H();
    if (d.store.mode === 'typed' && d.store.typed !== '') return {m:+d.store.typed, from:'your own number'};
    if (!c) return {m:+d.store.typed || 0, from:d.store.typed !== '' ? 'your own number' : 'none'};
    const withSales = c.months.filter(m => m.sales != null).length;
    if (!withSales) return {m:+d.store.typed || 0, from:'none'};
    return {m:c.profit / withSales, from:'Tax year (' + withSales + ' month' + (withSales === 1 ? '' : 's') + ' of sales)', c};
  }

  // ---------- money math ----------
  const mine = d => d.costs.filter(x => x.who !== 'partner');
  function totals(c){
    const d = H(), st = storeMonthly(c), y = new Date().getFullYear();
    const myIn = d.incomes.filter(x => x.who !== 'partner'), pIn = d.incomes.filter(x => x.who === 'partner');
    const rentals = myIn.filter(x => x.kind === 'rent').reduce((a, x) => a + monthly(x), 0), otherMine = myIn.filter(x => x.kind !== 'rent').reduce((a, x) => a + monthly(x), 0);
    const fs = filing(d, y).best, kidsY = kidsFor(d, y).filter(k => k.mine).length;
    const t = taxYear(y, st.m * 12, (rentals + otherMine) * 12, fs, kidsY);
    // Two tax numbers, worked out once (round 55: owners saw $882 here and $2,647 on Taxes and didn't know which to save).
    // steady = the year's tax over 12 months (the habit, and what a lender sees); catchUp = what's still owed (minus paid or
    // withheld, from the Year-end plan) over the months left until April 15. Save the catch-up when it's higher.
    const steady = Math.max(0, t.total) / 12, tw = taxWhen(c, y, t.total), setAside = tw.paid > 0 ? tw.catchUp : Math.max(steady, tw.catchUp);
    const myCosts = mine(d), basics = myCosts.reduce((a, x) => a + monthly(x), 0), support = myCosts.filter(x => x.support).reduce((a, x) => a + monthly(x), 0);
    const takeHome = st.m + rentals + otherMine - setAside;
    const pCosts = d.costs.filter(x => x.who === 'partner'), pBasics = pCosts.reduce((a, x) => a + monthly(x), 0);
    const pIncome = pIn.reduce((a, x) => a + monthly(x), 0), pFromMe = pIn.filter(x => x.fromMe).reduce((a, x) => a + monthly(x), 0);
    return {d, st, y, fs, t, rentals, otherMine, setAside, steady, tw, basics, support, takeHome, left:takeHome - basics, pBasics, pIncome, pFromMe,
      together:{inn:takeHome + pIncome - pFromMe, mine:basics - support, theirs:pBasics, left:takeHome + pIncome - pFromMe - (basics - support) - pBasics}};
  }

  function taxWhen(c, y, total){
    const plan = (c && c.Y && c.Y.plan) || {}, paid = (+plan.paid || 0) + (+plan.withheld || 0), owe = Math.max(0, total - paid);
    const apr = new Date(y + 1, 3, 15), months = Math.max(1, Math.ceil((apr - new Date()) / (30.4 * 864e5)));
    return {paid, owe, months, catchUp:owe / months, apr};
  }
  // Plain words for the tax to save now, the same on Real income and Taxes.
  function taxLine(T){
    const tw = T.tw, Y = tw.catchUp, Z = T.steady, mo = tw.months + ' month' + (tw.months === 1 ? '' : 's');
    if (!Z && !tw.owe) return null;
    if (Y > Z * 1.1) return h('p',{class:'taxline'}, h('b',null,'Save ' + usd(Y) + ' a month until April 15. '), 'You still owe about ' + usd(tw.owe) + ' for ' + T.y + '. Split over the ' + mo + ' left, that\'s ' + usd(Y) + '. After that, a typical month is about ' + usd(Z) + ' (this year\'s tax over 12 months). Saving late still pays the tax on time; the IRS may still charge a small underpayment penalty for quarters that were short (see Taxes).');
    if (tw.paid > 0 && Y < Z * 0.9) return h('p',{class:'taxline'}, h('b',null,'Save ' + usd(Y) + ' a month until April 15. '), 'You\'ve already paid or had withheld ' + usd(tw.paid) + ', so only about ' + usd(tw.owe) + ' is left. That\'s less than the ' + usd(Z) + ' a typical month would be.');
    return h('p',{class:'taxline small muted'}, 'Save about ' + usd(Z) + ' a month: this year\'s tax over 12 months.');
  }
  // One year's tax with the Year-end plan's figures, plus the child tax credit. other = income besides store profit.
  function taxYear(y, profit, other, fs, kids, deps){
    if (!A.yearend) return {total:Math.max(0, profit + other) * 0.25, se:0, fed:0, wi:0, ctc:0, rough:true};
    const base = A.yearend.taxFor(y, Math.max(0, profit), fs, {other, deps:deps != null ? deps : kids || 0});
    const T = A.yearend.T(y), FS = A.yearend.FS(fs);
    // Child tax credit: $2,200 a child, cuts federal income tax; up to $1,700 a child paid back even with no tax owed,
    // limited to 15% of earned income over $2,500. Shrinks $50 per $1,000 over $200,000 ($400,000 joint).
    const earned = Math.max(0, profit * 0.9235 - base.se / 2);
    let ctc = (kids || 0) * T.ctc; ctc = Math.max(0, ctc - Math.ceil(Math.max(0, base.agi - T.ctcPhase[FS]) / 1000) * 50);
    const used = Math.min(ctc, base.fed), refund = Math.min(ctc - used, (kids || 0) * T.ctcRefund, Math.max(0, earned - 2500) * 0.15);
    return Object.assign({}, base, {ctc:used + refund, total:base.total - used - refund}); }

  // ---------- filing status on Dec 31 ----------
  // married: 'no' | 'yes' | 'apart' (married, lived apart the last 6 months of the year). Divorce final by Dec 31 = 'no'.
  function kidsFor(d, y){
    return d.life.kids.filter(k => k.born && +k.born.slice(0, 4) <= y).map(k => Object.assign({}, k, {mine:k.livesWith === 'me' || (k.livesWith === 'split' && k.tie === 'me')})); }
  function filing(d, y){
    const kids = kidsFor(d, y), myKid = kids.some(k => k.mine), m = d.life.married || 'no';
    const can = [];
    if (m === 'yes' || m === 'apart'){ can.push('mfj', 'mfs'); if (m === 'apart' && myKid && d.life.payHome) can.push('hoh'); }
    else { can.push('single'); if (myKid && d.life.payHome) can.push('hoh'); }
    const best = can.includes('hoh') ? 'hoh' : m === 'no' ? 'single' : d.life.filing && can.includes(d.life.filing) ? d.life.filing : 'mfj';
    return {can, best, kids}; }
  const FSNAME = {single:'Single', hoh:'Head of household', mfj:'Married, filing jointly', mfs:'Married, filing separately'};

  // ---------- donut chart (SVG on screen, canvas for the picture you share) ----------
  function slices(list){ // [{l, v}] -> at most 4 colors, the rest as Other
    const s = list.filter(x => x.v > 0.5).sort((a, b) => b.v - a.v);
    if (s.length <= 4) return s.map((x, i) => Object.assign({c:x.c || COLORS[i]}, x));
    const top = s.slice(0, 3).map((x, i) => Object.assign({c:COLORS[i]}, x));
    return top.concat([{l:'Everything else', v:s.slice(3).reduce((a, x) => a + x.v, 0), c:OTHER}]); }
  function donutSvg(sl, centerA, centerB){
    const tot = sl.reduce((a, x) => a + x.v, 0) || 1, R = 80, r = 52, cx = 100, cy = 100; let a0 = -Math.PI / 2;
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 200 200'); svg.setAttribute('width', '200'); svg.setAttribute('height', '200'); svg.setAttribute('aria-hidden', 'true');
    const el = (n, at) => { const e = document.createElementNS(NS, n); for (const k in at) e.setAttribute(k, at[k]); return e; };
    sl.forEach(x => { const a1 = a0 + x.v / tot * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0;
      const p = sl.length === 1 ? 'M' + cx + ' ' + (cy - R) + 'A' + R + ' ' + R + ' 0 1 1 ' + (cx - 0.01) + ' ' + (cy - R) + 'L' + (cx - 0.01) + ' ' + (cy - r) + 'A' + r + ' ' + r + ' 0 1 0 ' + cx + ' ' + (cy - r) + 'Z'
        : ['M', cx + R * Math.cos(a0), cy + R * Math.sin(a0), 'A', R, R, 0, big, 1, cx + R * Math.cos(a1), cy + R * Math.sin(a1), 'L', cx + r * Math.cos(a1), cy + r * Math.sin(a1), 'A', r, r, 0, big, 0, cx + r * Math.cos(a0), cy + r * Math.sin(a0), 'Z'].join(' ');
      const path = el('path', {d:p, fill:x.c, stroke:'var(--surface,#fff)', 'stroke-width':'2'}); const tt = el('title', {}); tt.textContent = x.l + ': ' + usd(x.v); path.append(tt); svg.append(path); a0 = a1; });
    const t1 = el('text', {x:cx, y:cy - 6, 'text-anchor':'middle', 'font-size':'9', fill:'currentColor', opacity:'.7'}); t1.textContent = centerA.length > 18 ? centerA.replace(/ per month| a month/, '') : centerA;
    const t2 = el('text', {x:cx, y:cy + 14, 'text-anchor':'middle', 'font-size':'20', 'font-weight':'700', fill:'currentColor'}); t2.textContent = centerB;
    svg.append(t1, t2); return svg; }
  // A share card like the ones drawn for the owner by hand: title, legend with amounts, the donut, one plain sentence.
  function cardPng(o){
    const W = 1080, cv = document.createElement('canvas'), x = cv.getContext('2d'), lines = wrap(o.note || '', 52), foot = wrap(o.foot || '', 70);
    const H0 = 360 + o.sl.length * 56 + 600 + lines.length * 46 + foot.length * 36 + 120; cv.width = W; cv.height = H0;
    x.fillStyle = '#fdf8ef'; x.fillRect(0, 0, W, H0);
    const font = (w, s) => { x.font = w + ' ' + s + 'px system-ui, -apple-system, "Segoe UI", sans-serif'; };
    font(800, 56); x.fillStyle = '#1e4634'; x.fillText(o.title, 60, 120);
    font(400, 32); x.fillStyle = '#6b665e'; x.fillText(o.sub || '', 60, 175);
    const tot = o.sl.reduce((a, s) => a + s.v, 0) || 1; let yy = 250;
    o.sl.forEach(s => { x.fillStyle = s.c; roundRect(x, 60, yy - 26, 30, 30, 7); x.fill(); font(400, 32); x.fillStyle = '#2a2722';
      x.fillText(s.l + (o.hide ? '' : ' ' + usd(s.v)) + ' (' + Math.round(100 * s.v / tot) + '%)', 108, yy); yy += 56; });
    const cx = W / 2, cy = yy + 290, R = 260, r = 165; let a0 = -Math.PI / 2;
    o.sl.forEach(s => { const a1 = a0 + s.v / tot * Math.PI * 2; x.beginPath(); x.arc(cx, cy, R, a0, a1); x.arc(cx, cy, r, a1, a0, true); x.closePath(); x.fillStyle = s.c; x.fill();
      x.lineWidth = 6; x.strokeStyle = '#fdf8ef'; x.stroke(); a0 = a1; });
    x.textAlign = 'center'; font(400, 32); x.fillStyle = '#6b665e'; x.fillText(o.centerA, cx, cy - 20); font(800, 72); x.fillStyle = '#2a2722'; x.fillText(o.hide ? '100%' : o.centerB, cx, cy + 56); x.textAlign = 'left';
    yy = cy + R + 80;
    if (lines.length){ x.fillStyle = '#eef3ea'; roundRect(x, 50, yy - 50, W - 100, lines.length * 46 + 50, 24); x.fill(); font(400, 32); x.fillStyle = '#1e4634'; lines.forEach(l => { x.fillText(l, 80, yy); yy += 46; }); yy += 40; }
    font(400, 26); x.fillStyle = '#8a8378'; foot.forEach(l => { x.fillText(l, 60, yy); yy += 36; });
    const out = document.createElement('canvas'); out.width = W; out.height = Math.min(H0, yy + 30); out.getContext('2d').drawImage(cv, 0, 0); return out; }
  function roundRect(x, a, b, w, hh, rr){ x.beginPath(); x.moveTo(a + rr, b); x.arcTo(a + w, b, a + w, b + hh, rr); x.arcTo(a + w, b + hh, a, b + hh, rr); x.arcTo(a, b + hh, a, b, rr); x.arcTo(a, b, a + w, b, rr); x.closePath(); }
  function wrap(t, n){ const out = []; let cur = ''; String(t).split(/\s+/).filter(Boolean).forEach(w => { if ((cur + ' ' + w).trim().length > n){ out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }); if (cur) out.push(cur); return out; }
  async function sharePic(o, name){
    const cv = cardPng(o), blob = await new Promise(r => cv.toBlob(r, 'image/png')), file = new File([blob], name, {type:'image/png'});
    try { if (navigator.canShare && navigator.canShare({files:[file]})){ await navigator.share({files:[file], title:o.title}); return; } } catch(e){ if (e && e.name === 'AbortError') return; }
    const a = h('a',{href:URL.createObjectURL(blob), download:name}); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast('Saved ' + name); }
  function donutCard(title, sub, list, centerA, note, foot, file){
    const d = H(), sl = slices(list), tot = sl.reduce((a, x) => a + x.v, 0);
    if (!tot) return h('div',{class:'card'}, h('h3',null,title), h('p',{class:'muted small'},'Fill in the amounts above and this chart draws itself.'));
    const legend = h('ul',{class:'small',style:'list-style:none;padding:0;margin:.4rem 0'}, sl.map(x => h('li',{style:'display:flex;gap:.5rem;align-items:center;margin:.2rem 0'},
      h('span',{style:'width:.9rem;height:.9rem;border-radius:3px;flex:none;background:' + x.c,'aria-hidden':'true'}), x.l + ' ' + usd(x.v) + ' (' + Math.round(100 * x.v / tot) + '%)')));
    return h('div',{class:'card'}, h('h3',null,title), h('p',{class:'small muted'},sub),
      h('div',{class:'row',style:'align-items:center;gap:1rem;flex-wrap:wrap'}, donutSvg(sl, centerA, usd(tot)), legend),
      note ? h('p',null,note) : null, foot ? h('p',{class:'small muted'},foot) : null,
      h('button',{class:'btn',type:'button',onclick:() => sharePic({title, sub, sl, centerA, centerB:usd(tot), note:d.chart.hide ? '' : note, foot, hide:!!d.chart.hide}, file)},'📤 Save or share this picture')); }

  // ---------- editors ----------
  function lineEditor(list, who, kind){ // kind 'cost' | 'in'
    const d = H(), box = h('div');
    const draw = () => { box.replaceChildren();
      const rows = list().filter(x => (x.who || 'me') === who);
      rows.forEach(x => box.append(h('div',{class:'row',style:'align-items:end;gap:.4rem;margin:.25rem 0'},
        // Dec 27 (a02): store bills sit beside home bills; Get loan-ready counts the Personal side only
        h('label',{class:'f',style:'flex:2;min-width:10rem'}, kind === 'cost' && x.side === 'biz' ? ['What ', h('span',{class:'muted hhskip',style:'font-weight:400'},'(skip if the store pays it)')] : 'What', h('input',{value:x.t,'aria-label':'What',oninput:e => { x.t = e.target.value; save(); }})),
        h('label',{class:'f'}, x.src === 'books' ? ['Amount ($) ', h('span',{class:'muted hhbooks',style:'font-weight:400'},'from your books')] : 'Amount ($)', h('input',{type:'number',min:'0',step:'1',readOnly:x.src === 'books',title:x.src === 'books' ? 'A month of this store\'s expenses (last 3 months). Change them on Expenses.' : null,value:x.amt === '' || x.amt == null ? '' : String(x.amt),style:'width:7rem',oninput:e => { x.amt = e.target.value === '' ? '' : +e.target.value; save(); },onchange:e => { x.amt = e.target.value === '' ? '' : +e.target.value; save(); A.route(); }})),
        h('label',{class:'f'},'How often', h('select',{onchange:e => { x.per = e.target.value; save(); A.route(); }}, Object.keys(PER).map(k => h('option',{value:k,selected:(x.per || 'month') === k}, PER[k])))),
        kind === 'cost' ? h('label',{class:'f'},'Side', h('select',{onchange:e => { x.side = e.target.value; save(); A.route(); }}, h('option',{value:'biz',selected:x.side === 'biz'},'Business'), h('option',{value:'home',selected:x.side !== 'biz'},'Personal'))) :
          who === 'me' ? h('label',{class:'f'},'Kind', h('select',{onchange:e => { x.kind = e.target.value; save(); A.route(); }}, h('option',{value:'rent',selected:x.kind === 'rent'},'Rentals'), h('option',{value:'other',selected:x.kind !== 'rent'},'Other'))) : null,
        kind === 'cost' && who === 'me' ? h('label',{class:'small'}, h('input',{type:'checkbox',checked:!!x.support,onchange:e => { x.support = e.target.checked; save(); A.route(); }}),' Goes to my partner') : null,
        kind === 'in' && who === 'partner' ? h('label',{class:'small'}, h('input',{type:'checkbox',checked:!!x.fromMe,onchange:e => { x.fromMe = e.target.checked; save(); A.route(); }}),' Comes from me') : null,
        h('button',{class:'linkbtn small',type:'button','aria-label':'Remove ' + (x.t || 'line'),onclick:() => { const L = list(); L.splice(L.indexOf(x), 1); save(); A.route(); }},'Remove'))));
      const add = (side, t) => { list().push({id:uid(), t:t || '', amt:'', per:'month', who, side:side || 'home', kind:'other'}); save(); draw(); };
      // w19 (a02): a new cost asks which side first (it used to start as Personal); Store rent is one tap
      const ask = () => { const rent = who === 'me' && !list().some(x => /store rent/i.test(x.t || ''));
        btn.replaceWith(h('div',{class:'row small hhside',role:'group','aria-label':'Business or home?'}, h('b',null,'Business or home? '),
          h('button',{class:'btn sm',type:'button',onclick:() => add('biz')},'Business'), h('button',{class:'btn sm',type:'button',onclick:() => add('home')},'Home'),
          rent ? h('button',{class:'btn ghost sm',type:'button',onclick:() => add('biz', 'Store rent')},'+ Store rent') : null)); };
      const btn = h('button',{class:'btn ghost',type:'button',onclick:() => kind === 'cost' ? ask() : add()},'+ Add a line');
      box.append(btn); };
    draw(); return box; }

  function fromBills(){ // card and loan minimums and monthly bills from Bills and accounts / Cash forecast, every location
    const d = H(), have = new Set(d.costs.map(x => (x.src || '') + (x.t || '').toLowerCase())); let n = 0;
    Object.values(S().cashflow || {}).forEach(c => {
      (c.accounts || []).forEach(a => { if (!(+a.min > 0)) return; const t = a.name + ' minimum'; if (have.has('bills' + t.toLowerCase())) return;
        d.costs.push({id:uid(), t, amt:Math.round(+a.min), per:'month', who:'me', side:'biz', src:'bills'}); n++; });
      (c.bills || []).filter(b => !String(b.id || '').startsWith('acct-') && ['month','quarter','year','week'].includes(b.every)).forEach(b => { if (have.has('bills' + String(b.t).toLowerCase())) return;
        d.costs.push({id:uid(), t:b.t, amt:Math.round(+b.amt || 0), per:b.every === 'quarter' ? 'year' : b.every, ...(b.every === 'quarter' ? {amt:Math.round((+b.amt || 0) * 4)} : {}), who:'me', side:'biz', src:'bills'}); n++; }); });
    save(); toast(n ? 'Added ' + n + ' from Bills and the cash forecast' : 'Nothing new on Bills to add'); A.route(); }

  function debts(){ const list = []; Object.values(S().cashflow || {}).forEach(c => (c.accounts || []).forEach(a => { if (+a.balance > 0) list.push({n:a.name, b:+a.balance, apr:+a.apr || 0}); })); return list; }
  function payoffMonths(list, pay){ // pay the same total each month, highest rate first; null if it never ends
    if (!list.length) return 0; let bal = list.map(x => Object.assign({}, x)), m = 0;
    while (bal.some(x => x.b > 0.5) && m < 240){ m++; let p = pay;
      bal.forEach(x => { x.b *= 1 + x.apr / 1200; });
      bal.filter(x => x.b > 0).sort((a, b) => b.apr - a.apr).forEach(x => { const k = Math.min(p, x.b); x.b -= k; p -= k; });
      if (m === 1 && bal.reduce((a, x) => a + x.b, 0) >= list.reduce((a, x) => a + x.b, 0)) return null; }
    return m >= 240 ? null : m; }

  // ---------- the screen ----------
  const TABS = [['basics','Bare minimum'],['income','Real income'],['together','Together'],['taxes','Taxes'],['life','Life events'],['whatif','What if']];
  async function view(v){
    v.append(head('Owner only', 'Household money', 'Your own money, not just the store\'s: what you need each month, what you really bring home, a partner\'s side, this year\'s tax, and how marriage or a new child changes it.'));
    if (!isOwner()){ v.append(A.needLevel('owner','Household money')); return; }
    const d = H(), tab = d.tab || 'basics';
    v.append(h('div',{class:'tabs',role:'tablist'}, TABS.map(([k, l]) => h('button',{type:'button',role:'tab','aria-selected':String(tab === k),onclick:() => { d.tab = k; A.save(true); A.route(); }}, l))));
    const box = h('div',{class:'grid'}, h('p',{class:'muted'},'Adding it up…')); v.append(box);
    const c = await storeYear(), T = totals(c);
    // Get loan-ready reads this month's tax set-aside for the household coverage (owner-only, synced with the rest of this screen).
    const tm = Math.round(T.steady); if (d.taxMonth !== tm){ d.taxMonth = tm; save(); }
    box.replaceChildren(...[].concat(({basics, income, together, taxes, life, whatif})[tab](T, c) || []).filter(Boolean));
    box.append(h('p',{class:'small muted'},'General information from public IRS' + (A.taxState().wi ? ' and Wisconsin' : '') + ' figures, to help you plan and to bring to a tax preparer. Not tax, legal or benefits advice. Only you (the owner) can see this screen.'));
  }

  function basics(T){
    const d = T.d;
    const start = !d.costs.some(x => x.who !== 'partner') ? h('div',{class:'card'}, h('h2',null,'Start here'),
      h('p',null,'The bare minimum is what it costs to keep the doors open and your life running if sales slowed to a trickle: the bills that come no matter what. Not stock, not extras.'),
      h('div',{class:'row'}, h('button',{class:'btn',type:'button',onclick:() => { starter(d); save(); A.route(); }},'Start with the usual list'),
        h('button',{class:'btn ghost',type:'button',onclick:fromBills},'Fill from Bills and accounts'))) : null;
    const biz = mine(d).filter(x => x.side === 'biz').reduce((a, x) => a + monthly(x), 0), home = T.basics - biz;
    return [start,
      h('div',{class:'card'}, h('h2',null,'Your bare minimum each month'),
        h('div',{class:'grid g3'}, stat(usd(T.basics), 'Bare minimum a month', 'warnc'), stat(usd(biz), 'Business side'), stat(usd(home), 'Personal side')),
        h('p',{class:'small muted'},'Yearly bills (property tax, insurance) count as a twelfth each month, so you set it aside as you go. Winter heat? Use the winter number: the bare minimum should cover the hardest month.'),
        lineEditor(() => d.costs, 'me', 'cost'),
        d.costs.some(x => x.who !== 'partner') ? h('button',{class:'btn ghost small',type:'button',onclick:fromBills},'Add card minimums and bills from Bills and accounts') : null),
      donutCard('Where the bare minimum goes', 'Each month', mine(d).map(x => ({l:x.t || 'Unnamed', v:monthly(x)})), 'Basics a month', '', '', 'bare-minimum.png')]; }

  function income(T){
    const d = T.d, st = T.st, dl = debts(), owe = dl.reduce((a, x) => a + x.b, 0), m = T.left > 0 ? payoffMonths(dl, T.left) : null;
    const when = n => { const x = new Date(A.addMonths(A.isoDay(new Date()), n) + 'T12:00:00'); return x.toLocaleDateString(undefined, {month:'long', year:'numeric'}); };
    return [
      h('div',{class:'card'}, h('h2',null,'What you really bring home'),
        h('div',{class:'grid g3'},
          stat(usd(st.m), 'Store profit a month'), stat(usd(T.rentals + T.otherMine), 'Rentals and other income'), stat('-' + usd(T.setAside), T.setAside > T.steady * 1.1 ? 'Set aside for tax until Apr 15' : 'Set aside for tax'),
          stat(usd(T.takeHome), 'Take-home a month', 'good'), stat('-' + usd(T.basics), 'Bare minimum'), stat(usd(T.left), T.left >= 0 ? 'Left each month' : 'Short each month', T.left >= 0 ? 'good' : 'warnc')),
        h('p',null, T.takeHome ? 'You bring home about ' + usd(T.takeHome) + ' a month after setting aside ' + usd(T.setAside) + ' for taxes. Against your ' + usd(T.basics) + ' bare minimum, ' +
          (T.left >= 0 ? 'that leaves about ' + usd(T.left) + ' a month' : 'you are about ' + usd(-T.left) + ' short each month') + (T.setAside > T.steady * 1.1 ? ' until April 15, while you catch up on the tax.' : '.') : 'Add your store profit and other income below.'), taxLine(T),
        h('p',{class:'small muted'}, 'Store profit comes from ' + (st.from === 'none' ? 'nowhere yet: type it below, or connect Shopify so Tax year has sales' : st.from) +
          '. The tax set-aside comes from this year\'s estimate as ' + FSNAME[T.fs] + ' (Taxes tab). Rentals are counted for income tax only; ask a preparer if your short stays come with hotel-style services.'),
        h('div',{class:'row'},
          h('label',{class:'f'},'Store profit from', h('select',{onchange:e => { d.store.mode = e.target.value; save(); A.route(); }}, h('option',{value:'books',selected:d.store.mode !== 'typed'},'Tax year (Shopify sales and write-offs)'), h('option',{value:'typed',selected:d.store.mode === 'typed'},'My own number'))),
          h('label',{class:'f'},'My own monthly profit ($)', h('input',{type:'number',step:'50',value:String(d.store.typed ?? ''),style:'width:8rem',onchange:e => { d.store.typed = e.target.value === '' ? '' : +e.target.value; if (e.target.value !== '') d.store.mode = 'typed'; save(); A.route(); }})))),
      h('div',{class:'card'}, h('h2',null,'Rentals and other income'), h('p',{class:'small muted'},'Only count money that really comes in. A rental with one booking so far? Put $0 until bookings are steady, and treat each new booking as extra.'),
        lineEditor(() => d.incomes, 'me', 'in')),
      h('div',{class:'card'}, h('h2',null,'Paying off what you owe'),
        dl.length ? [h('p',null,'Bills and accounts shows ' + usd(owe) + ' owed across ' + dl.length + ' account' + (dl.length === 1 ? '' : 's') + '. ',
            T.left <= 0 ? 'With nothing left over each month, only the minimums get paid.' : m == null ? 'At ' + usd(T.left) + ' a month the interest keeps up with the payments.' :
              'Putting everything left over (' + usd(T.left) + ' a month) toward it, highest interest first, you\'d be debt-free in about ' + m + ' months (around ' + when(m) + '). After that, that money is yours.'),
          h('p',{class:'small muted'},'Uses each account\'s balance and interest rate from Bills and accounts. Loans that take a share of sales (like Shopify Capital) are paid from sales, so they may finish sooner.')]
          : h('p',{class:'small'},'Add your cards and loans with balances on ', h('a',{href:'#/bills'},'Bills and accounts'),' to see when you\'d be debt-free.')),
      donutCard('Where my money goes', 'Each month, after the tax set-aside', [{l:'Left over', v:Math.max(0, T.left), c:COLORS[0]}, {l:'My basics', v:T.basics - T.support, c:COLORS[1]}, {l:'Support I pay', v:T.support, c:COLORS[2]}, {l:'Short', v:Math.max(0, -T.left), c:COLORS[3]}].filter(x => x.v > 0.5),
        'Take-home a month', T.left >= 0 ? 'About ' + usd(T.left) + ' is left each month after the basics.' : '', '', 'my-income.png')]; }

  function together(T){
    const d = T.d, p = d.partner, name = p.name || 'Partner';
    if (!p.on) return [h('div',{class:'card'}, h('h2',null,'Plan with a partner'),
      h('p',null,'Add a partner\'s income and basics next to yours, to see the household as a whole. Money that goes from one of you to the other (child support, help with bills) is counted once, not twice.'),
      h('label',{class:'f'},'Their name (only you see it)', h('input',{value:p.name || '',onchange:e => { p.name = e.target.value; save(); }})),
      h('button',{class:'btn',type:'button',onclick:() => { p.on = true; save(); A.route(); }},'Add their side'))];
    const mismatch = Math.abs(T.support - T.pFromMe) > 1 && (T.support || T.pFromMe);
    const tg = T.together;
    return [
      h('div',{class:'card'}, h('h2',null, name + '\'s side'),
        h('div',{class:'row'}, h('label',{class:'f'},'Name', h('input',{value:p.name || '',onchange:e => { p.name = e.target.value; save(); A.route(); }})),
          h('label',{class:'small'}, h('input',{type:'checkbox',checked:!!d.chart.hide,onchange:e => { d.chart.hide = e.target.checked; save(); }}),' Pictures show percents only (no dollar amounts)'),
          h('button',{class:'linkbtn small',type:'button',onclick:() => { if (!confirm('Remove ' + name + '\'s side? Their lines are deleted from this screen.')) return; d.partner = {on:false, name:''}; d.costs = d.costs.filter(x => x.who !== 'partner'); d.incomes = d.incomes.filter(x => x.who !== 'partner'); save(); A.route(); }},'Remove their side')),
        h('h3',null,'Money coming in'), h('p',{class:'small muted'},'Tick "Comes from me" on anything you pay them (like child support), so it is counted once.'), lineEditor(() => d.incomes, 'partner', 'in'),
        h('h3',null,'Their basics'), lineEditor(() => d.costs, 'partner', 'cost')),
      mismatch ? h('div',{class:'card'}, h('p',null,'⚠ You pay ' + usd(T.support) + ' a month marked "Goes to my partner", but ' + name + '\'s side shows ' + usd(T.pFromMe) + ' "Comes from me". Make them match so nothing is counted twice.')) : null,
      h('div',{class:'card'}, h('h2',null,'Together'),
        h('div',{class:'grid g3'}, stat(usd(tg.inn), 'Coming in a month, both of you'), stat(usd(tg.mine + tg.theirs), 'Basics, both of you'), stat(usd(tg.left), tg.left >= 0 ? 'Left each month' : 'Short each month', tg.left >= 0 ? 'good' : 'warnc'))),
      donutCard('Our money, together', 'Both of us combined, each month', [{l:'Left over', v:Math.max(0, tg.left), c:COLORS[0]}, {l:name + '\'s basics', v:tg.theirs, c:COLORS[2]}, {l:'My basics', v:tg.mine, c:COLORS[1]}],
        'Coming in per month', 'Together we bring in about ' + usd(tg.inn) + ' a month' + (tg.left > 0 ? ', and about ' + usd(tg.left) + ' is left after the basics.' : '.'),
        T.support ? 'Money one of us pays the other is counted once, not twice.' : '', 'our-money-together.png'),
      donutCard(name + '\'s money', 'Each month', [{l:'Left over', v:Math.max(0, T.pIncome - T.pBasics), c:COLORS[0]}].concat(d.costs.filter(x => x.who === 'partner').map(x => ({l:x.t || 'Unnamed', v:monthly(x)}))),
        'Coming in per month', '', '', 'partner-money.png')]; }


  // ---------- the tax bill as working capital: owe it, borrow it, or put it on a card ----------
  // Checked Dec 20 2026: IRS interest 8% a year for Jan-Mar 2027 (IRS news release, Rev. Rul. 2026-25), compounded daily,
  // set each quarter; failure-to-pay penalty 0.5% a month (0.25% while on a payment plan if the return was filed on time),
  // capped at 25%; failure-to-file 5% a month. Wisconsin (DOR guidance 100031, Oct 21 2026; sec. 71.82): 12% a year on
  // tax paid late; once the bill turns delinquent (unpaid after the notice), 18% a year plus a collection fee of 6.5% (at
  // least $35); payment plan fee $20. IRS plan fees change: short-term (up to 180 days) has no setup fee.
  const OWE = {irsRate:0.08, ftp:0.005, ftpPlan:0.0025, ftpCap:0.25, wiRate:0.12, wiDelinq:0.18, wiFee:0.065, wiFeeMin:35, wiAfter:3, checked:'Dec 20, 2026'};
  function oweCost(fed, wi, months, plan){ // cost of owing for whole months after the April due date
    const days = months * 30.4;
    const irsInt = fed * (Math.pow(1 + OWE.irsRate / 365, days) - 1), irsPen = fed * Math.min(OWE.ftpCap, (plan ? OWE.ftpPlan : OWE.ftp) * months);
    const m1 = Math.min(months, OWE.wiAfter), m2 = Math.max(0, months - OWE.wiAfter);
    const wiCost = wi * (OWE.wiRate / 12 * m1 + OWE.wiDelinq / 12 * m2) + (m2 > 0 && wi > 0 ? Math.max(OWE.wiFeeMin, wi * OWE.wiFee) : 0);
    return {irs:irsInt + irsPen, wi:wiCost, total:irsInt + irsPen + wiCost}; }
  const loanCost = (amt, apr, months) => amt * apr / 1200 * months; // interest only, the whole amount paid back at the end (like holding the tax)
  const cardCost = (amt, apr, months) => amt * (Math.pow(1 + apr / 1200, months) - 1); // carried whole, paid at the end

  function capitalCard(T, now, paid){
    const wi1 = A.taxState().wi, d = T.d, K = d.capital = d.capital || {}, fedShare = now.total > 0 ? Math.max(0, now.total - now.wi) / now.total : 0.85;
    const cards = debts().filter(x => x.apr > 0), cardApr = cards.length ? Math.max(...cards.map(x => x.apr)) : 24;
    const owed = Math.max(0, Math.round((now.total - paid) / 100) * 100);
    const amt0 = K.amt != null ? +K.amt : owed || 5000, box = h('div');
    const inp = (k, v, attrs, label) => { const el = h('input', Object.assign({type:'number', value:String(K[k] ?? v), style:'width:6.5rem', 'aria-label':label}, attrs));
      el.addEventListener('input', () => { K[k] = el.value === '' ? null : +el.value; draw(); }); el.addEventListener('change', save); return h('label',{class:'f'}, label, el); };
    const r = h('input',{type:'range',min:'1',max:'24',step:'1',value:String(K.months || 6),'aria-label':'Months you keep the money'}), rv = h('b',null, String(K.months || 6));
    r.addEventListener('input', () => { K.months = +r.value; rv.textContent = r.value; draw(); }); r.addEventListener('change', save);
    const plan = h('input',{type:'checkbox',checked:!!K.plan}); plan.addEventListener('change', () => { K.plan = plan.checked; save(); draw(); });
    function draw(){
      const amt = K.amt != null ? +K.amt : amt0, mo = +K.months || 6, apr = K.loanApr != null ? +K.loanApr : 10, capr = K.cardApr != null ? +K.cardApr : cardApr, earn = K.earn != null ? +K.earn : 0;
      const fed = amt * fedShare, wi = amt - fed, o = oweCost(fed, wi, mo, !!K.plan), l = loanCost(amt, apr, mo), cc = cardCost(amt, capr, mo);
      const yr = c => amt ? (c / amt) / (mo / 12) : 0, pct = x => (Math.round(x * 1000) / 10) + '%';
      const due = new Date(T.y + 1, 3, 15), payBy = new Date(due); payBy.setMonth(payBy.getMonth() + mo);
      const fmt = x => x.toLocaleDateString(undefined, {month:'long', day:'numeric', year:'numeric'});
      const gain = amt * earn / 100 * mo / 12;
      const opts = [[wi1 ? 'Owe the IRS and Wisconsin' : 'Owe the IRS and your state', o.total, 'IRS ' + usd(o.irs) + (wi1 ? ' + Wisconsin ' : ' + state ') + usd(o.wi)], ['A loan for the same amount', l, apr + '% a year, interest only, paid back at the end'], ['Put it on a card', cc, capr + '% a year, paid at the end']].sort((a, b) => a[1] - b[1]);
      box.replaceChildren(
        h('div',{class:'grid g3'}, stat(usd(T.setAside), 'Freed up each month if you skip the set-aside'), stat(usd(amt), 'Tax you hold onto'), stat(fmt(payBy), 'Pay it all by')),
        h('div',{class:'tablewrap'}, h('table',{class:'t'}, h('thead',null, h('tr',null, h('th',null,'Way to get ' + usd(amt) + ' for ' + mo + ' month' + (mo > 1 ? 's' : '')), h('th',null,'What it costs'), h('th',null,'A year, as a rate'))),
          h('tbody',null, opts.map(([t, c, n], i) => h('tr',null, h('td',null, h('b',null,t), i === 0 ? ' ' : null, i === 0 ? h('span',{class:'chip calm'},'Cheapest') : null, h('div',{class:'small muted'}, n)), h('td',null, usd(c)), h('td',null, pct(yr(c)))))))),
        h('p',null, 'To be worth it, what you do with the ' + usd(amt) + ' has to earn more than about ' + pct(yr(o.total)) + ' a year (' + usd(o.total) + ' over ' + mo + ' months) if you owe the tax' +
          (earn ? '. At the ' + earn + '% you typed it brings about ' + usd(gain) + ': ' + (gain > o.total ? 'that covers it, with ' + usd(gain - o.total) + ' to spare.' : 'that falls ' + usd(o.total - gain) + ' short.') : '. Stock that sells at a 50% margin and turns over in a few months can clear that; money that sits does not.')),
        h('table',{class:'t small'}, h('thead',null, h('tr',null, ['Months after Apr 15','1','3','6','12','24'].map(x => h('th',null,x)))),
          h('tbody',null, h('tr',null, h('td',null,'Owing the tax costs'), [1,3,6,12,24].map(m => h('td',null, usd(oweCost(fed, wi, m, !!K.plan).total)))),
            h('tr',null, h('td',null,'A loan costs'), [1,3,6,12,24].map(m => h('td',null, usd(loanCost(amt, apr, m))))),
            h('tr',null, h('td',null,'A card costs'), [1,3,6,12,24].map(m => h('td',null, usd(cardCost(amt, capr, m)))))))); }
    draw();
    return h('div',{class:'card'}, h('h2',null,'"What if I don\'t set the tax aside?"'),
      h('p',null,'The monthly set-aside is your own savings habit, not a bill. Skip it and you have more cash to work with now, but the tax is still due on April 15. Whatever isn\'t paid then becomes a loan from the IRS and ' + (wi1 ? 'Wisconsin' : 'your state') + ', with interest and penalties. Here is what that costs next to a bank loan or a card.'),
      h('div',{class:'row'}, inp('amt', amt0, {min:'0', step:'100'}, 'Amount ($)'), h('label',{class:'f',style:'flex:1'}, h('span',null,'Months you keep it after Apr 15: ', rv), r), inp('loanApr', 10, {min:'0', step:'0.5'}, 'Loan rate (% a year)'),
        inp('cardApr', cardApr, {min:'0', step:'0.5'}, 'Card rate (% a year)'), inp('earn', '', {min:'0', step:'1', placeholder:'0'}, 'What it would earn (% a year)')),
      h('label',{class:'small'}, plan, ' I\'d set up an IRS payment plan (cuts the late-payment penalty in half)'),
      box,
      h('ul',{class:'small'},
        h('li',null, h('b',null,'File on time, always, '),'even if you can\'t pay. Filing late costs 5% a month, ten times more than paying late. An extension (to Oct 15) gives more time to file, not to pay.'),
        h('li',null,'IRS: interest ' + Math.round(OWE.irsRate * 100) + '% a year (set every quarter) plus 0.5% a month late-payment penalty, up to 25%. A short-term payment plan (up to 180 days) has no setup fee; longer plans have a small one and can run years.'),
        wi1 ? h('li',null,'Wisconsin: 12% a year on late tax. Once it turns delinquent (unpaid after their notice), 18% a year plus a collection fee of 6.5% (at least $35). Their payment plan costs $20. Pay Wisconsin first: it is the dearer loan.')
          : h('li',null,'Your state: the state part above is a rough guess. ' + A.taxState().check),
        h('li',null,'No penalty for not paying during the year if what you paid covers last year\'s total tax (110% if your income was over $150,000), or 90% of this year\'s. With $0 tax last year you\'re covered. Without that, the penalty is roughly interest on each quarter you were short.'),
        h('li',null,'The IRS can take refunds and file liens on old balances, and a card or loan doesn\'t do that. A loan is cleaner if you\'ll need years; owing the tax is cheaper for a few months.')),
      h('p',{class:'small muted'},'Rates checked ' + OWE.checked + ' (IRS Q1 2027 rate' + (wi1 ? '; Wisconsin DOR' : '') + '). The IRS resets its rate every quarter. General information, not tax advice.')); }

  function taxes(T, c){
    const y = T.y, fs = T.fs, kids = kidsFor(T.d, y).filter(k => k.mine).length, other = (T.rentals + T.otherMine) * 12;
    const profit = T.st.m * 12, now = taxYear(y, profit, other, fs, kids);
    const {paid, owe, months} = T.tw;
    const save1 = (dp, dx) => Math.max(0, now.total - taxYear(y, profit - (dp || 0), other, fs, kids, null).total + (dx ? 0 : 0));
    const retireTry = Math.round(Math.min(profit * 0.15, 15000) / 500) * 500, hsa = A.yearend ? A.yearend.T(y).hsa.self : 4400;
    const keepSave = amt => { if (!A.yearend) return 0; const b = A.yearend.taxFor(y, profit, fs, {other}), a = A.yearend.taxFor(y, profit, fs, {other, retire:amt}); return Math.max(0, b.total - a.total); };
    const ways = [
      ['Put money in a SEP-IRA or Solo 401(k)', retireTry, keepSave(retireTry), 'The money stays yours. With no employees and a one-owner business taxed on Schedule C, a Solo 401(k) can be opened up to April 15 (an extension doesn\'t stretch that). A SEP-IRA can be opened and funded up to April 15, or October 15 if you file an extension. An S corporation has different dates: ask your preparer. Have staff? A SEP usually has to include anyone 21 or older who worked for you in 3 of the last 5 years and earned at least $800 from you in 2026, and you pay for their share too. Ask before you open one.'],
      ['Health savings account (with a high-deductible plan)', hsa, keepSave(hsa), 'Fund it by the April filing date. Tax-free for medical bills later.'],
      ['Buy equipment the store needs anyway, by Dec 31', 2500, save1(2500), 'Counts this year only if it is bought and in use by Dec 31. Only worth it if you needed it.'],
      ['Log every mile and the home office', 1000, save1(1000), 'Bank runs, supply pickups, deliveries. Easy to forget, real money.'],
      ['Pay your own child for real work (when they are old enough)', 0, 0, 'Wages to your child under 18 skip Social Security tax in a one-owner LLC.']];
    return [
      h('div',{class:'card'}, h('h2',null,'Your ' + y + ' tax, about'),
        h('div',{class:'grid g3'}, stat(usd(profit), 'Store profit for the year (at this pace)'), stat(usd(other), 'Rentals and other income'), stat(usd(now.total), 'Tax, about', 'warnc'),
          stat(usd(paid), 'Paid or withheld so far'), stat(usd(owe), 'Still to pay, about', owe > 0 ? 'warnc' : 'good'), stat(usd(owe / months), 'Set aside a month until Apr 15')), taxLine(T),
        A.yearend ? h('table',{class:'t'}, h('tbody',null,
          h('tr',null, h('td',null,'Self-employment tax (Social Security and Medicare)'), h('td',null, usd(now.se))),
          h('tr',null, h('td',null,'Federal income tax, as ' + FSNAME[fs]), h('td',null, usd(now.fed))),
          now.ctc ? h('tr',null, h('td',null,'Child tax credit'), h('td',null, '-' + usd(now.ctc))) : null,
          h('tr',null, h('td',null, A.taxState().wi ? 'Wisconsin income tax' : 'State income tax (a rough guess)'), h('td',null, usd(now.wi))))) : null,
        A.taxState().wi ? null : h('p',{class:'small'}, A.taxState().check),
        h('p',{class:'small muted'},'Sales come live from Shopify through the Tax year screen, minus cost of goods and every logged write-off. Filing status comes from the Life events tab. Payments made so far come from the Year-end plan.'),
        h('p',{class:'small'}, h('a',{href:'#/yearend'},'Year-end plan: slide each move'),' · ', h('a',{href:'#/books'},'Tax year and write-offs'),' · ', h('a',{href:'#/expenses'},'Add a missing expense'))),
      h('div',{class:'card'}, h('h2',null,'Ways to lower it'),
        h('table',{class:'t'}, h('thead',null, h('tr',null, h('th',null,'Move'), h('th',null,'Amount'), h('th',null,'Tax it saves, about'))),
          h('tbody',null, ways.map(([t, amt, sv, why]) => h('tr',null, h('td',null, h('b',null,t), h('div',{class:'small muted'},why)), h('td',null, amt ? usd(amt) : '—'), h('td',null, amt ? usd(sv) : '—'))))),
        h('p',{class:'small'},'Spending only to cut tax leaves you poorer: each $1 written off saves about ' + Math.round(100 * save1(1000) / 1000) + '¢. Retirement and health savings are different, because the money stays yours.')),
      capitalCard(T, now, paid)]; }

  function life(T){
    const d = T.d, L = d.life, y = T.y, F = filing(d, y), ny = y + 1, F2 = filing(d, ny);
    const set = (k, v) => { L[k] = v; save(); A.route(); };
    const other = (T.rentals + T.otherMine) * 12, profit = T.st.m * 12;
    const pTaxable = d.incomes.filter(x => x.who === 'partner' && !x.fromMe && !x.untaxed).reduce((a, x) => a + monthly(x), 0) * 12;
    const kidsNow = F.kids, mineN = kidsNow.filter(k => k.mine).length, allN = kidsNow.length;
    // Side by side: each status this owner can use, plus "if married" vs "not married".
    const partnerAlone = pT => d.partner.on ? (L.partnerSE ? taxYear(y, pT, 0, 'single', 0) : taxYear(y, 0, pT, 'single', 0)).total : 0;
    const rows = F.can.map(fs => { let mineT, theirs = 0;
      if (fs === 'mfj') mineT = L.partnerSE ? taxYear(y, profit + pTaxable, other, 'mfj', allN).total : taxYear(y, profit, other + pTaxable, 'mfj', allN).total;
      else { mineT = taxYear(y, profit, other, fs, mineN).total; theirs = fs === 'mfs' ? (L.partnerSE ? taxYear(y, pTaxable, 0, 'mfs', allN - mineN).total : taxYear(y, 0, pTaxable, 'mfs', allN - mineN).total) : 0; }
      return {fs, t:mineT + theirs, note:fs === 'mfj' ? 'One return for both of you. Both of you are responsible for all of it, and it includes their income.' : fs === 'mfs' ? 'Each files alone. Usually more tax, and you lose some breaks: no education credits, no student loan interest write-off, and usually no earned income credit.' : fs === 'hoh' ? 'Lower rates and a bigger standard deduction than single: you are unmarried (or lived apart the last 6 months), paid over half the cost of the home, and your child lived with you over half the year.' : 'Not married on Dec 31.'}; });
    const best = rows.slice().sort((a, b) => a.t - b.t)[0];
    // BadgerCare (Wisconsin's Medicaid): adults up to 100% of the poverty line, kids and pregnant people up to 306%.
    const myMonthly = Math.max(0, T.st.m) + T.rentals + T.otherMine, pMonthly = pTaxable / 12, married = L.married !== 'no';
    const kidsHome = d.life.kids.filter(k => k.livesWith !== 'partner').length;
    const sizeMe = 1 + (married ? 1 : 0) + kidsHome + (L.expecting ? 1 : 0), incMe = myMonthly + (married ? pMonthly : 0);
    const lim = (n, share, yr) => fpl(n, yr || y) * share / 12;
    const wi = !A.taxState || A.taxState().wi;
    const bc = [['You (adult)', lim(sizeMe, BADGER.adult), incMe], ['Your children (and a pregnant partner)', lim(Math.max(2, sizeMe + (married ? 0 : 1)), BADGER.kids), married ? incMe : myMonthly + pMonthly],
      ['Marketplace help (HealthCare.gov) ends above', lim(sizeMe, BADGER.market, y - 1), incMe]].slice(wi ? 0 : 2); // BadgerCare is Wisconsin's; elsewhere only the Marketplace line
    return [
      h('div',{class:'card'}, h('h2',null,'Where things stand on Dec 31'),
        h('p',{class:'small muted'},'Your filing status for the whole year is set by where things stand on December 31. A divorce that is final by Dec 31 means you are unmarried for the whole year; one that is not final means you are still married for that year.'),
        h('div',{class:'row'},
          h('label',{class:'f'},'On Dec 31, ' + y + ' I am', h('select',{onchange:e => set('married', e.target.value)},
            h('option',{value:'no',selected:L.married === 'no'},'Not married (or divorce final by then)'), h('option',{value:'yes',selected:L.married === 'yes'},'Married'), h('option',{value:'apart',selected:L.married === 'apart'},'Married, but we lived apart the last 6 months'))),
          L.married !== 'no' ? h('label',{class:'f'},'If married, file', h('select',{onchange:e => set('filing', e.target.value)}, F.can.map(k => h('option',{value:k,selected:F.best === k}, FSNAME[k])))) : null,
          h('label',{class:'small'}, h('input',{type:'checkbox',checked:!!L.payHome,onchange:e => set('payHome', e.target.checked)}),' I pay over half the cost of my home'),
          d.partner.on ? h('label',{class:'small'}, h('input',{type:'checkbox',checked:!!L.partnerSE,onchange:e => set('partnerSE', e.target.checked)}),' My partner is self-employed') : null)),
      h('div',{class:'card'}, h('h2',null,'Each way you could file for ' + y),
        h('table',{class:'t'}, h('thead',null, h('tr',null, h('th',null,'Filing as'), h('th',null,'Tax, about'), h('th',null,'What it means'))),
          h('tbody',null, rows.map(r => h('tr',null, h('td',null, h('b',null, FSNAME[r.fs]), r === best && rows.length > 1 ? h('div',null, h('span',{class:'chip calm'},'Lowest')) : null), h('td',null, usd(r.t), r.fs === 'mfs' ? h('div',{class:'small muted'},'both returns') : r.fs === 'mfj' ? h('div',{class:'small muted'},'one return') : null), h('td',{class:'small'}, r.note))))),
        L.married !== 'no' && d.partner.on ? h('p',{class:'small'},'Joint only helps if your partner agrees and their income is low. Their income here: ' + usd(pTaxable) + ' a year (child support you pay them is left out: it is not taxable to them).') : null,
        L.married !== 'no' && !d.partner.on ? h('p',{class:'small'},'Add your spouse\'s income on the Together tab to compare joint and separate.') : null,
        L.married === 'no' && d.partner.on ? (() => { const mfj = L.partnerSE ? taxYear(y, profit + pTaxable, other, 'mfj', allN).total : taxYear(y, profit, other + pTaxable, 'mfj', allN).total, apart = best.t + partnerAlone(pTaxable);
          return h('p',null,'If you two were married: about ' + usd(mfj) + ' together on a joint return, against about ' + usd(apart) + ' now (yours plus theirs filed alone). ' + (mfj < apart ? 'Marriage would lower income tax by about ' + usd(apart - mfj) + '.' : 'Marriage would raise income tax by about ' + usd(mfj - apart) + '.') + ' Check the benefits below too: marriage combines your incomes for Medicaid (BadgerCare in Wisconsin).'); })() : null),
      h('div',{class:'card'}, h('h2',null,'Children'),
        h('p',{class:'small muted'},'A child born any time in the year counts for the whole year. The parent the child lives with more than half the nights claims them. If the nights are exactly even, the parent with the higher income claims them (unless the other parent signs Form 8332). Each child is worth up to ' + usd(ctcOf(y)) + ' off the tax bill (' + y + '), and can make you head of household.'),
        d.life.kids.map(k => h('div',{class:'row',style:'align-items:end;gap:.4rem;margin:.25rem 0'},
          h('label',{class:'f'},'Name or nickname', h('input',{value:k.name || '',style:'width:9rem',onchange:e => { k.name = e.target.value; save(); }})),
          h('label',{class:'f'},'Born or due', h('input',{type:'date',value:k.born || '',onchange:e => { k.born = e.target.value; save(); A.route(); }})),
          h('label',{class:'f'},'Lives with', h('select',{onchange:e => { k.livesWith = e.target.value; save(); A.route(); }}, h('option',{value:'me',selected:k.livesWith === 'me'},'Me, most nights'), h('option',{value:'partner',selected:k.livesWith === 'partner'},'The other parent, most nights'), h('option',{value:'split',selected:k.livesWith === 'split'},'Exactly half and half'))),
          k.livesWith === 'split' ? h('label',{class:'f'},'Higher income', h('select',{onchange:e => { k.tie = e.target.value; save(); A.route(); }}, h('option',{value:'me',selected:k.tie === 'me'},'Me'), h('option',{value:'partner',selected:k.tie !== 'me'},'The other parent'))) : null,
          h('button',{class:'linkbtn small',type:'button',onclick:() => { d.life.kids.splice(d.life.kids.indexOf(k), 1); save(); A.route(); }},'Remove'))),
        h('button',{class:'btn ghost',type:'button',onclick:() => { d.life.kids.push({id:uid(), name:'', born:'', livesWith:'me'}); save(); A.route(); }},'+ Add a child (or one on the way)'),
        h('ul',{class:'small'}, [y, ny].map(yr => { const ks = kidsFor(d, yr), mk = ks.filter(k => k.mine), F3 = yr === y ? F : F2;
          return h('li',null, h('b',null, String(yr) + ': '), !ks.length ? 'no child counts yet (a child due later counts from the year they are born).' :
            mk.length ? 'you claim ' + mk.length + ' child' + (mk.length > 1 ? 'ren' : '') + ' (up to ' + usd(mk.length * ctcOf(yr)) + ' off your tax)' + (F3.can.includes('hoh') ? ', and you can file as head of household.' : L.payHome ? '.' : '. Paying over half the cost of your home would also let you file as head of household.') :
            'the other parent claims ' + (ks.length > 1 ? 'them' : 'the child') + ', not you.'); }))),
      h('div',{class:'card'}, h('h2',null, wi ? 'Benefit cliffs (Wisconsin)' : 'Benefit cliffs'),
        wi ? null : h('p',{class:'small'},'Medicaid limits differ by state. Check yours at HealthCare.gov.'),
        h('label',{class:'small'}, h('input',{type:'checkbox',checked:!!L.expecting,onchange:e => set('expecting', e.target.checked)}),' Someone in the household is pregnant'),
        h('table',{class:'t'}, h('thead',null, h('tr',null, h('th',null,'Coverage'), h('th',null,'Limit a month'), h('th',null,'Your countable income'), h('th',null,''))),
          h('tbody',null, bc.map(([t, limit, inc]) => h('tr',null, h('td',null,t), h('td',null, usd(limit)), h('td',null, usd(inc)),
            h('td',null, inc <= limit ? h('span',{class:'chip calm'}, usd(limit - inc) + ' under') : h('span',{class:'chip red'}, usd(inc - limit) + ' over')))))),
        h('ul',{class:'small'},
          h('li',null,'Married: both incomes count together. Not married: each adult\'s own income counts for their own coverage, but a child who lives with both parents counts both parents\' income.'),
          h('li',null,'Self-employment income counts as tax profit (after write-offs and depreciation). Loan principal does not lower it; retirement contributions do.'),
          !wi ? null : h('li',null,'Pregnancy coverage in Wisconsin continues 12 months after birth, whatever the income does.'),
          !wi ? null : h('li',null,'Starting in 2027, many adults 19 to 64 on BadgerCare with no child under 19 at home must show 80 hours a month of work, volunteering or a work program, school at least half-time, or at least $580 of household income in a month. Some people are exempt. It starts July 1, 2027 for new applicants, and at your first renewal after September 1, 2027 if you already have it.'),
          h('li',null,'Marrying someone on Medicaid (BadgerCare in Wisconsin) can end their coverage if your combined income is over the limit. Check before the wedding, not after.')),
        h('p',{class:'small muted'},(wi ? 'BadgerCare limits use the 2026 federal poverty line ($15,960 for one person, plus $5,680 for each added person; Wisconsin uses it Feb 1, 2026 to Jan 31, 2027). ' : '') + 'Marketplace help uses the line from the year before: for 2026 coverage, one person\'s cutoff is $62,600 for the year (higher for bigger households, and in Alaska and Hawaii). If your year ends over the cutoff, you pay back all the help you got in advance. Household size here: ' + sizeMe + (wi ? '. Confirm with Wisconsin ACCESS or your county income maintenance agency.' : '. Confirm at HealthCare.gov or with your state Medicaid office.'))),
      h('div',{class:'card'}, h('h2',null,'When life changes: what to do'),
        [['Getting married', ['Decide joint or separate with the numbers above before Dec 31 comes.', 'Check Medicaid (BadgerCare in Wisconsin) and Marketplace help for both of you first.', 'Update your W-4 or quarterly estimates for the new combined tax.', 'Name changes: Social Security first, then IRS and the bank.', 'Update beneficiaries, insurance and your business papers.']],
         ['Divorce or separation', ['Until the divorce is final, you are married for tax (joint or separate, or head of household if you lived apart the last 6 months and a child lives with you).', 'Agree in writing who claims each child; the other parent signs Form 8332 if needed.', 'Take your ex off business accounts, the LLC and insurance.', 'Child support paid is not deductible, and received is not taxable.']],
         ['A new baby', ['Get the Social Security number at the hospital: the child tax credit needs it by the filing date.', 'Decide where the baby lives most nights: that parent claims the child.', 'Add the baby to health coverage within 60 days (Marketplace) or report to Medicaid (BadgerCare in Wisconsin).', 'Childcare: the dependent care credit or a dependent care account can cover part of it.', 'Write a will and name a guardian.']],
         ['Child support', ['Paying it: it is not a write-off. Count it once on the Together tab ("Goes to my partner" and "Comes from me").', 'Receiving it: not taxable income, but it can count for some benefits.']]].map(([t, steps]) =>
          h('details',null, h('summary',null, h('b',null,t)), h('ol',{class:'small'}, steps.map(x => h('li',null,x))))))]; }


  // ---------- what if: rentals booked more, the store growing, another child ----------
  // w: {rentFull, occ, grow, kids, kidCost}. rentFull = what the rentals bring a month fully booked, after cleaning and fees.
  function scenario(T, w){
    const d = T.d, y = T.y + (w.next ? 1 : 0), m = d.life.married || 'no';
    const store = T.st.m * (1 + (w.grow || 0) / 100);
    const rent = w.rentFull != null ? w.rentFull * (w.occ || 0) / 100 : T.rentals;
    const kids = kidsFor(d, y).filter(k => k.mine).length + (w.kidMine ? (w.kids || 0) : 0);
    const fs = m === 'no' ? (kids && d.life.payHome ? 'hoh' : 'single') : filing(d, y).best;
    const t = taxYear(y, store * 12, (rent + T.otherMine) * 12, fs, kids);
    const takeHome = store + rent + T.otherMine - Math.max(0, t.total) / 12, basics = T.basics + (w.kids ? (+w.kidCost || 0) * w.kids : 0);
    return {store, rent, fs, tax:t.total, takeHome, basics, left:takeHome - basics}; }

  function whatif(T){
    const d = T.d, W = d.whatif = d.whatif || {rentFull:'', grow:10, kidCost:400, kidMine:false};
    const set = (k, v) => { W[k] = v; save(); A.route(); };
    const full = W.rentFull === '' || W.rentFull == null ? null : +W.rentFull, g = +W.grow || 0, kc = +W.kidCost || 0;
    const R = [['Now', {}]];
    if (full != null){ R.push(['Rentals half booked', {rentFull:full, occ:50}], ['Rentals 3/4 booked', {rentFull:full, occ:75}]); }
    R.push(['Store sales up ' + g + '%', {grow:g, next:true}], ['Another child', {kids:1, kidCost:kc, kidMine:!!W.kidMine, next:true}]);
    if (full != null) R.push(['All together: half booked, +' + g + '%, another child', {rentFull:full, occ:50, grow:g, kids:1, kidCost:kc, kidMine:!!W.kidMine, next:true}],
      ['All together: 3/4 booked, +' + g + '%, another child', {rentFull:full, occ:75, grow:g, kids:1, kidCost:kc, kidMine:!!W.kidMine, next:true}]);
    const rows = R.map(([l, w]) => Object.assign({l}, scenario(T, w)));
    return [
      h('div',{class:'card'}, h('h2',null,'Try a what-if'),
        h('p',{class:'small muted'},'Everything starts from your numbers on the other tabs. Change one thing at a time here; nothing on the other tabs changes.'),
        h('div',{class:'row'},
          h('label',{class:'f'},'Rentals fully booked bring a month ($, after cleaning and fees)', h('input',{type:'number',min:'0',step:'50',value:full == null ? '' : String(full),style:'width:8rem',onchange:e => set('rentFull', e.target.value === '' ? '' : +e.target.value)})),
          h('label',{class:'f'},'Store sales grow by (%)', h('input',{type:'number',step:'1',value:String(g),style:'width:5rem',onchange:e => set('grow', +e.target.value || 0)})),
          h('label',{class:'f'},'Another child costs a month ($: support, childcare, diapers)', h('input',{type:'number',min:'0',step:'25',value:String(kc),style:'width:7rem',onchange:e => set('kidCost', +e.target.value || 0)})),
          h('label',{class:'small'}, h('input',{type:'checkbox',checked:!!W.kidMine,onchange:e => set('kidMine', e.target.checked)}),' The new child would live with me most nights (I claim the credit)')),
        full == null ? h('p',{class:'small'},'Type what the rentals would bring fully booked to see half and 3/4 booked.') : null),
      h('div',{class:'card'}, h('h2',null,'Side by side, each month'),
        h('div',{class:'tablewrap'}, h('table',{class:'t'}, h('thead',null, h('tr',null, ['What if','Store profit','Rentals','Tax for the year','Take-home','Basics','Left each month'].map(x => h('th',null,x)))),
          h('tbody',null, rows.map(r => h('tr',null, h('td',null, h('b',null, r.l)), h('td',null, usd(r.store)), h('td',null, usd(r.rent)), h('td',null, usd(r.tax), h('div',{class:'small muted'}, FSNAME[r.fs])),
            h('td',null, usd(r.takeHome)), h('td',null, usd(r.basics)), h('td',null, h('b',{class:r.left >= 0 ? '' : 'warn'}, usd(r.left)))))))),
        h('p',{class:'small muted'},'Store growth uses the same profit share as now (more sales means more profit, before any new costs). Another child adds the monthly cost you typed to the basics, and the $2,200 child tax credit only if the child lives with you most nights. Rentals are taxed as income here; short stays with hotel-style services can also owe self-employment tax.'),
        h('p',{class:'small'}, (() => { const a = rows[0], b = rows[rows.length - 1]; return rows.length > 1 ? 'From now to "' + b.l + '": ' + (b.left - a.left >= 0 ? usd(b.left - a.left) + ' more' : usd(a.left - b.left) + ' less') + ' left each month, and ' + usd(Math.abs(b.tax - a.tax)) + (b.tax >= a.tax ? ' more' : ' less') + ' tax for the year.' : ''; })()))]; }

  const stat = (v, l, cls) => h('div',{class:'stat' + (cls ? ' ' + cls : '')}, h('b',null,v), h('span',null,l));

  A.register({id:'household', name:'Household money', what:'Owner only. Your bare minimum each month, what you really bring home after tax, a partner\'s side with shareable charts, this year\'s tax, and how marriage, a new child or benefit limits change it.', tiers:['owner'],
    views:{household:{t:'Household money', ic:'🏡', render:v => view(v), min:'owner'}}});
  A.household = {oweCost, loanCost, cardCost, scenario, totals, taxYear, filing, kidsFor, payoffMonths, slices, monthly, fpl};
})();
