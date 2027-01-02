// Owner money explainers for lib/ripple.js: the owner's own health insurance, what its write-off really saves, and
// the real math of hiring to grow. Each one shows real dollars, not just "it's a write-off".
//   cover    - which health coverage your household gets at your income (BadgerCare, Marketplace with help, full
//              price), married vs not married, and how close you are to the 400% "cliff" where all help stops.
//   plan     - premium vs deductible: bronze, silver, gold, platinum side by side, for a quiet year, your year, a
//              birth year and a worst year, after Marketplace help and the write-off.
//   sehi     - the self-employed health insurance deduction: the rules that shrink it, the tax it REALLY saves
//              (deduction x income tax rate, never self-employment tax), and the bonus of more Marketplace help.
//   hiregrow - hire to grow: true cost, tax saved, extra Marketplace help when your profit dips, break-even sales,
//              the month growth beats the income you gave up, and whether you can afford the dip.
// Load after lib/ripple.js. Shared by the app and the website demo. Estimates for learning, not tax or insurance advice.
// Yearly figures live in OWNER below: re-check them every fall when HealthCare.gov opens (Nov 1) and each January.
(function(){
  const R = window.Ripple; if (!R || !R.add) return;
  const {h, pct, step, bar, tiles} = R.ui, $$ = n => R.ui.$$(n, false); // whole dollars: these are yearly and monthly budgets

  // ---------- figures, checked 2026-12-08 against the official pages in SOURCES ----------
  const OWNER = {
    checked: '2026-12-08', year: 2027,
    fpl: {year: 2026, base: 15960, per: 5680},   // HHS 2026 poverty guidelines (48 states): used for 2027 Marketplace help and BadgerCare Feb 2026-Jan 2027
    // share of household income you are expected to pay toward the benchmark (second-cheapest silver) plan, 2027 (Rev. Proc. 2026-26)
    bands: [[0,133,2.15,2.15],[133,150,3.23,4.30],[150,200,4.30,6.78],[200,250,6.78,8.66],[250,300,8.66,10.22],[300,400,10.22,10.22]],
    cliff: 400,                                    // above 400% of the poverty line there is no Marketplace help at all (2026 and 2027: the 2021-2025 extra help expired)
    bcAdult: 100, bcKid: 306, bcKidPremium: 201, // Wisconsin BadgerCare: adults and parents to 100%, kids and pregnant people to 306% (premiums for kids above 201%)
    oopMax: {one: 12000, fam: 24000},              // 2027 most any Marketplace plan can make you pay in a year (CMS)
    hsa: {one: 4500, fam: 9000},                   // 2027 HSA limits (Rev. Proc. 2026-24); every bronze plan counts from 2026 (One Big Beautiful Bill Act)
    qsehra: {one: 6700, fam: 13550},               // 2027 QSEHRA yearly limits (Rev. Proc. 2026-35)
    credit: {fte: 25, wage: 69000, phase: 34000, share: 0.5} // small business health care tax credit, 2026 Form 8941
  };
  const SOURCES = ['https://www.govinfo.gov/content/pkg/FR-2026-01-15/html/2026-00755.htm','https://www.irs.gov/pub/irs-drop/rp-26-26.pdf',
    'https://www.dhs.wisconsin.gov/badgercareplus/fpl.htm','https://www.irs.gov/pub/irs-prior/i7206--2026.pdf','https://www.irs.gov/pub/irs-drop/rp-26-24.pdf',
    'https://www.irs.gov/pub/irs-prior/i8941--2026.pdf','https://www.irs.gov/newsroom/treasury-irs-provide-guidance-on-new-tax-benefits-for-health-savings-account-participants-under-the-one-big-beautiful-bill'];

  const fpl = n => OWNER.fpl.base + OWNER.fpl.per*(Math.max(1, n) - 1);
  // expected yearly contribution share at p% of the poverty line; null = no help (over the cliff)
  function share(p){
    if (p > OWNER.cliff) return null;
    const b = OWNER.bands.find(x => p < x[1]) || OWNER.bands[OWNER.bands.length - 1];
    return (b[2] + (b[3] - b[2])*Math.max(0, Math.min(1, (p - b[0])/(b[1] - b[0]))))/100;
  }
  // federal default age curve (price for an age, relative to age 21); kids 0-14 = 0.765
  const AGE = [[14,0.765],[20,0.8],[21,1],[25,1.004],[30,1.135],[35,1.222],[40,1.278],[45,1.4],[50,1.786],[55,2.23],[60,2.714],[64,3]];
  function ageF(a){
    if (a <= AGE[0][0]) return AGE[0][1];
    for (let i = 1; i < AGE.length; i++) if (a <= AGE[i][0]){ const [a0,f0] = AGE[i-1], [a1,f1] = AGE[i]; return f0 + (f1 - f0)*(a - a0)/(a1 - a0); }
    return AGE[AGE.length - 1][1];
  }
  const personPrice = (silver40, age) => silver40*ageF(age)/ageF(40);
  const halfSE = profit => { const n = Math.max(0, profit)*0.9235; return (Math.min(n, R.RATES.ssBase)*0.124 + n*0.029)/2; };
  // the income Marketplace and the IRS look at for a self-employed owner (modified AGI, simplified)
  const magiFor = (profit, retire, other) => Math.max(0, profit - halfSE(profit) - (retire || 0)) + (other || 0);

  // One tax household: who lands on BadgerCare, who needs a Marketplace plan, and how much help comes with it.
  // people: [{adult, age}], magi: yearly, silver40: full monthly price of silver for one 40-year-old
  function household(people, magi, silver40){
    const n = people.length, p = 100*magi/fpl(n);
    const list = people.map(x => { const bc = x.adult ? p <= OWNER.bcAdult : p <= OWNER.bcKid;
      return {adult:x.adult, bc, kidPrem:!x.adult && bc && p > OWNER.bcKidPremium, full:bc ? 0 : personPrice(silver40, x.adult ? x.age : 10)}; });
    const bench = list.reduce((a, x) => a + x.full, 0), sh = p >= 100 ? share(p) : null;
    const help = bench && sh != null ? Math.max(0, bench - sh*magi/12) : 0;
    return {n, p, magi, list, bench, help, pay: Math.max(0, bench - help), cliff: p > OWNER.cliff, line: fpl(n)*OWNER.cliff/100};
  }
  // yearly Marketplace help for a household of n on the benchmark plan priced at bench a month
  function helpYear(n, magi, bench){ const p = 100*magi/fpl(n), sh = p >= 100 ? share(p) : null; return bench && sh != null ? Math.max(0, bench*12 - sh*magi) : 0; }

  const mo = x => $$(x)+'/mo';
  const cmp = (title, rows) => { const max = Math.max(1, ...rows.map(r => Math.abs(r.v)));
    return h('div',{class:'rp-bar'}, h('h4',null,title), h('ul',{class:'rp-cmp'}, rows.map(r => h('li',null, h('span',{class:'lab'}, r.l),
      h('span',{class:'track'}, h('span',{class:'part '+(r.t || 't-pine'), style:'width:'+(100*Math.abs(r.v)/max)+'%'})), h('b',null, r.s || $$(r.v)))))); };
  const table = (title, head, rows) => h('div',{class:'rp-bar'}, h('h4',null,title), h('div',{class:'rp-tblwrap'}, h('table',{class:'rp-tbl'},
    h('thead',null, h('tr',null, head.map(x => h('th',{scope:'col'}, x)))), h('tbody',null, rows.map(r => h('tr',{class:r.best ? 'best' : null}, r.cells.map((c, i) => i ? h('td',null,c) : h('th',{scope:'row'}, c))))))));

  // =============== cover: which coverage, married vs not ===============
  function who(hh){
    const parts = [];
    const adults = hh.list.filter(x => x.adult), kids = hh.list.filter(x => !x.adult);
    if (adults.length) parts.push((adults.length === 1 ? 'adult' : adults.length+' adults')+': '+(adults[0].bc ? 'BadgerCare, $0' : hh.cliff ? 'full price, no help' : 'Marketplace with help'));
    if (kids.length) parts.push((kids.length === 1 ? 'kid' : kids.length+' kids')+': '+(kids[0].bc ? 'BadgerCare'+(kids[0].kidPrem ? ' (small monthly premium)' : ', $0') : hh.cliff ? 'full price, no help' : 'Marketplace with help'));
    return parts.join('; ');
  }
  R.add('cover', {kind:{t:'Your health coverage', ic:'🩺', periodic:false,
    intro:'Your income, not the plan, decides your help. Slide your income and household and see who lands on BadgerCare, who gets Marketplace help, and who pays full price, married and not married, and how close you are to the cliff where all help stops.',
    sliders:[['you','Your business profit this year',0,200000,1000,60000,'$','Schedule C profit. Half your self-employment tax comes off before Marketplace and BadgerCare look at it'],
      ['retire','Put into a SEP-IRA or solo 401(k) for yourself',0,40000,500,0,'$','Lowers the income that counts, dollar for dollar'],
      ['adults','Adults: 1 = just you, 2 = you and a partner',1,2,1,2,''],
      ['partner','Your partner\'s yearly income',0,150000,1000,0,'$','Wages or their own business profit. Ignored with 1 adult'],
      ['kids','Kids',0,6,1,1,''],
      ['kidsP','If not married: kids your partner claims',0,6,1,0,'','Who claims the kids changes who gets help: try both'],
      ['age','Your age (a partner is assumed the same)',21,64,1,35,'yrs'],
      ['silver','Full price of a silver plan for one 40-year-old, a month',300,1500,10,700,'$','A rough Wisconsin 2027 guess. HealthCare.gov\'s "preview plans" shows the real price for your county and ages']],
    calc(v){
      const you = magiFor(v.you, v.retire), two = v.adults > 1, kids = Math.round(v.kids), kidsP = two ? Math.min(kids, Math.round(v.kidsP)) : 0;
      const adult = {adult:true, age:v.age}, kid = {adult:false};
      const married = household([adult, ...(two ? [adult] : []), ...Array(kids).fill(kid)], you + (two ? v.partner : 0), v.silver);
      const single = two ? [household([adult, ...Array(kids - kidsP).fill(kid)], you, v.silver), household([adult, ...Array(kidsP).fill(kid)], v.partner, v.silver)] : null;
      const mPay = married.pay*12, sPay = single ? (single[0].pay + single[1].pay)*12 : null;
      const fullAll = married.list.reduce((a, x) => a + personPrice(v.silver, x.adult ? v.age : 10), 0);
      return {you, two, married, single, mPay, sPay, fullAll};
    }},
    render(v, s, r){
      const M = r.married, room = M.line - M.magi;
      const say = r.two
        ? 'Married: your household pays about '+mo(r.mPay/12)+' for silver coverage ('+$$(r.mPay)+' a year). Not married: about '+mo(r.sPay/12)+' ('+$$(r.sPay)+' a year). '+(Math.abs(r.mPay - r.sPay) < 120 ? 'About the same either way.' : (r.mPay > r.sPay ? 'Not married costs ' : 'Married costs ')+$$(Math.abs(r.mPay - r.sPay))+' a year less.')
        : 'Your household pays about '+mo(r.mPay/12)+' for silver coverage ('+$$(r.mPay)+' a year). Full price would be '+mo(r.fullAll)+'.';
      const line = (hh, label, d) => step(hh.cliff ? '⛰️' : hh.bench ? '🏥' : '💚', label, hh.bench ? mo(hh.pay) : '$0',
        'Counted income '+$$(hh.magi)+' for '+hh.n+(hh.n === 1 ? ' person' : ' people')+' = '+pct(hh.p/100, 0)+' of the poverty line. '+who(hh)+'.'+(hh.bench ? ' Full price '+mo(hh.bench)+', help '+mo(hh.help)+'.' : ''), hh.cliff ? 'bad' : hh.help > 0 || !hh.bench ? 'good' : 'cost', d);
      const chain = [step('🧮','Income that counts', $$(r.you), 'Profit '+$$(v.you)+' minus half your self-employment tax ('+$$(halfSE(v.you))+')'+(v.retire ? ' minus '+$$(v.retire)+' retirement savings' : '')+'. Marketplace uses the whole year; BadgerCare looks at your monthly income now.', 'tax', 0),
        line(M, r.two ? 'Married: one household' : 'Your household', 1)];
      chain.unshift(step('📍','Whose rules', 'Wisconsin\'s, as an example', 'This uses Wisconsin rules. In most other states, adults can get Medicaid up to 138% of the poverty line, and limits for kids and pregnancy differ.', 'tax'));
      if (r.single){ chain.push(line(r.single[0], 'Not married: your household', 2), line(r.single[1], 'Not married: your partner\'s household', 3)); }
      chain.push(M.cliff
        ? step('⛰️','Over the cliff', '+'+$$(M.magi - M.line), 'Married, you are '+$$(M.magi - M.line)+' over 400% of the poverty line ('+$$(M.line)+' for '+M.n+'), so there is no help at all. Getting under it (more retirement savings, timing a big purchase) would bring back about '+$$(Math.max(0, (M.bench - share(400)*M.line/12)*12))+' a year of help.', 'bad', 4)
        : step('⛰️','Room before the cliff', $$(room), 'At '+$$(M.line)+' counted income ('+M.n+' people, 400% of the poverty line) every dollar of help stops at once: you would lose '+$$(M.help*12)+' a year that day. The next dollar earned there can cost thousands.', room < 10000 ? 'bad' : 'save', 4));
      return {say, chain, visuals:[cmp('A year of silver coverage, compared', [
          {l:r.two ? 'Married' : 'Your household', v:r.mPay, t:'t-pine'},
          ...(r.single ? [{l:'Not married', v:r.sPay, t:'t-mustard'}] : []),
          {l:'Full price, no help', v:r.fullAll*12, t:'t-brandy'}])],
        learn:['The price of a plan is set by age, county and plan level, never by income. Income only decides your help, and only for plans bought on HealthCare.gov. A plan bought straight from an insurer gets no help.',
          'Wisconsin BadgerCare: adults and parents up to 100% of the poverty line, kids and pregnant people up to 306%. A pregnancy brings 12 months of coverage after the birth that income changes can\'t end.',
          'Married couples must file jointly to get Marketplace help, and then both incomes count. Not married, each parent\'s household is separate, and who claims each child matters.',
          'Self-employed income is profit, not sales. Retirement savings and the health insurance write-off lower it legally; report big changes to HealthCare.gov during the year so April has no surprise payback (since tax year 2026 there is no cap on what you pay back).',
          'Help is figured on the benchmark (second-cheapest silver) plan, but you can spend it on any plan level: see "Premium vs deductible".',
          'Rough estimate for learning, '+OWNER.year+' Wisconsin rules. HealthCare.gov and access.wisconsin.gov give the real answer.']};
    },
    proof:[['Your Form 1095-A from HealthCare.gov each January','Your tax return squares up the help you got against your real income. Without it the return stalls.'],
      ['A profit and loss for the year, and proof of income changes you reported','Shows the income your help was based on if HealthCare.gov or BadgerCare asks.']]});

  // =============== plan: premium vs deductible ===============
  const METALS = [
    {k:'bronze', t:'Bronze (HSA)', mult:0.80, ded:7500, oop:OWNER.oopMax.one, co:0.40, hsa:true},
    {k:'silver', t:'Silver', mult:1.00, ded:5500, oop:10000, co:0.30},
    {k:'gold', t:'Gold', mult:1.22, ded:1700, oop:8000, co:0.20},
    {k:'plat', t:'Platinum', mult:1.45, ded:250, oop:4000, co:0.10}];
  // silver with income-based discounts (cost-sharing reductions), typical deductibles and out-of-pocket limits
  const CSR = p => p <= 150 ? {ded:100, oop:1500, t:'Silver 94 (discounted)'} : p <= 200 ? {ded:800, oop:3500, t:'Silver 87 (discounted)'} : p <= 250 ? {ded:4500, oop:9000, t:'Silver 73 (discounted)'} : null;
  const billCost = (m, bills) => Math.min(m.oop, Math.min(bills, m.ded) + m.co*Math.max(0, bills - m.ded));
  R.add('plan', {kind:{t:'Premium vs deductible', ic:'⚖️', periodic:false,
    intro:'Pay more each month for a low deductible, or less each month and more when you get care? See every plan level side by side for a quiet year, your year, a birth year and a worst year, after Marketplace help and the write-off.',
    sliders:[['adults','Adults on the plan',1,2,1,2,''],['kids','Kids on the plan',0,6,1,0,'','Kids on BadgerCare are not on this plan'],
      ['age','Your age (a partner is assumed the same)',21,64,1,35,'yrs'],
      ['silver','Full price of a silver plan for one 40-year-old, a month',300,1500,10,700,'$','A rough Wisconsin 2027 guess; check HealthCare.gov for yours'],
      ['help','Marketplace help, a month',0,3000,10,0,'$','From "Your health coverage" or HealthCare.gov. 0 = full price'],
      ['fplp','Household income, % of the poverty line',100,600,5,300,'%','Under 250%, silver comes with a much lower deductible'],
      ['bills','Medical bills this year, before insurance (mostly one person)',0,100000,500,4000,'$','A quiet year is often under $1,000. A birth is often $15,000-$20,000. A surgery or hospital stay can pass $50,000']],
    calc(v, s){
      const tr = R.taxRate(s), adults = Math.round(v.adults), kids = Math.round(v.kids), n = adults + kids, fam = n > 1;
      const full = adults*personPrice(v.silver, v.age) + kids*personPrice(v.silver, 10);
      const csr = CSR(v.fplp), wr = s.se ? tr.inc : 0; // self-employed health insurance write-off: income tax only
      const plans = METALS.map(m0 => { const m = Object.assign({}, m0, m0.k === 'silver' && csr ? {ded:csr.ded, oop:csr.oop, t:csr.t} : {});
        const prem = Math.max(0, full*m.mult - v.help), yr = prem*12, wo = yr*wr, hsaSave = m.hsa && s.se ? (fam ? OWNER.hsa.fam : OWNER.hsa.one)*tr.inc : 0;
        const at = b => yr - wo + billCost(m, b);
        return Object.assign(m, {prem, yr, wo, hsaSave, dedF:m.ded*(fam ? 2 : 1), oopF:Math.min(m.oop*(fam ? 2 : 1), OWNER.oopMax.fam),
          quiet:at(800), mine:at(v.bills), birth:at(18000), worst:yr - wo + m.oop}); });
      const best = plans.reduce((a, b) => b.mine < a.mine ? b : a);
      return {plans, best, full, csr, tr, wr, fam};
    }},
    render(v, s, r){
      const b = r.best, cheap = r.plans.reduce((a, x) => x.prem < a.prem ? x : a);
      const say = 'With '+$$(v.bills)+' in bills, '+b.t+' costs you least: about '+$$(b.mine)+' for the year, premiums and care together'+(r.wr ? ', after the write-off' : '')+'. '+
        (b.k !== cheap.k ? 'The cheapest monthly plan ('+cheap.t+') would come to '+$$(cheap.mine)+'.' : 'It is also the cheapest each month.');
      const rows = r.plans.map(p => ({best:p === b, cells:[p.t, mo(p.prem), $$(p.ded)+(r.fam ? ' each' : ''), $$(p.oop)+(r.fam ? ' each' : ''), $$(p.quiet), $$(p.mine), $$(p.birth), $$(p.worst)]}));
      const chain = [
        step('🏷️','Full price, silver', mo(r.full), 'Before any help: '+v.adults+(v.adults > 1 ? ' adults' : ' adult')+(v.kids ? ' and '+v.kids+(v.kids > 1 ? ' kids' : ' kid') : '')+' at age '+v.age+'.', 'cost', 0),
        step('🎁','Marketplace help', '-'+mo(v.help), 'The same dollars go toward any plan level. On a cheap plan the help can cover almost all of it.', 'save', 1),
        step('✂️','The write-off', r.wr ? '-'+pct(r.wr, 1) : '$0', r.wr ? 'What you pay in premiums comes off your income tax at '+pct(r.wr,1)+' (federal and Wisconsin, never self-employment tax). See "Health insurance write-off".' : 'Turn on owner\'s draws in "Your numbers" to count the self-employed write-off.', 'save', 2),
        step('🩹','Your year: '+$$(v.bills)+' in bills', $$(b.mine), b.t+' wins. Premiums '+$$(b.yr)+(b.wo ? ' minus '+$$(b.wo)+' tax saved' : '')+', plus '+$$(billCost(b, v.bills))+' you pay for care.', 'good', 3),
        step('👶','A birth year ($18,000 in bills)', $$(r.plans.reduce((a, x) => x.birth < a.birth ? x : a).birth), 'Best here: '+r.plans.reduce((a, x) => x.birth < a.birth ? x : a).t+'. A big year usually favors the plan with the lower out-of-pocket limit.', 'cost', 4),
        r.plans[0].hsaSave ? step('🏦','Bronze bonus: an HSA', '-'+$$(r.plans[0].hsaSave), 'Every bronze plan can be paired with a Health Savings Account from 2026. Putting in the '+OWNER.year+' limit ('+$$(r.fam ? OWNER.hsa.fam : OWNER.hsa.one)+') saves this much income tax, and the money is yours for care, any year.', 'save', 5) : null];
      return {say, chain, visuals:[table('Every plan level, a year, premiums + your share of care'+(r.wr ? ', after the write-off' : ''),
          ['Plan','Monthly','Deductible','Most you pay','Quiet year','Your year','Birth year','Worst year'], rows)],
        learn:['Deductible: what you pay before the plan starts paying. Out-of-pocket max: the most you can pay for covered care in a year; after it, the plan pays 100%. Premiums never count toward either.',
          'Rule of thumb: healthy, quiet year = the low monthly price wins. A planned birth, surgery or ongoing care = the plan with the lower out-of-pocket max usually wins, even at a higher premium.',
          'Under 250% of the poverty line, pick silver: only silver gets the income-based lower deductible.',
          'Family plans have a deductible for each person and a family total, usually twice the single amount.',
          'Deductibles and limits here are typical for '+OWNER.year+', not your plan. Each plan\'s Summary of Benefits on HealthCare.gov has the real ones; '+OWNER.year+' limits: most any plan can charge '+$$(OWNER.oopMax.one)+' one person, '+$$(OWNER.oopMax.fam)+' a family.',
          'Platinum is rare in many Wisconsin counties; gold may be the lowest-deductible choice you see.']};
    }});

  // =============== sehi: the health insurance write-off, in real dollars ===============
  R.add('sehi', {kind:{t:'Health insurance write-off', ic:'🧾', periodic:false,
    intro:'Self-employed owners can deduct their family\'s health insurance. It does NOT save the whole premium: it saves your income tax rate on it, and never self-employment tax. See what it really puts back in your pocket, and why business insurance saves more per dollar.',
    sliders:[['prem','Health premiums you paid this year (after any Marketplace help)',0,40000,100,8000,'$','You, your spouse, your dependents, and kids under 27'],
      ['profit','Business profit (Schedule C)',0,250000,1000,60000,'$','The write-off can\'t be bigger than your profit'],
      ['retire','Retirement savings for yourself (SEP, solo 401(k))',0,60000,500,0,'$'],
      ['emp','Months you or your spouse could get a job\'s health plan',0,12,1,0,'mo','Even if you turned it down: no write-off for those months'],
      ['biz','Business insurance premiums (liability, property, workers\' comp)',0,20000,100,1500,'$','100% deductible as a business expense'],
      ['n','People in your tax household',1,8,1,3,''],
      ['other','Other household income (a spouse\'s wages, rent)',0,150000,1000,0,'$'],
      ['bench','On the Marketplace? Full price of your benchmark silver plan, a month',0,3000,10,0,'$','0 = not on the Marketplace. The write-off lowers your income, which can raise your help']],
    calc(v, s){
      const tr = R.taxRate(s), half = halfSE(v.profit), cap = Math.max(0, v.profit - half - v.retire);
      const allowed = v.prem*(12 - v.emp)/12, ded = Math.min(allowed, cap), capped = allowed - ded;
      const fed = ded*tr.fed/tr.half, wi = ded*tr.wi/tr.half, real = fed + wi, asBiz = ded*tr.all;
      const m0 = magiFor(v.profit, v.retire, v.other), m1 = Math.max(0, m0 - ded);
      const help0 = helpYear(v.n, m0, v.bench), help1 = helpYear(v.n, m1, v.bench), more = help1 - help0;
      const biz = v.biz*tr.all;
      return {tr, half, cap, allowed, ded, capped, fed, wi, real, asBiz, m0, m1, help0, help1, more, biz, p0:100*m0/fpl(v.n), p1:100*m1/fpl(v.n)};
    }},
    render(v, s, r){
      const tot = r.real + r.more;
      const say = 'Your '+$$(r.ded)+' write-off saves about '+$$(r.real)+' in tax, not '+$$(r.ded)+' ('+pct(r.ded ? r.real/r.ded : 0, 0)+' of it).'+
        (r.more > 1 ? ' It also lowers your income, which brings about '+$$(r.more)+' more Marketplace help: '+$$(tot)+' back in all.' : '')+
        ' So '+$$(v.prem)+' of premiums really costs you about '+$$(v.prem - tot)+'.';
      return {say, chain:[
        step('🩺','Premiums you paid', $$(v.prem), 'Only what you paid yourself. Help paid straight to the insurer is not yours to deduct.', 'cost', 0),
        v.emp ? step('🏢','Months with a job plan available', '-'+$$(v.prem - r.allowed), v.emp+' month'+(v.emp > 1 ? 's' : '')+' where you or your spouse could have joined an employer\'s plan don\'t count toward this write-off, even if nobody joined. In Wisconsin, after-tax premiums you could not deduct here may still come off state income (Schedule SB); this estimate leaves that out.', 'bad', 1) : null,
        r.capped > 0.5 ? step('🧱','Capped at your profit', '-'+$$(r.capped), 'The write-off can\'t pass profit minus half your self-employment tax ('+$$(r.half)+')'+(v.retire ? ' and your retirement savings' : '')+': '+$$(r.cap)+'.', 'bad', 1) : null,
        step('✂️','Your write-off (Form 7206)', $$(r.ded), 'Goes on your personal return (Schedule 1), not on Schedule C. It lowers income tax, nothing else.', 'tax', 2),
        step('🇺🇸','Federal tax saved', $$(r.fed), pct(s.fed/100, 0)+' bracket'+(s.qbi ? ', a bit less because the 20% business income deduction shrinks with it' : '')+'.', 'save', 3),
        !window.SSApp || !SSApp.taxState || SSApp.taxState().wi ? step('🧀','Wisconsin tax saved', $$(r.wi), pct(s.wi/100, 1)+' bracket. Wisconsin starts from your federal income, so it follows.', 'save', 3)
          : step('🏛️','State tax saved', $$(r.wi), s.wi == null ? 'Not counted until you type your state rate in Your numbers.' : pct(s.wi/100, 1)+' state rate.', 'save', 3),
        step('🚫','Self-employment tax saved', '$0', 'The 15.3% self-employment tax is figured before this write-off. That is the big difference from a business expense, which would have saved '+$$(r.asBiz)+'.', 'bad', 4),
        v.bench ? step('🎁','More Marketplace help', '+'+$$(r.more), 'Counted income goes from '+$$(r.m0)+' ('+pct(r.p0/100, 0)+' of the poverty line) to '+$$(r.m1)+' ('+pct(r.p1/100, 0)+'). '+(r.p0 > OWNER.cliff && r.p1 <= OWNER.cliff ? 'That crosses back under the 400% cliff: help comes back all at once.' : r.p1 > OWNER.cliff ? 'Still over the 400% cliff, so no help either way.' : 'Here each $1 off your income adds about '+Math.round(r.ded ? 100*r.more/r.ded : 0)+' cents of help, because the share you are expected to pay rises with income.')+' Your return squares this up (Pub. 974 has the exact back-and-forth math).', 'good', 5) : null,
        step('💡','Real money back', $$(tot), 'What the write-off is really worth this year. The rest of the premium is still your cost.', 'good total', 6),
        v.biz ? step('🏪','Compare: business insurance', $$(r.biz)+' back', 'Your '+$$(v.biz)+' of liability, property and workers\' comp is a business expense: it saves income tax AND self-employment tax ('+pct(r.tr.all, 1)+' of it).', 'save', 6) : null
      ], visuals:[bar('Who pays your health premiums', [{l:'Lower taxes', v:r.real, t:'mustard'}, {l:'More Marketplace help', v:Math.max(0, r.more), t:'calm'}, {l:'You', v:Math.max(0, v.prem - tot), t:'brandy'}]),
        cmp('What each $1,000 of premium puts back', [{l:'Health insurance (yours)', v:1000*r.tr.inc, t:'t-mustard'}, {l:'Business insurance', v:1000*r.tr.all, t:'t-pine'}])],
      learn:['Who it covers: you, your spouse, your dependents, and your kids under 27 at year end, even if they are not dependents. Medicare premiums count too. Long-term care counts only up to an age-based limit.',
        'The plan must be "established under your business". For a one-owner LLC, a policy in your own name counts.',
        'With Marketplace help, only what you paid counts, and the write-off and the help depend on each other. Tax software runs the back-and-forth (IRS Pub. 974); the app shows a close estimate.',
        'Not allowed for any month you, Not allowed for any month you could join a plan partly paid by your employer, or by the employer of your spouse, your dependent, or your child under 27.',
        'Not self-employed (a W-2 job)? On your federal return, premiums you paid with after-tax money only help if you itemize and your medical costs pass 7.5% of income, which is rare. Wisconsin is different: those premiums can come off state income without itemizing (Schedule SB). Premiums taken from your paycheck before tax don\'t count for either.',
        'Have employees? A QSEHRA lets you repay their own health premiums tax-free (up to '+$$(OWNER.qsehra.one)+' single, '+$$(OWNER.qsehra.fam)+' family in '+OWNER.year+'), but the owner of a sole-member LLC can\'t be in it.']};
    },
    proof:[['Premium statements or bank records for every month paid','Proves what you paid; only months you paid count.'],
      ['Form 1095-A (Marketplace) or the insurer\'s yearly statement','Shows the help paid for you, which can\'t be deducted, and squares up your credit.'],
      ['Form 7206 with your return','The IRS form for this write-off; it shows the profit cap.']]});

  // =============== hiregrow: hire to grow ===============
  R.add('hiregrow', {kind:{t:'Hire to grow', ic:'🌱', periodic:false,
    intro:'Can you afford a hire, and when does it pay you back? See the true cost, what taxes and lower income give back, the sales it takes to break even, the month growth beats the income you gave up, and whether the dip fits your budget.',
    sliders:[['rate','Hourly pay',R.RATES.minWage,30,0.25,14,'$'],['hours','Hours a week',4,40,1,20,'hrs','About 20 = part-time, 35-40 = full-time'],['weeks','Weeks worked a year',4,52,1,50,'wks'],
      ['sales','Extra sales a month once they are up to speed',0,30000,100,4000,'$','From longer hours, events, online orders, special orders, or the hours it frees you to buy and sell'],
      ['ramp','Months until they are up to speed',0,12,1,4,'mo'],
      ['profit','Your business profit now, a year',0,250000,1000,60000,'$'],
      ['need','The least profit you can live on, a year',0,150000,1000,40000,'$','Your household budget: housing, food, insurance, kids, taxes'],
      ['n','People in your tax household',1,8,1,3,''],
      ['bench','On the Marketplace? Full price of your benchmark silver plan, a month',0,3000,10,0,'$','0 = not on the Marketplace']],
    calc(v, s, o){
      const tr = R.taxRate(s), pay = R.payYear(v.rate, v.hours, v.weeks), e = R.employerCost(0, pay.year, s);
      const service = ((o && o.firstHire) ? R.RATES.payrollBase : 0)*12 + R.RATES.payrollPer*12, cost = e.total + service, perMo = cost/12;
      const gpFull = v.sales*s.margin/100, upTo = m => v.ramp ? Math.min(1, m/v.ramp) : 1;
      let cum = 0, low = 0, payback = null, gp1 = 0;
      for (let m = 1; m <= 36; m++){ const gp = gpFull*upTo(m); if (m <= 12) gp1 += gp; cum += gp - perMo; low = Math.min(low, cum); if (payback == null && cum >= 0 && m > 0) payback = m; }
      const net1 = gp1 - cost, net2 = gpFull*12 - cost, beSales = perMo/(s.margin/100), beMonth = gpFull >= perMo ? Math.max(1, Math.ceil(v.ramp*perMo/Math.max(gpFull, 1e-9))) : null;
      const tax1 = net1*tr.all; // a loss lowers tax, a gain raises it (federal after QBI, Wisconsin, self-employment)
      const m0 = magiFor(v.profit), m1 = magiFor(v.profit + net1), help = helpYear(v.n, m1, v.bench) - helpYear(v.n, m0, v.bench);
      const take1 = net1 - tax1 + help, after1 = v.profit + net1;
      return {tr, pay, e, service, cost, perMo, gpFull, gp1, net1, net2, beSales, beMonth, payback, low, tax1, help, take1, after1, ok: after1 >= v.need, pays: gpFull >= perMo};
    }},
    render(v, s, r){
      const verdict = !r.pays ? 'Not yet: even up to speed, this hire brings '+$$(r.gpFull)+' a month of profit but costs '+$$(r.perMo)+'. It needs about '+$$(r.beSales)+' more in sales a month to break even.'
        : !r.ok ? 'Pays for itself '+(r.payback ? 'by month '+r.payback : 'within three years')+', but year one takes your profit to '+$$(r.after1)+', under the '+$$(v.need)+' you need. Keep a cushion of about '+$$(-r.low)+', or start with fewer hours.'
        : 'Affordable: year one changes what you take home by '+(r.take1 >= 0 ? '+' : '')+$$(r.take1)+' after taxes'+(Math.abs(r.help) > 1 ? ' and health help' : '')+', growth beats the income you gave up '+(r.payback ? 'by month '+r.payback : 'within three years')+', and year two adds '+$$(r.net2)+' before tax.';
      return {say:verdict, chain:[
        step('💵','Wages', $$(r.e.wages), $$(v.rate)+' × '+v.hours+' hours × '+v.weeks+' weeks.', 'cost', 0),
        step('🏛️','Payroll taxes + workers\' comp', $$(r.e.fica + r.e.futa + r.e.suta + r.e.wc), 'Social Security and Medicare 7.65%, unemployment (capped early in the year), workers\' comp about $'+s.wc.toFixed(2)+' per $100.', 'tax', 1),
        step('🧮','Payroll service', $$(r.service), 'Files the taxes and W-2s for you.', 'cost', 1),
        step('🧾','True cost, a year', $$(r.cost), $$(r.perMo)+' a month, '+pct(r.cost/Math.max(1, r.e.wages), 0)+' of the wages.', 'cost total', 2),
        step('🛒','Break-even sales', $$(r.beSales)+'/mo', 'At your '+s.margin+'% margin, the extra sales it takes each month to cover the hire.'+(r.beMonth ? ' You reach it around month '+r.beMonth+'.' : ''), 'good', 3),
        step('📉','Year one, before tax', (r.net1 >= 0 ? '+' : '')+$$(r.net1), 'Extra profit while they learn ('+$$(r.gp1)+') minus the cost.', r.net1 >= 0 ? 'good' : 'bad', 4),
        step('✂️','Tax it gives back', $$(-r.tax1), r.net1 < 0 ? 'Wages are a business expense, so a dip saves income AND self-employment tax at '+pct(r.tr.all, 1)+'.' : 'More profit is taxed at about '+pct(r.tr.all, 1)+'.', 'save', 5),
        v.bench ? step('🎁','Health help it changes', (r.help >= 0 ? '+' : '')+$$(r.help), 'Lower profit = more Marketplace help; higher profit = less (and watch the 400% cliff).', 'save', 5) : null,
        step('💡','Real change in your take-home, year one', (r.take1 >= 0 ? '+' : '')+$$(r.take1), 'Profit goes from '+$$(v.profit)+' to '+$$(r.after1)+(r.ok ? ', still above the '+$$(v.need)+' you need.' : ', below the '+$$(v.need)+' you need.'), r.ok ? 'good' : 'bad', 6),
        step('🌱','Growth beats income', r.payback ? 'month '+r.payback : 'not in 3 yrs', r.pays ? 'Deepest dip on the way: '+$$(-r.low)+'. From then on each year adds about '+$$(r.net2)+' before tax.' : 'Not until sales grow by '+$$(r.beSales - v.sales)+' a month more.', r.payback ? 'good' : 'bad', 6)
      ], visuals:[tiles('Costs the store', r.cost),
        bar('Who carries year one', [{l:'Extra sales profit', v:Math.max(0, Math.min(r.gp1, r.cost)), t:'pine'}, {l:'Lower taxes', v:Math.max(0, -r.tax1), t:'mustard'}, {l:'More health help', v:Math.max(0, r.help), t:'calm'}, {l:'You', v:Math.max(0, -r.take1), t:'brandy'}])],
      learn:['Taking less income for a while to grow is a real choice, not a mistake: write down the month you expect payback and check it then.',
        'Wages, payroll taxes and workers\' comp are business expenses: they save income tax AND 15.3% self-employment tax. Your own draws save nothing.',
        'Wisconsin requires workers\' comp once you pay $500 in wages in a quarter, so it starts almost at once.',
        'A lower profit can raise your household\'s Marketplace help or keep you under the 400% cliff; a higher one can push you over it.',
        'Offer health coverage? Fewer than 25 full-time-equivalent staff with average wages under '+$$(OWNER.credit.wage)+' can get a tax credit of up to '+pct(OWNER.credit.share, 0)+' of what you pay, for two years, through a SHOP plan. A QSEHRA repays their own premiums tax-free.',
        'The "need" line is your household budget. If year one dips under it, a cushion in savings, fewer starting hours, or a seasonal start (holidays) fixes it.']};
    },
    proof:[['W-4, WT-4 and I-9 for the new hire','W-4 and the state form (WT-4 in Wisconsin) and the employee\'s part of the I-9 by the first day. You check their documents and finish the I-9 within three business days, or on day one if the job lasts less than that.'],['Workers\' comp policy that covers them','Required in Wisconsin once you pay $500 in a quarter.'],
      ['Time clock records and payroll reports','Prove the wages you deduct.'],['Your before-and-after sales by month','Shows whether the hire paid back as planned.']],
    stake:(r) => r.cost});

  R.owner = {OWNER, SOURCES, fpl, share, ageF, household, helpYear, magiFor, halfSE, billCost, METALS};
})();
