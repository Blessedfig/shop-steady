// Family and owner-perk lessons for "How business works" (basics.js), added to SSBasicsData after basics-data.js loads:
//   familyhire   hiring your own child, spouse or partner: the payroll tax breaks a parent's one-owner business gets,
//                the rules that make it hold up, the spouse health plan, and the family "write-offs" that are myths
//   familybreaks family tax breaks an owner should not miss: child tax credit, childcare credit and tax-free childcare
//                help through the business, Trump accounts, and how family income moves BadgerCare and Marketplace help
//   homeoffice   a home office: who qualifies, $5 a square foot vs real costs, what it saves
//   familycar    a family car used for the store: business miles vs commuting, mileage rate vs real costs, the log
//   ownerperks   business discounts and perks: business accounts (Amazon Business), trade and vendor discounts,
//                memberships, card cash back, early-pay discounts, the resale certificate, and how each ties to write-offs
// Same three layers as every lesson: one-line tip, 30-second version with steps, folded deep dive. The sliders are the
// Ripple kinds in lib/ripple-family.js (kidpay, homeoffice, carmiles, perks). Figures checked 2026-12-13 against the
// sources listed; re-check each January (IRS inflation release, mileage notice, retirement limits).
(function(){
  const D = window.SSBasicsData; if (!D) return;
  const CHECKED = '2026-12-13';
  const L = {
  familyhire: {ch:'money', ic:'🧒', t:'Hiring your family: kids, spouse, partner', min:6, who:'owner',
    now:'Your kid helps at the store anyway. Paid properly, that pay is a write-off and often tax-free to them.',
    tip:'A one-owner business can pay its own child under 18 with no Social Security or Medicare tax, and up to $16,600 in 2027 ($16,100 in 2026) with no federal income tax for the child.',
    short:['If your child does real work for the store, the wage is a business expense: it saves you income tax and 15.3% self-employment tax. When the business is yours alone (a sole proprietor or a one-owner LLC taxed that way) or a partnership of both parents, a child under 18 owes no Social Security or Medicare, and under 21 there is no federal unemployment tax. Wisconsin unemployment tax skips a child under 18 too.',
      'A child who earns no more than the standard deduction ($16,600 in 2027; $16,100 in 2026) owes no federal income tax, and the money can go into a Roth IRA that grows tax-free. A spouse can be hired too, but pays normal Social Security and Medicare; an unmarried partner is hired like anyone else.'],
    steps:['Write down real jobs your child can do and what you\'d pay anyone for them (shelving, cleaning, scanning, photos, posts).',
      {t:'Run "Hire your own child" below with the real hours and pay.', href:'#/ripple/kidpay'},
      'Fill out a W-4, I-9 and your state withholding form if it has one (Wisconsin: WT-4), and add them to payroll like any employee.',
      'Have them clock in, or keep a signed time sheet for every shift.',
      'Pay on a schedule into an account in their name. Give them a W-2 in January.',
      {t:'Put "open a Roth IRA with them" on your to-do list if they want to save some.', href:'#/duties'}],
    proof:['Time sheets for every shift','A job description and the going rate for it','Payroll records and payments into the child\'s own account','W-2, W-4, I-9 and WT-4'],
    numbers:[['Child under 18, parent\'s one-owner business','No Social Security or Medicare, no Wisconsin unemployment tax'],
      ['Child under 21','No federal unemployment tax (FUTA)'],
      ['Federal standard deduction','$16,600 in 2027 ($16,100 in 2026): a child earning less owes no federal income tax'],
      ['Roth IRA limit, 2026','$7,500, or what the child earned if less'],
      ['Store\'s tax saved per $1,000 of pay','About $280 at a 12% federal and 4.4% Wisconsin bracket (income + self-employment)'],
      ['Spouse on payroll','Social Security and Medicare apply; no federal unemployment tax; no Wisconsin unemployment tax']],
    pro:'A tax preparer before the first paycheck: they confirm your business type keeps the breaks and set up payroll right. A payroll service files the W-2s.',
    deep:[
      {t:'What makes it hold up in an audit', list:['Real work that the store needs, done by the child, at the store or for it.',
        'Pay that matches the work: what you\'d pay a stranger of that age and skill. Courts have cut pay that was too high for a young child.',
        'Records made at the time: time sheets, a job list, regular pay dates.',
        'The money really goes to the child, into their account, and is theirs.',
        'The age fits the job. If the parents own the whole business, federal law lets their child under 16 work any hours in non-hazardous jobs. With any other owner, the normal child-labor ages and hours apply. In Wisconsin, a parent can employ their own child of any age in non-hazardous work under the parent\'s direct supervision, with no work permit. Other states have their own rules: check your state labor department.']},
      {t:'Which businesses get the payroll breaks', table:[['Your business','Child under 18: Social Security / Medicare','Federal unemployment (under 21)'],
        ['You alone (sole proprietor or one-owner LLC taxed that way)','None','None'],['Partnership of only the child\'s parents','None','None'],
        ['S-corp or corporation, or a partner who isn\'t a parent','Normal tax','Normal tax']],
        p:['The pay is still a write-off for every business type; only the payroll tax breaks depend on it.']},
      {t:'Spouse, partner, and the spouse health plan', p:['A spouse on payroll pays the normal 7.65% Social Security and Medicare (you match it), so it only pays off when there is a reason, such as building their own Social Security record or a health plan.',
        'A married owner whose only employee is their spouse can set up a written health reimbursement plan (a "Section 105 plan") that repays the employee\'s family medical costs, which includes the owner. Those costs become a business expense that saves self-employment tax too. It needs a written plan, real work and reasonable pay, the spouse paying the bills and being repaid with proof, and it stops working once there are other employees. Have a tax pro set it up.',
        'An unmarried partner gets none of the family rules: hire them like anyone else. Their pay is their income, which can change their own BadgerCare or Marketplace help.']},
      {t:'Family "write-offs" that are myths', list:['Paying your kids for chores at home: not business work, not deductible.',
        'Family vacations with a store errand on the side: only a real business trip counts, and family members\' costs don\'t.',
        'Renting your home to your business for 14 days (the "Augusta rule"): needs a separate company, like an S-corp, to rent from you. A one-owner LLC taxed as you can\'t rent from yourself.',
        'The family phone plan or the kids\' laptops: only the business share of a line or device you can show is used for the store.',
        'Putting a child on payroll who doesn\'t work: wage deductions taken back, plus a 20% penalty and interest.']},
      {t:'Watch the household-income lines', p:['A child earning more than the standard deduction must file a return, and their income then counts toward the family\'s BadgerCare and Marketplace income. Under it, it stays out. The store\'s lower profit can raise the family\'s help too. Check the "Your health coverage" sliders before you set a child\'s pay.']}],
    calc:'ripple:kidpay', links:[['Family tax breaks owners miss','#/lesson/familybreaks'],['Your first hire: papers','#/lesson/hiring'],['Health insurance for you','#/lesson/ownerhealth'],['Payroll','#/payroll']],
    sources:['https://www.irs.gov/businesses/small-businesses-self-employed/family-employees',
      'https://www.federalregister.gov/documents/2011/11/01/2011-28176/extending-religious-and-family-member-fica-and-futa-exceptions-to-disregarded-entities',
      'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill',
      'https://www.irs.gov/newsroom/401k-limit-increases-to-24500-for-2026-ira-limit-increases-to-7500',
      'https://docs.legis.wisconsin.gov/statutes/statutes/108/02/15/k','https://www.dwd.wisconsin.gov/er/laborstandards/workpermit/lawguide.htm',
      'https://www.thetaxadviser.com/issues/2019/nov/employing-family-members.html'],
    unsure:['The Wisconsin state tax a child owes is a rough estimate (no tax under about $13,000): Wisconsin\'s standard deduction slides with income and the table changes each year.',
      'Workers\' comp for your own child: rules vary by policy; ask your agent.',
      'The Section 105 spouse plan rests on court cases and IRS guidance, not one plain rule; it needs a tax pro to set up.']},

  familybreaks: {ch:'money', ic:'👪', t:'Family tax breaks owners miss', min:5, who:'owner',
    now:'Kids bring tax breaks, and owning the business opens a few more. Most owners miss at least one.',
    tip:'From 2026 the childcare credit can pay back up to half of $3,000 of childcare for one child ($6,000 for two or more), and the child tax credit is $2,300 a child for 2027 ($2,200 for 2026).',
    short:['Every working parent can get the child tax credit ($2,300 a child in 2027, up to $1,800 of it even if you owe no tax; $2,200 and $1,700 for 2026) and the childcare credit (from 2026, 50% down to 20% of up to $3,000 of care for one child, $6,000 for two or more, by income). The child tax credit needs a Social Security number for the child and for you (or your spouse on a joint return). The childcare credit also takes a child\'s ITIN or adoption tax ID.',
      'Owning the business adds choices: hiring your child or spouse (see Hiring your family), the self-employed health insurance write-off for the whole family, and the household-income lines that decide BadgerCare and Marketplace help, which your own profit moves.'],
    steps:['Get your child\'s Social Security number right after birth: the credits need it.',
      'Decide who claims each child if you are not married: only one parent can, and it changes both households\' health help.',
      'Keep childcare receipts with the provider\'s tax ID.',
      {t:'Check where your profit puts the family with the health coverage sliders.', href:'#/ripple/cover'},
      {t:'Plan year-end moves (retirement savings, equipment) in the Year-end plan.', href:'#/yearend'}],
    proof:['Child\'s Social Security card','Childcare receipts with the provider\'s name, address and tax ID','Proof the child lived with you more than half the year (school or doctor records)','Form 2441 for the childcare credit'],
    numbers:[['Child tax credit','2027: $2,300 a child, up to $1,800 refundable. 2026: $2,200 and $1,700'],
      ['Childcare credit, from 2026','50% of costs at low incomes, 35% around $43,000-$75,000, down to 20% above $103,000 (single)'],
      ['Childcare costs that count','Up to $3,000 for one child, $6,000 for two or more'],
      ['Tax-free childcare help from an employer plan, from 2026','Up to $7,500 a year'],
      ['Trump account','$1,000 from the government for eligible children; a business can add up to $2,500 a year tax-free per employee, shared across all their children'],
      ['Self-employed health write-off','Covers you, spouse, dependents and kids under 27 (see Insurance write-offs)']],
    pro:'A tax preparer the first year a child arrives or a family member joins payroll: who claims the child, and which credits fit, can be worth thousands. A free Marketplace navigator for health help.',
    deep:[
      {t:'Credits vs write-offs', p:['A credit takes dollars straight off your tax; a write-off only lowers the income the tax is figured on. $1,000 of credit saves $1,000. $1,000 of write-off saves about $280 for most small owners.']},
      {t:'Not married? Who claims the child matters', p:['Unmarried parents are separate tax households. Only one can claim each child for the child tax credit and childcare credit, and the child joins that parent\'s household for BadgerCare and Marketplace help. Run both ways in the health coverage sliders before you file.']},
      {t:'Childcare help through the business', p:['An employer\'s written dependent care plan can pay up to $7,500 of childcare tax-free from 2026. If no staff use the plan, a sole owner can\'t use it for their own children: owners\' families can get at most 25% of what the plan pays out. Once staff use it, ask a tax pro whether you can too. It is a cheap perk to offer staff once you have them.']},
      {t:'Trump accounts', p:['From July 4, 2026, children can have a Trump account: a savings account that can\'t be touched before 18. Eligible children get a one-time $1,000 from the government; family and employers together can add up to $5,000 a year (the government\'s $1,000 doesn\'t count toward that). Up to $2,500 a year of it can come tax-free from an employer, for an employee or their dependent.']}],
    calc:'ripple:cover', links:[['Hiring your family','#/lesson/familyhire'],['Health insurance for you','#/lesson/ownerhealth'],['Insurance write-offs','#/lesson/healthwriteoff'],['Year-end plan','#/yearend']],
    sources:['https://www.irs.gov/newsroom/working-families-tax-cuts','https://www.kiplinger.com/taxes/2026-family-tax-credits-three-irs-changes-you-need-to-know-now',
      'https://www.mercer.com/en-us/insights/us-health-news/big-beautiful-bill-permanently-enhances-dependent-care-benefits/','https://www.irs.gov/newsroom/one-big-beautiful-bill-provisions'],
    unsure:['Childcare credit middle steps come from a benefits firm\'s summary (Mercer), not the IRS form instructions, which were not out when checked.',
      'Trump account rules were still being written in Dec 2026; check irs.gov before counting on the employer part.']},

  homeoffice: {ch:'money', ic:'🏠', t:'Home office: who qualifies, what it saves', min:4, who:'owner',
    now:'The books get done at the kitchen table at 11 pm. Whether that table is a write-off depends on a few strict rules.',
    tip:'A home office is a write-off only if the space is used just for business, regularly. The simple way: $5 a square foot, up to $1,500.',
    short:['Part of your home counts when it is used only and regularly for the business, and it is either your main place of business or where you do the admin work (books, ordering, scheduling) without doing a substantial part of that work at another fixed place, like the store. Storing stock at home counts if home is your only business location.',
      'Two ways to figure it: $5 a square foot up to 300 square feet with no home receipts, or the business share of rent or mortgage interest, utilities and insurance plus depreciation (Form 8829). For a sole owner it comes off the store\'s profit, so it saves self-employment tax too. If your business is an S-corp, you can\'t take this write-off yourself; ask your tax preparer about having the company repay you.'],
    steps:['Pick a space used only for the business. Move the guest bed and the family computer out.',
      'Measure it and the whole home. Take a photo.',
      {t:'Run "Home office" below with your costs to see which way saves more.', href:'#/ripple/homeoffice'},
      'Having an office at the store doesn\'t rule it out. What counts is where you really do the books: if you do them at home, and do little of that work at the store, a home office can qualify.',
      {t:'Keep the rent or mortgage, utility and insurance statements in Records.', href:'#/records'}],
    proof:['Floor sketch with measurements and photos','Rent or mortgage statements, utility bills, insurance (real-cost way)','A note of the business work done there'],
    numbers:[['Simple way','$5 a square foot, up to 300 square feet ($1,500)'],
      ['Real-cost way','Office share of rent or mortgage interest, property tax, utilities, insurance, repairs + depreciation over 39 years'],
      ['Profit cap','Can\'t make a loss; the real-cost way carries the rest forward'],
      ['When you sell (real-cost way, owned home)','Depreciation taken is taxed back at up to 25%']],
    pro:'A tax preparer if you own the home and want the real-cost way: depreciation and the sale rules are where mistakes cost most.',
    deep:[
      {t:'Store owners: the tricky part', p:['If you have a storefront with a back office, a home office can still count. IRS Publication 587 lets you choose to do the books at home even when you have space elsewhere, as long as you don\'t do a substantial part of that work at the store. Write down what you do where. Storing stock at home qualifies only if the home is your only fixed business location.']},
      {t:'Which way wins', p:['Run both. Renters often do better with real costs, because rent counts (the example above: about $439 against $169). Owners with a big office, high utilities or a high-cost home: often the real-cost way, minus the depreciation payback when you sell. You can switch every year.']}],
    calc:'ripple:homeoffice', links:[['Write-offs: what they really save','#/lesson/writeoffs'],['A family car for the store','#/lesson/familycar'],['Tax year','#/books']],
    sources:['https://www.irs.gov/businesses/small-businesses-self-employed/faqs-simplified-method-for-home-office-deduction','https://www.irs.gov/publications/p587']},

  familycar: {ch:'money', ic:'🚗', t:'A family car for the store: the miles that count', min:4, who:'owner',
    now:'Every business mile you drive is worth about 21 cents back in tax, if it is in the log.',
    tip:'Business miles are worth 72.5 cents a mile (76 cents from July 1, 2026) as a write-off. The drive from home to the store is commuting and does not count, unless your home office qualifies as your main place of business.',
    short:['When the family car does store errands (bank, post office, supplier, a customer\'s house, a book buy), those miles are a write-off: either the IRS mileage rate, or the business share of real costs. The drive from home to the store is personal, unless your home office qualifies as your main place of business (ask your tax preparer).',
      'The log is the whole deduction: date, from, to, why, miles, written when you drive. Filling it in once a week is fine. Without a log, you have to prove the miles some other way, and you can lose the write-off.'],
    steps:['Write down the odometer reading on January 1.',
      'Log every business trip as you drive: date, from, to, why, miles. A phone app or a notebook in the glovebox.',
      'Keep parking and toll receipts: they count on top.',
      {t:'Run "Family car for the store" below to pick the mileage rate or real costs.', href:'#/ripple/carmiles'},
      'Write down the odometer on December 31 and add up the business miles.'],
    proof:['Mileage log kept as you drive','Odometer readings Jan 1 and Dec 31','Gas, repair and insurance receipts if using real costs'],
    numbers:[['Mileage rate, 2026','72.5 cents to June 30; 76 cents from July 1. Check irs.gov for the 2027 rate before you log 2027 miles'],
      ['Tax saved per business mile','About 21 cents at a 12% bracket (income + self-employment + Wisconsin)'],
      ['Car depreciation cap, bought 2026','$20,300 the first year with bonus depreciation, $12,300 without (times the business share)'],
      ['Personal new-car loan interest, 2025-2028','Up to $10,000 a year deductible for a NEW U.S.-assembled car bought for personal use (income limits)']],
    pro:'A tax preparer before buying a car partly for the store: heavy SUVs and trucks follow different rules, and if you use real costs the first year, you can\'t switch that car to the per-mile rate later.',
    deep:[
      {t:'Mileage rate or real costs?', p:['The mileage rate covers gas, wear, insurance and depreciation in one number. Real costs win for an expensive car or one used mostly for business. Use the mileage rate the first year and you can switch to real costs later; use real costs the first year and you can\'t switch that car to the per-mile rate later.']},
      {t:'What counts as business driving', table:[['Trip','Counts?'],['Home to the store','No: commuting. Yes, if your home office qualifies as your main place of business'],['Store to the bank, post office or supplier','Yes'],['Home to a book buy or estate sale, then to the store','Yes, if home is not a regular commute (ask your preparer)'],['Store to a customer\'s home delivery','Yes'],['Errands for the family on the way','Only the extra business miles']]}],
    calc:'ripple:carmiles', links:[['Home office','#/lesson/homeoffice'],['Write-offs: what they really save','#/lesson/writeoffs'],['Tax year','#/books']],
    sources:['https://www.irs.gov/newsroom/irs-sets-2026-business-standard-mileage-rate-at-725-cents-per-mile-up-25-cents','https://taxnews.ey.com/news/2026-1707-irs-adjusts-some-federal-mileage-rates-effective-july-1-2026',
      'https://www.journalofaccountancy.com/news/2026/mar/irs-issues-higher-2026-depreciation-limits-for-passenger-automobiles/','https://www.irs.gov/publications/p463',
      'https://www.irs.gov/newsroom/treasury-irs-provide-guidance-on-the-new-deduction-for-car-loan-interest-under-the-one-big-beautiful-bill'],
    unsure:['The July 1, 2026 mileage rate change is from EY\'s summary of the IRS announcement.',
      'Car loan interest deduction rules were proposed regulations when checked. The deduction shrinks once income passes $100,000 ($200,000 on a joint return).']},

  ownerperks: {ch:'money', ic:'🏷️', t:'Business discounts and perks', min:5, who:'owner',
    now:'Owners spend hours chasing write-offs and minutes on discounts. A discount saves the whole dollar.',
    tip:'A $100 discount saves $100. A $100 write-off saves about $28. Chase discounts on what you already buy, never write-offs.',
    short:['Being a business opens prices individuals don\'t get: business accounts (Amazon Business is free; Business Prime adds free shipping and partner deals), trade discounts from publishers and wholesalers, warehouse club business memberships, shipping discounts, and early-pay discounts on invoices.',
      'How they tie to write-offs: you write off what you actually paid, after the discount and card cash back. Membership fees for the business are write-offs; social clubs are not. Stock you resell is bought without sales tax using your resale certificate.'],
    steps:['List your top 10 suppliers and what you spent with each last year.',
      'For each, check for a business account, a trade or member price, quantity pricing, and early-pay terms.',
      {t:'Run "Business discounts and perks" below for any paid membership before you join or renew.', href:'#/ripple/perks'},
      {t:'Give every stock vendor your resale certificate (Wisconsin S-211).', href:'#/vendors'},
      'Put each membership\'s renewal date in the store calendar, and re-check its worth before it renews.'],
    proof:['Invoices showing the discount and the price paid','Membership receipts with a note of business use','Resale certificate on file with each stock vendor'],
    numbers:[['Amazon Business account','Free; business pricing and quantity discounts on many items'],
      ['Amazon Business Prime, 2026','Duo free with a personal Prime (sole owners); Essentials $179 a year (up to 5 users); Small $499 (up to 20)'],
      ['Business Prime extras, 2026','60% off QuickBooks Online Simple Start (check who qualifies and for how long), 70% off Gusto payroll for 12 months (new users)'],
      ['"2/10 net 30" early-pay discount','Like earning about 37% a year on the cash'],
      ['Wisconsin sales tax on stock with a resale certificate','$0 (5% state + most counties\' 0.5% otherwise)'],
      ['Membership dues','Trade groups and the chamber: deductible. Social, country and lunch clubs: not']],
    pro:'Your trade association (for bookstores, the ABA) lists member discounts on shipping, software and insurance. The SBDC can review your supplier terms for free.',
    deep:[
      {t:'Where small owners find discounts', table:[['Kind','Examples','Ties to write-offs'],
        ['Business accounts','Amazon Business, office supply business rewards, warehouse club business memberships','Write off what you paid; the fee is a business expense'],
        ['Trade and vendor discounts','Publisher and wholesaler discounts, first-order and show deals, quantity breaks','Lowers cost of goods sold, raises margin'],
        ['Payment terms','Early-pay discounts, net-30/60 terms','Interest-free credit; a discount for paying early'],
        ['Card cash back','Business credit cards','Treated as a price cut on what you bought, not income'],
        ['Memberships and associations','ABA, regional bookseller groups, chamber, buying groups','Dues deductible; often unlock shipping, software, insurance deals'],
        ['Software deals','Bundled offers (accounting, payroll, security) through business programs','The real price is what you pay after the promo ends']]},
      {t:'The membership math', p:['A membership pays when the yearly discount (plus shipping saved) beats the fee. A $179 plan needs about $3,580 of spending at a 5% discount to break even, before counting shipping. The fee is a write-off, so it really costs about 72% of the sticker price; the discount is a real dollar.']},
      {t:'Personal vs business', p:['A membership or card used for both: write off only the business share and keep a note of how you split it. Personal purchases on business accounts are not write-offs, even at a business price.']}],
    calc:'ripple:perks', links:[['Write-offs: what they really save','#/lesson/writeoffs'],['Vendors and contracts','#/lesson/contracts'],['Expenses','#/expenses']],
    sources:['https://business.amazon.com/en/business-prime','https://www.digitalcommerce360.com/2025/12/18/amazon-business-prime-expands-benefits-2026/',
      'https://www.irs.gov/publications/p334','https://www.law.cornell.edu/uscode/text/26/274','https://www.nerdwallet.com/credit-cards/learn/credit-card-rewards-taxable'],
    unsure:['Card cash back as a price cut follows IRS practice and court cases (sign-up bonuses can differ); not one IRS rule page.',
      'Perk prices change often; the Amazon figures were checked Dec 13, 2026.']}
  };
  const VOICE = {
    familyhire:['roscoe','I\'ve seen the kid "paid" for answering the phone at age four. The judge hadn\'t. Real work, real pay, real time sheets, and it holds.', 'augustus','My daughter shelved books at twelve. The Roth she opened that summer paid for her first house.'],
    familybreaks:['margot','A credit is a dollar. A deduction is a discount. Claim every credit first.', 'augustus','The year the baby came, I nearly forgot the childcare receipts. My accountant didn\'t.'],
    homeoffice:['roscoe','"Exclusively" is a big word. One guest bed and the whole thing\'s gone.', 'margot','Measure it, photograph it, and pick the method by the numbers, not by fear.'],
    familycar:['margot','The log is the deduction. Everything else is a story.', 'roscoe','Home to the store is a commute. Always was. I\'ve watched people argue otherwise. Briefly.'],
    ownerperks:['augustus','I never got rich on write-offs. I got comfortable on discounts and terms, asked for every single time.', 'margot','A discount saves the dollar. A write-off saves a quarter of it. Spend your hours accordingly.']
  };
  Object.keys(L).forEach(k => { L[k].id = k; L[k].checked = CHECKED; const v = VOICE[k]; if (v) L[k].mentor = {lead:v[0], say:v[1], add:v[2] ? {id:v[2], say:v[3]} : null}; D.lessons[k] = L[k]; });
  // point the older lessons at the new ones
  const link = (id, label, href) => { const l = D.lessons[id]; if (l && !(l.links || []).some(x => x[1] === href)) (l.links = l.links || []).push([label, href]); };
  link('writeoffs', 'Hiring your family', '#/lesson/familyhire');
  link('writeoffs', 'Home office', '#/lesson/homeoffice');
  link('writeoffs', 'A family car for the store', '#/lesson/familycar');
  link('writeoffs', 'Business discounts and perks', '#/lesson/ownerperks');
  link('hiring', 'Hiring your family', '#/lesson/familyhire');
  link('ownerhealth', 'Family tax breaks owners miss', '#/lesson/familybreaks');
  link('healthwriteoff', 'Hiring your family (spouse health plan)', '#/lesson/familyhire');
  link('ownerpay', 'Family tax breaks owners miss', '#/lesson/familybreaks');
  link('contracts', 'Business discounts and perks', '#/lesson/ownerperks');
  // "Learn this" on the screens where the money happens (loaded after the other learnAt files, so add, don't replace)
  const at = D.learnAt = D.learnAt || {};
  const add = (view, ids) => { at[view] = (at[view] || []).concat(ids.filter(id => !(at[view] || []).includes(id))); };
  add('expenses', ['ownerperks', 'familycar']);
  add('books', ['homeoffice', 'familyhire']);
  add('yearend', ['familyhire', 'familybreaks']);
  add('payroll', ['familyhire']);
  add('ripple', ['familyhire', 'ownerperks']);
  add('vendorsetup', ['ownerperks']);
})();
