// Sample data for Downtown Stube. Everything here is made up except the demo store's public name.
// Replace with your own, or load from Supabase.
window.APP_DATA = {
  TIMEZONE: 'America/Chicago',
  // Role tiers, lowest to highest. Owners manage managers, managers manage staff.
  // The words shown for each tier come from the business type (below), and the owner can rename them under Setup.
  TIERS: [
    {id:'staff',   name:'Staff'},
    {id:'lead',    name:'Shift lead'},
    {id:'manager', name:'Manager'},
    {id:'owner',   name:'Owner'}
  ],
  // Business types. Each location picks one under Setup. A type sets the default words and which modules start on.
  // Add a type by copying one of these. "modules" lists the module ids that start switched on for that type.
  BUSINESS_TYPES: {
    bookstore: {name:'Bookstore', tiers:{staff:'Front desk', lead:'Shift lead', manager:'Store manager', owner:'Owner'},
      items:'titles', usesIsbn:true, modules:['shifts','scanner','frontdesk','training','guides','till','shopify','ask','hr','hiretrust','decide','ripple','weekly','events','voice','count','people','catalog','orders','listorder','wantbook','testbuys','notes','taxlog','receiving','allin','keepstock','trends','shelfcount','mailwatch','inventory','expenses','setup','logins','alerts','bizinfo','handover']},
    retail:    {name:'Retail shop', tiers:{staff:'Front desk', lead:'Shift lead', manager:'Store manager', owner:'Owner'},
      items:'products', usesIsbn:false, modules:['shifts','scanner','frontdesk','training','guides','till','shopify','ask','hr','hiretrust','decide','ripple','weekly','events','voice','count','people','catalog','orders','notes','taxlog','receiving','allin','keepstock','trends','mailwatch','inventory','expenses','setup','logins','alerts','bizinfo','handover']},
    cafe:      {name:'Café or food counter', tiers:{staff:'Barista', lead:'Shift lead', manager:'Manager', owner:'Owner'},
      items:'supplies', usesIsbn:false, modules:['shifts','scanner','frontdesk','training','guides','till','shopify','ask','hr','hiretrust','decide','ripple','weekly','events','voice','count','people','catalog','orders','notes','taxlog','receiving','allin','keepstock','trends','mailwatch','inventory','expenses','setup','logins','alerts','bizinfo','handover']},
    services:  {name:'Services or rentals', tiers:{staff:'Front desk', lead:'Lead', manager:'Manager', owner:'Owner'},
      items:'supplies', usesIsbn:false, modules:['shifts','scanner','frontdesk','training','guides','till','shopify','ask','hr','hiretrust','decide','ripple','weekly','events','voice','count','people','catalog','orders','notes','taxlog','receiving','allin','keepstock','trends','mailwatch','inventory','expenses','setup','logins','alerts','bizinfo','handover']}
  },
  // Paused for now (Dec 4 review): built and working, but off for new stores until real use shows they're worth the upkeep.
  // The owner can still switch any of them on under Modules.
  PAUSED: {
    phone:'Paused for now: a phone robot brings phone bills, call and text rules, and the risk of a bad call in front of a customer. Turn it on only if you want to try it.',
    rewards:'Paused for now: Shopify POS already has rewards apps, and a second app for customers to install is extra work for them.',
    opps:'Paused for now: grants and loans change often, so this list needs regular re-checking before you rely on it.'
  },
  // Locations (Steady Shift called these "homes" or "sites"). One is enough to start.
  // The demo shows one retail store and one service business under the same owner.
  SITES: [
    {id:'main',  name:'The Blessed Fig Tree', type:'bookstore'},
    {id:'stays', name:'Upstairs stays', type:'services'}
  ],
  // Modules the owner can switch on per location and per role (Modules screen). Feature files add their own with SSApp.register.
  MODULES: {},
  SEED: {
    inv: {
      main: [
        {isbn:'9780000000101', t:'Sample Novel', a:'A. Author', cat:'Fiction', cond:'new', have:2, min:3, sold30:9, cost:10.80, price:18.00, vendor:'Publisher A (direct)', lead:4, src:'stock'},
        {isbn:'9780000000200', t:'Sample Manga, Vol. 1', a:'B. Author', cat:'Manga', cond:'new', have:6, min:4, sold30:14, cost:6.00, price:11.99, vendor:'Publisher A (direct)', lead:4, src:'stock'},
        {isbn:'', sku:'GIFT-MUG-01', t:'Sample mug', a:'', cat:'Gifts', cond:'new', have:1, min:3, sold30:4, cost:7.00, price:16.00, vendor:'Faire: Sample Maker', lead:7, src:'stock', pack:4},
        {isbn:'9780000000309', t:'Local History Sampler', a:'C. Author', cat:'Local', cond:'new', have:1, min:2, sold30:3, cost:0, price:20.00, vendor:'Consignor 001', lead:0, src:'consign', split:0.6},
        {isbn:'9780000000408', t:'Used Classic (good)', a:'D. Author', cat:'Used', cond:'used', have:1, min:0, sold30:1, cost:2.00, price:6.50, vendor:'Buyback', lead:0, src:'used'}
      ],
      stays: [
        {isbn:'', sku:'STAY-TOWEL-SET', t:'Bath towel set', a:'', cat:'Linens', cond:'new', have:4, min:6, sold30:2, cost:18.00, price:0, vendor:'Supply B', lead:5, src:'supply'},
        {isbn:'', sku:'STAY-COFFEE-24', t:'Coffee pods (box of 24)', a:'', cat:'Guest supplies', cond:'new', have:1, min:2, sold30:3, cost:14.50, price:0, vendor:'Supply C', lead:3, src:'supply'}
      ]
    },
    exp: [
      {site:'main', date:'2026-11-03', cat:'Inventory purchases', amt:412.50, note:'Publisher order (sample)'},
      {site:'main', date:'2026-11-10', cat:'Rent or mortgage', amt:1800, note:'Sample'},
      {site:'stays', date:'2026-11-12', cat:'Supplies', amt:96.00, note:'Towels and coffee (sample)'},
      {site:'stays', date:'2026-11-14', cat:'Cleaning and janitorial', amt:45.00, unit:'Unit A', note:'Turnover clean (sample)'},
      {site:'stays', date:'2026-11-21', cat:'Cleaning and janitorial', amt:45.00, unit:'Unit B', note:'Turnover clean (sample)'},
      {site:'main', date:'2026-11-18', cat:'Utilities', amt:420.00, note:'Building electric and gas (sample)'}
    ],
    // Rental money (staymoney.js): sample stays, as an Airbnb or Vrbo download would bring them in
    stays: {stays: {units:['Unit A', 'Unit B', 'Unit C'], map:{'Sample loft':'Unit A', 'Sample suite':'Unit B'}, split:'nights', alloc:[{id:'al1', cat:'Utilities', from:'main', pct:30}], imports:[], sales:{}, rates:{state:5, county:0.5, city:''},
      inc:[
        {id:'si1', src:'airbnb', kind:'stay', key:'airbnb|stay|HMSAMPLE1|', code:'HMSAMPLE1', listing:'Sample loft', unit:'Unit A', guest:'Sample Guest', checkIn:'2026-11-07', checkOut:'2026-11-09', nights:2, gross:250, cleaning:45, fees:7.50, tax:13.75, taxBy:'platform', payout:242.50, paidOn:'2026-11-08'},
        {id:'si2', src:'airbnb', kind:'stay', key:'airbnb|stay|HMSAMPLE2|', code:'HMSAMPLE2', listing:'Sample loft', unit:'Unit A', guest:'Sample Guest', checkIn:'2026-11-20', checkOut:'2026-11-23', nights:3, gross:345, cleaning:45, fees:10.35, tax:18.98, taxBy:'platform', payout:334.65, paidOn:'2026-11-21'},
        {id:'si3', src:'vrbo', kind:'stay', key:'vrbo|SAMPLE-VR1|r1', code:'SAMPLE-VR1', listing:'Sample suite', unit:'Unit B', guest:'Sample Guest', checkIn:'2026-11-14', checkOut:'2026-11-16', nights:2, gross:230, cleaning:0, fees:18.40, tax:12.65, taxBy:'platform', payout:211.60, paidOn:'2026-11-15'}]}}
  },
  EXP_CATS: ['Inventory purchases','Supplies','Shipping and postage','Rent or mortgage','Utilities','Phone and internet','Payroll','Payroll taxes','Insurance','Licenses and permits','Card processing fees','Software and subscriptions','Marketing and events','Meals (business)','Travel','Vehicle (actual costs)','Professional fees','Education and training','Repairs','Other']
};
