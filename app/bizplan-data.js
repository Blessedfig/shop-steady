// Business plan builder (#/bizplan) and Your building (#/building): the fixed fields, what each reader looks for,
// the building's systems and checklists, the sources, and the lessons. Christian, Dec 20 2026: "a damn good business
// plan ... that I can put forward for an angel investor and a loan, that we can keep as a master one", and "a section in
// the app that goes over this building as well and informing it what's needed for it ... What are they looking for?"
//
// RULES
//   - Real, published sources only, checked on the linked page (CHECKED). Say when a rule is a rule of thumb.
//   - Examples are made up ("Sample Bookshop"). Never put a real owner's numbers in this file: the repo is public.
//   - Every section says what goes in it, why it helps the owner, and what each reader looks for (WHY RULE).
//   - Fixed fields, not an AI dump (data rule): each answer has one home. The nine short-plan answers on Get loan-ready
//     share their homes with the fields here (lr: the Get loan-ready id), so nothing is typed twice.
(function(){
  'use strict';
  const CHECKED = '2026-12-20';

  // ---------- sources: [id, finding, who, url, year, grade] ----------
  const SRC = {
    sbaplan:['A traditional plan has an executive summary, company description, market analysis, organization and management, products, marketing and sales, a funding request and financial projections. An established business shows 3 to 5 years of income statements, balance sheets and cash flow, plus a 5-year forecast with the first year by month or quarter, matching the funding request.','SBA, Write your business plan','https://www.sba.gov/business-guide/plan-your-business/write-your-business-plan','2026','official'],
    sop508:['Since October 1, 2026 (SBA SOP 50 10 8.1), buying a business you have not owned or worked in needs at least 10% of total project cost from the buyer. A seller note on standby or minority investors can cover at most half of that; veterans can use permitted outside sources for all of it through fiscal year 2027. The business\'s past earnings, not a forecast, must cover the payments 1.25 times. Rules are looser when an existing business buys another in the same line. Startups needed at least 10% under the earlier rulebook: ask your lender for today\'s rule.','Starfield & Smith, change of ownership under SOP 50 10 8.1','https://starfieldsmith.com/2026/09/best-practices-change-of-ownership-transactions-under-sop-50-10-8-1-what-sba-lenders-need-to-know/','2026','secondary'],
    sbasmall:['From March 1, 2026, SBA 7(a) small loans (up to $350,000) need debt service coverage of at least 1.10 and a review of the last two months of the business bank account. Since October 1, 2026 this small-loan path cannot be used to buy a business or buy out an owner.','SBA Procedural Notice 5000-876777','https://www.naggl.org/wp-content/uploads/2026/05/5000-876777.pdf','2026','official'],
    sba504:['SBA 504 building loans: the business must use at least 51% of an existing building (60% of new construction); usually 10% down, 15% for a business 2 years old or less or a special-purpose building, 20% if both; terms of 10, 20 or 25 years.','Nav, SBA 504 loan requirements (updated Aug 2026)','https://www.nav.com/business-financing-options/sba-504-loans/','2026','secondary'],
    brinck:['A meta-analysis found business planning helps small-firm performance, more for established firms than brand-new ones, and most when planning is combined with learning as you go.','Brinckmann, Grichnik & Kapsa, Journal of Business Venturing, 2010','https://ideas.repec.org/a/eee/jbvent/v25y2010i1p24-40.html','2010','research'],
    score5:['Angels look at five things: the team, a tested product with real traction, how hard it is to copy, a large market, and the financials (when cash flow turns positive, a fair valuation). About 95% of companies are run by their founders for years; angels look for the few with an exit plan and a path to $10 million in sales.','SCORE, Five factors angels look for','https://www.score.org/articles/five-factors-angels-look-investment-opportunity/','2026','expert'],
    wiltbank:['Across about 1,200 exited angel investments, angels made about 2.5 times their money on average over about 4 years, but under half of single investments made any money: a few big wins carry the rest.','Wiltbank (Kauffman-backed study), via Gust, 2012','https://gust.com/blog/angel-investors-do-make-money-data-shows-2-5x-returns-overall/','2012','research'],
    mainstreet:['Venture-style angels aim for roughly 10 times their money in 5 to 7 years from a few big wins. Everyday local investors usually want steadier payouts: revenue-share agreements, notes or bonds that pay as they go, at something like 10% to 30% a year.','Advisorpedia, Stop pitching unicorn dreams to Main Street capital','https://www.advisorpedia.com/strategists/stop-pitching-unicorn-dreams-to-main-street-capital','2026','expert'],
    rbf:['Revenue-based financing usually repays 1.2 to 3 times the money, taken as 1% to 15% of monthly revenue (some up to 25%). Funds that do this commercially often want $500,000 or more in yearly revenue, so a small store\'s version is usually a private deal with a local investor.','NerdWallet, Revenue-based financing (updated Mar 2026)','https://www.nerdwallet.com/business/loans/learn/revenue-based-financing','2026','expert'],
    secfam:['Money from friends, family or angels is a securities sale: it must be registered or fit an exemption, whatever the round is called. Tell family investors the downside plainly. Friends-and-family money is often $10,000 to $50,000; angel groups often put $200,000 to $400,000 into a deal.','U.S. SEC, SmallBiz Essentials: types of early-stage investors','https://www.sec.gov/resources-small-businesses/smallbiz-essentials-what-are-different-types-early-stage-investors','2026','official'],
    wicrowd:['Wisconsin\'s own crowdfunding exemption lets a Wisconsin business raise up to $1 million from the public (up to $2 million with an audit), only through a website registered with the state securities division, with money held in escrow.','Wisconsin DFI, Crowdfunding FAQ','https://dfi.wi.gov/Pages/Securities/Filings/CrowdfundingFAQ.aspx','2026','official'],
    honeycomb:['Community-investing sites close: Mainvest stopped in June 2024 and Honeycomb Credit announced it would close on December 3, 2026. About 64 crowdfunding portals were active.','Crowdfund Insider, Nov 16 2026','https://www.crowdfundinsider.com/?p=323420','2026','news'],
    pca:['A lender\'s property condition assessment walks the site, structure, roof and walls, heating, cooling, electrical and plumbing, interiors, and life safety and accessibility, and sorts costs into fix now, within a year, and reserves over about 12 years.','Rimkus, A complete guide to property condition assessments','https://rimkus.com/article/property-condition-assessment/','2026','expert'],
    nachi:['Typical life spans: asphalt shingles 20 to 30 years; modified bitumen flat roof 20, EPDM 15 to 25, built-up 30; boiler 40; gas furnace 15 to 25; central air 7 to 15; water heater 6 to 12; service panel 60; aluminum windows 15 to 20, vinyl 20 to 40; sump pump 7; smoke alarms under 10; concrete walks 40 to 50. Guidelines, not guarantees.','InterNACHI, Standard estimated life expectancy chart','https://www.nachi.org/life-expectancy.html','2026','expert'],
    ada44:['A small business (30 or fewer employees, or $1 million or less in revenue) can take a tax credit of half of what it spends removing access barriers, after the first $250, up to a $5,000 credit a year; any business can also deduct up to $15,000 a year of barrier removal.','ADA.gov, Tax incentives for businesses','https://www.ada.gov/resources/tax-incentives-businesses','2026','official'],
    epaaai:['Before a commercial property loan, lenders check for contamination (an environmental review; a Phase I site assessment under ASTM E1527-21 meets EPA\'s "all appropriate inquiries"), because a lender that forecloses can inherit cleanup costs.','U.S. EPA, Lender liability and all appropriate inquiries','https://www.epa.gov/system/files/documents/2023-01/Lender%20Liability%20with%20pub.pdf','2023','official']
  };
  const GRADE = {official:'Official rule', research:'Research', expert:'Expert guide', secondary:'Summary of a rule', news:'News'};

  // ---------- who reads it ----------
  const AUD = {
    lender:{t:'A loan', ic:'🏦', who:'Bank, credit union, SBA lender, WWBIC or a microlender',
      reads:'The ask and how it gets paid back, then the numbers. A loan officer has to write your loan up for a committee, so they want proof, not hope.',
      wants:['Cash flow that covers every payment with room to spare: about 1.25 times (SBA small loans: at least 1.10; buying your first business with an SBA 7(a) loan: at least 1.25 on past earnings)','Your own money in it: at least 10% for a new store or a purchase under SBA rules','Use of funds line by line, and a payback that comes from the store, not from luck','What backs the loan if things go wrong (collateral), and your personal guarantee','For SBA loans, every owner must be a U.S. citizen or U.S. national living mainly in the United States (since March 2026; a green card is no longer enough). Banks and credit unions set their own rules for loans that are not SBA loans.','Clean records: tax returns filed, bank statements that match the books, debts listed','A plan whose words and numbers say the same thing'],
      src:['sbaplan','sbasmall','sop508']},
    investor:{t:'An investor', ic:'🤝', who:'An angel, a local investor, or family and friends',
      reads:'The people, the proof that customers want it, and how and when they get their money back. An investor shares your risk, so they read the upside and the exit.',
      wants:['The team: why you, and what you have already done','Traction: real sales, repeat customers, growth you can show','What is hard to copy (your know-how, your systems, your place in town)','How big it can get, and what their money changes','The deal in plain words: what they get, how they get paid, and how they get out','Honest risks, and a fair price for their share'],
      honest:'Most angels look for companies that can grow ten times and be sold. A single bookstore rarely fits that, and saying so earns trust. Local investors and family usually fit better, with a revenue share or a note that pays back on a schedule. The app, a second store or a bigger concept may be the part an angel would look at.',
      src:['score5','wiltbank','mainstreet','rbf','secfam']},
    master:{t:'Master copy', ic:'📘', who:'You, your partner, a manager, or whoever takes over',
      reads:'Everything, kept current. The master copy is where every other version is cut from, and it is the store\'s hand-over book for the big picture.',
      wants:['Every section filled, dated and checked every three months','The real numbers from the books, not a guess','Your building, your people and your systems written down so someone else could run it'],
      src:['brinck']}
  };

  // ---------- the plan: sections, each with fixed fields ----------
  // aud: which versions show it. lr: the same answer as Get loan-ready's short plan (shared home). need: counts toward ready.
  // auto: the numbers and facts the app fills in by itself (bizplan.js AUTO).
  const SECTIONS = [
    {id:'summary', t:'Executive summary', ic:'⭐', aud:['lender','investor','master'],
      what:'One page that a busy reader could stop after: what the store is, what you want, why it works, and the key numbers.',
      why:'Written last, read first. Most readers decide here whether to read the rest.',
      look:{lender:'The ask, the payback and the coverage in the first paragraph.', investor:'Why this team, why now, and what their money changes.'},
      fields:[
        {id:'ask', lr:'ask', t:'The ask in one paragraph', q:'How much, for what, and how it gets paid back.', eg:'We are asking for $25,000 over 5 years to add a manga and games wall. It pays back from the extra sales: about $1,400 a month in gross profit against a $522 payment.', need:true},
        {id:'whynow', t:'Why now', q:'What changed that makes this the right time.', eg:'Manga sales grew 40% this year and we turn customers away when volumes are out of stock.'},
        {id:'goal3', t:'Where the store will be in 3 years', q:'One or two sentences you can be held to.', eg:'Sales of $240,000, a part-time clerk on every weekend, and the owner working 40 hours instead of 60.', need:true}],
      auto:['headline']},
    {id:'company', t:'The business', ic:'🏷️', aud:['lender','investor','master'],
      what:'What you sell, where, since when, who owns it, and the legal form.',
      why:'A reader who doesn\'t know your town needs the picture before the numbers make sense.',
      look:{lender:'Years open, legal form, owners and their shares (every 20% owner guarantees an SBA loan).', investor:'What the business is for, and what it could become.'},
      fields:[
        {id:'biz', lr:'biz', t:'The business', q:'What you sell, where, since when, who owns it.', eg:'An independent bookstore on Main Street since 2022, one owner, new and used books, manga and games.', need:true},
        {id:'mission', t:'What the store is for', q:'The reason it exists, in your words. One or two sentences.', eg:'A warm, walkable place where kids and adults in a small town can find any book, and be known by name.'},
        {id:'legal', t:'Owners and legal form', q:'Who owns what share, and the form (LLC, sole owner...). Leave the EIN for the printed copy.', eg:'Sample Bookshop LLC, single-member, owned 100% by the founder.', need:true}],
      auto:['identity']},
    {id:'products', t:'What you sell', ic:'📚', aud:['lender','investor','master'],
      what:'Your lines, what each earns, and what sets them apart.',
      why:'Margins by line show where the money really comes from, and which growth is worth borrowing for.',
      look:{lender:'Margins that fit the industry, and stock that sells (it backs the loan).', investor:'What customers come back for, and what you could add.'},
      fields:[
        {id:'lines', t:'Your lines and their margins', q:'Each line, its share of sales and what it keeps after cost.', eg:'New books 55% of sales, 42% margin; used books 15%, 70%; manga 20%, 40%; gifts and snacks 10%, 50%.', need:true},
        {id:'edge', t:'What sets you apart', q:'Why people buy here instead of online or at a big store.', eg:'We order any book in days, keep every volume of the series people collect, and know our regulars.'}],
      auto:['margin']},
    {id:'market', t:'Customers and market', ic:'🧭', aud:['lender','investor','master'],
      what:'Who buys, how many of them there are, who else sells to them, and the industry trend.',
      why:'Lenders rarely know the book business. One honest paragraph on the trend answers the question they won\'t ask out loud.',
      look:{lender:'A steady customer base and an industry that isn\'t shrinking under you.', investor:'A market big enough to grow into, and a reason you win it.'},
      fields:[
        {id:'customers', lr:'customers', t:'Customers', q:'Who buys, how often, and why they pick you.', eg:'Families and teens from three counties; manga readers come weekly for new volumes we keep in stock.', need:true},
        {id:'competition', lr:'market', t:'Competition and the trend', q:'Who else sells this, what you do they don\'t, and how the industry is doing.', eg:'The nearest bookstore is 45 minutes away; big-box stores carry 50 titles, we carry 900. Independent bookstores grew sales about 6% in 2024 (ABA).', need:true},
        {id:'reach', t:'How many people you can reach', q:'Your trade area: towns, people, schools, visitors.', eg:'About 30,000 people within 25 minutes, 6 school districts, summer lake traffic.'}],
      auto:['compare']},
    {id:'marketing', t:'Getting the word out', ic:'📣', aud:['lender','investor','master'],
      what:'How people find you, how you keep them, and what it costs.',
      why:'Sales growth in the projection has to come from somewhere you can name.',
      look:{lender:'Low, steady costs and repeat customers.', investor:'A way to grow that you have already tested.'},
      fields:[
        {id:'marketing', lr:'marketing', t:'How people find you', q:'Channels and what each costs.', eg:'Facebook and Instagram posts weekly, a rewards card, school book fairs, about $150 a month.', need:true},
        {id:'keep', t:'How you keep them', q:'What brings people back.', eg:'Rewards card, special orders in days, series kept in stock, events twice a month.'}],
      auto:[]},
    {id:'operations', t:'How it runs', ic:'⚙️', aud:['lender','master'],
      what:'Hours, suppliers, systems, and what keeps the store steady if you\'re out.',
      why:'A store that runs from written routines is a safer loan and an easier hand-over.',
      look:{lender:'Suppliers on good terms, written routines, a plan if the owner is sick.', investor:'Systems that would scale to a second location.'},
      fields:[
        {id:'ops', lr:'ops', t:'How it runs', q:'Hours, suppliers, systems, what keeps it steady if you\'re out.', eg:'Shopify POS, publishers direct and Faire; written opening and closing lists; a printed binder to run it without the owner.', need:true}],
      auto:['ops']},
    {id:'team', t:'Management and people', ic:'👥', aud:['lender','investor','master'],
      what:'Who runs it, what they know, who helps, and who steps in.',
      why:'Lenders lend to people and investors invest in them. Say what you have already done.',
      look:{lender:'Experience running this kind of store, and someone who can step in.', investor:'The founder\'s track record and what the team can\'t do yet.'},
      fields:[
        {id:'team', lr:'team', t:'Who runs it', q:'Who runs it and what they know.', eg:'Owner runs buying and books, 4 years in retail; a part-time clerk; free SBDC advice each year.', need:true},
        {id:'advisors', t:'Advisors and help', q:'Accountant, lawyer, mentors, SBDC, a board.', eg:'A local CPA does the taxes; the SBDC reviews the plan yearly.'},
        {id:'backup', t:'If the owner is out', q:'Who runs it for a week, a month, or for good.', eg:'The lead clerk has keys and the binder; the hand-over plan names who steps in.'}],
      auto:['people']},
    {id:'building', t:'Building and location', ic:'🏠', aud:['lender','investor','master'],
      what:'Where the store is, whether you own or rent, its size and condition, and what it will need.',
      why:'The building is often the biggest cost and the best collateral. A known roof date beats a surprise.',
      look:{lender:'Who owns it, what it\'s worth, what is owed, insurance, and repairs coming due.', investor:'A lease or ownership that protects the location, and any upside (rentals upstairs).'},
      fields:[
        {id:'place', t:'The location', q:'Street, foot traffic, parking, neighbors.', eg:'Corner of Main and 5th, two blocks from the courthouse, free street parking.'},
        {id:'bplan', t:'Plans for the building', q:'Repairs, changes or uses you plan, and how you will pay for them.', eg:'Roof in 2028 from savings; finish the back room as a reading nook this spring.'}],
      auto:['building']},
    {id:'funding', t:'Funding request', ic:'💵', aud:['lender','investor','master'],
      what:'How much, for what (line by line), the kind of money you want, and how it comes back.',
      why:'The request has to match the projection. Readers check that the money in, the spending and the payback add up.',
      look:{lender:'Use of funds with quotes, your own money in, the term, and what backs it.', investor:'What they get for it, and how and when they get their money back.'},
      fields:[
        {id:'use', lr:'use', t:'Use of the money', q:'Line by line: what you buy, what it costs.', eg:'Shelving $3,000; opening stock $18,000; signs $1,000; cushion $3,000.', need:true},
        {id:'ownin', t:'Your own money in', q:'What you put in yourself (cash, stock, equipment).', eg:'$5,000 cash from savings plus $4,000 of fixtures already owned.', need:true},
        {id:'deal', t:'The deal you offer an investor', q:'Share of profit, revenue share, a note, or a share of the business. Plain words.', eg:'5% of monthly sales until $37,500 is repaid (1.5 times $25,000), paid monthly, or a 5-year note at 8%.', aud:['investor','master'], needFor:['investor']},
        {id:'exit', t:'How they get their money back', q:'The schedule, and what happens if the store is sold or closes.', eg:'Paid from sales each month; if the store is sold, the rest is due at closing.', aud:['investor','master'], needFor:['investor']}],
      auto:['loan']},
    {id:'financials', t:'Financials and projections', ic:'📈', aud:['lender','investor','master'],
      what:'The last years from your books, and the next three years, the first one by month.',
      why:'Lenders lend on history; investors buy the future. Both check that the projection follows from the history.',
      look:{lender:'Debt service coverage of about 1.25 with the new loan, in the history and the first year.', investor:'When profit grows, and what drives it.'},
      fields:[
        {id:'assume', t:'What the projection assumes', q:'Why sales grow (or don\'t), and any new costs. Readers trust a modest, explained guess.', eg:'Sales +8% next year from the new wall, then +5%; a clerk for 10 more hours a week from year 2.', need:true}],
      auto:['history','projection']},
    {id:'risks', t:'Risks and plan B', ic:'🛟', aud:['lender','investor','master'],
      what:'What could go wrong, and what you would do.',
      why:'Readers trust owners who name their own risks. They will think of them anyway.',
      look:{lender:'A payment the store can still make in a bad year.', investor:'Risks you understand and a plan for each.'},
      fields:[
        {id:'risks', lr:'risks', t:'Risks and plan B', q:'What could go wrong, and what you\'d do.', eg:'If manga slows, the stock is returnable or sells used; the payment is under 10% of a slow month\'s sales.', need:true}],
      auto:['stress']},
    {id:'appendix', t:'What to attach', ic:'📎', aud:['lender','investor','master'],
      what:'The papers behind the plan.',
      why:'A complete folder on the first visit saves weeks of back and forth.',
      look:{lender:'Tax returns, statements, debts, the personal financial statement.', investor:'The same, plus the deal terms in writing from a lawyer.'},
      fields:[], auto:['attach']}
  ];

  // What to attach, per reader. [text, who needs it]
  const ATTACH = [
    ['Business tax returns, last 3 years (or since you opened)', ['lender','investor','master']],
    ['Personal tax returns, last 3 years, for every 20% owner', ['lender']],
    ['Profit and loss and balance sheet, this year to date', ['lender','investor','master']],
    ['Business bank statements, last 3 to 12 months', ['lender']],
    ['Debt schedule (the lender package prints one)', ['lender','master']],
    ['Personal financial statement (SBA Form 413 or the lender\'s own)', ['lender']],
    ['Quotes for what the money buys', ['lender','investor']],
    ['Lease, or deed and mortgage statement for the building', ['lender','investor','master']],
    ['Insurance declarations page', ['lender','master']],
    ['Articles of organization, operating agreement, licenses', ['lender','investor','master']],
    ['Résumé of each owner and manager', ['lender','investor']],
    ['The investment terms, written by a lawyer (a securities exemption applies)', ['investor']]
  ];

  // ---------- Your building ----------
  // Systems: [id, name, [low, high] typical years, what to note]. Life spans: InterNACHI (homes; commercial gear can differ).
  const SYSTEMS = [
    ['roof', 'Roof covering', [20, 30], 'Flat roofs: modified bitumen about 20 years, rubber (EPDM) 15 to 25, built-up 30; shingles 20 to 30.'],
    ['heat', 'Boiler or furnace', [15, 40], 'Boilers often last 40 years; gas furnaces 15 to 25. A yearly service keeps the warranty and your insurer happy.'],
    ['cool', 'Air conditioning', [7, 15], 'Window units count too, if the store depends on them.'],
    ['water', 'Water heater', [6, 12], 'Note the date on the label.'],
    ['electric', 'Electrical service panel', [40, 60], 'Old fuse boxes and panels some insurers won\'t cover are worth knowing about before they ask.'],
    ['plumbing', 'Water and drain pipes', [50, 80], 'Old galvanized steel supply pipe corrodes from the inside; copper and plastic last much longer.'],
    ['windows', 'Windows and storefront', [20, 40], 'Aluminum 15 to 20 years, vinyl 20 to 40, wood 30 or more with paint.'],
    ['masonry', 'Brick, mortar and sealant', [20, 30], 'Brick lasts a century; mortar joints need tuckpointing every few decades and sealants every few years.'],
    ['gutters', 'Gutters and downspouts', [20, 40], 'Water off the roof and away from the foundation protects the basement.'],
    ['sump', 'Sump pump', [5, 10], 'About 7 years. A backup pump or alarm is cheap insurance for a basement with stock in it.'],
    ['alarms', 'Smoke and CO alarms', [8, 10], 'Replace alarms by 10 years old; test monthly. Apartments upstairs need them in each unit.'],
    ['fire', 'Fire extinguishers, alarm panel, sprinklers', [1, 1], 'Inspected every year by a licensed company; tag dated.'],
    ['walks', 'Sidewalk and steps', [40, 50], 'Cracks and heaves are a trip claim waiting to happen; your town may require snow removal by a set time.'],
    ['access', 'Entrance access (step, door, restroom)', [0, 0], 'Not a life span: a list of barriers you could remove, with the tax credit below.']
  ];
  // What a building needs on a schedule. [when, task, why]
  const UPKEEP = [
    ['Every month', 'Test smoke and CO alarms; walk the roof drains and gutters after storms; check the basement for water.', 'Water and fire are the two things that end a store in a night.'],
    ['Every spring and fall', 'Roof and gutter check; clean gutters; look at mortar joints and sealants; service heating (fall) and cooling (spring).', 'Small fixes before a season are a fraction of the cost of the failure after it.'],
    ['Every year', 'Fire extinguisher inspection and tags; insurance review at replacement cost; property tax due dates on the calendar; update this page.', 'Insurers and lenders ask for these; replacement cost keeps a claim from coming up short.'],
    ['Every 3 to 5 years', 'A hired inspection of roof, heating and electrical; reset the reserve from what they find.', 'A professional read turns guesses into dates and dollars.']
  ];
  // What a lender asks when the building is part of the loan (buying it, refinancing it, or offering it as collateral).
  const LENDER_BUILDING = [
    ['Appraisal by the lender\'s appraiser', 'Sets the value the loan is measured against.'],
    ['Title search and title insurance', 'Shows who owns it and any liens.'],
    ['Environmental review (records search, or a Phase I site assessment)', 'A lender that takes the building back could inherit cleanup costs.', 'epaaai'],
    ['Property condition report, for larger loans', 'Repairs due now, within a year, and over about 12 years.', 'pca'],
    ['Insurance with the lender named on it', 'Proof the building is covered at replacement cost.'],
    ['Leases and rent roll for any apartments or tenants', 'Rental income can help cover the payment.'],
    ['How much of the building the business uses', 'SBA building loans need the business to use at least 51% of an existing building. A shop below and apartments above may not qualify: ask a Certified Development Company (CDC) in your state, and keep a bank or state-backed loan as the fallback.', 'sba504'],
    ['Down payment', 'SBA 504: usually 10%, 15% for a business 2 years old or less.', 'sba504']
  ];
  // What an investor asks about a building.
  const INVESTOR_BUILDING = [
    'Who owns the building, and is it held apart from the store (its own LLC)?',
    'What rent does the store pay, and could it stay if the building were sold?',
    'What upside does the building add (apartments, a second storefront, value growth)?',
    'What repairs are coming, and who pays for them?'
  ];
  // Money that can help with a building.
  const BUILDING_HELP = [
    ['Removing access barriers', 'Tax credit of up to $5,000 a year for small businesses, plus a deduction up to $15,000.', 'ada44'],
    ['Facade, Main Street and historic programs', 'Many towns and states have facade grants or historic tax credits; check Grants and programs.', null, '#/opps'],
    ['Repairs vs improvements on your taxes', 'Repairs are written off now; improvements are depreciated. Log each with its receipt.', null, '#/taxlog']
  ];

  // The tutorial (top card): step, what to do, where.
  const PATH = [
    {id:'planreaders', t:'Pick who it\'s for', do:'Pick a loan, an investor, or the master copy. The sections and what each reader looks for change with it.', go:'#bp-aud'},
    {id:'planreaders', t:'Let the app fill what it knows', do:'Read the gray "From your app" lines in each section. Fix anything wrong where it lives (the link beside it).', go:'#bp-sections'},
    {id:'planreaders', t:'Write the short answers', do:'Two or three sentences each. Start with the business, customers and how it runs. Leave the summary for last.', go:'#bp-sections'},
    {id:'buildingneeds', t:'Fill in your building', do:'Own or rent, the big systems and their dates. The plan\'s building section fills from it.', go:'#/building'},
    {id:'planreaders', t:'Set the projection', do:'Move the growth sliders to a modest, explained guess. Watch coverage stay above 1.25.', go:'#bp-proj'},
    {id:'investorfit', t:'If it\'s for an investor', do:'Write the deal in plain words and see what it would cost you next to a loan.', go:'#bp-deal', side:true},
    {id:'planreaders', t:'Print it', do:'Print or save as PDF. Attach the papers on the list. Date it, and come back every three months.', go:'#/bizplanprint'}
  ];

  // Evidence records for the evidence base (evidence-data.js reads rows, links and topic). Two sources are already records
  // from Get loan-ready (same page), so they keep those ids. [id, topic, claim, src, url, year, design, n, effect, grade, fit, seen, uses]
  const SAME = {brinck:'brinckmann2010', sbasmall:'sbasmall2026'};
  const RID = k => SAME[k] || 'bp_' + k;
  const G = {official:['official','direct','Official rule or guidance'], research:['some','partly','Study'], expert:['industry','partly','Expert guide'], secondary:['industry','direct','Summary of an official rule'], news:['industry','direct','News report']};
  const ROWS = Object.entries(SRC).filter(([k]) => !SAME[k]).map(([k, x]) => [RID(k), 'bizplan', x[0], x[1], x[2], +x[3], G[x[4]][2], 'n/a', 'See the claim', G[x[4]][0], G[x[4]][1], 'page, Dec 20 2026', 'screen:bizplan']);
  const LINKS = {
    'lesson:planreaders':{kind:'research', ids:['sbaplan','sbasmall','sop508','brinck'].map(RID), note:'What goes in a plan is SBA\'s own guidance; coverage and equity rules are SBA minimums, and each lender sets its own.'},
    'lesson:investorfit':{kind:'research', ids:['score5','wiltbank','mainstreet','rbf','secfam','wicrowd','honeycomb'].map(RID), note:'Angel returns come from one large study of exits; local-investor return ranges are expert estimates. Not legal advice.'},
    'lesson:buildingneeds':{kind:'research', ids:['nachi','pca','sba504','epaaai','ada44'].map(RID), note:'Life spans are typical ranges for homes from a home-inspector association; your inspector\'s read wins.'}
  };
  window.SSBizPlanData = {rows:ROWS, links:LINKS, topic:{bizplan:{n:ROWS.length + 2, t:'Business plans, investors and buildings', report:'business-plan/research-lenders-angels.md', checked:CHECKED}}, checked:CHECKED, src:SRC, grade:GRADE, aud:AUD, sections:SECTIONS, attach:ATTACH,
    systems:SYSTEMS, upkeep:UPKEEP, lenderBuilding:LENDER_BUILDING, investorBuilding:INVESTOR_BUILDING, buildingHelp:BUILDING_HELP, path:PATH};
})();

// ---------- the lessons, their simple steps, the "?" help and Learn this ----------
(function(){
  const A = window.SSApp, B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-20', P = window.SSBizPlanData, S = id => P.src[id];
  if (!B.chapters.some(c => c[0] === 'bizplan')) B.chapters.push(['bizplan', 'Your business plan and building', 'What lenders and investors read in a plan, which money fits a store like yours, and what your building needs.']);
  const ev = ids => ids.map(id => [S(id)[0], S(id)[1], S(id)[2], ['official','research'].includes(S(id)[4]) ? 'strong' : 'some']);
  const L = {
    planreaders: {ch:'bizplan', ic:'📘', t:'Who reads your plan, and what they look for', min:5, who:'owner',
      now:'The same store gets written up three ways: for a loan officer, for an investor, and for you. Same facts, different first page.',
      tip:'Lenders read the payback; investors read the upside; you read the plan to run the store. Write the master once and cut the others from it.',
      short:['A loan officer wants to know the store can make every payment, even in a slow year, and that something backs the loan if it can\'t. They read the ask, the coverage (cash flow over payments, about 1.25), your own money in, and whether your words and numbers agree.',
        'An investor shares your risk, so they read the team, the proof customers want it, how big it can get, and how they get their money back. The master copy holds everything, dated, so a manager or a buyer could pick it up. Planning helps small firms most when you keep learning and updating it, not when it sits in a drawer.'],
      steps:[{t:'Open Business plan and pick who it\'s for.', href:'#/bizplan'},
        'Read "What they look for" at the top. That list is your checklist.',
        'Fill the short answers, two or three sentences each. Summary last.',
        'Check the projection keeps coverage at 1.25 or more.',
        {t:'Print it and attach the papers on the list.', href:'#/bizplanprint'},
        'Put a date on it, and come back every three months.'],
      numbers:[['SBA plan for an established business','3 to 5 years of history; 5-year forecast, first year by month or quarter'],['Coverage most lenders want','About 1.25 (SBA small loans: at least 1.10; buying your first business with an SBA 7(a) loan: at least 1.25 on past earnings)'],['Your own money in, new store or purchase (SBA)','At least 10% of the project']],
      roles:{owner:'Keep the master copy current. When a lender or investor asks, you print their version in a minute instead of writing it in a panic.'},
      deep:[{t:'Lender vs investor, side by side', table:[['','Lender','Investor'],['Reads first','The ask and the payback','The team and the traction'],['Wants','Every payment covered, about 1.25','A big return from the few winners'],['Protects itself with','Collateral and your guarantee','A share, a revenue share or a note'],['Gets back','The loan plus interest','A share of profit, sales or a sale']]},
        {t:'Why the numbers must agree with the words', p:['If the summary says sales grow 20% and the projection shows 5%, the reader stops trusting both. The app writes the numbers from your books into every version, so you only write the words.']},
        {t:'A plan is a tool, not a test', p:['Research on many small firms finds planning helps, more for established firms than brand-new ones, and most when owners keep updating it as they learn. The master copy and its three-month check are there for that.']}],
      ev:ev(['sbaplan','sbasmall','sop508','brinck']),
      links:[['Business plan','#/bizplan'],['Get loan-ready','#/loanready'],['Your building','#/building']],
      sources:[S('sbaplan')[2], S('sbasmall')[2], S('sop508')[2], S('brinck')[2]],
      unsure:['Each lender sets its own coverage target and document list; theirs wins over this lesson.']},

    investorfit: {ch:'bizplan', ic:'🤝', t:'Angels, local investors and family money: what fits a store', min:5, who:'owner',
      now:'"Angel investor" sounds like the answer to every money problem. For most single stores it isn\'t, and knowing why points you to the money that is.',
      tip:'Angels hunt for the rare company that grows ten times. A steady store fits a loan, a revenue share or a note better than selling a slice of it.',
      short:['Angels spread their money over many young companies because most lose money and a few big wins pay for the rest. Across about 1,200 exits, they made about 2.5 times their money on average, but under half of single investments made anything. So they look for companies that could reach $10 million in sales and be sold.',
        'A bookstore with steady profit is a different deal. Local investors and family often want steady payouts instead: a share of monthly sales until they get back an agreed multiple, or a note with interest. Any of these is a securities sale with rules, so a lawyer writes the terms. If something you built could grow far beyond one store (like this app or a chain), that part is where an angel might look.'],
      steps:[{t:'Open Business plan and pick "An investor".', href:'#/bizplan'},
        'Read "Honest fit" at the top before you call anyone.',
        'In Funding request, write the deal in plain words: what they get, how and when they get paid.',
        'Compare its cost with a loan on the same screen.',
        'Talk to a lawyer before taking anyone\'s money, family included.'],
      numbers:[['Angel returns across ~1,200 exits','About 2.5 times, over about 4 years; under half made money'],['Typical friends-and-family money (SEC)','$10,000 to $50,000'],['Typical angel-group deal (SEC)','$200,000 to $400,000'],['Revenue share, published ranges','Repay 1.2 to 3 times, from 1% to 15% of monthly sales'],['Wisconsin crowdfunding exemption','Up to $1 million ($2 million with an audit)']],
      roles:{owner:'Count the cost: a revenue share of 1.5 times over 3 years is about the price of an expensive loan, with no collateral; a 20% share of the store costs 20% of the profit for as long as it lasts.'},
      deep:[{t:'Ways outside money can come in', table:[['Kind','They get','Good for'],['Loan or note','Interest on a schedule','Steady stores; you keep all of it'],['Revenue share','A % of sales until a set multiple','Seasonal stores; payments shrink in slow months'],['Equity (a share)','Part of the profit and of any sale','Fast growth, a new concept, or a partner who works in it'],['Community raise','A note or share sold to many locals','Stores with a loyal town behind them']]},
        {t:'Community investing is real, but platforms come and go', p:['Mainvest stopped in 2024 and Honeycomb Credit announced it would close in December 2026. Wisconsin has its own crowdfunding exemption through state-registered websites. Check that a platform is open and registered before you plan around it.']},
        {t:'Family money is still investor money', p:['The SEC says money from friends and family has to fit a securities exemption like any other, and that you should tell them the downside plainly. A written note with a schedule protects the relationship as much as the money.']}],
      ev:ev(['score5','wiltbank','mainstreet','rbf','secfam','wicrowd','honeycomb']),
      links:[['Business plan','#/bizplan'],['Get loan-ready','#/loanready']],
      sources:[S('score5')[2], S('wiltbank')[2], S('mainstreet')[2], S('rbf')[2], S('secfam')[2], S('wicrowd')[2], S('honeycomb')[2]],
      unsure:['Investor return expectations vary a lot; the 10% to 30% a year for local investors is an expert estimate, not a survey.', 'This is not legal advice: any investment needs a lawyer and the right exemption.']},

    buildingneeds: {ch:'bizplan', ic:'🏠', t:'What your building needs, and what a lender checks', min:5, who:'owner',
      now:'A roof doesn\'t fail on a schedule you pick. Write down the dates of the big things, and a $20,000 surprise turns into a $150 a month line.',
      tip:'List each big system with the year it was done and its typical life. Divide the replacement cost by the years left: that is what to set aside each month.',
      short:['Every building has a few big parts that wear out: the roof, heating and cooling, the water heater, the electrical panel, pipes, windows and mortar. Each has a typical life (a flat roof about 20 years, a water heater 6 to 12). If you know when each was last done, you know roughly when each comes due, and you can save for it instead of borrowing in a hurry.',
        'When the building is part of a loan, the lender checks the same things: an appraisal, title, an environmental review, insurance at replacement cost, and for bigger loans a property condition report that sorts repairs into now, this year, and the next 12 years. SBA building loans need the business to use at least 51% of the building, with about 10% down (15% for a business 2 years old or less). With apartments upstairs, the rentals may count against that 51%, so ask a CDC before you plan around a 504.'],
      steps:[{t:'Open Your building.', href:'#/building'},
        'Pick own or rent, and fill in size, value, taxes and insurance.',
        'For each system, type the year it was last done and what it would cost to replace. Leave a guess blank rather than invent one.',
        'Read "Coming due" and the monthly set-aside.',
        'Tick the upkeep you already do; put the rest on the calendar.',
        'Every 3 to 5 years, have a pro inspect and update the dates.'],
      numbers:[['Flat roof (modified bitumen / EPDM)','About 20 / 15 to 25 years'],['Water heater','6 to 12 years'],['Boiler / gas furnace','About 40 / 15 to 25 years'],['SBA 504: business must use','51% of an existing building'],['Access tax credit, small business','Up to $5,000 a year']],
      roles:{owner:'Renting? You still need the list: the lease says who fixes what, and a landlord\'s roof problem becomes your soaked stock.'},
      deep:[{t:'A worked example', p:['A flat roof done in 2010 with a 20-year life comes due around 2030. A $24,000 replacement with 4 years left is $500 a month to set aside. Two more items like that and the building quietly costs $1,000 a month you never see on a bill. The reserve line puts it in front of you, and in the plan.']},
        {t:'What a lender\'s inspector walks', p:['Site and paving, structure, roof and walls, heating, cooling, electrical, plumbing, interiors, and life safety and accessibility (alarms, exits, ADA). Costs come out in three piles: fix now, fix within a year, and reserves over about 12 years.']},
        {t:'Apartments upstairs', p:['Rental units add income a lender can count, and duties: smoke and CO alarms in each unit, leases or booking records, and their own insurance lines. Keep their costs apart from the store\'s.']}],
      ev:ev(['nachi','pca','sba504','epaaai','ada44']),
      links:[['Your building','#/building'],['Your space','#/space'],['Business plan','#/bizplan']],
      sources:[S('nachi')[2], S('pca')[2], S('sba504')[2], S('epaaai')[2], S('ada44')[2]],
      unsure:['Life spans are typical ranges for homes from a home-inspector association; commercial gear and Wisconsin winters can differ. Your inspector\'s read wins.']}
  };
  Object.entries(L).forEach(([k, l]) => {
    l.id = k; l.checked = CHECKED;
    if (!l.gem && l.tip){ const g = l.tip.match(/^.*?[.!?](\s|$)/); l.gem = (g ? g[0] : l.tip).trim(); }
    if (l.ev && l.ev.length) l.deep.push({t:'The research behind it', list:l.ev.map(([f, who]) => f + ' (' + who + ')')});
    B.lessons[k] = l;
  });
  window.SSBackroomLearn = Object.assign(window.SSBackroomLearn || {}, {
    'lesson:planreaders':{exec:['Lenders read the payback; investors read the upside.','Write the master copy once; print each version from it.','Coverage about 1.25 with the new loan.','Words and numbers must agree.'],
      simple:[{t:'Open Business plan.'},{t:'Pick who it is for.'},{t:'Fill the short answers.'},{t:'Check coverage.'},{t:'Print it.'}]},
    'lesson:investorfit':{exec:['Angels want rare 10x companies; one store rarely fits.','Local and family investors fit revenue shares and notes.','Any investment is a securities sale: use a lawyer.','Compare the deal\'s cost with a loan.'],
      simple:[{t:'Pick An investor.'},{t:'Read Honest fit.'},{t:'Write the deal.'},{t:'Compare it with a loan.'},{t:'See a lawyer.'}]},
    'lesson:buildingneeds':{exec:['List each big system, its year and its typical life.','Cost ÷ years left = the monthly set-aside.','A lender checks appraisal, title, environment, insurance, condition.','SBA building loans: business uses 51%, about 10% down.'],
      simple:[{t:'Open Your building.'},{t:'Fill in own or rent.'},{t:'Type each system\'s year.'},{t:'Read Coming due.'},{t:'Save the monthly amount.'}]}
  });
  // Cold opens (scripted; stills pending in sitcom-data.js PENDING until drawn and QA-checked). Each shows the lesson's one step (PURPOSE RULE).
  const SC = window.SSSitcomData;
  if (SC) Object.assign(SC.SCENES, {
    'lesson:planreaders':{ep:'Two Copies', trope:'The mix-up', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-planreaders-1',
        feel:{margot:'amused: behind her desk, holding up two printed plans side by side, one green cover, one gold', walt:'sheepish: standing, hand on the back of his neck'},
        say:[['margot','You brought me the investor copy, Walt. It opens with your dream.', 30], ['walt','The bank copy opens with the payment. Same store!', 72]],
        numbers:{head:'Coverage a lender looks for: cash flow for each $1 of payments.', unit:'x',
          rows:[['good','Most banks and credit unions',1.25],['bad','SBA small-loan floor',1.1]],
          note:'Rules of thumb and SBA\'s floor for 7(a) small loans (from March 2026).'},
        learn:'Pick the reader first: the payback for a lender, the upside for an investor.', step:1}]},
    'lesson:investorfit':{ep:'The Angel', trope:'The rich stranger', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-investorfit-1',
        feel:{augustus:'deadpan: in wingback R by the globe, glass in hand, holding up ten fingers', june:'eager: in wingback L, tablet on her knee showing a store sales chart'},
        say:[['june','An angel could fund the whole back room!', 30], ['augustus','Angels want ten times their money. Your back room wants rent.', 72]],
        numbers:{head:'What angels made across about 1,200 exits.', unit:'x',
          rows:[['good','Average, about 4 years',2.5],['bad','A typical single investment',0.9]],
          note:'Wiltbank study: under half of single investments made money; a few big wins carry the average.'},
        learn:'For a steady store, offer a revenue share or a note, and see a lawyer.', step:3}]},
    'lesson:buildingneeds':{ep:'Drip', trope:'The leak', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-buildingneeds-1',
        feel:{walt:'alarmed: in the store, holding a bucket under a ceiling drip over the bookshelves', sam:'helpful: on a step stool, holding a clipboard with a list of years'},
        say:[['sam','Roof, 2008. Water heater, 2016. Boiler, nobody knows.', 30], ['walt','Then nobody knows is next on the list, Sam.', 72]],
        numbers:{head:'A $24,000 roof with 4 years left: pay it at once, or a little each month.',
          rows:[['bad','All at once, when it fails',24000],['good','Set aside each month',500]],
          note:'Example: $24,000 ÷ 48 months. Typical flat-roof life is about 20 years (InterNACHI).'},
        learn:'Write the year each big system was done. Cost ÷ years left = the monthly set-aside.', step:3}]}
  });
  B.learnAt = Object.assign(B.learnAt || {}, {bizplan:['planreaders','investorfit','buildingneeds','loanmeeting','dscr'], bizplanprint:['planreaders'], building:['buildingneeds','planreaders']});
  const HELP = {
    bizplan:'Pick who the plan is for: a loan, an investor, or your master copy. Each section says what goes in it, why, and what that reader looks for; the gray lines come from your books and store facts. Print it when it\'s ready.',
    bizplanprint:'Your business plan, laid out to print or save as a PDF, for the reader you picked. Blanks say "to follow" so nothing looks finished that isn\'t.',
    building:'Your building: own or rent, its size and costs, each big system with its age and typical life, what is coming due and what to set aside each month, plus what a lender or investor will ask.'
  };
  const add = () => { if (A && A.addScreenTips) A.addScreenTips(HELP); };
  if (A && A.afterAll) A.afterAll(add); else add();
})();
