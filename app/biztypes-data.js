// What do you run? The kinds of business Stube fits (Christian, Dec 9 2026: "a choice at the beginning, and a potential
// business they want to do"). One core app; each kind changes the words, the starter lists, which tools start on, the
// vendors and the "What it takes" page for someone still planning one. Data only: screens read it, nothing here is
// written by AI, and an owner's own answers (Setup, Teach your store, Store facts) always win over these defaults.
//
// Loads right after data.js and fills in D.BUSINESS_TYPES. Ids already in use (bookstore, retail, cafe, services) keep
// working for stores that picked them before. A kind's tools list is its base kind's list (the same array, so a module
// that adds itself to every kind reaches these too), minus `hide`.
//
// Each kind:
//   ic, name, fam (FAMILIES), base (bookstore|retail|cafe|services), depth: 'full' (everything below written and checked)
//     or 'starter' (words, lists and tools set; numbers and deeper guides still to come, and the page says so)
//   tiers        the role names it starts with (owner can rename under Setup)
//   words        thing/things (what you sell or do), place, ready (the "it's here" line), job (one unit of work)
//   hide         tool (module) ids that start off for this kind; the owner can still switch any of them on
//   hideViews    single screens that start hidden (book screens inside tools every kind uses)
//   titles       screen names that read better in this kind's words (view id -> title)
//   checklists   {open, close}: today's checklist before the owner changes it (cleaning: before and after a job)
//   gov          the "Start or register a business" kind it maps to (govpath-data.js TYPES)
//   plan         the "What it takes" page: line, day (a normal day), open (to open one), money ([what, number, source
//                name, url, strength]), vendors ([who, what]), hire, hard (what trips new owners), checked (date)
//   jobs         extra "Teach your store" starter jobs, same fields as knowhow-data.js STARTERS (types filled in here)
(function(){
  const D = window.APP_DATA; if (!D) return;
  const CHECKED = '2026-12-09';
  const FAMILIES = [
    ['shop', 'Shops'],
    ['food', 'Food and drink'],
    ['here', 'Services people come to'],
    ['away', 'Services at the customer\'s place'],
    ['lots', 'Lots and rentals']
  ];
  // Tools that only make sense for books (ISBN search, edition picker, manga test buys, spine reading, book mix).
  const BOOKISH = ['listorder', 'wantbook', 'testbuys', 'trends', 'shelfcount', 'bookmix', 'usedbooks', 'intake', 'stackprice'];
  // Screens inside shared tools that are about books (ISBN title search, publisher catalog imports); Vendor setup stays.
  // Series on the shelf (k01-k12: a café and a game shop were asked about "regulars who collect") is for book series too.
  const BOOK_VIEWS = ['titles', 'catalogs', 'series'];
  // Work done at the customer's place (cleaning, lawn, contractor): nothing on shelves and no boxes to check in, so Stock
  // starts with Vendors and cameras only. Any of these opens by link, and the owner can turn it on there.
  const SHELF_VIEWS = ['count', 'shelf', 'keepstock', 'receiving', 'damage', 'checkin', 'allin', 'orders', 'orderlog', 'restock', 'pricing', 'oneoff', 'productfix', 'onlinestore', 'buybudget', 'reinvest', 'firststock', 'changeline', 'neworder', 'fast', 'tobuy', 'trace', 'inventory', 'pricecheck', 'desk', 'stuckmap'];
  // Shelf tools a business without a shop floor doesn't need on day one.
  const NO_SHELF = ['count', 'keepstock', 'receiving'];
  const NO_COUNTER = ['till', 'register', 'shopify'];
  // Rental tools (Rental money, Your units, Turnover between guests): off for service kinds that don't rent rooms
  // (wave 8, zv316), until the store has a unit or a stay in; Modules can turn them on. "Another kind of service" keeps
  // them (a second location with rentals starts as that kind).
  const NO_RENT = ['staymoney', 'units', 'turnover'];
  // Work done at the customer's place (k08): no basement of their own, and plain names for
  // the two lists a crew does use. The owner can turn a screen back on from the link.
  const AWAY_OFF = ['downstairs'], AWAY_TITLES = {pickup:'Customer requests', out:'Supplies are low', incidents:'Incidents'};
  // Tools that only work with Shopify POS (live sync, the Shopify POS guide).
  const SHOPIFY_ONLY = ['shopify', 'posguide'];
  const TOAST = 'https://pos.toasttab.com/blog/on-the-line/how-much-do-coffee-shops-make';
  const DATCP_FM = 'https://datcp.wi.gov/Pages/Programs_Services/foodmanager.aspx';
  const FDA_CODE = 'https://www.fda.gov/food/fda-food-code/food-code-2022';
  const JOBBER = 'https://www.getjobber.com/academy/cleaning/is-a-cleaning-business-profitable/';
  const INSUREON = 'https://www.insureon.com/blog/steps-to-get-your-cleaning-business-bonded-and-insured-and-how-much-it-costs';
  const ICV2 = 'https://icv2.com/articles/markets/view/62035/big-growth-hobby-games-2025';

  const K = {
  // ---------- fully written ----------
  bookstore: {ic:'📚', fam:'shop', base:'bookstore', depth:'full', gov:'bookstore',
    words:{thing:'book', things:'books', place:'store', ready:'your book is in', job:'order'},
    plan:{line:'New and used books, special orders and the regulars who come for both.',
      day:['Open, count the drawer, check the holds shelf.', 'Ring up sales, help people find a book, take special orders for what you don\'t have.', 'Check in publisher boxes, reshelve, note what sold out.', 'Close: count the drawer, tidy, write the note for tomorrow.'],
      open:['A space with shelving and a register (most stores use a POS like Shopify or Square).', 'Wholesale accounts: publishers direct (Penguin Random House, HarperCollins, Macmillan, Simon & Schuster, Hachette) and a wholesaler for the rest.', 'A Wisconsin seller\'s permit and a resale certificate (S-211) so you don\'t pay sales tax on books you resell.', 'An opening order: new releases, steady backlist, local interest, and a few sections that are yours.'],
      money:[['Publisher discount on new books', 'often 40% to 50% off list', 'Each publisher sets its own terms: ask for yours', '', 'owner'],
        ['Special orders', 'aim for at least 40% margin; a 50% floor is common', 'One bookstore owner\'s own rule', '', 'owner']],
      vendors:[['Publishers direct', 'best discount, minimums, returns allowed'], ['A wholesaler (e.g. Bookazine)', 'one account for many publishers, smaller orders'], ['Faire', 'gifts and some publishers on terms'], ['Used: buyback and estate sales', 'highest margin, takes sorting time']],
      hire:'Front desk people who like talking about books; one shift lead who can open and close.',
      hard:['Too much money sitting on shelves in books that don\'t move.', 'Special orders that nobody tells the customer about when they arrive.', 'Competing on price with Amazon instead of on finding the right book.'],
      checked:CHECKED}},

  cafe: {ic:'☕', name:'Coffee shop or café', fam:'food', base:'cafe', depth:'full', gov:'cafe',
    tiers:{staff:'Barista', lead:'Shift lead', manager:'Manager', owner:'Owner'},
    words:{thing:'item', things:'items', place:'café', ready:'your order is ready', job:'order'},
    hide:BOOKISH, titles:{jot:'A customer order or request'},
    checklists:{
      open:['Check the fridges and cooler read 41°F or colder and write the numbers down', 'Turn on and dial in the espresso machine and grinders', 'Prep today\'s food and date-label everything you open or make', 'Restock cups, lids, sleeves, napkins and milk', 'Count the cash drawer', 'Sanitizer buckets made and tested'],
      close:['Write down the fridge and cooler temperatures again', 'Throw out anything past its date label and log the waste', 'Clean and backflush the espresso machine; clean grinders and brewers', 'Clean and sanitize counters, sinks and food-contact surfaces', 'Count the drawer and fill in the cash sheet', 'Note low supplies for the next order', 'Lights off, doors locked']},
    plan:{line:'Coffee, a short food menu and a room people want to sit in.',
      day:['Open early: temperatures, prep, dial in the espresso, count the drawer.', 'The morning rush is most of the day\'s money: speed and the same drink every time.', 'Afternoon: restock, prep for tomorrow, catering and custom orders.', 'Close: clean the machines, log waste and temperatures, count the drawer.'],
      open:['A Wisconsin retail food establishment license from DATCP or your county\'s health agent, with a pre-opening inspection.', 'A certified food protection manager within 90 days of opening (an approved exam, renewed every 5 years).', 'Equipment: espresso machine, grinders, brewer, fridges, three-compartment sink and hand sinks.', 'Suppliers for coffee, milk, food and paper goods, and a menu priced from real recipe costs.'],
      money:[['Cost of coffee, milk and food', 'about 30-35% of sales', 'Toast (POS company) guide', TOAST, 'rough'],
        ['Labor', 'about 24-40% of sales', 'Toast (POS company) guide', TOAST, 'rough'],
        ['Profit after all costs', 'often 15-25% at best; many shops make far less', 'Toast, citing UpMenu', TOAST, 'rough'],
        ['Food manager', 'at least one certified food protection manager; exam every 5 years', 'Wisconsin DATCP', DATCP_FM, 'strong'],
        ['Cold food', 'held at 41°F or colder', 'FDA Food Code (Wisconsin\'s rules follow it)', FDA_CODE, 'strong']],
      vendors:[['A coffee roaster', 'beans, often training and equipment help; local roasters are a selling point'], ['A dairy or grocery supplier', 'milk several times a week'], ['A foodservice distributor (Sysco, US Foods, Restaurant Depot)', 'food, cups, lids, cleaning supplies'], ['Equipment service', 'someone who can fix the espresso machine fast']],
      hire:'Baristas who stay calm in a rush; a shift lead who can open at 6 and handle the health inspector.',
      hard:['Recipe costs nobody wrote down, so prices don\'t cover the milk and cups.', 'A slow afternoon paying for a full staff.', 'Missing temperature logs and date labels on inspection day.', 'Owner working every opening shift with no one trained to cover.'],
      checked:CHECKED},
    jobs:[['temps', 'open', 'Taking fridge and cooler temperatures', 'How and when do you check the fridges, and where do the numbers get written?', 'First thing and at close. Thermometer is in the top drawer. Write it on the clipboard by the back sink. Anything over 41°F: tell the lead.', 1, 'staff'],
      ['dialin', 'open', 'Dialing in the espresso', 'How do you check the espresso is right each morning?', '18 grams in, about 36 out, 25-30 seconds. Too fast: finer grind. Taste the first one.', 1, 'staff'],
      ['labels', 'floor', 'Date labels and throwing things out', 'What gets a date label, and when does it get thrown out?', 'Anything opened or made here gets a label with today\'s date. Milk once opened: end of day 2. Write what you toss on the waste sheet.', 1, 'staff'],
      ['catering', 'orders', 'Taking a catering or big order', 'Someone wants 4 dozen pastries for Friday. What do you take down and who confirms it?', 'Name, phone, what and how many, pickup day and time. Write it on the order sheet; the lead confirms the price and takes half up front.', 2, 'lead']]},

  cleaning: {ic:'🧽', name:'Home or office cleaning', fam:'away', base:'services', depth:'full', gov:'cleaning',
    tiers:{staff:'Cleaner', lead:'Crew lead', manager:'Manager', owner:'Owner'},
    words:{thing:'cleaning', things:'cleanings', place:'business', ready:'we\'re all done at your place', job:'job'},
    hide:BOOKISH.concat(NO_SHELF, NO_COUNTER, 'staymoney'), titles:Object.assign({units:'Houses you clean', turnover:'Clean a house'}, AWAY_TITLES, {jot:'Someone wants a cleaning'}), hideViews:AWAY_OFF,
    checklists:{
      open:['Check today\'s jobs: address, time, crew and any notes from the customer', 'Load the car: vacuums, mops, cloths, the right products for each house', 'Keys and entry codes for today\'s houses', 'Text the first customer you\'re on the way'],
      close:['Take done photos of each room before you leave a house', 'Lock up and put the key back where the customer said', 'Wash the cloths and mop heads; restock the caddies', 'Write down any damage, breakage or customer request the same day', 'Note supplies that are running low']},
    plan:{line:'Cleaning homes or offices on a schedule, with a crew you can trust in someone else\'s house.',
      day:['Morning: load supplies, check today\'s houses, keys and notes.', 'Two or three jobs a crew, each with its own house checklist.', 'Done photos and a text to the customer before you leave.', 'Evening: laundry the cloths, restock, plan tomorrow\'s route.'],
      open:['General liability insurance (it pays if you break something or someone gets hurt).', 'A janitorial bond (pays the customer back if an employee steals; you repay the bond company).', 'Workers\' compensation once you hire: required in Wisconsin with 3 or more employees, or once you pay $500 or more in wages in a calendar quarter.', 'A price per visit you can defend, a house checklist and a way to hold keys safely.'],
      money:[['Profit after all costs', 'a healthy business makes about 20-40% (no study behind the range)', 'Jobber (software company) guide', JOBBER, 'rough'],
        ['House cleaner pay', 'about $17 an hour on average, top earners about $23', 'ZipRecruiter, cited by Jobber', JOBBER, 'rough'],
        ['General liability insurance', 'about $48 a month on average', 'Insureon (insurance broker), its own customers', INSUREON, 'solid'],
        ['Janitorial bond', 'about $11 a month; most pay $100-150 a year', 'Insureon, its own customers', INSUREON, 'solid'],
        ['Workers\' comp', 'about $136 a month on average', 'Insureon, its own customers', INSUREON, 'solid']],
      vendors:[['A janitorial supply house', 'concentrates, microfiber, mop heads at better than store prices'], ['Big-box, farm or home stores', 'fill-ins between orders'], ['An insurance agent who writes cleaning policies', 'liability, bond, workers\' comp in one place']],
      hire:'Careful, steady people you can trust alone in a house; one crew lead who checks the work and talks to customers.',
      hard:['Pricing by the hour you hope it takes, not the hour it really takes.', 'Keys and entry codes kept loose.', 'One unhappy customer with no done photos to show what was cleaned.', 'Driving time between houses that nobody counts.'],
      checked:CHECKED},
    jobs:[['housekeys', 'open', 'Keys and entry codes', 'How are customers\' keys and codes kept, and who can take them?', 'Keys on numbered tags in the lock box, never the address on the tag. Codes are never written down in the app; the owner gives them out for the day.', 1, 'staff'],
      ['housecheck', 'floor', 'The house checklist', 'What gets cleaned in every house, in what order?', 'Top to bottom, dry to wet: dust high, then surfaces, then floors last. Kitchen and baths every visit; extras only if on the job card.', 1, 'staff'],
      ['donephotos', 'close', 'Done photos', 'Which photos do you take before leaving a house, and why?', 'Kitchen, each bathroom, main floor, from the doorway. If a customer says something was missed, the photos show what we did.', 1, 'staff'],
      ['breakage', 'problems', 'If something breaks', 'You knock over a lamp at a customer\'s house. What happens next?', 'Stop, take a photo, tell the crew lead right away, and leave a note for the customer. Never hide it; the insurance only works if we report it.', 1, 'staff']]},

  games: {ic:'🎲', name:'Game and hobby shop', fam:'shop', base:'retail', depth:'full', gov:'retail',
    words:{thing:'game', things:'games', place:'shop', ready:'your game is in', job:'order'},
    hide:BOOKISH, titles:{jot:'A customer wants a game'},
    checklists:{
      open:['Count the cash drawer', 'Lights, music and open sign on', 'Set up the play tables for tonight\'s event', 'Check preorders and holds due today', 'Face the shelves and the new-release wall'],
      close:['Count the drawer and fill in the cash sheet', 'Put away demo games and count their pieces', 'Wipe and reset the play tables', 'Note what sold out for the next distributor order', 'Lights off, doors locked, alarm set']},
    plan:{line:'Board games, trading cards, miniatures and role-playing books, plus the tables where people play them.',
      day:['Open, check preorders and holds, face the new releases.', 'Help people pick a game; sell paints, sleeves and the next box.', 'Evenings: run the game night or tournament that brings the regulars back.', 'Close: reset the tables, note what sold out.'],
      open:['A room with shelves and play tables (the tables are why people come to you and not online).', 'Distributor accounts (e.g. Universal Distribution, ACD, PHD) and direct accounts like Games Workshop, which has its own rules.', 'A Wisconsin seller\'s permit and a resale certificate.', 'A weekly event calendar from day one.'],
      money:[['Hobby games market, 2025', '$3.66 billion, up 40%', 'ICv2 market estimate', ICV2, 'solid'],
        ['Trading card games', 'about two-thirds of hobby game dollars', 'ICv2 market estimate', ICV2, 'solid'],
        ['Sealed trading cards', 'thin: about 30-35% margin, often less after online price drops', 'Black Diamond Games (store owner) and ICv2 columns', '', 'rough']],
      vendors:[['Hobby distributors (Universal, ACD, PHD)', 'many publishers, weekly orders, tiered discounts'], ['Games Workshop direct', 'Warhammer; needs a shop with set hours'], ['Publishers direct', 'some board game and card companies sell straight to stores']],
      hire:'People who play and can teach a game in five minutes; someone organized to run events.',
      hard:['Money tied up in sealed product that drops in price.', 'Events that fill the room but don\'t sell anything.', 'Preorders and allocations nobody tracks.', 'Shoplifting of small, expensive cards and paints.'],
      checked:CHECKED},
    jobs:[['demo', 'customers', 'Teaching a game fast', 'How should staff teach a game to someone at the table?', 'Goal first, one turn, then play. Five minutes max. Point at the box price when they\'re having fun.', 2, 'staff'],
      ['gamenight', 'customers', 'Running game night', 'What happens on game night, start to finish?', 'Tables set by 5:30, sign-in sheet, $5 entry or a purchase, prizes as store credit, reset by 9:30.', 3, 'lead'],
      ['preorders', 'orders', 'Taking a preorder', 'How do you take a preorder, and when do people pay?', 'Name, phone, what and how many. Half up front for anything over $50. It goes on the preorder list right away.', 2, 'staff']]},

  // ---------- starter versions ----------
  gift: {ic:'🎁', name:'Gift shop', fam:'shop', base:'retail', depth:'starter', gov:'retail', words:{thing:'item', things:'items', place:'shop', ready:'your order is in', job:'order'}, hide:BOOKISH,
    plan:{line:'Gifts, cards, local goods and the seasons that sell them.', hard:['Buying for the holidays too late or too much.', 'Wholesale minimums that tie up cash.'], vendors:[['Faire and other wholesale sites', 'small minimums, some on terms'], ['Local makers on consignment', 'no upfront cost, a split when it sells']]}},
  boutique: {ic:'👗', name:'Clothing boutique', fam:'shop', base:'retail', depth:'starter', gov:'retail', words:{thing:'item', things:'items', place:'shop', ready:'your order is in', job:'order'}, hide:BOOKISH,
    plan:{line:'Clothing and accessories picked for your customers, by size and season.', hard:['Sizes left over at the end of a season.', 'Returns and fitting room theft.'], vendors:[['Wholesale markets and showrooms', 'order a season ahead'], ['Online wholesale (e.g. Faire)', 'smaller orders, faster']]}},
  hardware: {ic:'🔧', name:'Hardware store', fam:'shop', base:'retail', depth:'starter', gov:'retail', words:{thing:'item', things:'items', place:'store', ready:'your order is in', job:'order'}, hide:BOOKISH,
    plan:{line:'Thousands of small parts, keys, paint and the advice that goes with them.', hard:['Counting thousands of small items.', 'Competing with big-box prices.'], vendors:[['A hardware cooperative (e.g. Do it Best, Ace, True Value)', 'buying power, store brands, weekly trucks']]}},
  thrift: {ic:'♻️', name:'Thrift or consignment shop', fam:'shop', base:'retail', depth:'starter', gov:'retail', words:{thing:'item', things:'items', place:'shop', ready:'your item sold', job:'drop-off'}, hide:BOOKISH,
    plan:{line:'Used goods bought, donated or consigned, priced one at a time.', hard:['Sorting and pricing take most of the hours.', 'Consignor payouts and records.'], vendors:[['Consignors and donors', 'a written split and a pick-up-or-donate date'], ['Estate sales and buyouts', 'lots of stock at once']]}},
  florist: {ic:'💐', name:'Florist', fam:'shop', base:'retail', depth:'starter', gov:'retail', words:{thing:'arrangement', things:'arrangements', place:'shop', ready:'your flowers are ready', job:'order'}, hide:BOOKISH,
    plan:{line:'Fresh flowers that spoil in days, and the holidays and weddings that make the year.', hard:['Flowers thrown out unsold.', 'Valentine\'s Day and Mother\'s Day staffing.'], vendors:[['A wholesale florist', 'several deliveries a week'], ['A wire service', 'orders from other towns, for a fee']]}},
  pets: {ic:'🐾', name:'Pet store', fam:'shop', base:'retail', depth:'starter', gov:'retail', words:{thing:'item', things:'items', place:'store', ready:'your order is in', job:'order'}, hide:BOOKISH,
    plan:{line:'Food, supplies and maybe grooming, for regulars who come back every few weeks.', hard:['Heavy food bags with thin margins.', 'Rules for any live animals you sell.'], vendors:[['A pet distributor', 'food and supplies by the pallet or case']]}},
  retail: {ic:'🛍️', name:'Another kind of shop', fam:'shop', base:'retail', depth:'starter', gov:'retail', words:{thing:'item', things:'items', place:'shop', ready:'your order is in', job:'order'}, hide:BOOKISH,
    plan:{line:'Any shop that buys goods and sells them over a counter.', hard:['Cash tied up in stock that doesn\'t move.'], vendors:[]}},
  bakery: {ic:'🥐', name:'Bakery', fam:'food', base:'cafe', depth:'starter', gov:'cafe', tiers:{staff:'Counter', lead:'Shift lead', manager:'Manager', owner:'Owner'}, words:{thing:'item', things:'items', place:'bakery', ready:'your order is ready', job:'order'}, hide:BOOKISH, titles:{jot:'A customer order or request'},
    plan:{line:'Baking before dawn, a case that has to sell out, and custom orders.', hard:['Early hours every day.', 'What doesn\'t sell by close.'], vendors:[['A flour and baking supply distributor', 'flour, sugar, butter by the case']]}},
  diner: {ic:'🍳', name:'Restaurant or diner', fam:'food', base:'cafe', depth:'starter', gov:'cafe', tiers:{staff:'Server', lead:'Shift lead', manager:'Manager', owner:'Owner'}, words:{thing:'dish', things:'dishes', place:'restaurant', ready:'your order is ready', job:'order'}, hide:BOOKISH, titles:{jot:'A customer order or request'},
    plan:{line:'A full kitchen, servers and the regulars who come at the same time every day.', hard:['Food and labor costs that creep up.', 'Kitchen staff turnover.'], vendors:[['A foodservice distributor', 'most of the kitchen, delivered weekly']]}},
  // Wave 5 (zv287, council r123 B16): one service kind with salon words. Book, shelf, Shopify-only and rental tools start off.
  salon: {ic:'💇', name:'Salon, barber, spa or other service', fam:'here', base:'services', depth:'starter', gov:null, tiers:{staff:'Stylist', lead:'Lead stylist', manager:'Manager', owner:'Owner'}, words:{thing:'appointment', things:'appointments', place:'salon', ready:'see you at your appointment', job:'appointment', who:'client', whos:'clients', service:'service', services:'services'}, hide:BOOKISH.concat(NO_SHELF, SHOPIFY_ONLY, ['staymoney', 'units', 'turnover']),
    // zv299 #5: Today tiles a salon has no use for start hidden; opening one by a link offers the owner "Turn on".
    // (Customer pickup stays: it is where saved client requests are found.)
    hideViews:['downstairs', 'checkin'],
    plan:{line:'Appointments, chairs and the license every stylist needs.', hard:['No-shows and gaps in the book.', 'Chair rental vs employees.'], vendors:[['A beauty supply distributor', 'color, products to use and to sell']]}},
  fitness: {ic:'🏋️', name:'Fitness or yoga studio', fam:'here', base:'services', depth:'starter', gov:null, tiers:{staff:'Front desk', lead:'Instructor', manager:'Manager', owner:'Owner'}, words:{thing:'class', things:'classes', place:'studio', ready:'see you in class', job:'class'}, hide:BOOKISH.concat(NO_SHELF, NO_RENT),
    plan:{line:'Classes on a schedule, memberships and the instructors who keep people coming.', hard:['Members who stop coming in month three.', 'Instructors as contractors vs employees.'], vendors:[]}},
  autorepair: {ic:'🔩', name:'Auto repair shop', fam:'here', base:'services', depth:'starter', gov:null, tiers:{staff:'Technician', lead:'Lead tech', manager:'Service manager', owner:'Owner'}, words:{thing:'repair', things:'repairs', place:'shop', ready:'your car is ready', job:'job'}, hide:BOOKISH.concat(NO_RENT),
    plan:{line:'Cars in bays, parts ordered same day, and estimates customers trust.', hard:['Estimates that grow after the car is apart.', 'Parts markup and comebacks.'], vendors:[['Local parts stores and warehouses', 'same-day parts deliveries']]}},
  daycare: {ic:'🧸', name:'Child care center', fam:'here', base:'services', depth:'starter', gov:null, tiers:{staff:'Teacher', lead:'Lead teacher', manager:'Director', owner:'Owner'}, words:{thing:'child', things:'children', place:'center', ready:'see you at pickup', job:'day'}, hide:BOOKISH.concat(NO_SHELF, ['shopify'], NO_RENT),
    plan:{line:'Children, ratios, a state license and parents who need you every weekday.', hard:['Staff-to-child ratios on every shift.', 'Licensing paperwork and inspections.'], vendors:[]}},
  lawn: {ic:'🌱', name:'Lawn and landscaping', fam:'away', base:'services', depth:'starter', gov:null, tiers:{staff:'Crew member', lead:'Crew lead', manager:'Manager', owner:'Owner'}, words:{thing:'job', things:'jobs', place:'business', ready:'we\'re all done at your place', job:'job'}, hide:BOOKISH.concat(NO_SHELF, NO_COUNTER, NO_RENT), titles:Object.assign({}, AWAY_TITLES, {jot:'Someone wants a job done'}), hideViews:AWAY_OFF,
    plan:{line:'Seasonal crews, trucks and equipment, and a route of yards.', hard:['Winter, when the money stops (plowing fills the gap for some).', 'Equipment breakdowns mid-season.'], vendors:[['A landscape supply yard', 'mulch, stone, plants'], ['An equipment dealer', 'mowers and repairs']]}},
  contractor: {ic:'🔨', name:'Contractor or handyman', fam:'away', base:'services', depth:'starter', gov:null, tiers:{staff:'Helper', lead:'Lead carpenter', manager:'Project manager', owner:'Owner'}, words:{thing:'project', things:'projects', place:'business', ready:'your project is done', job:'project'}, hide:BOOKISH.concat(NO_SHELF, NO_COUNTER, NO_RENT), titles:Object.assign({}, AWAY_TITLES, {jot:'Someone wants a project done'}), hideViews:AWAY_OFF,
    plan:{line:'Bids, materials, permits and crews on job sites.', hard:['Bids that miss the real cost.', 'Getting paid on time.'], vendors:[['A lumber yard with a contractor account', 'materials on account, delivered']]}},
  services: {ic:'🧰', name:'Another kind of service', fam:'away', base:'services', depth:'starter', gov:null, tiers:{staff:'Front desk', lead:'Lead', manager:'Manager', owner:'Owner'}, words:{thing:'job', things:'jobs', place:'business', ready:'we\'re all done', job:'job'}, hide:BOOKISH,
    plan:{line:'Any business that sells work and time instead of goods.', hard:['Pricing your time high enough.'], vendors:[]}},
  carlot: {ic:'🚗', name:'Used-car lot', fam:'lots', base:'retail', depth:'starter', gov:'cars', tiers:{staff:'Lot attendant', lead:'Salesperson', manager:'Sales manager', owner:'Owner'}, words:{thing:'vehicle', things:'vehicles', place:'lot', ready:'your car is ready', job:'deal'}, hide:BOOKISH.concat(['shelfcount', 'keepstock']), titles:{jot:'A customer wants a vehicle'},
    plan:{line:'Buying cars at auction or trade-in, fixing them up and selling them with the right papers.', hard:['A dealer license and bond before the first sale.', 'Cars that sit on the lot losing value.'], vendors:[['Auto auctions', 'buy inventory; dealer license needed'], ['A reconditioning shop', 'fix and detail before sale']]}},
  stays: {ic:'🛏️', name:'Short-term rentals (Airbnb, Vrbo)', fam:'lots', base:'services', depth:'starter', gov:'stays', tiers:{staff:'Cleaner', lead:'Turnover lead', manager:'Host', owner:'Owner'}, words:{thing:'stay', things:'stays', place:'rentals', ready:'your place is ready', job:'turnover'}, hide:BOOKISH.concat(NO_SHELF, NO_COUNTER), titles:{jot:'A guest request'},
    checklists:{open:['Check today\'s check-outs and check-ins', 'Confirm each unit is turned over before check-in time', 'Check messages and reviews'],
      close:['Note supplies that are running low', 'Report anything that needs repair', 'Confirm tomorrow\'s guests have their instructions']},
    plan:{line:'Turnovers between guests, a cleaner you can count on, and the local license.', hard:['Same-day turnovers on busy weekends.', 'Room tax and local license rules.'], vendors:[['Linen and supply stores', 'sheets and towels at a set par per unit']]}}
  };

  // Build D.BUSINESS_TYPES from the list (keeps each base kind's tools array, so later modules reach every kind).
  const BT = D.BUSINESS_TYPES, base = {};
  Object.keys(BT).forEach(id => { base[id] = BT[id]; });
  const ORDER = Object.keys(K);
  const out = {};
  ORDER.forEach(id => { const k = K[id], b = base[k.base] || base.retail;
    out[id] = Object.assign({}, b, k, {id, name:k.name || (base[id] && base[id].name) || id, tiers:k.tiers || b.tiers,
      items:(k.words && k.words.things) || b.items, usesIsbn:id === 'bookstore', modules:b.modules, hide:k.hide || [], hideViews:(id === 'bookstore' ? [] : BOOK_VIEWS).concat(k.fam === 'away' && (k.hide || []).includes('till') ? SHELF_VIEWS : [], k.hideViews || []), titles:Object.assign(id === 'bookstore' ? {} : {jot:'Customer wants something'}, k.titles)}); });
  Object.keys(BT).forEach(id => delete BT[id]);
  ORDER.forEach(id => { BT[id] = out[id]; });

  // Teach your store: each kind's own starter jobs, in the STARTERS shape (types limits them to that kind).
  D.TYPE_JOBS = ORDER.flatMap(id => (K[id].jobs || []).map(j => [j[0], j[1], j[2], j[3], j[4], j[5], j[6], [id]]));
  D.BIZ = {FAMILIES, CHECKED, BOOKISH, BOOK_VIEWS, NO_RENT};
})();
