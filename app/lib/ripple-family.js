// Family and owner-perk explainers for lib/ripple.js: the legal ways an owner's family and the owner's buying power
// lower the real cost of running the store, in real dollars (a write-off saves your tax rate on it, a discount saves
// the whole dollar), with the proof each one needs.
//   kidpay     - hire your own child: what the store saves, what the child owes (often nothing), payroll taxes a
//                parent's one-owner business skips, a Roth IRA head start, and the household-income warning.
//   homeoffice - a home office: the $5 a square foot shortcut vs the real-cost method, the profit cap, what it saves.
//   carmiles   - a family car used for the store: the mileage rate vs real costs, the business share, the log.
//   perks      - business discounts, memberships, card cash back, early-pay discounts and the resale certificate:
//                a discount beats a write-off, and what a membership really costs after tax.
// Load after lib/ripple.js. Shared by the app and the website demo. Estimates for learning, not tax advice.
// Yearly figures live in FAM below: re-check them every January (IRS inflation release, mileage notice).
(function(){
  const R = window.Ripple; if (!R || !R.add) return;
  const {h, pct, step, bar, tiles} = R.ui, $$ = n => R.ui.$$(n, false);
  const $c = n => R.ui.$$(n, true);

  // ---------- figures, checked 2026-12-13 against the pages in SOURCES ----------
  // Figures that change each January. The app uses the newest row that has started.
  const YEARS = {
    2026: {std:16100, depExtra:450, ctc:2200, ctcRefund:1700, mile:{jan:0.725, jul:0.76}, // 72.5 cents to June 30, 76 cents from July 1 (IRS mid-year change)
      fed:[[12400, 0.10], [50400, 0.12], [105700, 0.22], [201775, 0.24], [256225, 0.32], [640600, 0.35], [Infinity, 0.37]]},
    // IRS Rev. Proc. 2026-35, checked Dec 24 2026. The 2027 mileage rate was not out yet: the last 2026 rate stands in and the text says so.
    2027: {std:16600, depExtra:500, ctc:2300, ctcRefund:1800, mile:{jan:0.76, jul:0.76, wait:true},
      fed:[[12800, 0.10], [52025, 0.12], [109125, 0.22], [208325, 0.24], [264550, 0.32], [661375, 0.35], [Infinity, 0.37]]}
  };
  const YEAR = Math.max(2026, Math.min(2027, new Date().getFullYear())), Y = YEARS[YEAR];
  const FAM = {
    checked: '2026-12-24', year: YEAR,
    std: Y.std,                       // federal standard deduction, single
    depExtra: Y.depExtra,             // a dependent's standard deduction = earned income + this, up to the regular amount
    fed: Y.fed,                       // single brackets
    wiKidFree: 13960,                 // 2026 Wisconsin standard deduction, single, income up to $20,119 (a dependent gets no $700 exemption); above that it shrinks, so this is rough
    wiLow: 0.035,                     // Wisconsin lowest bracket
    fica: 0.0765, futa: 0.006, futaBase: 7000,
    kidFicaUnder: 18, kidFutaUnder: 21, kidWiUiUnder: 18, // parent's sole proprietorship (incl. a one-owner LLC) or a partnership of only the parents
    ira: 7500,                        // 2026 and 2027 IRA limit (a child can put in up to what they earned)
    mile: Y.mile,                     // business mileage rate, first and second half of the year
    autoCap: {bonus: 20300, plain: 12300, y2: 19800, y3: 11900, later: 7160}, // 2026 first-year car depreciation limits (Rev. Proc. 2026-15)
    simple: {rate: 5, max: 300},      // simplified home office: $5 a square foot, up to 300 square feet
    homeLife: 39,                     // a home office is depreciated over 39 years
    salesTax: 0.055,                  // Wisconsin 5% + most counties' 0.5%
    ctc: Y.ctc, ctcRefund: Y.ctcRefund, // child tax credit per child, refundable part
    dcap: 7500,                       // dependent care assistance an employer can give tax-free, from 2026
    cdcc: {one: 3000, two: 6000, top: 0.5, low: 0.2}, // child and dependent care credit: expense caps, 50% top rate from 2026, 20% floor
    trumpEmployer: 2500,              // a business can put up to $2,500 a year tax-free into an employee's or their dependent's Trump account
    carLoanCap: 10000                 // personal deduction for interest on a NEW, U.S.-assembled car bought for personal use, 2025-2028
  };
  const SOURCES = ['https://www.irs.gov/businesses/small-businesses-self-employed/family-employees',
    'https://www.federalregister.gov/documents/2011/11/01/2011-28176/extending-religious-and-family-member-fica-and-futa-exceptions-to-disregarded-entities',
    'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill',
    'https://www.irs.gov/newsroom/401k-limit-increases-to-24500-for-2026-ira-limit-increases-to-7500',
    'https://docs.legis.wisconsin.gov/statutes/statutes/108/02/15/k',
    'https://www.irs.gov/businesses/small-businesses-self-employed/faqs-simplified-method-for-home-office-deduction',
    'https://www.irs.gov/newsroom/irs-sets-2026-business-standard-mileage-rate-at-725-cents-per-mile-up-25-cents',
    'https://taxnews.ey.com/news/2026-1707-irs-adjusts-some-federal-mileage-rates-effective-july-1-2026',
    'https://www.journalofaccountancy.com/news/2026/mar/irs-issues-higher-2026-depreciation-limits-for-passenger-automobiles/'];

  const fedTax = taxable => { let t = 0, lo = 0; for (const [top, r] of FAM.fed){ if (taxable <= lo) break; t += (Math.min(taxable, top) - lo)*r; lo = top; } return t; };
  // a child's own yearly tax on wages from a parent (no other income): federal after their standard deduction, rough Wisconsin
  function kidTax(wages, age, exempt){
    const stdK = Math.min(wages + FAM.depExtra, FAM.std);
    const fed = fedTax(Math.max(0, wages - stdK)), wi = Math.max(0, wages - FAM.wiKidFree)*FAM.wiLow;
    const fica = exempt && age < FAM.kidFicaUnder ? 0 : wages*FAM.fica;
    return {fed, wi, fica, all: fed + wi + fica, mustFile: wages > FAM.std};
  }
  // what the business pays on top of the wage for a child (employer side)
  function kidEmployer(wages, age, exempt, s){
    const fica = exempt && age < FAM.kidFicaUnder ? 0 : wages*FAM.fica;
    const futa = exempt && age < FAM.kidFutaUnder ? 0 : Math.min(wages, FAM.futaBase)*FAM.futa;
    const ui = exempt && age < FAM.kidWiUiUnder ? 0 : Math.min(wages, 14000)*(s.suta || 3.05)/100;
    const wc = wages*(s.wc || 1)/100;
    return {fica, futa, ui, wc, total: fica + futa + ui + wc};
  }
  const grow = (yearly, years, rate) => { let v = 0; for (let i = 0; i < years; i++) v = (v + yearly)*(1 + rate); return v; };
  const once = (amt, years, rate) => amt*Math.pow(1 + rate, years);
  const cmp = (title, rows) => { const max = Math.max(1, ...rows.map(r => Math.abs(r.v)));
    return h('div',{class:'rp-bar'}, h('h4',null,title), h('ul',{class:'rp-cmp'}, rows.map(r => h('li',null, h('span',{class:'lab'}, r.l),
      h('span',{class:'track'}, h('span',{class:'part '+(r.t || 't-pine'), style:'width:'+(100*Math.abs(r.v)/max)+'%'})), h('b',null, r.s || $$(r.v)))))); };

  // =============== kidpay: hire your own child ===============
  R.add('kidpay', {kind:{t:'Hire your own child', ic:'🧒', periodic:false,
    intro:'Pay your kid for real work at the store and the wage becomes a business expense. In a parent\'s one-owner business a child under 18 owes no Social Security or Medicare tax, and up to the standard deduction no income tax. See what the family really keeps, and the rules that make it hold up.',
    sliders:[['rate','Hourly pay (what you\'d pay anyone for this job)',R.RATES.minWage,25,0.25,12,'$','Pay the going rate for the work, not more: shelving, cleaning, scanning, social posts'],
      ['hours','Hours a week',1,30,1,8,'hrs'],['weeks','Weeks worked a year',1,52,1,40,'wks'],
      ['age','Child\'s age',7,24,1,15,'yrs','Under 18: no Social Security or Medicare. Under 21: no federal unemployment tax'],
      ['sole','Your business: 1 = you alone (one-owner LLC or sole proprietor) or both parents\' partnership, 0 = S-corp, corporation or a partner who isn\'t a parent',0,1,1,1,'','The tax breaks below only hold in the first case'],
      ['roth','Share of the pay the child saves in a Roth IRA',0,100,5,50,'%','Their money: they choose. A Roth needs earned income, which this is'],
      ['yrs','Years until it is used (the child at 60, say)',5,60,1,45,'yrs'],
      ['ret','Yearly growth you assume',0,10,0.5,6,'%']],
    calc(v, s){
      const tr = R.taxRate(s), wages = v.rate*v.hours*v.weeks, ex = v.sole >= 1;
      const owner = wages*tr.all, emp = kidEmployer(wages, v.age, ex, s), kid = kidTax(wages, v.age, ex);
      const net = owner - emp.total - kid.all;
      const roth = Math.min(wages*v.roth/100, FAM.ira, wages), later = grow(roth, Math.max(0, v.yrs), v.ret/100);
      const onceGrown = once(roth, v.yrs, v.ret/100);
      return {tr, wages, owner, emp, kid, net, roth, later, onceGrown, ex};
    }},
    render(v, s, r){
      const say = 'Paying your child '+$$(r.wages)+' a year for real work saves the store about '+$$(r.owner)+' in tax'+
        (r.emp.total > 1 ? ', costs '+$$(r.emp.total)+' in payroll costs' : '')+(r.kid.all > 1 ? ', and your child owes '+$$(r.kid.all) : ', and your child owes nothing')+
        '. The family keeps about '+$$(r.net)+' more than if the same money were an allowance.'+(r.roth ? ' '+$$(r.roth)+' in a Roth IRA this one year could be about '+$$(r.onceGrown)+' in '+v.yrs+' years, tax-free.' : '');
      return {say, chain:[
        step('💵','Wages you pay your child', $$(r.wages), $c(v.rate)+' × '+v.hours+' hours × '+v.weeks+' weeks. Paid by check or transfer into their own account, with a time sheet.', 'cost', 0),
        step('✂️','Store\'s tax saved', $$(r.owner), 'Wages are a business expense: they save income tax AND self-employment tax ('+pct(r.tr.all, 1)+'). An allowance saves nothing.', 'save', 1),
        step('🏛️','Payroll costs on top', $$(r.emp.total), !r.ex ? 'An S-corp, corporation or partnership with a non-parent owes the normal payroll taxes on a child too.'
          : (v.age < FAM.kidFicaUnder ? 'No Social Security or Medicare and no Wisconsin unemployment tax under 18' : v.age < FAM.kidFutaUnder ? 'Social Security and Medicare apply from 18; no federal unemployment tax under 21' : 'From 21 your child is taxed like any worker')+
            '. Workers\' comp is still smart: ask your agent if your child is covered.', 'tax', 1),
        step('🧒','Your child\'s own tax', $$(r.kid.all), (r.kid.fed < 1 ? 'No federal income tax: under the '+$$(FAM.std)+' standard deduction. ' : 'Federal '+$$(r.kid.fed)+' above the standard deduction. ')+
          (r.kid.wi > 1 ? 'Wisconsin about '+$$(r.kid.wi)+'. ' : '')+(r.kid.fica > 1 ? 'Social Security and Medicare '+$$(r.kid.fica)+'.' : ''), r.kid.all > 1 ? 'tax' : 'good', 2),
        step('💡','Family keeps, compared with an allowance', $$(r.net), 'The same dollars, but the government shares the cost because it is pay for work.', r.net > 0 ? 'good total' : 'bad', 3),
        r.roth ? step('🌱','Roth IRA head start', $$(r.roth)+' → '+$$(r.onceGrown), 'This one year\'s deposit grown '+v.yrs+' years at '+v.ret+'%. Every year like it: about '+$$(r.later)+'. Comes out tax-free in retirement.', 'good', 4) : null,
        r.kid.mustFile ? step('⚠️','Over the standard deduction', '+'+$$(r.wages - FAM.std), 'Your child must file a return, and from here their income counts toward the household\'s BadgerCare and Marketplace income. Staying under '+$$(FAM.std)+' keeps it out.', 'bad', 4) : null
      ], visuals:[tiles('Wages', r.wages),
        bar('Who carries the pay', [{l:'Store\'s tax saved', v:Math.max(0, r.owner - r.emp.total), t:'mustard'}, {l:'Family', v:Math.max(0, r.wages - r.owner + r.emp.total + r.kid.all), t:'brandy'}])],
      learn:['Real work only: shelving, cleaning, scanning, photos for listings, social posts. Chores at home don\'t count.',
        'Reasonable pay: what you\'d pay someone else for that job. Pay above that gets taken back in an audit.',
        'Keep a time sheet, pay on a schedule into an account in the child\'s name, file a W-2. The money is the child\'s.',
        'If the parents own the whole business, federal law lets their child under 16 work any hours in non-hazardous jobs; with any other owner the normal child-labor rules apply. Wisconsin asks for the parent\'s direct supervision and no work permit. Other states have their own rules.',
        'The payroll tax breaks hold for a parent\'s sole proprietorship, a one-owner LLC taxed that way, or a partnership owned only by the child\'s parents. An S-corp or corporation loses them.',
        'Under '+$$(FAM.std)+' a year, your child usually owes no federal income tax and their income stays out of the family\'s BadgerCare and Marketplace count.']};
    },
    proof:[['Time sheets for every shift, signed','Proves real work for the hours paid: the first thing an auditor asks for.'],
      ['A short job description and the going rate for it','Shows the pay is reasonable, not a gift.'],
      ['Pay records: checks or transfers into the child\'s own account','Shows the money was really paid and is theirs.'],
      ['W-4, I-9 and a W-2 each January; WT-4 for Wisconsin','Same papers as any employee.']],
    stake:(r) => r.owner});

  // =============== homeoffice ===============
  R.add('homeoffice', {kind:{t:'Home office', ic:'🏠', periodic:false,
    intro:'If part of your home is used only for the business, it can be a write-off. Two ways to count it: $5 a square foot (up to 300) with no paperwork, or the real share of your home costs. See which saves more and the rules that decide if you qualify.',
    sliders:[['sq','Office size (used only for the business)',0,600,10,120,'sq ft','A room or a marked-off part of one. No guest bed, no family computer'],
      ['home','Whole home size',300,5000,50,1400,'sq ft'],
      ['own','1 = you own the home, 0 = you rent',0,1,1,0,''],
      ['housing','Rent a year, or mortgage interest + property tax if you own',0,40000,100,12000,'$'],
      ['util','Utilities a year (heat, power, water, internet)',0,10000,50,3000,'$'],
      ['ins','Renter\'s or home insurance + repairs a year',0,10000,50,800,'$'],
      ['basis','If you own: what you paid for the house, minus the land',0,600000,5000,150000,'$','Depreciated over 39 years for the office share'],
      ['profit','Business profit before this',0,250000,1000,60000,'$','The write-off can\'t be bigger than the profit (the rest carries forward with the real-cost method)']],
    calc(v, s){
      const tr = R.taxRate(s), share = v.home ? Math.min(1, v.sq/v.home) : 0;
      const simple = FAM.simple.rate*Math.min(v.sq, FAM.simple.max);
      const dep = v.own ? share*v.basis/FAM.homeLife : 0, costs = share*(v.housing + v.util + v.ins);
      const real = costs + dep;
      const capS = Math.min(simple, v.profit), capR = Math.min(real, v.profit), carry = Math.max(0, real - capR);
      const best = capR > capS ? 'real' : 'simple', ded = Math.max(capS, capR);
      return {tr, share, simple, dep, costs, real, capS, capR, carry, best, ded, save: ded*tr.all, saveS: capS*tr.all, saveR: capR*tr.all};
    }},
    render(v, s, r){
      if (!v.sq) return {say:'No space used only for the business, no home office write-off. A corner that is also the family desk doesn\'t count.', chain:[], visuals:[]};
      const say = 'Your '+v.sq+' square feet ('+pct(r.share, 0)+' of the home) is worth '+$$(r.capS)+' the simple way or '+$$(r.capR)+' the real-cost way. The '+(r.best === 'real' ? 'real-cost' : 'simple')+' way saves about '+$$(r.save)+' in tax this year.';
      return {say, chain:[
        step('📐','Simple way', $$(r.capS), '$'+FAM.simple.rate+' × '+Math.min(v.sq, FAM.simple.max)+' sq ft'+(v.sq > FAM.simple.max ? ' (capped at '+FAM.simple.max+')' : '')+'. No receipts for home costs, no depreciation to pay back when you sell.', r.best === 'simple' ? 'good' : 'cost', 0),
        step('🧾','Real-cost way (Form 8829)', $$(r.capR), pct(r.share, 1)+' of '+$$(v.housing + v.util + v.ins)+' in home costs'+(r.dep ? ' + '+$$(r.dep)+' depreciation' : '')+'.'+(r.carry > 1 ? ' '+$$(r.carry)+' over your profit carries to next year.' : ''), r.best === 'real' ? 'good' : 'cost', 0),
        step('✂️','Tax saved', $$(r.save), 'For a sole owner it comes off the store\'s profit, so it saves income tax AND self-employment tax ('+pct(r.tr.all, 1)+'). An S-corp owner can\'t take it; ask your preparer about having the company repay you.', 'save', 1),
        v.own && r.best === 'real' ? step('🔁','When you sell the house', $$(r.dep)+'/yr', 'Depreciation you took (or could have) is taxed back at up to 25% when you sell. The simple way has none.', 'bad', 2) : null
      ], visuals:[cmp('Write-off each way', [{l:'Simple ($5/sq ft)', v:r.capS, t:'t-mustard'}, {l:'Real costs', v:r.capR, t:'t-pine'}])],
      learn:['Used ONLY for the business, and regularly. A guest bed or the kids\' homework in the room breaks it.',
        'It must be your main place of business, or where you regularly do the paperwork, ordering and books without doing a substantial part of that work at another fixed place. Having an office at the store doesn\'t rule it out; doing much of the books there does.',
        'Storing stock at home can count without the "only" rule, if the home is your only fixed business location.',
        'You can switch methods year to year. The simple way can\'t create a carry-forward; the real-cost way can.',
        'Mortgage interest and property tax not used here stay deductible on Schedule A if you itemize.']};
    },
    proof:[['A floor sketch with the office measured, and photos','Shows the space and that it is used only for business.'],
      ['Rent or mortgage statements, utility bills, insurance (real-cost way)','The costs the business share comes from.'],
      ['A note of what business work happens there','Shows it is where the admin work happens.']],
    stake:(r) => r.save});

  // =============== carmiles: a family car used for the store ===============
  R.add('carmiles', {kind:{t:'Family car for the store', ic:'🚗', periodic:false,
    intro:'Bank runs, supply pickups, book buys, deliveries: miles driven for the store are a write-off, the commute from home to the store usually is not. Compare the mileage rate with your real car costs, and see what the log is worth.',
    sliders:[['biz','Business miles a year',0,30000,100,3000,'mi','Store to bank, supplier, post office, customer, estate sale. Not home to store'],
      ['total','All miles on the car a year',1000,50000,500,12000,'mi'],
      ['ops','Gas, oil, repairs, tires, insurance, registration a year',0,15000,100,4500,'$'],
      ['interest','Car loan interest a year',0,5000,50,0,'$','The business share counts either way'],
      ['price','What the car cost, if bought this year (0 = older car)',0,80000,1000,0,'$','Depreciation, real-cost way only'],
      ['park','Business parking and tolls a year',0,2000,10,60,'$','Count either way']],
    calc(v, s){
      const tr = R.taxRate(s), share = Math.min(1, v.biz/Math.max(1, v.total));
      const rate = (FAM.mile.jan + FAM.mile.jul)/2, std = v.biz*rate + share*v.interest + v.park;
      const over = share > 0.5, cap = (over ? FAM.autoCap.bonus : FAM.autoCap.plain)*share;
      const dep = v.price ? Math.min(over ? v.price*share : v.price*share*0.1, cap) : 0;
      const actual = share*(v.ops + v.interest) + dep + v.park;
      const best = actual > std ? 'actual' : 'std', ded = Math.max(std, actual);
      return {tr, share, rate, std, actual, dep, over, cap, best, ded, save: ded*tr.all, perMile: rate*tr.all};
    }},
    render(v, s, r){
      if (!v.biz) return {say:'No business miles logged, no car write-off. Start a mileage log today: date, from, to, why, miles.', chain:[], visuals:[]};
      const say = v.biz+' business miles ('+pct(r.share, 0)+' of the car\'s use) is a '+$$(r.std)+' write-off at the mileage rate, or '+$$(r.actual)+' with real costs. The better one saves about '+$$(r.save)+' in tax. Each business mile you log is worth about '+$c(r.perMile)+'.';
      return {say, chain:[
        step('🛣️','Mileage rate way', $$(r.std), v.biz+' miles × about '+Math.round(r.rate*1000)/10+' cents ('+(FAM.mile.wait ? 'the last 2026 rate: check irs.gov for the 2027 one' : '72.5 to June 30, 76 from July 1, 2026')+'), plus parking, tolls and the business share of loan interest.', r.best === 'std' ? 'good' : 'cost', 0),
        step('🧾','Real-cost way', $$(r.actual), pct(r.share, 1)+' of '+$$(v.ops + v.interest)+' in car costs'+(r.dep ? ' + '+$$(r.dep)+' depreciation'+(r.over ? '' : ' (50% business or less: slow depreciation only)') : '')+'.', r.best === 'actual' ? 'good' : 'cost', 0),
        step('✂️','Tax saved', $$(r.save), 'Business miles come off the store\'s profit: income tax AND self-employment tax ('+pct(r.tr.all, 1)+').', 'save', 1),
        step('📓','What the log is worth', $c(r.perMile)+'/mile', 'Filling it in once a week is fine. Miles rebuilt from memory in April often don\'t survive an audit.', 'good', 2)
      ], visuals:[cmp('Write-off each way', [{l:'Mileage rate', v:r.std, t:'t-mustard'}, {l:'Real costs', v:r.actual, t:'t-pine'}])],
      learn:['Home to the store is commuting, not business, even with books in the trunk, unless your home office qualifies as your main place of business. Store to the bank, post office, supplier or a customer is.',
        'Use the mileage rate the first year you use a car for business and you can switch to real costs later. Use real costs the first year and you can\'t switch that car to the per-mile rate later.',
        'Real costs need every receipt and the business share; the mileage rate needs only the log.',
        'A car used 50% or less for business gets only slow depreciation, and big first-year write-offs come back as income if business use later drops to 50% or less.',
        'Bought a NEW U.S.-assembled car for personal use with a loan? Up to '+$$(FAM.carLoanCap)+' a year of its interest is a personal deduction from 2025 to 2028 (income limits apply). That is separate from the business miles.']};
    },
    proof:[['A mileage log kept as you drive: date, from, to, why, miles','The one thing the IRS always asks for. An app or a notebook in the car both work.'],
      ['Odometer reading on January 1 and December 31','Gives total miles, so the business share is provable.'],
      ['Receipts for gas, repairs, insurance (real-cost way)','The costs the business share comes from.']],
    stake:(r) => r.save});

  // =============== perks: discounts, memberships, cash back ===============
  R.add('perks', {kind:{t:'Business discounts and perks', ic:'🏷️', periodic:false,
    intro:'A discount saves the whole dollar; a write-off saves only your tax rate on it. See what business pricing, a membership, card cash back, paying a vendor early and your resale certificate are really worth, and what a membership costs after tax.',
    sliders:[['spend','Yearly spend with this supplier',0,100000,100,6000,'$','Supplies, shipping, equipment, or stock'],
      ['disc','Business discount on it',0,50,0.5,5,'%','Business pricing, quantity discounts, trade or member pricing'],
      ['fee','Yearly membership or plan fee to get it',0,2000,10,179,'$','0 = free business account'],
      ['cb','Card cash back',0,5,0.25,1.5,'%'],
      ['early','Early-pay discount offered (e.g. 2 for "2/10 net 30")',0,5,0.5,0,'%'],
      ['days','Days sooner you\'d pay to get it (30 - 10 = 20)',1,60,1,20,'days'],
      ['resale','Share of this spend that is stock for resale',0,100,5,0,'%','With your resale certificate on file, no sales tax on it']],
    calc(v, s){
      const tr = R.taxRate(s), disc = v.spend*v.disc/100, paid = v.spend - disc;
      const feeNet = v.fee*(1 - tr.all), cash = paid*v.cb/100;
      const earlySave = paid*v.early/100, earlyRate = v.early ? (v.early/(100 - v.early))*(365/v.days) : 0;
      const resaleTax = paid*v.resale/100*FAM.salesTax;
      // every dollar saved is also a dollar less to write off, so what the store keeps is the saving after tax
      const gain = disc - v.fee + cash + earlySave + resaleTax, after = gain*(1 - tr.all);
      const writeoffNeeded = tr.all ? disc/tr.all : 0;
      return {tr, disc, paid, feeNet, cash, earlySave, earlyRate, resaleTax, gain, after, writeoffNeeded, worth: disc + cash + earlySave > v.fee};
    }},
    render(v, s, r){
      const say = (r.worth ? 'Worth it: ' : 'Not worth the fee at this spend: ')+'business pricing saves '+$$(r.disc)+', cash back '+$$(r.cash)+(r.earlySave ? ', paying early '+$$(r.earlySave) : '')+
        (v.fee ? ', against a '+$$(v.fee)+' fee' : '')+'. After tax the store keeps about '+$$(r.after)+' more a year.'+
        (r.disc ? ' To save '+$$(r.disc)+' with a write-off instead, you\'d have to spend about '+$$(r.writeoffNeeded)+'.' : '');
      return {say, chain:[
        step('🏷️','Business discount', $$(r.disc), v.disc+'% off '+$$(v.spend)+'. A real dollar saved, not a share of one.', 'good', 0),
        v.fee ? step('🎟️','Membership fee', '-'+$$(v.fee), 'A business expense: after tax it really costs about '+$$(r.feeNet)+'. Break-even spend: '+$$(v.disc ? v.fee/(v.disc/100) : 0)+' a year at '+v.disc+'%.', 'cost', 0) : null,
        r.cash ? step('💳','Card cash back', $$(r.cash), 'On business purchases it is treated as a price cut, not income: you write off what you paid minus it. Pay the card in full, or interest eats it.', 'good', 1) : null,
        v.early ? step('⏩','Pay early', $$(r.earlySave), v.early+'% for paying '+v.days+' days sooner is like earning '+pct(r.earlyRate, 0)+' a year on that cash. Worth it whenever you have the cash and no debt costs more.', r.earlyRate > 0.1 ? 'good' : 'cost', 1) : null,
        r.resaleTax ? step('📄','Resale certificate', $$(r.resaleTax), 'Sales tax you shouldn\'t pay on stock you resell, figured at Wisconsin\'s usual 5.5% (Wisconsin S-211 on file with the vendor; other states have their own form and rate). Your customer pays it when it sells.', 'good', 1) : null,
        step('✂️','Tax on what you saved', '-'+$$(Math.max(0, r.gain)*r.tr.all), 'Spending less also means a smaller write-off, so the saving is taxed at your rate. A saving still beats a write-off every time.', 'tax', 2),
        step('💡','Store keeps a year', $$(r.after), 'After the fee, cash back, early pay, resale certificate and taxes.', r.after > 0 ? 'good total' : 'bad', 3)
      ], visuals:[cmp('What $100 does', [{l:'$100 discount', v:100, t:'t-pine'}, {l:'$100 more write-off', v:100*r.tr.all, t:'t-mustard'}])],
      learn:['"It\'s a write-off" is never a reason to buy. A discount on what you already buy is always better.',
        'Memberships for business (a warehouse club card used for the store, Amazon Business Prime, trade groups like the ABA, the chamber) are deductible. Social, country and lunch clubs are not.',
        'Personal Prime for family use is personal. If a card is used for both, write off only the business share.',
        'Never pay sales tax on stock you resell: give each vendor your resale certificate. Supplies you use up are not resale, so you pay tax on those.',
        'Perks come and go: check the price and terms each year before you renew.']};
    },
    proof:[['Invoices showing the discount and what you paid','You write off what you paid, after discounts and cash back.'],
      ['Membership receipt and a note of its business use','Proves the fee is a business expense.'],
      ['Resale certificate on file with each vendor','Proves why no sales tax was charged on stock.']],
    stake:(r) => r.after});

  R.family = {FAM, SOURCES, fedTax, kidTax, kidEmployer, grow};
})();
