// Your space: the fixed rules behind the "Your space" screen (space.js). Christian, Dec 5 2026: "How am I supposed to
// optimize and utilize my space ... by how people shop subconsciously and consciously" and "set up a part of the app
// for setting up space analysis". Plain data, no AI: the screen only reads these tables.
//
//   USES       what a room is used for, its default tax use and its building-code load factor (people per sq ft)
//   QUESTIONS  the floor walk: yes/no questions an owner answers standing in the store
//   RULES      one move per question, with why it works, how strong the evidence is (strong / some / thin / law),
//              the source, and how to do it in a small shop; "saves" says what it buys (hours, sales, theft, law)
//   IDEAS      "what this space could become": uses for a room, the size they need, what they earn and cost
//   FORMS      the numbers each kind of form asks for, all worked out from the rooms you entered
// Research behind every line: docs/store-layout-rulebook.md (39 rules, Dec 5 2026). Re-check yearly (CHECKED).
(function(){
  const CHECKED = '2026-12-05';

  // load: International Building Code 2021 Table 1004.5 occupant load factor (sq ft per person; g = gross, n = net).
  // Only an estimate: the local building inspector decides.
  const USES = {
    sales:    {t:'Selling floor', ic:'🛍️', tax:'business', customer:true,  load:[60,'g','Mercantile']},
    register: {t:'Counter',       ic:'🧾', tax:'business', customer:true,  load:[60,'g','Mercantile']},
    entry:    {t:'Entry',         ic:'🚪', tax:'business', customer:true,  load:[60,'g','Mercantile']},
    event:    {t:'Events room',   ic:'🎤', tax:'business', customer:true,  load:[15,'n','Assembly, tables and chairs']},
    restroom: {t:'Restroom',      ic:'🚻', tax:'business', customer:true,  load:null},
    stock:    {t:'Stock room',    ic:'📦', tax:'business', customer:false, load:[300,'g','Storage, stock']},
    office:   {t:'Office',        ic:'🗄️', tax:'business', customer:false, load:[150,'g','Business']},
    kitchen:  {t:'Kitchen',       ic:'🍳', tax:'business', customer:false, load:[200,'g','Kitchen, commercial']},
    storage:  {t:'Storage',       ic:'🧰', tax:'business', customer:false, load:[300,'g','Storage']},
    rental:   {t:'Rental unit',   ic:'🛏️', tax:'rental',   customer:false, load:[200,'g','Residential']},
    living:   {t:'Your home',     ic:'🏠', tax:'personal', customer:false, load:[200,'g','Residential']},
    other:    {t:'Shared (halls, stairs, mechanical)', ic:'🔧', tax:'shared', customer:false, load:null}
  };
  const TAXUSE = {business:'The store', rental:'Rentals', personal:'Personal', shared:'Shared'};
  const LEVELS = [[-1,'Basement'],[0,'Ground floor'],[1,'2nd floor'],[2,'3rd floor'],[9,'Attic']];

  // Evidence words match why.js: strong (studies with numbers), some (industry or one study), thin (rule of thumb).
  const S = {strong:'Strong evidence', some:'Some evidence', thin:'Rule of thumb', law:'The law (ADA)'};

  // The floor walk. Answer "yes" when the store already does it. Order = the order you'd meet it walking in.
  const QUESTIONS = [
    {id:'window',   zone:'Outside',  q:'Does the window on your busier street show one clear theme, changed about monthly?'},
    {id:'seein',    zone:'Outside',  q:'Can people on the sidewalk see into the store (no tall shelf backs against the glass)?'},
    {id:'landing',  zone:'Door',     q:'Are the first few steps inside the door clear of small items and wordy signs?'},
    {id:'first',    zone:'Door',     q:'Is there one bold "new or trending" display where people first stop?'},
    {id:'baskets',  zone:'Door',     q:'Are there baskets by the door (and at your biggest section)?'},
    {id:'counter',  zone:'Counter',  q:'From the counter, can you see the front door and down every aisle?'},
    {id:'tall',     zone:'Floor',    q:'Are tall shelves (over about 5 ft) only on the walls, with low tables in the middle?'},
    {id:'magnet',   zone:'Floor',    q:'Is the section most people come in for at the back or far side, visible from the door?'},
    {id:'aisles',   zone:'Floor',    q:'Are walkways at least 36 inches clear everywhere (about 48 inches on the main path)?'},
    {id:'signs',    zone:'Find it',  q:'Does every section have a 1-2 word sign you can read from the door?'},
    {id:'order',    zone:'Find it',  q:'Does each section say how it\'s ordered (by author, series, volume)?'},
    {id:'faceout',  zone:'Shelves',  q:'Are the items you most want found turned face-out (new, picks, volume 1 of series)?'},
    {id:'talkers',  zone:'Shelves',  q:'Are there handwritten staff-pick cards on the shelves?'},
    {id:'bestbay',  zone:'Shelves',  q:'Is your best stock at the start of each shelf run and between waist and eye height?'},
    {id:'impulse',  zone:'Counter',  q:'Are small, cheap grab items (under $10) within reach at the counter?'},
    {id:'lowcount', zone:'Counter',  q:'Is part of the counter 36 inches high or lower and at least 36 inches long?'},
    {id:'valuable', zone:'Theft',    q:'Are small, pricey items (collectibles, sets) within sight of the counter?'},
    {id:'onedoor',  zone:'Theft',    q:'When one person works, is only one public door in use?'},
    {id:'seats',    zone:'Comfort',  q:'Is there a seat or two the counter can see (and a kids\' spot parents can see)?'},
    {id:'backwork', zone:'Back room',q:'Is receiving, pricing and buying-in done off the sales floor?'},
    {id:'hours',    zone:'Hours',    q:'Do you know your slowest hours from Shopify sales by hour?'},
    {id:'measure',  zone:'Numbers',  q:'Do you know what each section earns per foot of shelf?'}
  ];

  // One move per question. w = priority (higher first). For a "no" answer the move goes on the list.
  const RULES = {
    counter: {w:100, saves:'hours', t:'Put the counter where one person can see the door and every aisle.',
      why:'Everything about running the store with fewer people depends on this. Seeing the floor replaces a second person: you can greet, help and watch from one spot, and people behave when they feel seen.',
      how:'Stand where the counter is and look. Anything blocking a view of the door or an aisle gets lowered, moved or turned. If the counter can\'t see the door, move the counter first.',
      ev:['strong', 'In a 47-store loss-prevention trial, camera domes, public-view screens and locked boxes all cut theft of the targeted items. Each one works by making people feel watched.', 'Loss Prevention Research Council trial', 'https://www.ojp.gov/ncjrs/virtual-library/abstracts/controlling-retail-theft-cctv-domes-cctv-public-view-monitors-and']},
    tall: {w:95, saves:'hours', t:'Keep tall shelves on the walls and low tables in the middle.',
      why:'Low middles let one person see the whole room and let shoppers see where everything is from the door, so they find things without asking.',
      how:'Move tall cases to the walls. Use tables or 4-5 ft cases in the middle. Put a sign on top of each wall section.',
      ev:['thin', 'Standard small-store and low-staff design advice; Barnes & Noble\'s redesigned stores also use lower shelves. No study has measured it in a small shop.', 'Shopify, small store design', 'https://www.shopify.com/blog/design-for-small-store']},
    magnet: {w:90, saves:'sales', t:'Put your biggest draw at the back or far wall, where it can be seen from the door.',
      why:'People walk to what they came for. On the way they pass everything else, and the extra steps turn into extra buys.',
      how:'Pick the section people come in asking for. Put it on the far wall with a big sign, and keep a clear path to it that passes your new-arrival table and impulse items.',
      ev:['strong', 'Supermarket tracking: displays at the back got 24% more foot traffic than front ones, and each extra 55 ft walked was worth about $1 of unplanned spending.', 'Caruso et al.; Hui et al., Journal of Marketing', 'https://researchnow.flinders.edu.au/en/publications/the-real-estate-value-of-supermarket-endcaps-why-location-in-stor/'],
      bookstore:'Manga is a destination: put it at the back with "Manga" readable from the door.'},
    signs: {w:88, saves:'hours', t:'Give every section a 1-2 word sign readable from the door, and add a simple map.',
      why:'Every question a sign answers is a question you don\'t have to. People who can\'t find something often just leave without asking.',
      how:'Big words, high up, one or two per sign ("Manga", "Kids", "Local"). Tape a hand-drawn map by the door. Color-code zones if you like.',
      ev:['some', 'Foyles rebuilt its flagship because customers "needed rescuing" in a confusing layout; Powell\'s uses color-coded rooms and maps. Industry practice, not measured.', 'Shelf Awareness, Foyles', 'https://www.shelf-awareness.com/theshelf/2014-06-16/foyles_opens_bookshop_of_the_future_.html']},
    order: {w:80, saves:'hours', t:'Say how each section is ordered.',
      why:'"Where\'s volume 3?" is the question you answer most. A card that says "series A–Z, volume 1 on the left" answers it for good.',
      how:'One small card at the start of each section: what\'s in it and how it\'s ordered.',
      ev:['some', 'In-person buyers most often first saw the book they bought on a regular shelf (53%), not a display, so the plain shelves have to be easy to read.', 'BookNet Canada, 2024 buyers', 'https://booknetcanada.ca/blog/2025/05/05/canadian-book-buyers-in-2024/'],
      bookstore:'Manga: one card per bay: "Series A–Z · volume 1 on the left · new volumes on the end."'},
    faceout: {w:78, saves:'sales', t:'Turn face-out what you most want found.',
      why:'A cover is a bigger target than a spine. Face-outs get seen, picked up, and bought.',
      how:'Pick: new arrivals, staff picks and the first volume of each series. One or two face-outs per shelf.',
      ev:['strong', 'Turning the same books face-out raised borrowing 43% in a library study; doubling facings raised noticing from 60% to 76% in an eye-tracking study.', 'Long 1986; Chandon et al. 2009, Journal of Marketing', 'https://creatingreaderfriendlylibraries.blogspot.com/2009/07/effect-of-face-front-display-on.html'],
      bookstore:'When a Japanese publisher unwrapped volume 1 so people could read a few pages, sales of those series rose 20%.'},
    talkers: {w:74, saves:'hours', t:'Write staff-pick cards: they sell for you when you\'re not on the floor.',
      why:'A short, honest card does the hand-selling you\'d do in person, and younger shoppers trust a bookseller\'s pick most.',
      how:'Index cards, handwritten, 2-3 lines: who it\'s for and why you loved it. Start with 10. Replace any that sit for a season.',
      ev:['some', '49% of Gen Z and 56% of Millennials say they\'re more likely to buy on a bookseller\'s recommendation (UK survey). No controlled sales test of shelf cards exists.', 'Booksellers Association 2024', 'https://retailtechinnovationhub.com/home/2024/10/7/research-flags-key-role-physical-stores-play-in-boosting-shoppers-book-discovery-and-buying-experience']},
    impulse: {w:72, saves:'sales', t:'Make the counter a small, cheap, grab-and-go zone.',
      why:'People waiting to pay have a free hand and a free minute. Small, cheap things picked up there are almost pure extra sales.',
      how:'Keep items under about $10 within arm\'s reach: snacks, bookmarks, stickers, small merch. Keep the paying spot itself clear.',
      ev:['strong', 'When UK supermarkets removed snacks from checkouts, purchases of them fell 17% at once and stayed over 15% lower a year later.', 'Ejlerskov et al. 2018, PLOS Medicine', 'https://www.cam.ac.uk/research/news/removing-sweets-and-crisps-from-supermarket-checkouts-linked-to-dramatic-fall-in-unhealthy-snack']},
    aisles: {w:98, saves:'law', t:'Keep every walkway at least 36 inches clear, and about 48 inches on the main path.',
      why:'36 inches is the legal minimum for a wheelchair. Wider main paths also sell more: people leave sooner and like products less when they get bumped.',
      how:'Measure your tightest spot. Move a table or a spinner before adding anything new.',
      ev:['law', 'ADA: accessible routes at least 36 in clear (32 in for up to 24 in). A meta-analysis of crowding found tight space lowers satisfaction and spending.', 'ADA Standards ch. 4; Blut & Iyer 2020', 'https://www.access-board.gov/ada/chapter/ch04/']},
    lowcount: {w:97, saves:'law', t:'Have part of the counter no higher than 36 inches and at least 36 inches long.',
      why:'The ADA requires it, so a wheelchair user can pay and sign. It also makes a handy spot for kids and for signing special orders.',
      how:'A lower shelf or a small table at the end of the counter, kept clear.',
      ev:['law', 'ADA sales and service counters: a portion at most 36 in high and at least 36 in long.', 'ADA: Sales and service counters', 'https://archive.ada.gov/reachingout/l3salescounter.html']},
    window: {w:60, saves:'sales', t:'Make the window on the busier street a billboard.',
      why:'People passing decide in a few seconds whether a store is "for them". One clear theme answers that before they reach the door.',
      how:'One theme, few big items, few words. Change it monthly. Count the door for 2-4 weeks before and after to see if it works.',
      ev:['thin', 'Chains treat windows as paid selling space, but no measured study of bookstore windows was found.', 'Guardian via inkl, Waterstones', 'https://www.inkl.com/news/balancing-the-books-how-waterstones-came-back-from-the-dead']},
    seein: {w:58, saves:'theft', t:'Let people see in from the street, and let yourself see out.',
      why:'An open view feels safe to walk into, and adds eyes on the street.',
      how:'Nothing taller than chest height against the glass, except the one billboard display.',
      ev:['thin', 'Common small-store advice; not measured.', 'Shopify, small store design', 'https://www.shopify.com/blog/design-for-small-store']},
    landing: {w:56, saves:'sales', t:'Keep the first few steps clear, but not empty.',
      why:'Coming in from outside, people take a moment to adjust. Small items and long signs at the threshold get walked past.',
      how:'No small items or long signs right at the door. Put one bold display a few steps in.',
      ev:['some', 'The 10-ft "dead zone" is a consultant\'s observation; the one peer-reviewed test (715 shoppers) found products right at the entrance did sell more.', 'Otterbring 2018, IJRDM', 'https://www.emerald.com/insight/content/doi/10.1108/IJRDM-03-2017-0053/full/html']},
    first: {w:66, saves:'sales', t:'Put one "new or trending" table where people first stop.',
      why:'About a third of book buyers decide in the store. The first thing they see sets what they browse for.',
      how:'One low table, face-up books, one sign. Change it weekly; it\'s the fastest proof the store is alive.',
      ev:['strong', '18% of book purchases were impulse buys and 16% were "came for a book, no title in mind".', 'BookNet Canada, 2024 buyers', 'https://booknetcanada.ca/blog/2025/05/05/canadian-book-buyers-in-2024/']},
    baskets: {w:50, saves:'sales', t:'Put baskets by the door and at your biggest section.',
      why:'People stop shopping when their hands are full.',
      how:'A small stack of hand baskets at the door and another where people pile up (a stack of six manga volumes slips).',
      ev:['some', 'Basket carriers bought more impulse items at checkout than cart users. No direct test of offering baskets was found.', 'Van den Bergh et al. 2011, JMR', 'https://www.rsm.nl/discovery/2013/embodied-myopia-and-purchasing-behaviour/']},
    bestbay: {w:52, saves:'sales', t:'Put your best stock at the start of each shelf run, in the middle, at about eye level.',
      why:'People dip into the first few feet of a shelf run and look at the middle most. The bottom shelf is the weakest.',
      how:'Best sellers and face-outs in the first 3-4 ft of each run, middle shelves. Overstock and slow items low.',
      ev:['strong', 'In a randomized test across 60 supermarkets, shelf height was the biggest sales lever (+39% worst to best), best at about 51-53 in (eye level). Items in the horizontal center were also noticed more (80% vs 65%).', 'Drèze, Hoch & Purk 1994; Chandon et al. 2009', 'https://flora.insead.edu/fichiersti_wp/inseadwp2008/2008-51.pdf']},
    valuable: {w:70, saves:'theft', t:'Keep small, pricey items where the counter can see them.',
      why:'With one person working, the counter\'s view is your security. High-value, pocket-size items belong in it.',
      how:'Collectibles, box sets and pricey small items within 10-15 ft of the counter, or in a case. A visible camera dome over the far corner helps.',
      ev:['strong', 'In the 47-store trial, domes, public-view screens and locked boxes all reduced theft of targeted items.', 'Loss Prevention Research Council trial', 'https://www.ojp.gov/ncjrs/virtual-library/abstracts/controlling-retail-theft-cctv-domes-cctv-public-view-monitors-and']},
    onedoor: {w:62, saves:'theft', t:'Use one public door when one person is working.',
      why:'Every door is a place to watch. One door, beside the counter, lets one person greet everyone and see everyone leave.',
      how:'Lock or sign the second door ("Please use the Fifth Ave door") during single-staff hours, if the fire code allows. Ask the fire inspector.',
      ev:['thin', 'Standard loss-prevention practice; not measured in small shops. Exits required by fire code must stay usable.', 'Shopify, small store design', 'https://www.shopify.com/blog/design-for-small-store']},
    seats: {w:40, saves:'sales', t:'Put a seat or two where the counter can see them.',
      why:'A seat keeps companions happy, which keeps the shopper browsing longer. Kids\' corners work when parents can see them.',
      how:'One or two chairs near a slow section the counter can see. A small kids\' rug near picture books.',
      ev:['thin', 'Consultants recommend it ("the husband chair"); no published numbers. Groups of three or more buy more on impulse (65% vs 57%).', 'POPAI survey; Underhill', 'https://lithub.com/bring-back-the-big-comfortable-bookstore-reading-chair']},
    backwork: {w:76, saves:'hours', t:'Move receiving, pricing and buying-in off the sales floor.',
      why:'Work on the floor gets interrupted and clutters the room. In a back room it goes faster, and the floor stays shoppable.',
      how:'Pick one back room for boxes in, pricing and used-book intake. Keep a bell or a door chime so you hear the front.',
      ev:['thin', 'Standard store operations practice; not measured.', 'Store practice', '']},
    hours: {w:85, saves:'hours', t:'Find your slowest hours and cut those first, never the busy ones.',
      why:'Fewer of your own hours only works if the hours you drop were already quiet. Being short at busy times loses real money.',
      how:'Shopify Analytics → Reports → Sales by hour of day, last 90 days. Drop or hand off the bottom few hours; keep every peak covered.',
      ev:['strong', 'Adding staff at busy times raised revenue 4.5% across 168 stores; most stores were understaffed at peaks.', 'Fisher, Gallino & Netessine; Wharton', 'https://knowledge.wharton.upenn.edu/article/retail-staffing-model/']},
    measure: {w:64, saves:'sales', t:'Measure what each section earns per foot of shelf.',
      why:'Space is your scarcest thing. A section earning half as much per foot is a candidate to shrink, and the best one to grow.',
      how:'Measure the shelf feet of each section below. The app joins it to your sales by category.',
      ev:['some', 'In one small store, used books filled about 80% of the space but brought in about 10% of revenue.', 'ABA, Old is new again', 'https://bookweb.org/news/old-new-again-2nd-edition']}
  };
  const SAVES = {hours:['⏱️','Saves your hours'], sales:['💵','More sales'], theft:['🔒','Less theft'], law:['⚖️','Required by law']};

  // What a room could become. fit(room) decides if it shows; hours: does it cut owner hours (+), add (-), or neither (0).
  const IDEAS = [
    {id:'backroom', t:'Back room for receiving, pricing and used-book buying', ic:'📦', min:60, from:['kitchen','storage','office'], hours:+1,
      earn:'Saves time: work goes faster off the floor, and the floor stays shoppable.', cost:'Shelving and a table. Low.', check:'None if it stays storage.'},
    {id:'events', t:'Events and book-club room', ic:'🎤', min:150, from:['kitchen','storage','event'], hours:0,
      earn:'Brings people in at hours you choose to staff. Can rent by the hour to clubs and classes.', cost:'Chairs, a table, light. Low to medium.', check:'Change of use to assembly: ask the building inspector. About 1 person per 15 sq ft with tables and chairs.'},
    {id:'kids', t:'Kids\' reading corner', ic:'🧸', min:40, from:['sales','storage'], hours:0,
      earn:'Gives kids something to do while parents shop. Nobody has measured what it earns in a small shop, so start small.', cost:'A rug, low shelves, a bin. Low.', check:'Must be where the counter and parents can see it.'},
    {id:'lounge', t:'Reading lounge (manga corner)', ic:'🛋️', min:60, from:['sales','event'], hours:0,
      earn:'Longer stays and a reason to choose you over online. Keep it in the counter\'s view.', cost:'Two to four seats. Low.', check:'Keep 36 in walkways around it.'},
    {id:'makers', t:'Local makers wall (consignment)', ic:'🧺', min:30, from:['sales','entry'], hours:0,
      earn:'New gift stock with no money up front; makers bring their own fans.', cost:'A shelf and a consignment agreement.', check:'Track consignment sales separately in Shopify.'},
    {id:'popup', t:'Rentable pop-up or class space', ic:'🗓️', min:120, from:['kitchen','storage','event'], hours:+1,
      earn:'Rent income without selling time.', cost:'Medium: a lock, a calendar, a simple agreement.', check:'Insurance and change-of-use with the inspector.'},
    {id:'cafe', t:'Café or coffee bar', ic:'☕', min:120, from:['kitchen'], hours:-1,
      earn:'Longer stays; one UK sample of bookshops with cafés grew sales 3% while those without fell 5% (correlation only).', cost:'High: equipment, food license, inspections, and someone on the bar.', check:'Food license and health inspection. Adds the most labor of any idea here.'},
    {id:'studio', t:'Photo and video corner for posts', ic:'📸', min:20, from:['sales','office'], hours:+1,
      earn:'A ready spot to shoot new arrivals for social posts in minutes.', cost:'A shelf backdrop and a light. Low.', check:'None.'},
    {id:'rental', t:'Another short-term rental unit', ic:'🛏️', min:200, from:['storage','living'], hours:-1,
      earn:'Rental income, if the space can legally become sleeping rooms.', cost:'High: egress windows, smoke/CO alarms, license.', check:'Building code (egress) and a tourist rooming house license.'}
  ];

  // Forms that ask for building numbers. Each line says what is asked and which rooms feed it.
  const FORMS = [
    {id:'tax', t:'Taxes: splitting a mixed-use building', ic:'🧾',
      what:'Your preparer splits building costs (depreciation, property tax, insurance, utilities) by square feet: the store\'s share on Schedule C, rentals on Schedule E, your home is personal. Shared space (halls, stairs, mechanical rooms) is split in the same ratio as the rest.',
      src:['IRS Publication 527 (rental part of a building)', 'https://www.irs.gov/publications/p527']},
    {id:'rental', t:'Short-term rental / tourist rooming house license', ic:'🛏️',
      what:'Wisconsin asks how many rental units and rooms you rent, and the local health agent inspects. Your rooms marked "Rental unit" are listed with their sizes.',
      src:['Wisconsin DATCP, Tourist rooming house', 'https://datcp.wi.gov/Pages/Programs_Services/TouristRoomingHouses.aspx']},
    {id:'occupancy', t:'Occupancy estimate (fire and building inspector)', ic:'👥',
      what:'An estimate of how many people each room may hold, from building-code load factors. Only the inspector sets the real number.',
      src:['International Building Code 2021, Table 1004.5', 'https://codes.iccsafe.org/content/IBC2021P1/chapter-10-means-of-egress']},
    {id:'food', t:'Kitchen or food license', ic:'🍳',
      what:'Plan reviews ask for the kitchen\'s length, width and square feet, and what sits where. Your kitchen rooms are listed with their sizes.',
      src:['Wisconsin Admin. Code ATCP 75 (retail food establishments, plan review)', 'https://docs.legis.wisconsin.gov/code/admin_code/atcp/055/75']},
    {id:'insure', t:'Insurance and lender forms', ic:'🛡️',
      what:'Total square feet, square feet the business uses, and number of floors.', src:null}
  ];

  window.SSSpaceData = {CHECKED, USES, TAXUSE, LEVELS, STRENGTH:S, QUESTIONS, RULES, SAVES, IDEAS, FORMS,
    parcelHelp:{t:'Find your building\'s size in public records', steps:[
      'Search your county name plus "GIS parcel map" (in Wisconsin: the statewide parcel map below). Click your lot: it shows the parcel number, lot size and often the frontage and depth.',
      'Your city or county assessor\'s property record card has the building\'s square feet by floor and a sketch. Ask the assessor\'s office for a copy if it isn\'t online.',
      'Old papers help too: the closing statement, a home inspection, a license application, or a kitchen plan.',
      'Public records give the outside of the building. A tape measure gives the rooms; the app needs rooms for taxes, licenses and layout.'],
      links:[['Wisconsin statewide parcel map', 'https://www.sco.wisc.edu/parcels/data/']]}};
})();

// The "Learn this" lesson on Your space, its "?" line, and where it shows.
(function(){
  const B = window.SSBasicsData; if (!B) return;
  B.lessons.space = {id:'space', checked:'2026-12-05', ch:'setup', ic:'🗺️', t:'Lay out your store for how people shop', min:5, who:'manager',
    now:'Where things sit decides what gets seen, found and bought, and how many questions you answer all day.',
    tip:'Start at the counter: if you can see the door and every aisle from there, one person can run the room.',
    short:['Most of shopping happens below thinking: people walk to what they came for, look at the middle of a shelf, grab what\'s by the register, and leave when they get bumped. About a third of book buyers decide in the store, so the floor is your best salesperson.',
      'The other part is conscious: they need to find the section, see how it\'s ordered, and trust a pick. Signs, order cards and staff picks do that without you. That\'s how a store makes the same money with fewer of your hours.'],
    steps:['Enter your rooms with their sizes once. Taxes, licenses and How you compare reuse them.',
      'Do the floor walk: answer each question standing in the store.',
      'Work the moves from the top. Required-by-law moves first, then the ones that save your hours.',
      'Change one thing at a time and give it 2-4 weeks before you judge it (a Trial works well).',
      'Measure the shelf feet of each section, so the app can show what each foot earns.'],
    numbers:[['Book purchases decided in the store', 'About 1 in 3 (BookNet Canada 2024)'],
      ['Checkout snack sales after removing them from the checkout', 'Down 17% (UK supermarkets)'],
      ['Same books turned face-out', 'Borrowed 43% more (library study)'],
      ['Narrowest legal walkway', '36 inches (ADA)']],
    roles:{manager:'Do the floor walk once a season and after any big move. Write what you changed in the shift note.', owner:'Enter the rooms once. The same sizes fill your tax split and license forms.'},
    deep:[
      {t:'What\'s solid and what\'s myth', p:['Solid: face-outs and more facings get noticed; a draw at the back pulls people through; the checkout sells small things; cramped aisles hurt. Myths or overclaims: a 10-foot "dead zone" inside every door (the one real test found entrance items sold more), "everyone turns right" (it\'s a modest lean), "70% of purchases are impulse" (better studies say far less).']},
      {t:'Why the counter comes first', p:['In a small store with one person working, the counter\'s view is your second employee: greeting, help and theft prevention all come from where you stand. Every other move is easier once the counter sees the room.']},
      {t:'Measuring in one store', p:['A single store can only see big changes. Pick one change, set the weeks in advance, count the door and the receipts, and only trust a big difference. Small wiggles are noise.']}],
    ev:[['18% of book purchases were impulse buys and 16% were "came to buy a book, no title in mind"; 53% of in-person buyers first saw the book on a regular shelf.', 'BookNet Canada, Canadian book buyers in 2024', 'https://booknetcanada.ca/blog/2025/05/05/canadian-book-buyers-in-2024/', 'strong'],
      ['Removing snacks from supermarket checkouts cut purchases of them 17%, still over 15% lower a year later.', 'Ejlerskov et al. 2018, PLOS Medicine (Cambridge summary)', 'https://www.cam.ac.uk/research/news/removing-sweets-and-crisps-from-supermarket-checkouts-linked-to-dramatic-fall-in-unhealthy-snack', 'strong'],
      ['Items in the horizontal center of a shelf were noticed and chosen more; doubling facings raised noticing from 60% to 76%.', 'Chandon, Hutchinson, Bradlow & Young 2009, Journal of Marketing', 'https://flora.insead.edu/fichiersti_wp/inseadwp2008/2008-51.pdf', 'strong'],
      ['Products placed right at a store entrance sold more, contrary to the "dead zone" idea (two field studies, 715 customers).', 'Otterbring 2018, IJRDM', 'https://www.emerald.com/insight/content/doi/10.1108/IJRDM-03-2017-0053/full/html', 'some']],
    links:[['Your space','#/space'],['Try a change','#/trial'],['How you compare','#/compare']],
    sources:['https://booknetcanada.ca/blog/2025/05/05/canadian-book-buyers-in-2024/','https://flora.insead.edu/fichiersti_wp/inseadwp2008/2008-51.pdf','https://www.access-board.gov/ada/chapter/ch04/'],
    unsure:['Almost all the hard numbers come from supermarkets and libraries; no one has measured layout changes in a small bookstore. Read effect sizes as direction, not a promise.']};
  // Sitcom cold open (reuses the drawn, QA-checked still sitcom-findout-1: Margot as a customer, Sam guessing, June coaching).
  const SC = window.SSSitcomData;
  if (SC) SC.SCENES['lesson:space'] = {ep:'Volume Three', trope:'The customer who asks twice', scenes:[
    {at:'now', title:'Cold open', art:'sitcom-findout-1',
      feel:{margot:'customer, patient and amused: purse on her arm, gesturing a book shape with her hands', sam:'guessing too fast: already pulling a thick book off the shelf', june:'coaching from behind the counter: open palm toward Margot, eyebrow raise'},
      say:[['margot','Where\'s volume three? I\'ve asked twice now.', 25], ['sam','Somewhere between two and four!', 55], ['june','A sign could have told her that before she asked.', 80]],
      numbers:{head:'About a third of book sales are decided inside the store. That is the part your layout moves.',
        rows:[['good','Sales a layout can move (about 1 in 3)',50000],['bad','Sales planned before they walked in',101000]],
        note:'Example: $151,000 of sales a year. Share decided in store from BookNet Canada\'s 2024 buyer study (18% impulse + 16% no title in mind).',
        src:[['BookNet Canada: Canadian book buyers in 2024','https://booknetcanada.ca/blog/2025/05/05/canadian-book-buyers-in-2024/']]},
      learn:'Do the floor walk. Every "No" becomes a move, best first: legal musts, then what saves your hours.', step:2}
  ]};
  B.learnAt = Object.assign(B.learnAt || {}, {space:['space']});
  const add = () => { const A = window.SSApp; if (A && A.addScreenTips) A.addScreenTips({space:'Your building and rooms with their sizes (entered once, reused for taxes and licenses), a floor walk that turns into ranked moves with the why, and what each room could become.'}); };
  if (window.SSApp && window.SSApp.afterAll) window.SSApp.afterAll(add); else add();
})();
