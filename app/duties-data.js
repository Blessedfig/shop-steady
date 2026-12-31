// Owner duties: the standing list of what the owner of a small business has to keep doing, by how often.
// Read by duties.js (#/duties). Shared data: no store, person or account is named here. The owner's own dates,
// answers, ticks and personal to-dos live in the owner-only 'duties' area (supabase/duties.sql), never in code.
//
// Christian, Dec 9 2026: "Because I have business and property management and taxes I would love to automate";
// "we need a checklist that doesn't go away but has buildups, how to update that or automate them is harder."
// So: a duty never disappears. Each time it comes due it is a new line; a missed one stays on the list, stacked,
// until it's done or skipped on purpose. Every duty says how far the app can take it (auto / half / by hand), what it
// would take to automate it further, and the by-hand steps for now.
//
// Each duty:
//   id, area (see AREAS), every: day | week | month | quarter | year | years (owner sets the date, `n` years apart)
//   t        what to do, in the owner's words
//   why      why it helps the owner (the WHY rule)
//   show(c)  true when it applies to this business. c = {sells, rentals, staff, llc, food, cars, cash, salesTax, shopifyFiles}
//   due      when it comes due. week: {wd:0-6}. month: {md:1-31 | 'last'}. quarter/year: dates(y, c) -> ['YYYY-MM-DD'] for
//            the year y (law dates, before the weekend/holiday move). years: the owner types the next due date.
//   lead     days ahead it shows under "Coming up" (default by cadence)
//   level    'auto' the app does it or can tell it was done | 'half' the app prepares it and you finish | 'hand' by hand for now
//   auto     what the app does today (plain words)
//   detect   name of a check in duties.js that can tick it done by itself (receipts, estfed, estwi, deposit, bookings,
//            bills, mail, glance)
//   next     what it would take to automate it more (honest: an API, a login the app won't store, or "can't")
//   steps    by hand, literal steps
//   href     the app screen that does it; url/urlT: the official page
//   src      source keys (SRC); every law date has one. CHECKED: the day the dates were last checked (re-check each December).
(function(){
  const CHECKED = '2026-12-09';
  const SRC = {
    irsEst:{t:'IRS: estimated taxes (Form 1040-ES due dates)', u:'https://www.irs.gov/faqs/estimated-tax'},
    dates2027:{t:'2027 federal due dates incl. weekend/holiday moves (TaxAct summary of the IRS calendar)', u:'https://blog.taxact.com/important-tax-dates-and-deadlines-2027/'},
    wiEst:{t:'WI DOR: estimated tax for individuals (Form 1-ES)', u:'https://www.revenue.wi.gov/Pages/FAQS/pcs-estpay.aspx'},
    wiSales:{t:'WI DOR: sales tax returns are due the last day of the month after the period (early monthly filers: the 20th)', u:'https://www.revenue.wi.gov/Pages/FAQS/pcs-sales.aspx'},
    wiAnnual:{t:'WI DOR: annual sales tax filers (ST-12 due January 31, even with nothing to report)', u:'https://www.revenue.wi.gov/Pages/ISE/annualfiler.aspx'},
    wiFreq:{t:'WI DOR: filing frequency changes', u:'https://www.revenue.wi.gov/Pages/Businesses/Filing-Frequency-Changes.aspx'},
    propTax:{t:'WI DOR Guide for Property Owners: installments due January 31 and July 31 (your city may set others)', u:'https://www.revenue.wi.gov/dor%20publications/pb060.pdf'},
    dfi:{t:'WI DFI: LLC annual report, due by the end of the quarter you formed in', u:'https://dfi.wi.gov/apps/corpar'},
    permit:{t:'WI DOR: seller\'s permit renews every 2 years', u:'https://www.revenue.wi.gov/Pages/FAQS/pcs-sales.aspx'},
    trh:{t:'DATCP: tourist rooming house licenses run to June 30', u:'https://datcp.wi.gov/Pages/Programs_Services/TouristRoomingHouses.aspx'},
    atcp72:{t:'ATCP 72.24: guest register with the guest\'s full name, phone, mailing address or email, stay dates and number of guests, kept 3 years', u:'https://docs.legis.wisconsin.gov/code/admin_code/atcp/055/72'},
    food:{t:'DATCP: retail food licenses run July 1 to June 30', u:'https://datcp.wi.gov/Pages/Programs_Services/RestaurantsCatering.aspx'},
    nec:{t:'IRS: Form 1099-NEC to the person and the IRS by January 31', u:'https://www.irs.gov/forms-pubs/about-form-1099-nec'},
    w2:{t:'IRS: W-2 to employees and SSA by January 31', u:'https://www.irs.gov/forms-pubs/about-form-w-2'},
    f941:{t:'IRS: Form 941 due the last day of the month after each quarter', u:'https://www.irs.gov/forms-pubs/about-form-941'},
    wiUI:{t:'WI DWD: quarterly unemployment wage report (UCT-101)', u:'https://dwd.wisconsin.gov/uitax/'},
    schedC:{t:'IRS: Schedule C (sole owner or single-member LLC) goes with your Form 1040, due April 15', u:'https://www.irs.gov/forms-pubs/about-schedule-c-form-1040'},
    roomTax:{t:'WI DOR: short-term lodging and room tax', u:'https://www.revenue.wi.gov/DOR%20Publications/pb219.pdf'},
    llcTax:{t:'IRS: how an LLC is taxed (two or more owners = partnership, Form 1065)', u:'https://www.irs.gov/businesses/small-businesses-self-employed/limited-liability-company-llc'},
    irsRecords:{t:'IRS: how long to keep records', u:'https://www.irs.gov/businesses/small-businesses-self-employed/how-long-should-i-keep-records'}
  };

  const AREAS = [
    ['store', '🏪', 'The store'],
    ['property', '🏠', 'Building and rentals'],
    ['money', '💵', 'Money'],
    ['taxes', '🧾', 'Taxes and filings'],
    ['people', '👥', 'People'],
    ['me', '🧭', 'You']
  ];
  const EVERY = {day:'Every day', week:'Every week', month:'Every month', quarter:'Every quarter', year:'Every year', years:'Every few years'};
  const LEVEL = {auto:['Runs by itself', 'The app does it, or can tell it was done.'], half:['App helps', 'The app gathers it; you finish it.'], hand:['By hand for now', 'Steps below; what it would take to automate is under "Automate it".']};

  // quarterly dates for year y (the law date; duties.js moves weekends and holidays to the next business day)
  const Q_EST = y => [y+'-01-15', y+'-04-15', y+'-06-15', y+'-09-15'];          // Q4 of last year, then Q1-Q3
  const Q_AFTER = y => [y+'-01-31', y+'-04-30', y+'-07-31', y+'-10-31'];       // last day of the month after each quarter
  // Which day of the month after the period: 'last' (Wisconsin's usual rule) or a day number (Wisconsin early monthly filers
  // and Texas: the 20th). Each state sets its own, so outside Wisconsin there are no dates until the owner picks the day.
  const SALES = (y, c) => { const day = c.salesDay; if (!day) return [];
    return (c.salesTax === 'year' ? [1] : c.salesTax === 'half' ? [1,7] : c.salesTax === 'month' ? [1,2,3,4,5,6,7,8,9,10,11,12] : [1,4,7,10])
      .map(m => y+'-'+String(m).padStart(2,'0')+'-'+String(day === 'last' ? new Date(y, m, 0).getDate() : Math.min(+day, new Date(y, m, 0).getDate())).padStart(2,'0')); };

  const DUTIES = [
    // ---------- every day ----------
    {id:'glance', area:'store', every:'day', t:'Look at Everything at a glance', level:'auto', detect:'glance',
      why:'Vendor cancel dates, declined cards, new bookings and boxes for customers all land there by themselves. Two minutes here is how nothing sneaks up on you.',
      auto:'The app reads vendor, bill and booking emails and lists what needs you. Opening the screen ticks this.', next:'Already as far as it goes: a phone alert for the urgent ones is under Today > Alerts.',
      steps:['Open Everything at a glance.','Do anything under "Needs you now".','Glance at Today.'], href:'#/glance', show:() => true},
    {id:'deposit', area:'money', every:'day', t:'Take the cash deposit to the bank (or log why not)', level:'half', detect:'deposit', show:c => c.cash,
      why:'Cash sitting in the safe is the money most likely to go missing, and a deposit a day makes any shortage easy to trace to one shift.',
      auto:'The till counts tell you what should go; logging "Bank deposit taken out" on the Safe log ticks this.', next:'A bank feed (Plaid or your bank\'s export) could confirm it landed. Not set up: it needs your OK and a monthly fee.',
      steps:['Open the Safe log.','Count the envelope, write the slip.','Take it to the bank.','Log "Bank deposit taken out" with the slip number.'], href:'#/safe'},

    // ---------- every week ----------
    {id:'receipts', area:'money', every:'week', due:{wd:3}, t:'Log the week\'s receipts and expenses', level:'half', detect:'receipts', show:() => true,
      why:'A receipt logged the week you got it is a write-off you keep; one found in April is a guess. It also keeps the cash forecast true.',
      auto:'Take a photo as proof; with reading on, the receipt reader fills the form. Any expense logged that week ticks this.', next:'Card and bank feeds could bring every charge in by themselves (QuickBooks or Plaid). Needs your OK and a fee; until then, photos.',
      steps:['Empty your wallet, car and email of receipts.','Expenses > photo each one; check what the reader filled in.','Save.'], href:'#/expenses'},
    {id:'bills', area:'money', every:'week', due:{wd:3}, t:'Pay or check the bills due in the next week', level:'auto', detect:'bills', show:() => true,
      why:'A missed minimum costs a late fee and can raise your interest rate; Faire pauses ordering until it\'s paid.',
      auto:'Email watch reads statements and due dates; this ticks itself when nothing on Bills is past due or due this week without AutoPay.', next:'Paying still takes your tap, on purpose: the app never pays for you.',
      steps:['Open Bills and accounts.','Pay anything due this week that isn\'t on AutoPay.','Press "I paid this" so the forecast stays true.'], href:'#/bills'},
    {id:'orders', area:'store', every:'week', due:{wd:1}, t:'Order day: reorders and customers\' special orders', level:'half', show:c => c.sells,
      why:'One sitting a week means bigger orders, fewer shipping charges, and no customer\'s book forgotten.',
      auto:'"To buy" builds one list per vendor from what sold, what\'s low and what customers asked for.', next:'Placing orders stays yours: vendors have no ordering API the app may use, and the app never buys.',
      steps:['Open the Running order list.','Go vendor by vendor; order on their site.','Mark each list ordered.'], href:'#/tobuy'},
    {id:'customers', area:'store', every:'week', due:{wd:2}, t:'Customers: call back, hold-shelf, special orders that are late', level:'half', show:c => c.sells,
      why:'A customer who hears from you before they have to ask comes back.',
      auto:'Which box is whose matches arrivals to waiting orders and writes the text for you.', next:'Texting stays one tap per person (no texting service is connected).',
      steps:['Open Are my orders all in?','Text everyone whose book is in.','Call anyone waiting more than 2 weeks.'], href:'#/allin'},
    {id:'bookings', area:'property', every:'week', due:{wd:5}, t:'Rentals: next week\'s guests, turnovers and supplies', level:'auto', detect:'bookings', show:c => c.rentals,
      why:'A turnover planned on Friday is a clean room on Saturday; one found at check-in time is a bad review.',
      auto:'Airbnb booking emails become stays by themselves (Vrbo when its first booking email arrives). Ticks itself when every new booking is seen.', next:'Vrbo\'s booking email format, once one arrives. Airbnb and Vrbo have no host API for small hosts.',
      steps:['Open Everything at a glance: guests this week.','Book the cleaner for each checkout.','Check linens and supplies.'], href:'#/glance'},
    {id:'review', area:'me', every:'week', due:{wd:0}, t:'Weekly look back: what got done, what to move', level:'hand', show:() => true,
      why:'Ten minutes once a week is how a list stays a plan instead of a pile, and how you see what can be handed off.',
      auto:'This screen shows what you missed and what\'s coming.', next:'Nothing to automate: it\'s your judgment.',
      steps:['Open Owner duties.','Do or skip anything stacked under "Missed".','Move any to-do that can wait to a real date.'], href:'#/duties'},

    // ---------- every month ----------
    {id:'cash', area:'money', every:'month', due:{md:1}, t:'Cash check: can I pay next month\'s bills?', level:'half', show:() => true,
      why:'Seeing a short month four weeks out leaves time to slow orders or move a payment; seeing it on the day doesn\'t.',
      auto:'The forecast adds up bills and expected sales.', next:'A bank feed would keep the starting balance true without typing it.',
      steps:['Open Can I pay my bills?','Type today\'s bank balance.','Look at the lowest day.'], href:'#/cashflow'},
    {id:'rentmoney', area:'property', every:'month', due:{md:5}, t:'Rental money: last month\'s payouts and costs per unit', level:'half', show:c => c.rentals,
      why:'Each unit\'s real profit (after cleaning, supplies and its share of utilities) tells you what to charge and which one earns its keep.',
      auto:'Download the Airbnb and Vrbo payout files; the app splits income and costs by unit.', next:'Airbnb and Vrbo have no payout API for small hosts, so the monthly download stays.',
      steps:['Airbnb: Earnings > Transaction history > Download CSV.','Vrbo: Payments > Payment history > Export.','Bring both in on Rental money.'], href:'#/stays'},
    {id:'books', area:'taxes', every:'month', due:{md:10}, t:'Close the month: sales, stock value, write-offs', level:'half', show:() => true,
      why:'Twelve small closes beat one panicked one in April, and they show you profit while you can still change it.',
      auto:'Shopify sales and month-end stock value are recorded by themselves once Shopify is connected.', next:'QuickBooks sync is planned; it needs your QuickBooks login connected.',
      steps:['Open Tax year.','Check last month\'s sales and purchases.','Fix any expense without a category.'], href:'#/books'},
    {id:'upkeep', area:'property', every:'month', due:{md:15}, t:'Building check: filters, alarms, leaks, walks', level:'hand', show:c => c.building,
      why:'A $10 filter or a dead smoke alarm found on your own walk is cheap; found by an inspector or a guest, it isn\'t.',
      auto:'The upkeep schedule lists what\'s due.', next:'Smart smoke/leak sensors could report by themselves; that\'s a purchase decision.',
      steps:['Walk the building with the upkeep list.','Test smoke and CO alarms in each unit.','Note anything to fix.'], href:'#/upkeep'},

    // ---------- every quarter ----------
    {id:'estfed', area:'taxes', every:'quarter', dates:Q_EST, t:'Federal estimated tax (1040-ES)', level:'half', detect:'estfed', show:c => c.owner || c.scorp,
      why:'Nobody withholds tax on your share of the profit (S-corp owners too: a paycheck covers only the paycheck). Paying a quarter at a time avoids the underpayment penalty and an April shock.',
      auto:'Owner pay works out what to set aside from your profit; recording the payment there ticks this.', next:'Paying stays yours. Your IRS Online Account can schedule payments up to a year ahead, so you can set up all four at once. (EFTPS stopped taking personal payments on November 12, 2026.)',
      steps:['Open Owner pay; note the amount.','Pay at irs.gov/payments with Direct Pay or your IRS Online Account. Choose estimated tax (1040-ES).','Record the payment on Owner pay.'], href:'#/ownerpay', url:'https://www.irs.gov/payments', urlT:'IRS: make a payment', src:['irsEst','dates2027']},
    {id:'estwi', area:'taxes', every:'quarter', dates:Q_EST, t:'Wisconsin estimated tax (1-ES)', level:'half', detect:'estwi', show:c => (c.owner || c.scorp) && c.wi !== false,
      why:'Same as federal, for the state: Wisconsin wants estimates when you\'ll owe $500 or more.',
      auto:'Recording it on Owner pay ticks this.', next:'My Tax Account can schedule payments ahead: set all four once a year.',
      steps:['Log in to My Tax Account.','Pay Form 1-ES estimated tax.','Record it on Owner pay.'], href:'#/ownerpay', url:'https://tap.revenue.wi.gov/mta/', urlT:'WI DOR: My Tax Account', src:['wiEst']},
    {id:'salestax', area:'taxes', every:'quarter', dates:SALES, t:'Sales tax return', level:'half', show:c => c.sells && c.wi !== false,
      why:'File on time even with nothing to report: a missing return gets an estimated bill and a penalty.',
      auto:'Shopify\'s reports have the numbers. If Shopify already files your return, mark it under Your answers and this becomes "check it went in".', next:'Shopify no longer takes new stores for automated sales tax filing. Plan to file the return yourself or pay a filing service. If Shopify files for you now, check in Shopify which return is its last.',
      steps:['Shopify > Analytics > Taxes for the period.','Log in to My Tax Account; file the sales and use tax return.','Pay what you collected; save the confirmation.'], href:'#/books', url:'https://tap.revenue.wi.gov/mta/', urlT:'WI DOR: My Tax Account', src:['wiSales','wiAnnual','wiFreq']},
    {id:'salestaxother', area:'taxes', every:'quarter', dates:SALES, t:'Sales tax return', level:'half', show:c => c.sells && c.wi === false,
      why:'Your state sets the due date. File on time even with nothing to report: many states want a return either way.',
      auto:'Your store\'s sales reports have the numbers. The dates here follow the due day under Your answers.', next:'Look your due day up in your state sales tax account and pick it under Your answers. A filing service can file for you.',
      steps:['Open your sales tax report for the period.','Log in to your state sales tax account and file the return.','Pay what you collected; save the confirmation.'], href:'#/books'},
    {id:'f941', area:'people', every:'quarter', dates:Q_AFTER, t:'Payroll: Form 941 and your state\'s unemployment report', level:'half', show:c => c.staff,
      why:'Late payroll filings carry the steepest penalties there are; a payroll service files these for you.',
      auto:'Payroll adds up wages and employer taxes by quarter.', next:'Gusto or QuickBooks Payroll files 941 and the state report by themselves; the app sends them the hours.',
      steps:['Open Payroll: the quarter\'s totals.','File Form 941 (or confirm your payroll service did). If the IRS wrote to say you file Form 944, file that once a year instead.','File your state\'s unemployment report (in Wisconsin, UCT-101 with DWD).'], href:'#/payroll', src:['f941','wiUI']},

    // ---------- every year ----------
    {id:'necs', area:'taxes', every:'year', dates:y => [y+'-01-31'], t:'1099-NEC forms to people you paid', level:'half', show:() => true,
      why:'Anyone not on payroll you paid enough by cash, check or bank transfer ($2,000 for 2026 payments, $2,100 for 2027, federal; Wisconsin $600; other states set their own) must get one. The IRS penalty for a late or missing form due in 2027 is $60 to $340 each.',
      auto:'Tax year lists who you paid and how much.', next:'IRS IRIS (free) e-files 1099s; the app can make the file. Not built yet.',
      steps:['Tax year > people you paid.','Ask for a W-9 from each one over the limit.','Get your IRS IRIS access code (a TCC) well before January, then file there and send each person their copy.','Paid $2,000 or more in rent ($2,100 from 2027) straight to a landlord who isn\'t a corporation? That goes on Form 1099-MISC, not 1099-NEC. (Wisconsin\'s limit is $600.) Paid through a property manager? You usually don\'t file one.'], href:'#/books', src:['nec']},
    {id:'w2', area:'people', every:'year', dates:y => [y+'-01-31'], t:'W-2s to employees', level:'half', show:c => c.staff,
      why:'Employees need them to file; the payroll service usually does it.', auto:'Payroll has the year\'s wages.', next:'A payroll service files W-2s by itself.',
      steps:['Confirm your payroll service sent W-2s.','Or file on SSA Business Services Online, and send your state its copy if it wants one. In Wisconsin, send W-2s to the Department of Revenue by the same date; you can enter them with the yearly WT-7 form in My Tax Account.'], href:'#/payroll', src:['w2']},
    {id:'f940', area:'people', every:'year', dates:y => [y+'-01-31'], t:'Federal unemployment tax return (Form 940)', level:'half', show:c => c.staff,
      why:'Once a year the IRS wants the federal unemployment tax on the first $7,000 of each person\'s pay. A payroll service usually files it.',
      auto:'Payroll has the year\'s wages.', next:'A payroll service files Form 940 by itself.',
      steps:['Confirm your payroll service filed Form 940.','Or file it yourself and pay what is left by January 31.','Save the confirmation.'], href:'#/payroll', url:'https://www.irs.gov/forms-pubs/about-form-940', urlT:'IRS: Form 940'},
    {id:'count', area:'store', every:'year', dates:y => [y+'-12-31'], t:'Year-end stock count', level:'auto', show:c => c.sells,
      why:'Ending stock is how cost of goods sold is figured; a wrong count is wrong profit and wrong tax.',
      auto:'With Shopify connected, the app records stock value at cost every month end, December 31 included.', next:'A shelf count fixes Shopify\'s counts first if they\'re off.',
      steps:['Count or spot-check the shelves (Shelf count helps).','Fix Shopify counts.','Check Tax year shows the Dec 31 value.'], href:'#/books'},
    {id:'return', area:'taxes', every:'year', dates:y => [y+'-04-15'], t:'Income tax return (Schedule C with your 1040, and your state return)', level:'half', show:c => c.owner && !c.multi,
      why:'Your business profit is on your personal return; a clean file from the app is cheaper accountant time.',
      auto:'Tax year makes the files for your accountant: sales, cost of goods, write-offs, depreciation.', next:'Filing stays with you or your accountant.',
      steps:['Tax year > download the accountant files.','Send them with the year\'s 1099s and bank statements.','Sign and file by the due date.'], href:'#/books', src:['schedC','dates2027']},
    {id:'f1065', area:'taxes', every:'year', dates:y => [y+'-03-15'], t:'Partnership return (Form 1065) for an LLC with two or more owners', level:'half', show:c => c.multi,
      why:'An LLC with more than one owner files its own return a month before yours, unless it chose to be taxed as a corporation. Each owner still files their own return by April 15.',
      auto:'Tax year makes the files for your accountant.', next:'Filing stays with you or your accountant.',
      steps:['Tax year > download the accountant files.','File Form 1065 and give each owner their K-1.','Check your state\'s partnership return.'], href:'#/books', url:'https://www.irs.gov/businesses/small-businesses-self-employed/limited-liability-company-llc', urlT:'IRS: LLCs', src:['llcTax','dates2027']},
    {id:'f1120s', area:'taxes', every:'year', dates:y => [y+'-03-15'], t:'S-corp return (Form 1120-S)', level:'half', show:c => c.scorp,
      why:'The S-corp files its own return a month before yours; you get a K-1 for your own return, due April 15.',
      auto:'Tax year makes the files for your accountant.', next:'Filing stays with you or your accountant.',
      steps:['Tax year > download the accountant files.','File Form 1120-S; keep your K-1.','Check your state\'s S-corp return.'], href:'#/books', src:['dates2027']},
    {id:'proptax', area:'property', every:'year', dates:y => [y+'-01-31', y+'-07-31'], t:'Property tax installment', level:'hand', show:c => c.building && c.wi !== false,
      why:'A missed installment makes the whole bill due with interest. These are Wisconsin\'s usual dates. Your city may set different ones: check your bill.',
      auto:'A reminder; the bill is on paper.', next:'Add it on Bills with its due date and it joins the cash forecast.',
      steps:['Find the tax bill (mailed in December).','Pay the city or county treasurer by the date on it.','Log it as a building expense.'], href:'#/bills', src:['propTax']},
    {id:'proptaxother', area:'property', every:'year', ownDate:true, t:'Property tax bill', level:'hand', show:c => c.building && c.wi === false,
      why:'Your state and city set the dates, and a late payment adds interest.',
      auto:'A reminder, once you type the date.', next:'Add it on Bills with its due date and it joins the cash forecast.',
      steps:['Find the date on your tax bill and type it here.','Pay the office named on the bill by that date.','Log it as a building expense.'], href:'#/bills'},
    {id:'llc', area:'taxes', every:'year', dates:(y, c) => c.llcQ ? [y+'-'+['03-31','06-30','09-30','12-31'][c.llcQ - 1]] : [], t:'LLC annual report', level:'hand', show:c => c.llc && c.wi !== false,
      why:'Skip it and the state can dissolve your LLC, and with it the protection for your house and savings. $25 and five minutes.',
      auto:'A reminder, once you say which month the LLC was formed.', next:'DFI emails a reminder; there is no filing API.',
      steps:['Open DFI annual report filing.','Find your LLC; check address and agent.','Pay $25.'], url:'https://dfi.wi.gov/apps/corpar', urlT:'DFI: file an annual report', src:['dfi']},
    {id:'llcother', area:'taxes', every:'year', ownDate:true, t:'LLC report to your state', level:'hand', show:c => c.llc && c.wi === false,
      why:'Many states want a regular LLC report, with their own date and fee. Missing it can cost you the LLC.',
      auto:'A reminder, once you type the date.', next:'Look yours up with the state office that registered your LLC, and type the date here.',
      steps:['Look up the due date and fee with the state office that registered your LLC.','File the report and pay the fee.','Save the confirmation.'], href:'#/papers'},
    {id:'trh', area:'property', every:'year', dates:y => [y+'-06-30'], lead:60, t:'Renew the tourist rooming house license (before July 1)', level:'hand', show:c => c.rentals && c.wi !== false,
      why:'Renting without a current license breaks state law, and a late renewal pays a late fee.',
      auto:'A reminder 60 days ahead.', next:'The licensing office mails the renewal; there is no online API.',
      steps:['Watch for the renewal notice (county health department or DATCP).','Pay by June 30.','Post the new license in each unit.'], url:'https://datcp.wi.gov/Pages/Programs_Services/TouristRoomingHouses.aspx', urlT:'DATCP: tourist rooming houses', src:['trh']},
    {id:'register', area:'property', every:'year', dates:y => [y+'-01-15'], t:'Guest register: keep it, clear out what\'s past the keep date', level:'hand', show:c => c.rentals,
      why:'The inspector can ask for it. Platform bookings count: download the year\'s reservations so the names and addresses are in your own files.',
      auto:'Stays from booking emails are kept in Rental money.', next:'A yearly reservations download from each platform, filed in Business papers.',
      steps:['Airbnb and Vrbo: download last year\'s reservations.','Save them with your rental papers.','Keep it at least 3 years: Wisconsin requires that. Other states set their own.'], href:'#/stays', src:['atcp72']},
    {id:'food', area:'store', every:'year', dates:y => [y+'-06-30'], lead:60, t:'Renew the food license (before July 1)', level:'hand', show:c => c.food && c.wi !== false,
      why:'Serving without a current license can close you on the spot.', auto:'A reminder 60 days ahead.', next:'Renewal notice comes by mail.',
      steps:['Watch for the renewal notice.','Pay by June 30.','Post the new license.'], src:['food']},
    {id:'licother', area:'store', every:'year', ownDate:true, t:'Renew your food or short-term rental license', level:'hand', show:c => c.wi === false && (c.food || c.rentals),
      why:'Your state, county or city sets the renewal date. Working without a current license can stop you.', auto:'A reminder, once you type the date printed on the license.', next:'Renewal notices usually come by mail.',
      steps:['Find the date printed on the license.','Renew before it.','Post the new license.'], href:'#/papers'},
    {id:'insurance', area:'money', every:'year', t:'Insurance renewal: compare before it renews', level:'hand', show:() => true, ownDate:true,
      why:'Policies auto-renew at a higher price; a call a month ahead is the only time you can shop it.',
      auto:'A reminder a month ahead, once you type the renewal date.', next:'Nothing to automate: it takes a phone call.',
      steps:['Find the renewal date on the declarations page.','Call your agent: anything new (rentals, staff, equipment)?','Get one other quote.'], href:'#/papers'},
    {id:'yearend', area:'taxes', every:'year', dates:y => [y+'-12-15'], t:'Year-end moves: buy, give or pay before Dec 31', level:'half', show:c => c.owner,
      why:'Some write-offs only count if they happen by December 31.', auto:'The Year-end plan ranks the moves for you.', next:'Your call; the app shows the effect.',
      steps:['Open the Year-end plan.','Pick the moves.','Do them by Dec 31.'], href:'#/yearend'},
    {id:'recheck', area:'me', every:'year', dates:y => [y+'-12-10'], t:'Re-check these dates and rules for next year', level:'hand', show:() => true,
      why:'Due dates, limits and fees change; each duty shows the day its sources were checked.', auto:'This list shows each source.', next:'The app\'s own team re-checks the shared list each December.',
      steps:['Open each source link below.','Note anything that changed.','Update Your answers if your filing schedule changed.'], href:'#/duties'},

    // ---------- every few years ----------
    {id:'permit', area:'taxes', every:'years', n:2, t:'Renew the seller\'s permit', level:'hand', show:c => c.sells && c.wi !== false, ownDate:true,
      why:'Selling without a current permit is against the law, and vendors ask for it.', auto:'A reminder, once you type the expiry date.', next:'The state mails a notice the month before; renewal is in My Tax Account.',
      steps:['Log in to My Tax Account.','Renew the permit ($10).','Keep the new BTR Certificate that comes in the mail: it shows your permit\'s new end date and counts once the $10 is paid. Send a copy to vendors that ask.'], url:'https://tap.revenue.wi.gov/mta/', urlT:'WI DOR: My Tax Account', src:['permit']}
  ];

  // Answers that decide which duties apply. [key, question, options, default]
  const QUESTIONS = [
    ['sells', 'Do you sell things (sales tax)?', [['yes','Yes'],['no','No']], 'yes'],
    ['salesTax', 'How often do you file sales tax?', [['quarter','Every quarter'],['month','Every month'],['half','Twice a year'],['year','Once a year'],['unsure','Not sure']], 'unsure'],
    ['salesDay', 'What day of the next month is your sales tax due? (Wisconsin: the last day, or the 20th if the state calls you an early monthly filer. Texas: the 20th.)', [['last','The last day'],['15','The 15th'],['20','The 20th'],['25','The 25th'],['','Not sure']], ''],
    ['shopifyFiles', 'Does Shopify file your sales tax return for you? (It takes no new stores.)', [['no','No, I file'],['yes','Yes, Automated filing'],['unsure','Not sure']], 'unsure'],
    ['cash', 'Do you take cash?', [['yes','Yes'],['no','No']], 'yes'],
    ['entity', 'How is the business set up?', [['llc','LLC'],['sole','Just me, no LLC'],['corp','S-corp'],['ccorp','C-corp (regular corporation)']], 'llc'],
    ['owners', 'Does the LLC have more than one owner?', [['one','One owner'],['more','Two or more']], 'one'],
    ['llcMonth', 'Which month was the LLC formed?', [['1','Jan'],['2','Feb'],['3','Mar'],['4','Apr'],['5','May'],['6','Jun'],['7','Jul'],['8','Aug'],['9','Sep'],['10','Oct'],['11','Nov'],['12','Dec'],['','Not sure']], ''],
    ['staff', 'Anyone on payroll?', [['no','Just me'],['yes','Yes']], 'no'],
    ['building', 'Do you own the building?', [['yes','Yes'],['no','No, I rent']], 'no'],
    ['rentals', 'Do you rent out rooms or apartments?', [['no','No'],['yes','Yes']], 'no'],
    ['food', 'Do you serve food or coffee?', [['no','No'],['yes','Yes']], 'no']
  ];

  window.SSDutiesData = {CHECKED, SRC, AREAS, EVERY, LEVEL, DUTIES, QUESTIONS};
})();
