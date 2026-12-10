// "Buying stock": used and rare books (research round 25, Dec 7 2026: evidence/25-used-rare-books.md, records topic 'usedbooks').
// Same lesson fields as basics-data.js / shift-data.js. The owner's own experience is shown labeled (owner) beside the evidence.
(function(){
  const B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-07';
  const S = {strong:'Strong evidence', some:'Some evidence', thin:'Thin evidence'};
  B.chapters.push(['stock', 'Buying stock', 'Used and rare books, buy offers, what to turn down, and what to do with books that won\'t sell.']);
  const L = {
  buyused: {ch:'stock', ic:'📦', t:'Buying used books from the public', min:5, who:'manager',
    now:'Used books can carry great margins, but only the ones you can sell. A fair, clear buying routine keeps sellers happy, keeps the shelves clean, and keeps you from paying for boxes you\'ll later pay to throw away.',
    tip:'Someone brings a box? Say "Let me look through these and make you one offer for the ones we can use." Then offer credit or cash, and hand back the rest kindly.',
    owner:{by:'From the bookstore owner who built this app', say:['At first I took everything people brought, partly to make them happy. We ended up with thousands of books that took endless time to sort and price, and some that smelled and made the store look like junk.',
      'Buying up the local auction and pricing things high didn\'t go over well with local collectors. The ones who helped us most, we paid extra, and they stayed good friends of the store.']},
    short:['Used-book stores typically offer cash of about a quarter of what they expect to sell a book for, or more in store credit (20% to 50% more than cash), and advise being "super-selective" so the store stays clean and attractive (American Booksellers Association). Experienced buyers make one offer for the whole lot, explain it isn\'t an appraisal, and expect to resell only a small share: roughly 5% online, 10% in the shop, the rest donated or recycled (Independent Online Booksellers Association).',
      'Selling online has real costs: AbeBooks takes $1 plus 15% per book on its basic plan, and most dealers earn little (two-thirds of 823 surveyed sold under $20,000 a year). Used books mostly add new readers rather than stealing new-book sales (Ghose et al., 2006), so they fit beside new stock when they\'re picked well.'],
    steps:['Post your buying rules where sellers can see them: what you take (clean, no mold or smoke smell, wanted genres), what you don\'t (old encyclopedias, outdated textbooks, book-club editions, water damage).',
      'Look through the whole box. Set aside only what you\'d put on your shelf this month, or list online at a price that covers fees and your time.',
      'Make one offer for the books you want: cash about a quarter of your expected price, or more as store credit. Say it\'s an offer, not an appraisal.',
      'If something looks valuable, say so honestly and suggest a second opinion or an auction if they want it. Never lowball a seller who doesn\'t know.',
      'Hand back the rest kindly, with places that take donations.',
      'Log what you paid in the app (Used buyback) so cost and margin are real.',
      'Smell and look before anything goes on a shelf. Musty, fuzzy, wet or smeared spots mean mold: bag it apart from other books, and don\'t sell it.',
      'Reselling things bought cheap from other local shops can hurt your name in a small town. Buy from the public, estates and sales that welcome dealers.'],
    numbers:[['Cash offer','About 25% of expected sale price; credit 20% to 50% more (ABA survey of stores)'],
      ['Share of a typical haul worth keeping','About 5% to sell online and 10% for the shop (IOBA practitioner guide)'],
      ['AbeBooks basic plan','$1 per item plus 15% commission'],
      ['Mold risk','Likely to grow when air stays above about 75% humidity for a month (NEDCC)']],
    roles:{staff:'Take boxes politely and say the owner or manager will make an offer. Don\'t promise prices.',
      lead:'Do the first sort: set aside smelly, wet or damaged books before anyone prices.',
      manager:'Make offers using the posted rules, log every purchase, and turn down boxes kindly.'},
    deep:[
      {t:'Fair to sellers, fair to the store', p:['Sellers rely on your expertise in a way they don\'t at an auction, so the trade\'s ethic is: know your stuff, pay fairly, and be extra careful with elderly sellers. Shoppers judge price by why it\'s set: passing on costs feels fair, cashing in feels like gouging (Kahneman, Knetsch & Thaler, 1986). In a small town, the person who sold you a box is often the person who sees it on your shelf.']},
      {t:'Why most of a box won\'t sell', p:['Most old books are not valuable just for being old; common printings and old family Bibles rarely are (Antiquarian Booksellers\' Association of America). Charity book sales sell books at $0.50 to $2, and 98% of their buyers come for bargains (BookSaleFinder survey), so common used books have a low ceiling.']},
      {t:'Mold and condition', list:['Active mold feels wet or smears and may smell musty; inactive mold is dry and powdery. Both can cause allergies; wear gloves and a mask to handle it (NEDCC).',
        'Don\'t use bleach wipes; isolate and decide. For an ordinary used book, discarding is usually the right call.',
        'Keep stock below about 55% humidity to stop new mold.']},
      {t:'How strong is the evidence?', p:['Mostly trade practice and surveys (industry grade), plus conservation guidance and one strong study on used vs new. There\'s little academic research on used-book shops; the numbers are good guides, not laws.']}],
    ev:[['Used-book stores offer about 25% of expected sale price in cash, more in credit, and advise being very selective.', 'American Booksellers Association, Bookselling This Week', 'https://bookweb.org/node/35733', 'thin'],
      ['Offers run about 10 to 50 cents on the dollar depending on resale speed; one price for the lot; only about 5% online and 10% shop-worthy.', 'Independent Online Booksellers Association', 'https://www.ioba.org/post/house-calls-estate-sales-and-auction-tales', 'thin'],
      ['Only about 16% of used-book sales replace a new-book sale.', 'Ghose, Smith & Telang, Information Systems Research, 2006', 'https://ideas.repec.org/a/inm/orisre/v17y2006i1p3-19.html', 'strong'],
      ['Mold causes allergies; isolate below 55% humidity; active vs inactive; protective gear.', 'Northeast Document Conservation Center, leaflet 3.8', 'https://nedcc.org/free-resources/preservation-leaflets/3.-emergency-management/3.8-emergency-salvage-of-moldy-books-and-paper', 'strong'],
      ['Two-thirds of 823 used-book dealers sold under $20,000 a year; most sell online only.', 'BookSaleFinder survey of dealers, 2011', 'https://mail.booksalefinder.com/Survey_Of_Used_Book_Dealers.pdf', 'thin']],
    links:[['Count stock','#/count'],['Inventory','#/inventory']],
    sources:['https://bookweb.org/node/35733','https://www.ioba.org/post/house-calls-estate-sales-and-auction-tales','https://ideas.repec.org/a/inm/orisre/v17y2006i1p3-19.html','https://nedcc.org/free-resources/preservation-leaflets/3.-emergency-management/3.8-emergency-salvage-of-moldy-books-and-paper','https://mail.booksalefinder.com/Survey_Of_Used_Book_Dealers.pdf','https://www.abebooks.com/docs/Sell/fees.shtml'],
    unsure:['No study measures how reselling local finds affects a small-town store\'s name; the advice comes from trade ethics and the owner\'s experience.']},

  rarebooks: {ch:'stock', ic:'🔎', t:'Is this book rare? First steps', min:4, who:'owner',
    now:'A few books in a box can be worth more than the rest put together, and most "old" books aren\'t. Knowing the first checks keeps you from overpaying, underpaying a seller, or underpricing a find.',
    tip:'Before calling anything rare: check the copyright page\'s number line, the dust jacket and the condition, then look up sold prices, not asking prices.',
    short:['Value comes from importance, scarcity, collector demand and condition, not age (Antiquarian Booksellers\' Association of America). On modern books, the number line on the copyright page tells the printing: the lowest number is the printing, and the words "First Edition" can stay on later printings. Condition and the dust jacket often matter more than anything else.',
      'Asking prices online are not what books sell for. Look at sold prices, and for anything that might be worth hundreds, get a specialist\'s opinion. The trade\'s training ground is the week-long Colorado Antiquarian Book Seminar; reference guides such as Ahearn\'s Collected Books and Zempel & Verkler\'s First Editions help day to day.'],
    steps:['Check the copyright page: number line (lowest number = printing), any "First Edition" statement, and the publisher.',
      'Look for book-club signs (no price on the jacket flap, a small blind stamp on the back board): those are rarely valuable.',
      'Grade the condition honestly: jacket present and unclipped? Stains, foxing, smell, loose pages?',
      'Look up sold prices (not asking prices) for the same edition and condition.',
      'Over about $100? Get a second opinion from a specialist dealer before buying or pricing.',
      'Price-mark rare books without stickers: pencil on the rear endpaper, or a slip inside. Adhesive labels damage jackets.',
      'Keep rare books behind the counter or in a case, and note where each came from.'],
    numbers:[['First printing','Lowest number in the number line, whatever the words say (ABAA)'],
      ['Training','Colorado Antiquarian Book Seminar: one week, 2,000+ graduates (ILAB)']],
    roles:{staff:'If a book looks old or special, set it aside for the owner. Don\'t price it.',
      lead:'Keep the "maybe rare" shelf in the back room and tell the owner when it fills.',
      manager:'Check the number line and sold prices before pricing anything over $50.'},
    deep:[
      {t:'Why most old books aren\'t rare', p:['Many 200-year-old books survived in large numbers and aren\'t collected; family Bibles are the classic example. What collectors want is the important book, in the right edition, in fine condition.']},
      {t:'Learning the trade', list:['Start with low-stakes buys and work up, the way experienced dealers advise.',
        'Use reference guides for each publisher\'s first-edition marks.',
        'Book fairs and specialist dealers teach fastest; the Colorado seminar is the trade\'s boot camp.',
        'Write good descriptions: condition, edition, jacket. Online buyers weigh condition most (Ellegood & Riley, 2023).']},
      {t:'How strong is the evidence?', p:['This is expert trade practice (ABAA, ILAB), not research. One small study supports condition as the main driver online.']}],
    ev:[['Read the number line; "First Edition" can remain on later printings; condition and jacket often matter more.', 'Antiquarian Booksellers\' Association of America', 'https://www.abaa.org/articles/identifying-first-editions', 'thin'],
      ['Books are rarely valuable only for age; value comes from importance, scarcity, demand and condition.', 'ABAA, Frequently asked questions', 'https://abaa.org/about-antiquarian-books/faq', 'thin'],
      ['Online used-book buyers are driven most by condition, then delivery cost and seller rating.', 'Ellegood & Riley, Information Discovery and Delivery, 2023 (234 people)', 'https://emerald.com/insight/content/doi/10.1108/IDD-05-2022-0037/full/html', 'some']],
    links:[['Inventory','#/inventory']],
    sources:['https://www.abaa.org/articles/identifying-first-editions','https://abaa.org/about-antiquarian-books/faq','https://emerald.com/insight/content/doi/10.1108/IDD-05-2022-0037/full/html','https://ilab.org/article/cabs-the-boot-camp-for-book-dealers'],
    unsure:['Rare-book values move with collector fashions; check sold prices each time.']},
  // Christian, Dec 10 2026: a price checker with a choice of Google Lens or the app's own reader (app/pricelook.js).
  pricelook: {ch:'stock', ic:'💲', t:'"How much is this?": one price, the same way every time', min:3, who:'staff',
    now:'It\'s the question you\'ll hear most at the counter. A quick, steady answer makes the store feel trustworthy; a guess (too low or too high) costs money or a customer.',
    tip:'Scan the barcode first. No barcode: take a photo. Not a book and not in our system: Google Lens, then paste what it found.',
    short:['Our own price comes first: if it\'s on the shelf, the price in Shopify is the price. Same answer from anyone, every day, so nobody gets a different number from a different person.',
      'Not on the shelf: a new copy sells at the cover price, and the app says how fast we can get one. A used or old copy gets a used price with its reason in words you can repeat: what copies really sold for counts most, asking prices are cut first, otherwise a share of the cover price by condition.',
      'Most old books aren\'t valuable just for being old (trade guidance), but some are. That\'s why an old book says "check sold prices" instead of trusting its 1979 cover price.'],
    steps:['Open Price check (Stock, Shelves) or scan anything and tap 💲 Price check.',
      'Pick a way: Scan the barcode (fastest), Photo (our reader), Google Lens, or Type it.',
      'Read the big price and the line under it. That line is what you tell the customer if they ask why.',
      'Used or old copy? Tap the condition. If it says "check sold prices", tap eBay sold and type two or three prices you see.',
      'Tap Show the customer to turn the screen around: the price only, big.',
      'Not in the store? Tap Order it for the customer.'],
    numbers:[['New books','Sell at the cover price; the store\'s margin rule is set by the owner'],
      ['Typical independent bookstore gross margin','About 47% (ABA ABACUS-18)'],
      ['Asking prices online','Cut about a fifth before trusting them (the store\'s own rule)']],
    roles:{staff:'Use the app\'s price. If it says check sold prices, or you\'re not sure, ask a manager before you say a number.',
      lead:'Help with the sold-price check on old books; set aside anything that might be rare.',
      manager:'Watch the margin line: a ⚠ means the shelf price doesn\'t keep the owner\'s rule. Fix the price in Shopify, or tell the owner.'},
    deep:[
      {t:'Why one way, every time', p:['Shoppers judge a price by the reason behind it: a price tied to a clear rule feels fair, a price that changes with who\'s asking feels like cashing in (Kahneman, Knetsch & Thaler, 1986). When every staff member gets the same answer from the same rule, nobody has to defend a number they made up.']},
      {t:'Google Lens or our photo reader?', list:['Barcode: one second, exact edition, free. Old books and many gifts have none.',
        'Our photo reader: reads covers, spines and copyright pages, and goes straight to our price and count. Needs the internet and uses a little paid AI per photo.',
        'Google Lens: free and great at recognizing almost anything, but it can\'t hand its answer back to the app (copy and paste), its prices are other stores\' asking prices, and the photo goes to Google.']},
      {t:'Used copies and new copies', p:['Most used-book buyers are readers who wouldn\'t have bought the book new at all: only about 16% of used sales replaced a new sale on Amazon (Ghose, Smith & Telang, 2006). So a fair used price adds sales rather than stealing them from the new shelf.']}],
    ev:[['Shoppers judge prices by why they are set: passing on a cost is fair, cashing in on demand feels like gouging.', 'Kahneman, Knetsch & Thaler, American Economic Review, 1986', 'https://eml.berkeley.edu/~saez/course131/Kahneman-FairnessConstraintProfit-1986.pdf', 'strong'],
      ['The typical independent bookstore\'s gross margin was 46.6% in ABA\'s ABACUS-18 report.', 'ABA, Highlights from the ABACUS-18 report', 'https://bookweb.org/node/574653', 'some'],
      ['Books are rarely valuable only for age; value comes from importance, scarcity, demand and condition.', 'ABAA, Frequently asked questions', 'https://abaa.org/about-antiquarian-books/faq', 'thin'],
      ['Only about 16% of used-book sales replace a new-book sale.', 'Ghose, Smith & Telang, Information Systems Research, 2006', 'https://ideas.repec.org/a/inm/orisre/v17y2006i1p3-19.html', 'strong']],
    links:[['Price check','#/pricelook'],['Price a stack','#/stack'],['Price used books','#/usedin']],
    sources:['https://eml.berkeley.edu/~saez/course131/Kahneman-FairnessConstraintProfit-1986.pdf','https://bookweb.org/node/574653','https://abaa.org/about-antiquarian-books/faq','https://ideas.repec.org/a/inm/orisre/v17y2006i1p3-19.html'],
    unsure:['The 20% cut on asking prices and the condition shares are this store\'s own rules, not research. Google Lens and phone camera behavior change often; re-check the Lens steps every few months.']},
  };
  const V = {buyused:['augustus','I bought every box anyone brought me for a year. Then I spent the next year paying to haul them away. Make one offer, for the good ones.', 'roscoe','Tell them it\'s an offer, not an appraisal. Same words every time, and nobody feels cheated later.'],
    rarebooks:['margot','Asking prices are hopes. Sold prices are facts.'],
    pricelook:['margot','Same question, same answer, whoever is at the counter. That is what a price is.']};
  Object.entries(L).forEach(([k, l]) => { l.id = k; l.checked = CHECKED; const v = V[k];
    if (v) l.mentor = {lead:v[0], say:v[1], add:v[2] ? {id:v[2], say:v[3]} : null};
    l.deep.push({t:'The research behind it', list:l.ev.map(([f, who, , st]) => f+' ('+who+'; '+S[st].toLowerCase()+')')}); B.lessons[k] = l; });
  window.SSStockLearn = {
    'lesson:pricelook': {exec:['Our Shopify price first; same answer from anyone.','Not on the shelf: new copy at cover, or order it.','Used or old: the used rule with its reason; old books need a sold-price check.','Show the customer hides cost and margin.'],
      simple:[{t:'Open Price check.'},{t:'Scan the barcode.'},{t:'Read the big price.'},{t:'Used copy? Tap how it looks.'},{t:'Not sure? Ask a manager.'},{t:'Tap Show the customer.'}]},
    'lesson:buyused': {exec:['Be selective: most of a box won\'t sell (trade guidance).','One offer for the lot: about 25% cash or more in credit; say it\'s an offer, not an appraisal.','No mold, smoke or water damage on the shelf (conservation guidance).','Used books mostly add new readers (strong study). Owner evidence: taking everything cost time and made the store look like junk.'],
      simple:[{t:'Look through the whole box.'},{t:'Pick only books you can sell soon.'},{t:'Smell and look for mold or water damage.'},{t:'Make one offer: cash or store credit.'},{t:'Give back the rest kindly.'},{t:'Log what you paid.'}]},
    'lesson:rarebooks': {exec:['Value = importance, scarcity, demand, condition; not age (trade).','Number line: lowest number is the printing.','Use sold prices, not asking prices; second opinion over $100.','No stickers on rare books.'],
      simple:[{t:'Open to the copyright page.'},{t:'Find the lowest number in the number line.'},{t:'Check the dust jacket and condition.'},{t:'Look up sold prices.'},{t:'Ask a specialist if it may be worth over $100.'},{t:'Pencil the price inside the back cover.'}]}
  };
  const SC = window.SSSitcomData;
  if (SC) {
    Object.assign(SC.SCENES, {
      'lesson:buyused': {ep:'Forty Boxes', trope:'The yes-man', scenes:[
        {at:'now', title:'Cold open', art:'sitcom-buyused-1',
          feel:{walt:'over-generous: arms full of boxes, beaming', june:'alarmed: holding her nose over an open box, one hand up'},
          say:[['walt','I bought all forty boxes! Everyone went home happy!', 25], ['june','This one\'s growing a second library. Of mold.', 75]],
          numbers:{head:'Most of a box won\'t sell, and some costs money to get rid of.',
            rows:[['bad','Forty boxes at $10 each, mostly unsellable',400],['good','One offer for the 30 books you can sell',60]],
            note:'Example numbers. Trade guides expect only about 15% of a typical haul to be worth shelving or listing.'},
          learn:'Look through the whole box, pick what sells, make one offer, and keep mold off the shelf.', step:3}
      ]},
      'lesson:pricelook': {ep:'Make Me an Offer', trope:'The price made up on the spot', scenes:[
        {at:'now', title:'Cold open', art:'sitcom-pricelook-1',
          feel:{sam:'unsure: holding up a worn paperback, scratching his head', walt:'calm, pleased: turning the store tablet toward the customer'},
          say:[['sam','Uh... five bucks? Three? What did I say last time?', 25], ['walt','Same as the tablet says. Same as anybody would say.', 75]],
          numbers:{head:'A guessed price costs money both ways.',
            rows:[['bad','A 1979 paperback guessed at its $1.95 cover price, when copies sold for $12',2],['good','Priced from what copies really sold for',12]],
            note:'Example numbers from a real counter stack, Dec 2026.'},
          learn:'Scan it, read the big price and the line under it, then show the customer.', step:3}
      ]},
      'lesson:rarebooks': {ep:'First Edition', trope:'The treasure in the attic', scenes:[
        {at:'now', title:'Cold open', art:'sitcom-rarebooks-1',
          feel:{sam:'thrilled: holding up an old book, sure it\'s treasure', margot:'calm and precise: pointing at the copyright page with a pen'},
          say:[['sam','It says FIRST EDITION! We\'re rich!', 25], ['margot','The number line starts at 7. Seventh printing. Still a nice book.', 75]],
          numbers:{head:'Checking the printing first saves overpaying.',
            rows:[['bad','Paying first-edition money for a seventh printing',150],['good','Paying what a seventh printing sells for',8]],
            note:'Example numbers. The lowest number in the number line is the printing (ABAA).'},
          learn:'Check the number line, the jacket and the condition, then sold prices.', step:1}
      ]}
    });
  }
  B.learnAt = Object.assign(B.learnAt || {}, {});
})();
