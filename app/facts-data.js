// Store facts: the list of facts about the store that the owner gives the app once, and every feature reads.
// (Christian, Dec 5 2026: "I would prefer it just backend add it to a structure that is automated into its cross use
// that the ai doesn't have to manage and keep personalized structure for.")
//
// Each fact has ONE home:
//   stored  - a row in the store_facts table (supabase/facts.sql), typed and checked by the database.
//   calc    - worked out from other facts (for example the selling floor from the rooms), never typed twice.
//   linked  - kept by the screen that owns it (the team list, vendors, Business details); read here, changed there.
// Rooms and sections live in store_spaces, and tasks/routines (opening, closing, weekly...) in store_routines.
// Features read facts with A.facts.get('key') (app/facts.js). AI may help turn a voice note into fields; it never
// stores, links or reshapes anything.
//
// Fields: g group, t label, kind (text, number, sqft, money, percent, boolean, choice, hours, map), see (lowest level
// that can read it: staff, lead, manager, owner), opts (choice), help, def (default when nothing is set),
// say (words that point to this fact in a typed or spoken sentence, for "Say it" on #/facts).
// USED (below) says which screens read each fact. tests/facts-test.js checks it against the code, so the
// "Where this is used" line on #/facts stays true.
// tools/build-facts-sql.js writes STORED into supabase/facts.sql (the database's list of allowed keys and types).
(function(){
  const YN = [['yes','Yes'],['no','No'],['unsure','Not sure']];
  const GROUPS = [
    {id:'business', t:'Your business', ic:'🏷️', what:'Name, kind of store and where it is.'},
    {id:'building', t:'Your building', ic:'🏠', what:'Rooms, sizes and what each space is used for.'},
    {id:'hours', t:'Hours and routines', ic:'🕰️', what:'When you\'re open, and the jobs that happen every day or week.'},
    {id:'money', t:'Money settings', ic:'💰', what:'Targets the money screens use.'},
    {id:'people', t:'People and vendors', ic:'🤝', what:'Who works here and who you buy from.'},
    {id:'ai', t:'AI help', ic:'✳️', what:'Whether the app uses AI, or runs on plain rules and by-hand steps only.'}
  ];
  const FACTS = {
    // ---------- business ----------
    'business.name':        {g:'business', t:'Store name', kind:'text', see:'staff', linked:'#/setup', help:'The name customers know. Change it under Setup.'},
    'business.type':        {g:'business', t:'Kind of business', kind:'text', see:'staff', linked:'#/setup', help:'Sets the role names and which parts of the app start on.'},
    'business.store_type':  {g:'business', t:'Kind of store, in your words', kind:'text', see:'staff', help:'For example: Independent bookstore with manga and local history', helpAny:'For example: Fabric and quilting shop with classes', say:['kind of store','store type']},
    'business.year_started':{g:'business', t:'Year you started', kind:'number', see:'staff', min:1800, max:2100, say:['started in','opened in','year started']},
    'business.phone':       {g:'business', t:'Store phone', kind:'text', see:'staff', say:['phone','number is']},
    'business.website':     {g:'business', t:'Website', kind:'text', see:'staff', say:['website','site is']},
    'business.street':      {g:'business', t:'Street address', kind:'text', see:'staff', say:['address','street']},
    'business.city':        {g:'business', t:'City', kind:'text', see:'staff', say:['city','town']},
    'business.state':       {g:'business', t:'State', kind:'text', see:'staff', help:'Two letters, like WI', say:['state']},
    'business.zip':         {g:'business', t:'ZIP', kind:'text', see:'staff', say:['zip']},
    'business.county':      {g:'business', t:'County', kind:'text', see:'staff', say:['county']},
    'business.downtown':    {g:'business', t:'Inside the downtown district?', kind:'choice', opts:YN, see:'staff', def:'unsure', say:['downtown']},
    // fixp14 (p31): local delivery the store does itself (Shopify takes the orders and the fee). Said once, shown on the
    // "Online orders, pickup and delivery" guide and in Ask the app. No money logic reads these.
    'delivery.area':        {g:'business', t:'Local delivery: where you deliver', kind:'text', see:'staff', help:'For example: within 5 miles of the store. Set the same area in Shopify so customers see it at checkout.', say:['deliver within','delivery area']},
    'delivery.fee':         {g:'business', t:'Local delivery: fee', kind:'money', see:'staff', min:0, max:1000, help:'What a customer pays for delivery. Set the same price in Shopify. 0 means free.', say:['delivery fee']},
    'delivery.who':         {g:'business', t:'Local delivery: who drives, and when', kind:'text', see:'staff', help:'For example: Sam drives on Saturdays.', say:['drives','delivers']},
    'business.legal':       {g:'business', t:'Legal name, EIN, seller\'s permit, SAN', tAny:'Legal name, EIN, seller\'s permit', kind:'text', see:'owner', linked:'#/bizinfo', secret:true, help:'Kept in Business details, owner only, for vendor forms.'},

    // ---------- building ----------
    'building.ownership':   {g:'building', t:'Do you own or rent the building?', kind:'choice', opts:[['own','We own it'],['rent','We rent or lease it'],['unsure','Not sure']], see:'owner', def:'unsure', say:['own the building','rent the building','lease']},
    'building.historic':    {g:'building', t:'Historic building or district?', kind:'choice', opts:YN, see:'staff', def:'unsure', say:['historic']},
    'building.total_sqft':  {g:'building', t:'Whole building', kind:'sqft', see:'staff', calc:true, help:'Added up from your rooms. With no rooms yet, type it here.', say:['building is','whole building','total square feet']},
    'building.sales_floor_sqft': {g:'building', t:'Selling floor', kind:'sqft', see:'staff', calc:true, help:'The space customers shop in, not storage or apartments. Added up from rooms marked "Selling floor".', say:['selling floor','sales floor','store floor','shop floor']},
    'building.shelf_ft':    {g:'building', t:'Feet of shelf', kind:'number', see:'staff', calc:true, help:'Added up from the shelf feet of each section.', say:['feet of shelf','shelf feet']},
    'building.sqft_by_use': {g:'building', t:'Square feet by use', kind:'map', see:'staff', calc:true, help:'Selling floor, stock room, office, rentals... from your rooms.'},
    'building.sqft_by_tax_use': {g:'building', t:'Square feet for taxes', kind:'map', see:'owner', calc:true, help:'Business, rental, personal and shared space, for the tax split and depreciation. Ask your tax preparer before you rely on it.'},
    'building.spaces':      {g:'building', t:'Rooms and sections', kind:'number', see:'staff', linked:'#/facts/rooms', help:'Each room once, with its size and use. Sections and spots sit inside rooms.'},

    // ---------- hours and routines ----------
    'hours.week':           {g:'hours', t:'Open hours', kind:'hours', see:'staff', help:'Opening shows in the morning and closing near close.', say:['open','hours']},
    'routines.open':        {g:'hours', t:'Opening routine', kind:'number', see:'staff', linked:'#/checklists'},
    'routines.close':       {g:'hours', t:'Closing routine', kind:'number', see:'staff', linked:'#/checklists'},

    // ---------- money ----------
    'money.margin_target':  {g:'money', t:'Margin you aim for on orders', kind:'percent', see:'lead', def:0.5, min:0, max:0.95, help:'Customer orders under this get flagged with the price that reaches it.', say:['margin']},
    'money.special_order_tiers': {g:'money', t:'Special-order pricing tiers', kind:'text', see:'lead', linked:'#/pricing'},
    // fixp1 (p02): a dropped card reader and a drawer low on change mid-rush. Front desk steps read these.
    'money.card_by_hand':   {g:'money', t:'Card reader down: may staff type a card in by hand on the register?', kind:'choice', opts:[['yes','Yes, with the customer there'],['no','No: cash, or hold the item'],['unsure','Not decided yet']], see:'staff', def:'unsure',
                             help:'Shown in Ring up a sale when the reader stops. In Shopify, manual card entry must be turned on for staff.', say:['type a card in','key in a card','manual card']},
    'money.change_where':   {g:'money', t:'Where spare coin rolls and small bills are kept, and who can get them', kind:'text', see:'staff', nocode:true, help:'For example: Rolls in the office drawer. A manager or the owner opens the safe. Never type a safe code here.', say:['spare change','coin rolls','rolls are']},
    'owner.hours_per_week': {g:'money', t:'Hours you work in the business in a usual week', kind:'number', see:'owner', min:0, max:120, help:'Used to work out what you earn per hour.', say:['i work','hours a week']},

    // ---------- people and vendors ----------
    'people.team':          {g:'people', t:'Team', kind:'number', see:'staff', linked:'#/team'},
    'people.logins':        {g:'people', t:'Who can sign in', kind:'number', see:'owner', linked:'#/logins'},
    'vendors.list':         {g:'people', t:'Vendors', kind:'number', see:'lead', linked:'#/vendors'},

    // ---------- AI help (Christian, Dec 18 2026: "we need an option for a non AI build and an AI built in") ----------
    // built: the app's own AI helpers run (Ask, receipt and shelf photos, note tidy, phone robot...), on the store's AI key.
    // off:   no AI anywhere. Every screen uses its by-hand path and plain rules; the server refuses AI calls too.
    // own:   the app's AI helpers are off, but the owner's own Claude or ChatGPT may connect (Connect your AI, suggest-only).
    'ai.help':              {g:'ai', t:'How the app uses AI', kind:'choice', opts:[['built','Built-in AI helps'],['off','No AI: plain rules and by-hand steps'],['own','Only my own AI, connected']], see:'staff', def:'built',
                             help:'With no AI, every screen still works: you type or scan what the AI would have read, and Ask answers from your guides and rules. Your guides, lessons and rules stay current either way, because they are updated in the app itself.', say:['ai','artificial intelligence']}
  };
  // Where each fact is used: screen ids (A.VIEWS). Checked against the code by tests/facts-test.js.
  const USED = {
    'business.name':['handover','handbook','compare','website'],
    'business.state':['okay','easysetup','compare','heading','opps','bizinfo','govpath','aichats','bizplan','website','start','owed'],
    'business.county':['compare','heading','opps'],
    'business.city':['okay','opps','bizinfo','govpath','aichats','bizplan','website','owed'],
    'business.downtown':['opps','bizplan'],
    'delivery.area':['facts','guide'], 'delivery.fee':['facts','guide'], 'delivery.who':['facts','guide'],
    'business.street':['okay','bizinfo','govpath','website','owed'], 'business.zip':['okay','bizinfo','govpath','website','owed'], 'business.phone':['bizinfo','website','owed'], 'business.website':['bizinfo','owed'],
    'business.store_type':['bizinfo','aichats','bizplan','website','firststock'], 'business.year_started':['bizinfo','bizplan','books','sales'],
    'building.ownership':['opps','building'],
    'building.historic':['opps'],
    'building.sales_floor_sqft':['compare','bizinfo'],
    'building.total_sqft':['facts','building'],
    'building.sqft_by_tax_use':['facts'],
    'building.shelf_ft':['compare'],
    'building.spaces':['compare'],
    'hours.week':['easysetup','schedule','handover','handbook','home','aichats','bizplan','website','sales','week'],
    'routines.open':['checklists','kiosk','handover','handbook','bizplan'],
    'routines.close':['checklists','kiosk','handover','handbook','bizplan'],
    'money.margin_target':['listorder','tobuy','aichats'],
    'owner.hours_per_week':['heading'],
    'money.card_by_hand':['ringup','away'], 'money.change_where':['ringup','away'],
    'people.team':['team','schedule','timesheets','bizplan'],
    'vendors.list':['vendors','checkin','listorder','bizplan'],
    'ai.help':['ask','shelf','wantbook','notes','phone','records','connectai','facts']
  };
  // the first card on Today and Quick start ask for the town and state
  USED['business.state'].push('setup'); USED['business.city'].push('start', 'setup');
  // Room and section kinds and uses (store_spaces). tax: what the use usually counts as for the tax split.
  const SPACE_KINDS = [['building','Building'],['floor','Floor'],['room','Room'],['section','Section'],['spot','Spot']];
  const SPACE_USES = {
    sales:{t:'Selling floor', ic:'🛍️', tax:'business'}, register:{t:'Register / counter', ic:'💵', tax:'business'}, stock:{t:'Stock room', ic:'📦', tax:'business'},
    office:{t:'Office', ic:'🗂️', tax:'business'}, event:{t:'Events / classes', ic:'🎉', tax:'business'}, kitchen:{t:'Kitchen', ic:'🍳', tax:'business'},
    entry:{t:'Entry / hall / stairs', ic:'🚪', tax:'shared'}, restroom:{t:'Restroom', ic:'🚻', tax:'shared'}, storage:{t:'Storage / basement', ic:'🧺', tax:'shared'},
    rental:{t:'Rental unit', ic:'🛏️', tax:'rental'}, living:{t:'Where you live', ic:'🏡', tax:'personal'}, other:{t:'Other', ic:'▫️', tax:'shared'}
  };
  const TAX_USES = [['business','The store'],['rental','Rentals'],['personal','Personal'],['shared','Shared']];
  const WHEN = [['open','Opening'],['close','Closing'],['daily','During the day'],['weekly','Every week'],['monthly','Every month'],['as_needed','When needed'],['season','Once a season']];
  const DAYS = [['mon','Monday'],['tue','Tuesday'],['wed','Wednesday'],['thu','Thursday'],['fri','Friday'],['sat','Saturday'],['sun','Sunday']];
  const STORED = Object.keys(FACTS).filter(k => !FACTS[k].linked && !(FACTS[k].calc && (FACTS[k].kind === 'map')));
  // fixp15 (p31 #1): a screen that needs a page of its own ("#/guide" alone is "That guide was not found")
  const ONLINE = {guide:['#/guide/online', 'Online orders guide']}, USEAT = {'delivery.area':ONLINE, 'delivery.fee':ONLINE, 'delivery.who':ONLINE};
  window.SSFactsData = {GROUPS, FACTS, USED, USEAT, SPACE_KINDS, SPACE_USES, TAX_USES, WHEN, DAYS, STORED};
})();
