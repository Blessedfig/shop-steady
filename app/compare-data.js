// "How you compare" benchmarks (Christian, Dec 5 2026: "I have nothing to compare to on Shopify").
// Public numbers only, each checked on its source page on CHECKED. The owner's own numbers never leave the app and
// never go on the public website; the Downtown Stube marketing site may only use anonymous, all-store claims.
//
// Rules for adding a benchmark:
//   - A real, public source with a link, a data year and the exact figure from the page. No invented numbers.
//   - types: which kinds of business it fits (D.BUSINESS_TYPES ids: bookstore, retail, cafe, services, rental) and
//     how close the match is for each: close (same kind of business), partial (a wider group it belongs to),
//     loose (only a rough guide). The screen shows the match word and the "why" on every comparison.
//   - region: 'US', a state ('WI'), or 'WI/Langlade' for a county. The screen prefers the nearest region.
//   - stat: 'typical' (median or "typical respondent"), 'mean' (an average; a few big earners or big losers pull it),
//     or 'share'.
//   - A metric with no checked public benchmark shows the store against itself last year, and the owner can add
//     their own trade group's figure (for example from an ABA ABACUS report), which is marked "added by you".
window.SSCompareData = (function(){
  const CHECKED = '2026-12-05';
  const ABA18 = {src:'American Booksellers Association, Highlights from the ABACUS-18 report', url:'https://bookweb.org/node/574653', year:2018};
  const ABA24 = {src:'American Booksellers Association, 2025 Annual Report (ABACUS results)', url:'https://www.bookweb.org/sites/default/files/diy/ABA-2025AnnualReport-Final.pdf', year:2024};
  const IRS = {src:'IRS Statistics of Income, Nonfarm Sole Proprietorships, Tax Year 2022 (Table 1)', url:'https://www.irs.gov/pub/irs-soi/soi-a-insp-id2502.pdf', year:2022};

  // What can be compared. dir: which way is better (1 higher, -1 lower, 0 neither). fmt: money, pct, x, n.
  const METRICS = {
    sales:   {t:'Sales for the year', fmt:'money', dir:1, what:'Everything rung up, after discounts, before sales tax.'},
    growth:  {t:'Sales growth', fmt:'pct', dir:1, what:'This year\'s sales against last year\'s.'},
    gm:      {t:'Gross margin', fmt:'pct', dir:1, what:'What\'s left of each sale after paying for the item itself.'},
    net:     {t:'Profit as a share of sales', fmt:'pct', dir:1, what:'Profit before income tax, divided by sales.'},
    profit:  {t:'Profit for the year', fmt:'money', dir:1, what:'Sales minus cost of goods and every business cost (Schedule C line 31).'},
    payroll: {t:'Payroll as a share of sales', fmt:'pct', dir:0, what:'Wages and payroll taxes for employees, divided by sales. Owner draws are not payroll.'},
    sqft:    {t:'Sales per square foot', fmt:'money', dir:1, what:'Sales divided by the selling floor.'},
    turns:   {t:'Inventory turns', fmt:'x', dir:1, what:'Cost of goods sold divided by the average stock on hand at cost. How many times a year the shelf sells through.'},
    avgsale: {t:'Average sale', fmt:'money', dir:1, what:'Sales divided by the number of receipts.'},
    shelf:   {t:'Sales per foot of shelf', fmt:'money', dir:1, what:'A section\'s yearly sales divided by the feet of shelf it takes up. Shows which sections earn their space.'},
    occ:     {t:'Rental occupancy', fmt:'pct', dir:1, what:'Nights booked divided by nights the unit was open for booking.'},
    adr:     {t:'Average nightly rate', fmt:'money', dir:1, what:'Rent per booked night, before the platform fee.'},
    income:  {t:'Household income', fmt:'money', dir:1, what:'Business profit plus rental profit, as a one-earner household.'}
  };

  const BENCH = [
    // ---------- bookstores ----------
    Object.assign({id:'aba-gm', n:300, kind:'trade survey', metric:'gm', v:46.6, stat:'typical', region:'US', types:{bookstore:'close'},
      label:'Typical independent bookstore (the most profitable stores: 46.9%)',
      why:'Over 300 U.S. independent bookstores that took part. Stores that join a benchmarking study tend to be better run than average, and this is 2018 data.'}, ABA18),
    Object.assign({id:'aba-payroll', n:300, kind:'trade survey', metric:'payroll', v:24.0, stat:'typical', region:'US', types:{bookstore:'close'},
      label:'Typical independent bookstore',
      why:'Same 2018 study. A store run by its owner alone has almost no payroll, so a low number here is normal for you, not a win or a loss.'}, ABA18),
    Object.assign({id:'aba-net', n:504, kind:'trade survey', metric:'net', v:1.3, stat:'typical', region:'US', types:{bookstore:'close'},
      label:'Independent bookstores, net profit margin (up from 0.6% the year before)',
      why:'504 bookstore companies, 2024 data. Most of those stores pay a manager and staff; an owner-run store\'s profit also has to pay the owner, so expect yours to look higher.'}, ABA24),
    Object.assign({id:'aba-growth', n:504, kind:'trade survey', metric:'growth', v:5.8, stat:'typical', region:'US', types:{bookstore:'close'},
      label:'Independent bookstore sales growth, 2024 over 2023',
      why:'All ABACUS stores together. In ABA\'s survey of 2025 sales, 73% of stores said sales were up, most of them by 6% to 20%.'}, ABA24),
    {id:'census-nonemp-books', n:8109, kind:'government count', metric:'sales', v:41901, stat:'mean', region:'US', types:{bookstore:'close'}, year:2018,
      label:'Average bookstore with no employees (8,109 of them)',
      why:'Bookstores run by the owner alone, from the Census Bureau\'s Nonemployer Statistics. An average, so a few bigger stores pull it up.',
      src:'U.S. Census Bureau, "Don\'t turn the page on bookstores" (Nonemployer Statistics)', url:'https://census.gov/library/stories/2021/12/do-not-turn-the-page-on-bookstores.html'},
    // ---------- one-owner businesses (IRS, everyone who files a Schedule C, losses included) ----------
    Object.assign({id:'irs-books-sales', n:134848, kind:'tax returns', metric:'sales', v:63520, stat:'mean', region:'US', types:{bookstore:'partial'},
      label:'One-owner sporting goods, hobby, book and music shops (134,848 returns)',
      why:'Every Schedule C filed by this group, side businesses included. Computed: $8.57 billion of receipts divided by 134,848 returns.'}, IRS),
    Object.assign({id:'irs-books-profit', n:134848, kind:'tax returns', metric:'profit', v:3183, stat:'mean', region:'US', types:{bookstore:'partial'},
      label:'One-owner sporting goods, hobby, book and music shops',
      why:'Profit after losses: $429 million across 134,848 returns. Many are part-time or losing money, which pulls the average down.'}, IRS),
    Object.assign({id:'irs-retail-sales', n:2402646, kind:'tax returns', metric:'sales', v:88170, stat:'mean', region:'US', types:{retail:'partial', bookstore:'loose'},
      label:'All one-owner retail (2.4 million returns)',
      why:'Every kind of shop, from car parts to online sellers. Computed: $211.8 billion of receipts divided by 2,402,646 returns.'}, IRS),
    Object.assign({id:'irs-retail-profit', n:2402646, kind:'tax returns', metric:'profit', v:5598, stat:'mean', region:'US', types:{retail:'partial', bookstore:'loose'},
      label:'All one-owner retail',
      why:'$13.5 billion of profit after losses, across 2,402,646 returns.'}, IRS),
    Object.assign({id:'irs-misc-sales', n:902190, kind:'tax returns', metric:'sales', v:50028, stat:'mean', region:'US', types:{retail:'close'},
      label:'One-owner miscellaneous shops: gift, florist, used goods, office supply and more (902,190 returns)',
      why:'The group most small gift and specialty shops fall in.'}, IRS),
    Object.assign({id:'irs-misc-profit', n:902190, kind:'tax returns', metric:'profit', v:5444, stat:'mean', region:'US', types:{retail:'close'},
      label:'One-owner miscellaneous shops',
      why:'$4.9 billion of profit after losses, across 902,190 returns.'}, IRS),
    Object.assign({id:'irs-all-sales', n:30983810, kind:'tax returns', metric:'sales', v:67156, stat:'mean', region:'US', types:{cafe:'loose', services:'loose'},
      label:'Every one-owner business in the U.S. (31.0 million returns)',
      why:'No closer public group is loaded for this kind of business yet. 71% of these returns showed a profit.'}, IRS),
    Object.assign({id:'irs-all-profit', n:30983810, kind:'tax returns', metric:'profit', v:13254, stat:'mean', region:'US', types:{cafe:'loose', services:'loose'},
      label:'Every one-owner business in the U.S.',
      why:'$410.7 billion of profit after losses, across 30,983,810 returns.'}, IRS),
    Object.assign({id:'irs-rent-profit', n:1531906, kind:'tax returns', metric:'rentprofit', v:24053, stat:'mean', region:'US', types:{rental:'loose'},
      label:'One-owner real estate, rental and leasing businesses (1.5 million returns)',
      why:'Includes agents and big landlords, not just a unit or two above a store. A rough guide only.'}, IRS),
    {id:'bn-sqft', n:627, kind:'company filing', metric:'sqft', v:220, stat:'mean', region:'US', types:{bookstore:'loose'}, year:2019,
      label:'Barnes & Noble superstores (627 stores, about 26,000 sq ft each)',
      why:'Computed: $3.6 billion of sales over 16.4 million square feet in fiscal 2019. Includes online and café sales and huge stores, so it is only a rough guide for a small shop. No free public figure exists for independent bookstores.',
      src:'Barnes & Noble Form 10-K, fiscal 2019 (stores and square feet) and Retail Dive (sales)', url:'https://www.sec.gov/Archives/edgar/data/890491/000119312519176078/d703316d10k.htm'},
    // ---------- short-term rentals ----------
    {id:'airdna-us-occ', n:null, kind:'market data', metric:'occ', v:56.9, stat:'mean', region:'US', types:{rental:'partial'}, year:2025,
      label:'All U.S. short-term rentals, full year', why:'Cities and beaches are in this average; small inland towns usually run lower.',
      src:'AirDNA, U.S. short-term rental review, December 2025', url:'https://www.airdna.co/blog/us-review-december-2025'},
    {id:'airdna-shawano-occ', n:96, kind:'market data', metric:'occ', v:40, stat:'mean', region:'WI', types:{rental:'partial'}, year:'undated page, seen Dec 2026', near:'Shawano, WI',
      label:'Shawano, Wisconsin (96 listings)', why:'The nearest town with a public AirDNA page. Shawano has lakes and more tourists, so expect a smaller town to run lower.',
      src:'AirDNA, Shawano market overview', url:'https://www.airdna.co/vacation-rental-data/app/us/wisconsin/shawano/overview'},
    {id:'airdna-shawano-adr', n:96, kind:'market data', metric:'adr', v:231.30, stat:'mean', region:'WI', types:{rental:'partial'}, year:'undated page, seen Dec 2026', near:'Shawano, WI',
      label:'Shawano, Wisconsin, average daily rate', why:'Many Shawano listings are whole lake houses that sleep more people than an apartment.',
      src:'AirDNA, Shawano market overview', url:'https://www.airdna.co/vacation-rental-data/app/us/wisconsin/shawano/overview'}
  ];

  // Household income, before tax. Percentiles: CPS ASEC 2025 (2024 incomes), via DQYDJ. Medians by place below.
  const INCOME = {
    pct:[[10,19889],[20,34476],[25,41401],[30,49448],[40,65056],[50,83592],[60,105411],[70,135020],[75,153000],[80,175696],[90,251036],[95,335575],[99,659060]],
    pctSrc:{src:'DQYDJ, household income percentiles (Census CPS ASEC 2025, 2024 incomes, via IPUMS)', url:'https://dqydj.com/2025-average-median-top-household-income-percentiles/', year:2024},
    medians:[
      {region:'US', t:'United States', v:87460, year:2025, src:'U.S. Census Bureau, Income in the United States: 2025 (P60-289)', url:'https://www.census.gov/library/publications/2026/demo/p60-289.html'},
      {region:'WI', t:'Wisconsin', v:77485, year:'2020-2024', src:'U.S. Census Bureau QuickFacts, Wisconsin (American Community Survey)', url:'https://www.census.gov/quickfacts/WI'},
      {region:'WI/Langlade', t:'Langlade County, WI', v:55878, year:2024, src:'Data USA, Langlade County (American Community Survey, ±$3,624)', url:'https://datausa.io/profile/geo/langlade-county-wi'}
    ]
  };
  // Places the region pickers offer (add a county with its median above).
  const PLACES = {states:{US:'Whole country', WI:'Wisconsin'}, counties:{'WI/Langlade':'Langlade County, WI'}};

  // One thing to try when you're behind (or a note when a low number is fine). Keyed by metric.
  const TRY = {
    shelf:'Shrink the section that earns least per foot by one shelf and give it to the one that earns most, then compare in a month.',
    gm:'Buy more from the publisher directly (often 46% to 50% off) instead of retail or marked-up wholesale, and price special orders to your margin target.',
    net:'Find the biggest cost line on your Tax year screen and ask one question about it: can it be cut, shared or turned into a write-off?',
    profit:'Start with margin, then the biggest cost. A point of margin on your sales is often worth more than a month of savings elsewhere.',
    sales:'Pick one thing that brings people in more often (a weekly event, a preorder list, a kids\' story time) and run it for a month as a Trial.',
    growth:'Look at what grew and what fell on the Weekly summary. Feed what grew, and ask regulars what they wish you carried.',
    sqft:'Walk the floor: which shelves sell least for their space? Shrink them and give the room to what sells.',
    turns:'Return or mark down what hasn\'t sold in a year, and reorder smaller and more often with Keep in stock.',
    avgsale:'Put add-ons by the register (bookmarks, the next volume in a series) and suggest one at checkout.',
    occ:'Open more nights for booking, add photos of the town and the store downstairs, and price weeknights lower.',
    adr:'Raise the rate on weekends and event dates first; keep weeknights as they are.',
    payroll:'A low number is normal while you run the store alone. Before hiring, look at Hire someone you can trust and the hidden effects of a raise.'
  };
  // How long businesses last (for the outlook). BLS Business Employment Dynamics, establishments born March 2013.
  const SURVIVAL = {src:'U.S. Bureau of Labor Statistics, The Economics Daily (Business Employment Dynamics), 2024', url:'https://www.bls.gov/opub/ted/2024/34-7-percent-of-business-establishments-born-in-2013-were-still-operating-in-2023.htm',
    retail:{y1:84.2, y5:58.3, y10:41.7}, all:{y1:79.6, y5:50.6, y10:34.7}, cohort:2013};
  // What an hour of work pays nearby (for "what you pay yourself per hour"). BLS OEWS, May 2025, mean hourly wages.
  const WAGES = {
    WI:{place:'Wausau, WI metro (nearest to Antigo)', sales:23.31, mgmt:59.40, all:28.91, src:'BLS, Occupational Employment and Wages in Wausau, May 2025', url:'https://www.bls.gov/regions/midwest/news-release/occupationalemploymentandwages_wausau.htm', year:'May 2025'},
    US:{place:'United States', sales:26.43, mgmt:69.84, all:33.54, src:'BLS, Occupational Employment and Wages (national figures in the Wausau release), May 2025', url:'https://www.bls.gov/regions/midwest/news-release/occupationalemploymentandwages_wausau.htm', year:'May 2025'}
  };
  // Other directions a business of this kind can take, if the numbers say the current one won't carry it.
  // Each one is a direction to look into, not advice; "why" says what it fixes.
  const PIVOTS = {
    bookstore:[['Lean into what sells best per foot', 'Give more shelf to the sections that earn the most per foot (often a niche like manga, kids or local history) and shrink the rest.', 'Fixes slow stock and thin sales per square foot'],
      ['Add higher-margin sidelines', 'Gifts, cards, puzzles and snacks often carry 50% or more, against about 46% on new books.', 'Fixes a thin gross margin'],
      ['Used and collectible books', 'Bought at a few cents on the dollar, so the margin is high; takes time to buy and price.', 'Fixes margin; adds work'],
      ['Events, clubs and memberships', 'Paid book clubs, author nights and kids\' story times bring the same people back every month.', 'Fixes slow sales and few repeat visits'],
      ['Sell a niche online', 'One strong niche (manga, regional history) on Shopify or eBay reaches beyond the town\'s size.', 'Fixes a small local market'],
      ['Share or rent out the space', 'Rent a corner to a coffee cart or a maker, or more of the building as rentals.', 'Fixes high space cost for the sales'],
      ['Shrink to what you love', 'Fewer hours or a smaller footprint, with the rest of the building earning rent.', 'Fixes long hours for little pay']],
    retail:[['Lean into your best sellers', 'Give the space to what earns the most per foot.', 'Fixes slow stock'], ['Add services or events', 'Classes, repairs, personalizing.', 'Fixes few repeat visits'], ['Sell online', 'Reach past the town.', 'Fixes a small local market'], ['Share the space', 'Sublet a corner or more.', 'Fixes high space cost']],
    cafe:[['Raise the average ticket', 'Food with coffee, bundles.', 'Fixes thin sales per customer'], ['Catering and wholesale', 'Sell to offices and other shops.', 'Fixes slow hours'], ['Shorter hours', 'Close the slowest hours.', 'Fixes labor cost']],
    services:[['Raise prices for the work you\'re best at', 'Charge by value, not the hour.', 'Fixes low pay per hour'], ['Memberships or plans', 'Monthly plans smooth the income.', 'Fixes lumpy income'], ['Hire and lead', 'Pay someone for the routine work.', 'Fixes long hours']],
    rental:[['Price by the night and the season', 'Weekends and events higher.', 'Fixes low rate'], ['Mid-term stays', 'Traveling nurses and workers stay a month or more.', 'Fixes low occupancy'], ['Long-term lease', 'Steady rent, less cleaning.', 'Fixes the work per night']]
  };
  // Rough usual shares of sales by kind of store: gross margin, payroll, rent. NOT checked figures like BENCH above:
  // bookstores follow ABA ABACUS (typical gross margin about 46%, payroll about 24%); the others are rough trade rules
  // of thumb (hardware: NHPA cost-of-doing-business studies, about 35-45% margin). Deliberately wide. One table for Get
  // loan-ready ("Before the banker sees it") and How you compare (a kind with no checked figure), so both say the same.
  const RANGES = {
    bookstore:{t:'bookstores', gm:[38, 46], pay:[15, 28], rent:[5, 12]},
    hardware:{t:'hardware stores', gm:[35, 45], pay:[12, 22], rent:[3, 9]},
    cafe:{t:'coffee shops', gm:[60, 75], pay:[25, 38], rent:[6, 12]},
    salon:{t:'salons', gm:null, pay:[35, 55], rent:[6, 14]},
    other:{t:'small shops', gm:[35, 55], pay:[10, 28], rent:[4, 12]},
  };
  // the row for a kind id (its base kind decides bookstore; anything else unknown is "small shops")
  const rangeKind = (t, base) => RANGES[t] ? t : base === 'bookstore' ? 'bookstore' : 'other';
  const rangeFor = (t, base) => Object.assign({k:rangeKind(t, base)}, RANGES[rangeKind(t, base)]);
  return {CHECKED, METRICS, BENCH, INCOME, PLACES, TRY, SURVIVAL, WAGES, PIVOTS, RANGES, rangeKind, rangeFor};
})();

// The "Learn this" lesson on How you compare (Money, owner), its "?" line, and where it shows.
(function(){
  const B = window.SSBasicsData; if (!B) return;
  B.lessons.compare = {id:'compare', checked:'2026-12-05', ch:'money', ic:'📊', t:'Comparing your store: which numbers matter and what a gap means', min:4, who:'owner',
    now:'Shopify tells you what you sold. It can\'t tell you if that\'s good. Five numbers, set next to stores like yours, can.',
    tip:'Start with gross margin. It is the number a small store can move fastest, and every other number gets easier when it rises.',
    short:['Your own numbers only mean something next to a yardstick. The screen sets each one beside the closest public number it has: other independent bookstores first, then one-owner shops in general, then everyone. Each yardstick says how close a match it is, so a loose one never gets treated like a rule.',
      'Read it in this order: margin (what each sale leaves you), profit (what the year leaves you), growth (where it\'s heading), then turns and sales per square foot (how hard your stock and your floor work). Rental and income rank come last: they are about your household, not the shop.'],
    steps:['Check the "What\'s real" table first. A number marked Estimate or Missing can\'t be trusted yet; fill it in with the link next to it.',
      'Look at gross margin against the typical independent bookstore. Behind by a few points? That gap times your sales is the money on the table.',
      'Look at profit and growth next. Profit this year is an estimate until December is in.',
      'Note the match word on every yardstick. "Close" is a fair test; "Loose" is only a rough guide.',
      'Pick one gap, try the one thing it suggests for a month (a Trial works well), then come back and compare again.'],
    numbers:[['Typical independent bookstore gross margin','46.6% (ABA ABACUS-18, 2018 data)'],
      ['Independent bookstores\' net profit margin','1.3% in 2024 (ABA)'],
      ['A few points of margin on $150,000 of sales','About $1,500 a year for every point']],
    roles:{owner:'Look once a month and before you talk to a bank or a buyer. The numbers here are private: nobody else on the team sees them, and they never go on your website.'},
    deep:[
      {t:'Why "average" can mislead', p:['The IRS numbers are averages over every one-owner business that filed, including side businesses and ones losing money, so they run low. The ABA numbers come from stores that chose to take part in a benchmarking study, which tend to be better run, so they run high. Your honest place is usually somewhere between the two.']},
      {t:'Why an owner-run store looks "too profitable"', p:['Most benchmark stores pay a manager and staff. When you do every job yourself, that pay shows up as your profit instead. Before you compare profit, ask what it would cost to pay someone to do your hours. That is part of your profit that is really your wage.']},
      {t:'What a lender or buyer looks at', p:['Two or three years of tax returns showing profit, a steady or rising margin, and clean books that split the store from any rental. A single strong year helps, but the trend is what they buy.']}],
    ev:[['In ABACUS-18 (2018 data, 300+ stores) the typical independent bookstore\'s gross margin was 46.6% and payroll 24.0% of sales.', 'ABA, Highlights from the ABACUS-18 report', 'https://bookweb.org/node/574653', 'some'],
      ['In 2024 ABACUS results (504 companies), independent bookstores\' net profit margin rose from 0.6% to 1.3%, and sales grew 5.8%.', 'ABA, 2025 Annual Report', 'https://www.bookweb.org/sites/default/files/diy/ABA-2025AnnualReport-Final.pdf', 'some'],
      ['In tax year 2022, one-owner sporting goods, hobby, book and music shops (134,848 returns) reported $8.57 billion of receipts and $429 million of profit after losses.', 'IRS Statistics of Income, Nonfarm Sole Proprietorships, Tax Year 2022', 'https://www.irs.gov/pub/irs-soi/soi-a-insp-id2502.pdf', 'strong']],
    links:[['How you compare','#/compare'],['Tax year','#/books'],['Try a change','#/trial']],
    sources:['https://bookweb.org/node/574653','https://www.bookweb.org/sites/default/files/diy/ABA-2025AnnualReport-Final.pdf','https://www.irs.gov/pub/irs-soi/soi-a-insp-id2502.pdf'],
    unsure:['There is no free public benchmark for bookstore sales per square foot, inventory turns or average sale; ABA members get those in their ABACUS report and can add them on the screen. The IRS group mixes book shops with sporting goods, hobby and music stores.']};
  // Sitcom cold open (reuses the drawn, QA-checked still sitcom-records-2: June shows Walt her tablet, shoebox under his arm).
  const SC = window.SSSitcomData;
  if (SC) SC.SCENES['lesson:compare'] = {ep:'Is a Lot Good?', trope:'The report card', scenes:[
    {at:'now', title:'Cold open', art:'sitcom-records-2',
      feel:{june:'pleased: showing Walt her tablet, screen facing them, smiling sideways, mouth closed', walt:'dawning relief: empty shoebox under one arm, leaning in to read'},
      say:[['walt','Shopify says what I sold. Not if that\'s any good.', 72], ['june','Here\'s you next to stores like yours. Margin is the gap.', 28], ['walt','So that\'s where the money\'s been hiding!', 72]],
      numbers:{head:'Each point of gross margin on $150,000 of sales is about $1,500 a year.',
        rows:[['good','Gross profit at the typical 46.6% margin',69900],['bad','Gross profit at a 41.5% margin',62250]],
        note:'Example numbers: $150,000 of sales a year. The 46.6% is the typical independent bookstore in ABA\'s ABACUS-18 study (2018 data).',
        src:[['ABA: Highlights from the ABACUS-18 report','https://bookweb.org/node/574653']]},
      learn:'Check "What\'s real" first, then read margin. How you compare points at the gap that pays most, with one thing to try.', step:2}
  ]};
  B.learnAt = Object.assign(B.learnAt || {}, {compare:['compare'], heading:['compare']});
  const add = () => { const A = window.SSApp; if (A && A.addScreenTips) A.addScreenTips({compare:'Your year next to stores like yours. Check "What\'s real" first, then read margin, profit and growth. Only you see this.', heading:'Three years out from your own trend: what\'s working, what to fix first, and other paths if you need one. Only you see this.'}); };
  if (window.SSApp && window.SSApp.afterAll) window.SSApp.afterAll(add); else add();
})();
