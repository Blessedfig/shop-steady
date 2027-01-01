// Sample data for Downtown Stube. Everything here is made up, the demo store's name too (never a real store's name).
// Replace with your own, or load from Supabase.
// Sample dates are counted from today, so the demo never goes stale: day d of this month (never later than today).
const SAMPLE_DAY = d => { const t = new Date(), day = Math.min(d, t.getDate()); return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(day).padStart(2,'0'); };
// The demo store's regular bills for each earlier month of this year, so its tax year and history read like a real store's.
const SAMPLE_MONTHS = () => { const t = new Date(), out = [];
  for (let m = 0; m < t.getMonth(); m++){ const d = day => t.getFullYear()+'-'+String(m+1).padStart(2,'0')+'-'+String(day).padStart(2,'0');
    out.push({site:'main', date:d(1), cat:'Rent or mortgage', amt:1800, note:'Sample'},
      {site:'main', date:d(12), cat:'Utilities', amt:[310,290,240,180,150,170,210,215,160,190,260,320][m], note:'Electric and heat (sample)'},
      {site:'main', date:d(15), cat:'Phone and internet', amt:89.99, note:'Sample'},
      {site:'main', date:d(20), cat:'Insurance', amt:96, note:'Business owner\'s policy (sample)'},
      {site:'main', date:d(28), cat:'Card processing fees', amt:[260,240,300,310,330,350,360,340,320,330,380,520][m], note:'Sample'}); }
  return out; };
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
      items:'titles', usesIsbn:true, modules:['shifts','scanner','frontdesk','training','guides','till','register','shopify','posguide','desk','ask','hr','hiretrust','decide','ripple','weekly','events','voice','count','people','catalog','orders','trace','listorder','fast','wantbook','usedbooks','oneoff','bookintake','stackprice','talkorder','testbuys','notes','taxlog','receiving','allin','keepstock','trends','bookmix','buybudget','restock','reinvest','shelfcount','mailwatch','inventory','expenses','setup','logins','alerts','bizinfo','govpath','handover']},
    retail:    {name:'Retail shop', tiers:{staff:'Front desk', lead:'Shift lead', manager:'Store manager', owner:'Owner'},
      items:'products', usesIsbn:false, modules:['shifts','scanner','frontdesk','training','guides','till','register','shopify','posguide','desk','ask','hr','hiretrust','decide','ripple','weekly','events','voice','count','people','catalog','orders','trace','oneoff','notes','taxlog','receiving','allin','keepstock','trends','mailwatch','inventory','expenses','setup','logins','alerts','bizinfo','govpath','handover']},
    cafe:      {name:'Café or food counter', tiers:{staff:'Barista', lead:'Shift lead', manager:'Manager', owner:'Owner'},
      items:'supplies', usesIsbn:false, modules:['shifts','scanner','frontdesk','training','guides','till','register','shopify','posguide','desk','ask','hr','hiretrust','decide','ripple','weekly','events','voice','count','people','catalog','orders','trace','notes','taxlog','receiving','allin','keepstock','trends','mailwatch','inventory','expenses','setup','logins','alerts','bizinfo','govpath','handover']},
    services:  {name:'Services or rentals', tiers:{staff:'Front desk', lead:'Lead', manager:'Manager', owner:'Owner'},
      items:'supplies', usesIsbn:false, modules:['shifts','scanner','frontdesk','training','guides','till','register','shopify','posguide','desk','ask','hr','hiretrust','decide','ripple','weekly','events','voice','count','people','catalog','orders','trace','notes','taxlog','receiving','allin','keepstock','trends','mailwatch','inventory','expenses','setup','logins','alerts','bizinfo','govpath','handover']}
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
    {id:'main',  name:'Lantern Row Books', type:'bookstore'},
    {id:'stays', name:'Upstairs stays', type:'services'}
  ],
  // Modules the owner can switch on per location and per role (Modules screen). Feature files add their own with SSApp.register.
  MODULES: {},
  // fixp1 (website demo): the line at the top of the demo (shell.js shows it only in the demo; index.html #demoBar)
  DEMO: {banner:'Demo store, made-up numbers.'},
  SEED: {
    // Wave 10 (council r127 A): the sample store is in Wisconsin, saved like any owner would (state and its 5.5% rate).
    // Nothing else falls back to Wisconsin: a new store starts with no state and no rate.
    facts: {facts: {main: {'business.state': {val:'WI', source:'typed'}}, stays: {'business.state': {val:'WI', source:'typed'}}}, migrated: {}, spaces: [], routines: []},
    people: {margin: {taxPct: 5.5}},
    inv: {
      main: [
        {isbn:'9780000000101', t:'Little Women', a:'Louisa May Alcott', cat:'Fiction', cond:'new', have:2, min:3, sold30:9, cost:10.80, price:18.00, vendor:'Penguin Random House (direct)', lead:4, src:'stock'},
        {isbn:'9780000000200', t:'Spy x Family, Vol. 1', a:'Tatsuya Endo', cat:'Manga', cond:'new', have:6, min:4, sold30:14, cost:6.00, price:11.99, vendor:'Faire: VIZ Media', lead:4, src:'stock'},
        {isbn:'', sku:'GIFT-MUG-01', t:'Enamel camp mug', a:'', cat:'Gifts', cond:'new', have:1, min:3, sold30:4, cost:7.00, price:16.00, vendor:'Faire: Camp Goods Co.', lead:7, src:'stock', pack:4},
        {isbn:'9780000000309', t:'Northwoods Logging Days', a:'Local author', cat:'Local', cond:'new', have:1, min:2, sold30:3, cost:0, price:20.00, vendor:'Consignor: local author', lead:0, src:'consign', split:0.6},
        {isbn:'9780000000408', t:'The Old Man and the Sea (used, good)', a:'Ernest Hemingway', cat:'Used', cond:'used', have:1, min:0, sold30:1, cost:2.00, price:6.50, vendor:'Buyback', lead:0, src:'used'}
      ],
      stays: [
        {isbn:'', sku:'STAY-TOWEL-SET', t:'Bath towel set', a:'', cat:'Linens', cond:'new', have:4, min:6, sold30:2, cost:18.00, price:0, vendor:'Supply B', lead:5, src:'supply'},
        {isbn:'', sku:'STAY-COFFEE-24', t:'Coffee pods (box of 24)', a:'', cat:'Guest supplies', cond:'new', have:1, min:2, sold30:3, cost:14.50, price:0, vendor:'Supply C', lead:3, src:'supply'}
      ]
    },
    exp: [
      {site:'main', date:SAMPLE_DAY(3), cat:'Inventory purchases', amt:412.50, note:'Publisher order (sample)'},
      {site:'main', date:SAMPLE_DAY(1), cat:'Rent or mortgage', amt:1800, note:'Sample'},
      {site:'stays', date:SAMPLE_DAY(5), cat:'Supplies', amt:96.00, note:'Towels and coffee (sample)'},
      {site:'stays', date:SAMPLE_DAY(14), cat:'Cleaning and janitorial', amt:45.00, unit:'Unit A', note:'Turnover clean (sample)'},
      {site:'stays', date:SAMPLE_DAY(21), cat:'Cleaning and janitorial', amt:45.00, unit:'Unit B', note:'Turnover clean (sample)'},
      {site:'main', date:SAMPLE_DAY(18), cat:'Utilities', amt:420.00, note:'Building electric and gas (sample)'}
    ].concat(SAMPLE_MONTHS()),
    // Rental money (staymoney.js): sample stays, as an Airbnb or Vrbo download would bring them in
    stays: {stays: {units:['Unit A', 'Unit B', 'Unit C'], map:{'Sample loft':'Unit A', 'Sample suite':'Unit B'}, split:'nights', alloc:[{id:'al1', cat:'Utilities', from:'main', pct:30}], imports:[], sales:{}, rates:{state:5, county:0.5, city:''},
      inc:[
        {id:'si1', src:'airbnb', kind:'stay', key:'airbnb|stay|HMSAMPLE1|', code:'HMSAMPLE1', listing:'Sample loft', unit:'Unit A', guest:'Sample Guest', checkIn:'2026-11-07', checkOut:'2026-11-09', nights:2, gross:250, cleaning:45, fees:7.50, tax:13.75, taxBy:'platform', payout:242.50, paidOn:'2026-11-08'},
        {id:'si2', src:'airbnb', kind:'stay', key:'airbnb|stay|HMSAMPLE2|', code:'HMSAMPLE2', listing:'Sample loft', unit:'Unit A', guest:'Sample Guest', checkIn:'2026-11-20', checkOut:'2026-11-23', nights:3, gross:345, cleaning:45, fees:10.35, tax:18.98, taxBy:'platform', payout:334.65, paidOn:'2026-11-21'},
        {id:'si3', src:'vrbo', kind:'stay', key:'vrbo|SAMPLE-VR1|r1', code:'SAMPLE-VR1', listing:'Sample suite', unit:'Unit B', guest:'Sample Guest', checkIn:'2026-11-14', checkOut:'2026-11-16', nights:2, gross:230, cleaning:0, fees:18.40, tax:12.65, taxBy:'platform', payout:211.60, paidOn:'2026-11-15'}]}}
  },
  EXP_CATS: ['Inventory purchases','Food and ingredients','Supplies','Shipping and postage','Rent or mortgage','Utilities','Phone and internet','Payroll','Payroll taxes','Insurance','Licenses and permits','Card processing fees','Software and subscriptions','Marketing and events','Meals (business)','Travel','Vehicle (actual costs)','Professional fees','Education and training','Repairs','Other']
};
