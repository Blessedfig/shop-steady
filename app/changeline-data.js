// "Changing what you sell": the steps, the research behind each one, and one owner's own lessons.
// Read by changeline.js (#/changeline) and the price and tax check (#/pricecheck).
// Rules for this file (same as the evidence base, /mnt/project-files/evidence/):
//   ev     = [finding in plain words, who found it, link, strength]. Strength: strong | some | thin | official.
//            Every link was opened and the finding checked on that page (Dec 7 2026) or in an earlier evidence round.
//   owner  = one owner's lived lessons (a Wisconsin bookstore that moved from used and rare books, a kitchen and local
//            crafts to new books, manga and gifts). Shown apart from the research and labeled "owner evidence".
//            Personal and family stories are never used here.
//   unsure = what the research doesn't tell us. Every step has one, so nobody mistakes a habit for a law.
// The steps are the same for any shop that changes what it sells (used to new, kitchen to stocked snacks, crafts to
// wholesale gifts): only the examples change. Words inside {from} and {to} are filled from the owner's own answers.
(function(){
  const STEPS = [
    {id:'decide', ic:'🧭', t:'Say what is changing, and what it is worth to you',
      now:'Write down what you are moving away from, what you are moving toward, and the one number that will tell you it is working. Doing it on a calm day keeps a hard week from deciding for you.',
      why:'A change you can name is a change you can check. Without a number and a date, every slow Tuesday feels like proof it failed, and every good Saturday feels like proof it worked.',
      items:[
        {id:'name', t:'Fill in "from" and "to" above (one line each is enough)'},
        {id:'compare', t:'Not sure what to move toward? Compare a few lines first', href:'#/firststock', link:'Choosing what to sell'},
        {id:'hours', t:'Guess the hours a week the new line will take you, next to the old one'},
        {id:'number', t:'Pick the number that means it is working (for example: new books are half of sales by June)'},
        {id:'date', t:'Put the check date on the store calendar', href:'#/calendar', link:'Store calendar'},
        {id:'test', t:'Start small where you can: one shelf, one vendor, one season before the whole store'}],
      ev:[['Startup founders taught to treat their plan as a guess to test (say it, test it, judge the result) earned more and changed course more readily when the evidence said so. Randomized, about 100 startups.', 'Camuffo et al., Management Science, 2020', 'https://www.unibocconi.it/en/news/entrepreneurs-who-think-scientists-get-better-results', 'strong'],
        ['Money already spent pulls people to keep going: theater-goers who paid full price went to more plays than those given a discount, even though the money was gone either way.', 'Arkes & Blumer, 1985', 'https://cognition.aau.at/bg/BA/Arkes%20%26%20Blumer%201985.pdf', 'strong']],
      owner:['Test demand with a small, cheap version before building the expensive setup. A licensed kitchen was built before anyone checked the town wanted herbal food.',
        'Cutting back to what sold (books) and away from the kitchen is what steadied the store. Strip down to what works, then grow.',
        'You become your business in people\'s eyes. Pick a line you are willing to become known for, or build it so you can stay yourself.'],
      links:[['Keep going, fix it, or change course','#/lesson/pivot'],['How you compare','#/compare']],
      unsure:['No study says how fast a small store should change lines. Some owners switch in a season; some keep both for years. The number and the date matter more than the speed.']},

    {id:'money', ic:'💵', t:'Check the money before the first order',
      now:'New lines usually cost more up front than they look: opening orders, prepaying until you have terms, shipping, fixtures and the weeks before the old stock turns back into cash.',
      why:'Knowing the real first-month cost means you buy once, on purpose, instead of finding the shortfall when a bill is due.',
      items:[
        {id:'first', t:'Add up the first orders: each new vendor\'s opening minimum plus shipping'},
        {id:'cushion', t:'Check how many days of bills your cash covers after those orders', href:'#/cashflow', link:'Cash forecast'},
        {id:'margin', t:'Write down the margin the new line must clear (books here: 50% on customer orders)'},
        {id:'testbudget', t:'Set a small test budget for new series or products before buying deep', href:'#/testbuys', link:'Test buys'},
        {id:'space', t:'Decide where the new line goes and what moves out to make room', href:'#/space', link:'Your space'}],
      ev:[['Across 311 retailers, how fast stock turns was mostly explained by gross margin: higher-margin goods can sit longer, low-margin goods must move fast. Know which kind your new line is.', 'Gaur, Fisher & Raman, Management Science, 2005', 'https://ideas.repec.org/a/inm/ormnsc/v51y2005i2p181-194.html', 'some'],
        ['A stockout costs more than one sale: it cut later orders for about a year in a large field experiment. A new line with gaps on the shelf teaches people not to look for it.', 'Anderson, Fitzsimons & Simester, Management Science, 2006', 'https://www.kellogg.northwestern.edu/faculty/anderson_e/htm/personalpage_files/Papers/Measuring_and_Mitigating_the_Costs_of_Stockouts.pdf', 'strong']],
      owner:['Vendors that require hundreds of dollars per order shape the whole store. Batch customer asks onto one running list per vendor instead of placing small orders.',
        'Paying for everything in cash with no debt still left no cushion; emergencies forced quick sales at low prices. Keep a cushion before buying more stock.',
        'Statues sold well at about 50% margin, but some designs never moved. Test a few of each before a big order.'],
      links:[['Running order list','#/tobuy'],['Cash forecast','#/cashflow']],
      unsure:['There is no right cushion for every store. Many owners aim for a month of bills; your own bills and season decide it.']},

    {id:'vendors', ic:'🤝', t:'Set up the new vendors',
      now:'For each new vendor, find out before the first order: how to open an account, the opening and reorder minimums, when shipping is free, payment terms and how long orders take.',
      why:'Those five facts decide whether a vendor is cheap or expensive for you. Written once, the whole team can order without asking you.',
      items:[
        {id:'signup', t:'Use each vendor\'s own online sign-up form first; email only if there is none', href:'#/vendorsetup', link:'Vendor setup'},
        {id:'papers', t:'Have your resale certificate ready (Wisconsin: form S-211) so you don\'t pay sales tax on stock', href:'#/papers', link:'Business papers'},
        {id:'terms', t:'Fill in the vendor table below: minimums, free shipping, terms, days to arrive'},
        {id:'amazon', t:'If you buy store stock on Amazon, use an Amazon Business account and its Tax Exemption Program for resale'},
        {id:'where', t:'Record where each title or product comes from, so nobody has to remember', href:'#/keepstock', link:'Keep in stock'},
        {id:'guides', t:'Open the step-by-step guide for each vendor you add', href:'#/guides', link:'How-to guides'}],
      ev:[['Amazon Business lets a business enroll in its Tax Exemption Program; resale is one of the exemption types you can add.', 'Amazon Business help: Enroll in ATEP', 'https://digprjsurvey.amazon.com/csad/help/node/TRK3SQu8MNsJHVLTnF', 'official'],
        ['In Wisconsin, books, magazines and most gifts are taxable when you sell them. A resale certificate lets you buy them for resale without paying the tax yourself.', 'Wisconsin DOR, Publication 220 (Jan 2025)', 'https://www.revenue.wi.gov/pubs/pb220.pdf', 'official']],
      owner:['Buying from Amazon for customer orders often left a 50-60% margin and arrived fast. It feels odd for a bookstore, and it works: watch the margin on each order.',
        'Use the supplier\'s online sign-up form first; emails got slower answers.',
        'Decide consignment or buy-outright up front, in writing. Buying local crafts outright lost thousands on stock that didn\'t sell.'],
      links:[['Vendors','#/vendors'],['How-to guides','#/guides']],
      unsure:['Terms change. Check each vendor\'s minimums and shipping rules on their own site before the first order, and again once a year.']},

    {id:'asks', ic:'🙋', t:'Get ready for "can you get…?"',
      now:'Once people see new things on your shelves, they assume you can get any new thing. That is good news, as long as every yes is a yes you can keep at a margin you can live with.',
      why:'A clear way to answer means you never promise a date you can\'t hit, never order at a loss, and every "no" gets counted so you learn what to stock.',
      items:[
        {id:'counter', t:'Take every ask with Order a book: needed-by date, price and arrival, while the customer is at the counter', href:'#/wantbook', link:'Order a book'},
        {id:'floor', t:'Set the margin floor and when you take a deposit', href:'#/pricing', link:'Pricing rules'},
        {id:'line', t:'Teach the counter line: "Let me check where I can get it and when it would be here."'},
        {id:'no', t:'Have a kind no for things you can\'t get at a fair price, and count each one', href:'#/custvoice', link:'A customer asked'}],
      ev:[['Waiting loses orders, and more the longer it runs: back-ordered items were kept 74% of the time for a 1-5 day delay and 54% past 40 days.', 'Anderson, Fitzsimons & Simester, 2006', 'https://www.kellogg.northwestern.edu/faculty/anderson_e/htm/personalpage_files/Papers/Measuring_and_Mitigating_the_Costs_of_Stockouts.pdf', 'strong'],
        ['Breaking a promise hurt how people judged the promiser; beating it earned almost nothing extra. Give a date you can keep.', 'Gneezy & Epley, 2014', 'https://www.chicagobooth.edu/review/dont-bother-doing-more-than-you-promised', 'some'],
        ['A text when it arrives works: across 21 trials, reminders raised attendance from 54% to 67%.', 'Robotham et al., BMJ Open, 2016', 'https://bmjopen.bmj.com/content/6/10/e012116.full', 'strong']],
      owner:['When you have the new stuff, people assume you can get the other new stuff. Every ask can be a sale, or an expensive favor.',
        'Customer orders are always new copies here, never overstock or remainders, and need at least 50% margin.'],
      links:[['Order a book','#/wantbook'],['Order a whole list','#/listorder']],
      unsure:['No study looked at bookstore special orders themselves. These numbers come from catalogs, clinics and call centers, which share the same "they wait, then they forget" problem.']},

    {id:'phaseout', ic:'📦', t:'Phase out the old line, kindly',
      now:'Stop buying the old line first. Then sort what is left: keep the best, mark down the middle on a schedule, give away or donate what won\'t sell, and recycle the rest.',
      why:'A planned exit turns old stock back into cash and shelf space on dates you chose, instead of letting it sit for years because you paid for it once.',
      items:[
        {id:'stop', t:'Stop buying the old line (write the rule down so staff know too)', href:'#/knowhow', link:'How we do it here'},
        {id:'sort', t:'Sort into: keep, mark down, free or donate, recycle. Do one shelf a week'},
        {id:'ladder', t:'Set the markdown dates below, and only sign a few items as "sale" at once'},
        {id:'elsewhere', t:'Move rare or pricey pieces to where buyers are (online, collectors, auctions)', href:'#/social', link:'Posts'},
        {id:'dispose', t:'Find out what recycling or donation pickup costs before the pile grows'},
        {id:'barcodes', t:'Archive old items at zero in your sales system so they stop cluttering searches and reports'}],
      ev:[['Money already spent shouldn\'t decide what happens next, but it pulls hard: people who paid full price kept going to plays they would have skipped.', 'Arkes & Blumer, 1985', 'https://cognition.aau.at/bg/BA/Arkes%20%26%20Blumer%201985.pdf', 'strong'],
        ['Replacing a manual, gut-feel markdown process with a planned one raised clearance revenue by about 6% in a controlled field test across a chain\'s stores.', 'Caro & Gallien, Operations Research, 2012 (Zara)', 'https://ideas.repec.org/a/inm/oropre/v60y2012i6p1404-1422.html', 'some'],
        ['The more items carry a sale sign, the less shoppers believe any of them; sales peak when only some are signed.', 'Anderson & Simester, Marketing Science, 2001', 'https://ideas.repec.org/a/inm/ormksc/v20y2001i2p121-142.html', 'some'],
        ['Book dealers expect only about 5% of a typical lot to sell online and 10% in a shop; the rest goes to auction, donation or discard.', 'Independent Online Booksellers Association, 2020', 'https://www.ioba.org/post/house-calls-estate-sales-and-auction-tales', 'thin'],
        ['Used-book sales mostly add readers: only about 16% replaced a new sale. Dropping used entirely may lose bargain readers, not just old stock.', 'Ghose, Smith & Telang, Information Systems Research, 2006', 'https://www.cmu.edu/entertainment-analytics/documents/technology-impact-on-entertainment/internet-exchanges-for-used-books.pdf', 'strong']],
      owner:['Taking every box people brought filled the store with books that didn\'t sell and years of sorting. Set a buy rule and a kind way to say no.',
        'Bulk lots grew faster than the space and time to sort them. Have a sort system and a weekly sorting hour before you take more.',
        'Musty books made customers call the shelves junk, and heavy books cost money to get rid of. Cull hard and budget for disposal.',
        'Rare books had few local buyers. Sell those where the buyers are, and keep local shelves for what locals buy.'],
      links:[['Your space','#/space'],['Inventory','#/inventory']],
      unsure:['Markdown research comes from fashion chains, where stock goes out of season fast. Books keep their value longer, so the steps can be gentler. No study gives disposal costs for a small store.']},

    {id:'cleanup', ic:'🏷️', t:'Clean up prices, tax and barcodes',
      now:'Years of changes leave traces: prices typed by hand, tax switched off on an import, two products sharing one barcode, books that sold but still show in stock. Find them in one pass instead of one surprise at a time.',
      why:'Right prices and tax at the register protect your margin and keep you out of trouble at tax time. And a clean list makes every report and reorder in this app true.',
      items:[
        {id:'check', t:'Run the price and tax check on a product export', href:'#/pricecheck', link:'Price and tax check'},
        {id:'tax', t:'Fix items that don\'t charge tax but should'},
        {id:'price', t:'Fix prices below cost, at $0, or far from the printed price'},
        {id:'dupes', t:'Merge products that share one barcode'},
        {id:'count', t:'Count a section a week so stock numbers match the shelf', href:'#/count', link:'Count'},
        {id:'fixer', t:'Turn on the product fixer so new imports arrive clean', href:'#/productfix', link:'Product fixer'}],
      ev:[['At one chain, 65% of 370,000 stock records were wrong; regular counting made them better.', 'DeHoratius & Raman, Management Science, 2008', 'https://econpapers.repec.org/RePEc:inm:ormnsc:v:54:y:2008:i:4:p:627-641', 'strong'],
        ['Raising prices because of demand feels unfair to most people (63-82%); passing on a real cost feels fair. Charge the printed price on new books.', 'Kahneman, Knetsch & Thaler, 1986', 'https://eml.berkeley.edu/~saez/course131/Kahneman-FairnessConstraintProfit-1986.pdf', 'strong'],
        ['Wisconsin taxes books, magazines, candy and soft drinks; most other grocery food is exempt.', 'Wisconsin DOR, Publication 220 (Jan 2025)', 'https://www.revenue.wi.gov/pubs/pb220.pdf', 'official']],
      owner:['A new item\'s price came through wrong and sold at cost for a week before anyone noticed. Check prices after check-in.',
        'While learning to edit the store\'s product code, some items ended up tax-exempt that shouldn\'t be, and some prices drifted (a $10 book showing $30).'],
      links:[['Price and tax check','#/pricecheck'],['Product fixer','#/productfix']],
      unsure:['Tax rules differ by state and change. The check flags what to look at; your state\'s tax office or your accountant has the final word.']},

    {id:'tell', ic:'📣', t:'Tell people what\'s new',
      now:'Regulars of the old line deserve a heads-up and a last chance; new customers need to know you carry the new thing. Tell both, plainly.',
      why:'People forgive change they hear about from you. They resent finding their section gone without a word.',
      items:[
        {id:'regulars', t:'Tell the regulars of the old line first, with a last-chance date', href:'#/customers', link:'Regulars'},
        {id:'sign', t:'Put up a sign at the door and the counter: what\'s new and what\'s leaving'},
        {id:'post', t:'Post the new line, with photos of real shelves', href:'#/post', link:'New post'},
        {id:'staffline', t:'Give staff one sentence for "where did the old stuff go?"'}],
      ev:[['People told where they stand waited far better than people who only heard an apology (36% vs about 70% hung up).', 'Munichor & Rafaeli, Journal of Applied Psychology, 2007', 'https://www.apa.org/monitor/may07/onhold', 'some'],
        ['A change explained by real reasons is judged fair far more often than one that looks like cashing in.', 'Kahneman, Knetsch & Thaler, 1986', 'https://eml.berkeley.edu/~saez/course131/Kahneman-FairnessConstraintProfit-1986.pdf', 'strong']],
      owner:['A small town welcomes you, then waits a few years to see if you last. Keep showing up; the town comes back.',
        'Sell on good product and a good visit, not on signaling. Learn each group\'s must-haves (like the Bible translation local churches use).'],
      links:[['Social posts','#/social'],['Regulars','#/customers']],
      unsure:['We found no study of how small shops announce a change in what they sell. These steps borrow from fairness and waiting research.']},

    {id:'review', ic:'📅', t:'On the check date: keep, fix or change',
      now:'Look at the number you picked in step 1. Keep what works, fix one thing that almost works, and drop what clearly doesn\'t. Write down why.',
      why:'A planned look at the numbers ends the guessing. Writing down why keeps the next owner (or you, next year) from repeating the same test.',
      items:[
        {id:'look', t:'Look at sales by line and your margin', href:'#/compare', link:'How you compare'},
        {id:'decide', t:'Decide keep, fix or drop, and write why in the notes'},
        {id:'next', t:'Set the next check date'}],
      ev:[['Founders who tested and judged their plan on evidence earned more and changed course more readily.', 'Camuffo et al., 2020', 'https://www.unibocconi.it/en/news/entrepreneurs-who-think-scientists-get-better-results', 'strong']],
      owner:['Steady is the goal: same money, fewer hours, a store that improves itself.'],
      links:[['Keep going, fix it, or change course','#/lesson/pivot']],
      unsure:['No study tells a small store exactly when to stop. This step is a way to decide, not the answer.']}
  ];

  // The price and tax check: one rule per kind of problem. Each reads one row of a Shopify product export.
  // fit: what to do about it. Tax rules default to Wisconsin (books and gifts taxable) and say so on screen.
  const CHECKS = [
    {id:'tax', ic:'🧾', t:'Not charging sales tax', fit:'Turn "Charge tax" on, unless the item really is exempt (in Wisconsin most grocery food is; books, gifts, candy and soda are not). Gift cards are left out.'},
    {id:'below', ic:'📉', t:'Price below cost', fit:'Either the price or the cost is wrong. Check the invoice, then fix whichever one is off.'},
    {id:'zero', ic:'0️⃣', t:'In stock at $0', fit:'These ring up free. Add the price, or archive them if they are gone.'},
    {id:'dupe', ic:'👯', t:'Same barcode, different prices', fit:'A scan may pick either one. Keep one product, move the stock to it, and archive the other.'},
    {id:'compare', ic:'↕️', t:'Price above its "compare at" price', fit:'The price is higher than the "compare at" price. Usually the two numbers were swapped, one is old, or an importer put your cost in the compare-at box (Book Depot imports do this). Move a cost into Cost per item and clear compare-at.'},
    {id:'far', ic:'🎯', t:'New book priced far from list', fit:'A new book at list price usually costs you 45-55% of the price, so the price is about 1.8 to 2.2 times cost. Far outside that, the price or the cost is off, or it is really a used copy that needs its own product.'}
  ];
  // Publishers and book distributors whose books are sold at list price (used for the "far from list" check).
  const NEWBOOK = /simon|schuster|penguin|random house|\bprh\b|hachette|harper|macmillan|scholastic|\bviz\b|yen press|kodansha|seven seas|ingram|bookazine|\bipg\b|chronicle|abrams|norton|sourcebooks|workman|candlewick/i;

  window.SSChangeLine = {STEPS, CHECKS, NEWBOOK};
})();
