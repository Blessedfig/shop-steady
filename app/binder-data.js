// The paper binder and "Keep your hands in" (binder.js): fixed content, no store's real data.
// Christian, Dec 10 2026: "Without this, someone is going to be very lost if they don't know how each login and area
// works. If something goes haywire in the system... a printed out guide, like actual paper sent to you. Disaster plan."
// And: "my mom had one of those. Here's all your business's paperwork, copies of... all of your vendors... all of your
// business contacts... your customers, maybe your top 100... a printable version of everything you can transfer to
// someone that's analog."
// And on freed time: "I can feel part of my brain atrophy that would normally be going towards organizing and planning...
// if someone was previously doing paperwork for 2 hours, now they just have 2 more hours a day... it's definitely a crutch."
//
//   FAILS       what can break, how you can tell, and what to do with only paper and Shopify
//   AUTOMATIONS what the app does by itself, how you'd notice it stopped, and the by-hand way
//   DRILLS      "manual day" drills: short hands-on practice so the skills behind the app stay alive
//   FREED       where freed hours can go, with starter ideas, and questions for a business that runs steady
//   FORMS       blank paper forms printed at the back of the binder
// Shopify offline facts checked 2026-12-10 against help.shopify.com (offline features, offline card payments).
// Re-check each January, with the other CHECKED dates.
(function(){
  const CHECKED = '2026-12-10';
  const U = {
    shopOff:'https://help.shopify.com/en/manual/sell-in-person/shopify-pos/selling-offline/offline-features',
    shopCard:'https://help.shopify.com/en/manual/sell-in-person/shopify-pos/selling-offline/offline-payments',
    shopStatus:'https://www.shopifystatus.com/',
    readyBcp:'https://www.ready.gov/sites/default/files/2020-03/business-continuity-plan.pdf',
    arthur:'https://doi.org/10.1207/s15327043hup1101_3',
    casner:'https://doi.org/10.1177/0018720814535628',
    bainbridge:'https://doi.org/10.1016/0005-1098(83)90046-8'
  };

  // ---------- what can break ----------
  // id, ic, t, signs (how you can tell), do (steps, in order), later (when it's back), href (the app screen, when it's up)
  const FAILS = [
    {id:'internet', ic:'📶', t:'The internet is down', signs:'Shopify POS shows "Offline". Web pages won\'t load on the store tablet or phone.',
      do:['Keep selling. Shopify POS rings up cash and your custom payment methods (check, IOU) offline.',
        'Cards: most card readers need the internet. Shopify\'s own readers (POS Go, Tap & Chip, WisePad 3) can take cards offline only if "Allow offline payments" was switched on before, up to the limits you set. A card taken offline can still be declined later.',
        'Don\'t sign out of Shopify or turn the tablet off while it holds offline sales: they can be lost.',
        'Try a phone hotspot for the tablet (Settings, Wi-Fi). Call the internet company from the Who to call page.',
        'These wait until you\'re back online: returns, exchanges, gift cards, discount codes, looking up a customer, special orders shipped to a customer.'],
      later:'Sales sync by themselves when the internet is back. Open Shopify POS and check that the offline sales went through.'},
    {id:'shopify', ic:'🛒', t:'Shopify is down, or the store tablet died', signs:'Shopify POS won\'t open or sign in, on every device. Check the Shopify status page from a phone: ' + U.shopStatus,
      do:['Use the paper sales log at the back of this binder: what it was, the price, the tax, how they paid.',
        'Take cash or a check. Or hold the item with the customer\'s name and phone and call them when it\'s back.',
        'Never write down a card number, not even "just for today".',
        'Count the drawer at close the usual way and write the total on the paper log.'],
      later:'Ring each paper sale into Shopify when it\'s back (as a custom sale with the same price and tax), then staple the sheet into the month\'s papers.'},
    {id:'card', ic:'💳', t:'The card reader won\'t connect', signs:'The reader shows no light, a low battery, or "not connected".',
      do:['Charge it, then turn it off and on. Turn Bluetooth off and on on the tablet.',
        'In Shopify POS: Settings, Hardware, the reader, and connect it again.',
        'Still nothing: cash or check, or hold the item and call the customer later.',
        'Never write down a card number.'],
      later:'Note on the paper log which sales were held, and call those customers.'},
    {id:'power', ic:'🔌', t:'The power is out', signs:'Lights and Wi-Fi are off.',
      do:['People first: is it safe and light enough to stay open? Check the basement and back rooms for anyone down there.',
        'The tablet runs on its battery. With no internet it sells cash only (see "The internet is down").',
        'Too dark or too cold: close, put a sign on the door, and lock the drawer in the safe.',
        'Call the power company from the Who to call page. Text the people upstairs if anyone lives there.'],
      later:'Check the drinks cooler and anything plugged in. Then do the paper sales into Shopify.'},
    {id:'app', ic:'📱', t:'This app won\'t open, or its numbers look wrong', signs:'A blank screen, a sign-in that keeps failing, or totals you know are wrong.',
      do:['The store keeps running without it: Shopify rings up, the vendors take orders on their own sites, and this binder has the steps.',
        'Phone: close the app all the way and open it again. Try another phone or a computer.',
        'Something got deleted or changed: the owner can undo it on the Sign-in safety screen (Undo a wipe, Recent changes) once the app opens.',
        'Write down what you did by hand on paper (orders placed, hours worked, cash in and out) so it can be typed in later.'],
      later:'Type in the paper notes. Tell the owner what broke and when.', href:'#/safety'},
    {id:'vendor', ic:'📦', t:'A vendor\'s site is down, or an order won\'t go through', signs:'Their page errors, or the order button does nothing.',
      do:['Use the vendor\'s phone or email on the Ordering by hand pages, with the paper order form.',
        'In a hurry: the same book is often at another vendor. The Ordering pages say who carries what.',
        'Write each order on the paper order log so nothing gets ordered twice.'],
      later:'When their confirmation comes, tick it on the order log.'},
    {id:'login', ic:'🔑', t:'Locked out of an account', signs:'"Wrong password", a sign-in code going to a phone nobody has, or a locked account.',
      do:['Find the account on the Logins page: it says where the password is kept, the recovery email or phone, and which phone gets the codes.',
        'Use the site\'s own "Forgot password" link. Never a website or caller offering to unlock it for you.',
        'If the code goes to someone else\'s phone, call them, or the site\'s support, with the business papers ready.'],
      later:'If a person left, change every shared password they knew (Keys and access, "Someone\'s leaving").'},
    {id:'email', ic:'✉️', t:'The store email stopped', signs:'No new mail, or "can\'t send".',
      do:['Vendors and customers can still call. Put the store phone number on the door and the website.',
        'Check the email company\'s status page from a phone, then call their support (Who to call).',
        'Watch for order confirmations by phone or on the vendor\'s own site meanwhile.'],
      later:'Look through the mail that arrived late for orders and customer questions.'}
  ];

  // ---------- what the app does by itself ----------
  // id, t (what it does), tell (how you'd notice it stopped), hand (the by-hand way), href
  const AUTOMATIONS = [
    {id:'backup', t:'Nightly copy of the store\'s data', tell:'Sign-in safety shows the date of the last copy. Older than 2 days means it stopped.',
      hand:['Once a month, export from Shopify (Products, Customers, Orders: each has Export) onto a USB stick kept off site.', 'Print a fresh binder.'], href:'#/safety'},
    {id:'orders', t:'Watching vendor emails for "shipped" and "delivered"', tell:'"Are my orders all in?" hasn\'t changed in days while boxes arrive.',
      hand:['Search the store email for the vendor\'s name and "shipped".', 'Tick each order on the paper order log as it arrives.'], href:'#/allin'},
    {id:'double', t:'Stopping double orders', tell:'You find the same book ordered twice.',
      hand:['Before ordering, look at the paper order log for the title.', 'Write every order on the log the same minute you place it.']},
    {id:'reorder', t:'What to reorder and how many', tell:'The list is empty or old.',
      hand:['Walk each section with the keep-in-stock list. Anything at or below its number goes on the order form.', 'In Shopify: Analytics, Reports, inventory reports, sorted by sell-through.'], href:'#/tobuy'},
    {id:'fix', t:'Cleaning up Shopify listings (titles, barcodes, prices)', tell:'Products that won\'t scan, or wrong prices at the register.',
      hand:['Fix the product in Shopify admin: Products, the item, then the price, barcode or title. Save.']},
    {id:'clock', t:'The time clock and hours for payroll', tell:'Punches missing, or the app won\'t open.',
      hand:['Use the paper time sheet at the back. Each person writes their own in and out times and initials them.', 'The owner types them in or hands them to the payroll service.']},
    {id:'bills', t:'Bill reminders', tell:'No reminder on Today for a bill you know is due.',
      hand:['Keep the bills list in this binder by the calendar. Pay on the lender\'s own site or by phone.', 'Set the important ones to AutoPay at the bank.']},
    {id:'duties', t:'Tax and filing reminders (owner duties)', tell:'The agenda is empty in a month you know has a filing.',
      hand:['The Owner duties pages in this binder list each one with its steps. Mark the dates on a paper calendar each January.']},
    {id:'phone', t:'The phone order line', tell:'Customers say it didn\'t answer, or no new phone orders show.',
      hand:['Answer the store phone yourself. Write orders on a special-order slip.']},
    {id:'wants', t:'"Tell me when it\'s back" requests', tell:'Customers ask about books nobody told them came in.',
      hand:['Write it on the wants page (title, name, phone). Check the page when boxes come in, and call.']},
    {id:'social', t:'Social posts and the calendar', tell:'Nothing posted this week.',
      hand:['Post from the store phone straight in Facebook or Instagram. One photo, one sentence, one next step.']}
  ];

  // ---------- manual-day drills ----------
  // id, ic, t, min, kind ('hands' = doing, 'head' = planning and judgment: the kind that fades fastest), every (days),
  // steps, binder (the binder page it checks), why
  const DRILLS = [
    {id:'ring', ic:'🧾', t:'Ring up on Shopify alone', min:10, kind:'hands', every:90, binder:'Ringing up',
      steps:['Ring up three sales on Shopify POS without opening this app: one cash, one card, one with a discount.', 'Do one return.', 'Anything you had to look up? Note it.']},
    {id:'paper', ic:'📝', t:'A practice sale on paper', min:10, kind:'hands', every:180, binder:'Paper sales log',
      steps:['Pretend Shopify is down. Write one sale on the paper sales log: item, price, tax, how paid.', 'Then ring it into Shopify as a custom sale, and void it.', 'Was the tax rate on the page right?']},
    {id:'order', ic:'📦', t:'Order by hand', min:20, kind:'hands', every:90, binder:'Ordering by hand',
      steps:['Place one real order straight on a vendor\'s site, using only the binder\'s page for that vendor.', 'Write it on the paper order log.', 'Was anything on the page out of date? Note it.']},
    {id:'count', ic:'💵', t:'Count and deposit by hand', min:15, kind:'hands', every:90, binder:'Counting the drawer',
      steps:['Count the drawer at close on paper: bills, coins, the starting cash, what\'s left to deposit.', 'Fill in a deposit slip by hand.', 'Compare with Shopify\'s cash total.']},
    {id:'open', ic:'🔆', t:'Open or close from the printed list', min:15, kind:'hands', every:120, binder:'Opening and closing',
      steps:['Open (or close) using only the printed checklist.', 'Mark anything that\'s out of date or missing.']},
    {id:'logins', ic:'🔑', t:'Find three logins', min:10, kind:'head', every:90, binder:'Logins and where they live',
      steps:['Pick three accounts from the Logins page.', 'Check that the password really is where the page says (don\'t write it down).', 'Check the recovery email and the phone that gets the codes are still right.']},
    {id:'money', ic:'📒', t:'A week of money by hand', min:30, kind:'head', every:90, binder:'Business details',
      steps:['Before looking at the app: from Shopify\'s sales, the bank and the bills, work out on paper what came in and went out last week.', 'Guess the cash on hand at the end of the month.', 'Then compare with the app\'s numbers. Where were you off, and why?']},
    {id:'stock', ic:'📚', t:'Pick the reorder yourself', min:20, kind:'head', every:90, binder:'Ordering by hand',
      steps:['Walk one section and write what you\'d reorder and how many, before looking at the app.', 'Then open the app\'s list and compare.', 'Where you differ: who was right? Teach the app, or teach yourself.']},
    {id:'restore', ic:'💾', t:'Find something in the backup', min:15, kind:'head', every:180, binder:'Automations',
      steps:['Open last month\'s Shopify export (or the app\'s backup) on a computer.', 'Find one customer\'s order in it.', 'If you couldn\'t, fix the backup now, while nothing is wrong.']},
    {id:'outage', ic:'🧯', t:'Talk through a bad Saturday', min:15, kind:'head', every:180, binder:'If something breaks',
      steps:['Sit down with the binder (and staff, if you have them).', 'Say out loud what you\'d do if Shopify went down at 2 PM on a busy Saturday. Then if the owner couldn\'t be reached for a week.', 'Anything the binder didn\'t answer: write it in, and fix it in the app.']}
  ];

  // ---------- where freed hours go ----------
  const FREED = [
    {id:'floor', ic:'🧍', t:'Stay on the floor', ideas:['Work one counter shift a week with no screen in hand.', 'Ask five customers what they couldn\'t find.', 'Do one of this month\'s drills.']},
    {id:'people', ic:'🤝', t:'Your people', ideas:['A 15-minute talk with each person about what they want to learn.', 'Teach someone one thing only you know how to do.', 'Look at pay: can the time saved become a raise?']},
    {id:'grow', ic:'🌱', t:'Grow the business', ideas:['Try one small new line for 90 days and keep score.', 'One event a month.', 'Finish the thing you\'ve put off for a year.']},
    {id:'town', ic:'🏘️', t:'Your town', ideas:['Visit two other owners a month and swap what\'s working.', 'Partner with the library, a school or a club.', 'Show up where your customers already are.']},
    {id:'big', ic:'🔭', t:'The bigger picture', ideas:['Once a month, read the numbers by hand and write three lines on what they say.', 'A yearly plan on one page.', 'The hand-over plan: could someone else run this for a month?']},
    {id:'home', ic:'🏡', t:'Rest and home', ideas:['Time back that goes home still counts. Protect it on the calendar.', 'One full day a week off, phone down.']}
  ];
  const STEADY_QUESTIONS = [
    'If sales stayed flat for five years, would that be fine? What would you want to be different?',
    'What would you do with one more day a week: grow, teach, rest, or start the next thing?',
    'Which part of the work do you miss now that the app does it? Keep that part on purpose.',
    'What do you know that nobody else here knows? Is it written down?',
    'If you got sick for a month, what would break first?'
  ];

  // ---------- blank forms at the back ----------
  // id, t, cols (column headings), rows (how many blank lines)
  const FORMS = [
    {id:'sales', t:'Paper sales log', note:'When Shopify is down. Never write a card number.', cols:['Time','What (title or item)','Price','Tax','Total','Cash / check / held','Entered in Shopify ✓'], rows:22},
    {id:'orders', t:'Paper order log', note:'Write it the minute you order, so nothing gets ordered twice.', cols:['Date','Vendor','Title or item','Qty','For (customer or shelf)','Confirmation #','Arrived ✓'], rows:22},
    {id:'special', t:'Special-order slips', note:'One per customer. Cut apart.', slips:4, fields:['Customer name','Phone or email','Title / author / ISBN','New only? (customer orders are new)','Price quoted','Deposit paid','Needed by','Ordered from, date']},
    {id:'time', t:'Paper time sheet', note:'Each person writes their own times and initials them.', cols:['Date','Name','In','Out','Break (min)','Hours','Initials'], rows:22},
    {id:'wants', t:'Wants: "tell me when it\'s in"', note:'Check this page when boxes arrive.', cols:['Date','Title or series','Customer','Phone','Called ✓'], rows:22}
  ];

  // ---------- the lessons ----------
  // Chapter 'protect' (Protect what you built). Sources graded in evidence-data.js through ROWS below (topic continuity).
  const LESSONS = {
    paperplan: {ch:'protect', ic:'🗂️', t:'If the app goes down: the paper binder', min:4, who:'owner',
      now:'Everything that runs through an app can stop at once: a dead tablet, a cut cable, a locked account, or this app having a bad day. A store that has the steps on paper keeps selling while it\'s fixed.',
      tip:'Print the binder once a month, put it where a new person would look, and throw the old one in the shredder.',
      short:['Business continuity planners have one plain rule: for every system you depend on, write down the manual workaround and the forms it needs, before you need them. For a small store that\'s a binder: who to call, where each login lives (never the passwords), how to ring up and order by hand, the opening and closing lists, the emergency plan, and blank paper forms.',
        'Shopify POS keeps selling cash offline; most card readers don\'t. Knowing that before the internet goes out is the whole point.'],
      steps:[{t:'Fill in Keys and access, so the Logins pages say where each password lives.', href:'#/access'},
        {t:'Check your vendors have a phone or email, so the Ordering pages work without the internet.', href:'#/vendors'},
        'In Shopify admin, decide whether to allow offline card payments, and set the limits (Point of Sale, Checkout).',
        {t:'Print the binder. Put it by the register or in the office, in a binder that closes.', href:'#/binder'},
        'Once a month, print a fresh one and shred the old one.'],
      roles:{manager:'Know where the binder is, and show each new person the If something breaks pages.',
        owner:'Print it monthly. The owner copy has customers and papers in it: keep that one locked.'},
      deep:[{t:'What goes in it', table:[['Page','Why'],['If something breaks','The first five minutes, for the things that fail most'],['Who to call','Numbers you can\'t look up when the internet is down'],['Logins and where they live','Where, never what: a password on paper is a password stolen'],['Ringing up, ordering, opening','The everyday work, the slow way'],['Automations','What the app was doing quietly, and the by-hand way'],['Emergency plan','The one page for the worst day'],['Blank forms','Sales log, order log, time sheet, special-order slips']]},
        {t:'Mailing it to yourself', p:['A print-and-mail service can post a copy to your home each month. That sends your customer list and papers to another company, so the owner copy is better printed in the store. The store copy (no customers, no papers) is the one that makes sense to mail.']}],
      ev:[['Document all forms and resource requirements for all manual workarounds; test and exercise the plan.', 'Ready.gov, Business Continuity Plan (FEMA)', U.readyBcp, 'official'],
        ['Shopify POS takes cash and custom payments offline; returns, gift cards, discount codes and customer lookup need the internet.', 'Shopify Help Center, Offline features', U.shopOff, 'official'],
        ['Offline card payments work only on Shopify\'s own readers, if switched on, up to set limits; they can be declined later.', 'Shopify Help Center, Offline card payments', U.shopCard, 'official']],
      links:[['The paper binder','#/binder'],['Keys and access','#/access'],['Keep your hands in','#/handson']],
      unsure:['No study measures how much a paper binder helps a small store; the advice is official planning guidance.']},
    handsin: {ch:'protect', ic:'🧤', t:'Keep your hands in: freed time and the crutch', min:4, who:'owner',
      now:'When the app does the paperwork, you get hours back, and you slowly forget how the paperwork worked. Both are true. The fix is cheap: spend the hours on purpose, and do the old way by hand now and then.',
      tip:'One short drill a month, done by hand, keeps the skills alive for the day the app can\'t help.',
      short:['Skills you stop using fade, and the thinking skills fade faster than the hands-on ones. Pilots who fly on autopilot kept their stick-and-rudder skills but got rusty at navigating and spotting failures by themselves, the very part the computer did for them.',
        'Engineers call this the irony of automation: the more the machine does, the less practice people get at the rare moment they must take over. So: plan where the freed hours go (the floor, your people, growth, the town, the big picture, home), and do a manual drill once a month.'],
      steps:[{t:'Open Keep your hands in and split your freed hours.', href:'#/handson'},
        'Pick this month\'s drill. Do it by hand, then compare with the app.',
        'Anything the binder didn\'t answer during the drill: fix it, then print a fresh binder.',
        'Work one counter shift a week with no screen in hand.'],
      roles:{manager:'Do the hands drills (ring up, order, count) with each person once a season.',
        owner:'Do the thinking drills yourself: money by hand, picking the reorder, a bad-Saturday talk-through.'},
      deep:[{t:'What fades first', table:[['Fades slower','Fades faster'],['Hands-on, physical work','Thinking and judgment'],['Things done for speed','Things that must be exactly right'],['Done often','Done once a year']]},
        {t:'The honest part', p:['The app is a crutch, and a good one: at the start of a business it carries weight you can\'t yet. In a business that has run steady for years, it frees hours that can drift into nothing. The drill is not about distrusting the app. It\'s so the store still has someone who knows how it works underneath.']}],
      ev:[['Across 53 studies, skills decayed with time unused (about d = -1.4 after a year); thinking tasks decayed more than physical ones.', 'Arthur, Bennett, Stanush & McNelly, Human Performance, 1998 (meta-analysis)', U.arthur, 'strong'],
        ['16 airline pilots: hand-flying skills were mostly intact, but navigating and recognizing failures without the automation had frequent, serious errors.', 'Casner, Geven, Recker & Schooler, Human Factors, 2014', U.casner, 'some'],
        ['The more is automated, the less practice operators get for the rare moment they must take over; they need more practice, not less.', 'Bainbridge, Ironies of Automation, Automatica, 1983', U.bainbridge, 'thin']],
      links:[['Keep your hands in','#/handson'],['The paper binder','#/binder'],['Time back','#/timeback']],
      unsure:['The pilot study is small (16) and in a cockpit, not a store; the direction carries, the size may not. No study tests drills in a small shop.']}
  };
  // Evidence records (evidence-data.js reads these): [id, topic, claim, source, url, year, design, n, effect, grade, fit, seen, uses]
  const ROWS = [
    ['readybcp', 'continuity', 'Business continuity plans should document all forms and resources for manual workarounds, and schedule testing and exercises (orientation, tabletop, full-scale).', 'Ready.gov (FEMA), Business Continuity Plan', U.readyBcp, 2020, 'Official rule or guidance', 'n/a', 'What to plan', 'official', 'direct', 'own page, Dec 10', 'lesson:paperplan'],
    ['shopoffline', 'continuity', 'Shopify POS offline: cash and custom payment methods work; returns, exchanges, gift cards, discount codes and customer lookup do not; don\'t sign out while holding offline sales.', 'Shopify Help Center, Shopify POS offline features', U.shopOff, 2026, 'Official rule or guidance', 'n/a', 'What works offline', 'official', 'direct', 'own page, Dec 10', 'lesson:paperplan'],
    ['shopoffcard', 'continuity', 'Offline card payments: only on supported Shopify readers, switched on in POS settings with daily and per-order limits; captured on reconnect (ideally within 24 hours) and can be declined.', 'Shopify Help Center, Accepting card payments offline', U.shopCard, 2026, 'Official rule or guidance', 'n/a', 'Card limits offline', 'official', 'direct', 'own page, Dec 10', 'lesson:paperplan'],
    ['arthur1998', 'continuity', 'Meta-analysis of skill decay: losses grow with time unused (near zero right after training to about d = -1.4 after more than a year); cognitive tasks decay more than physical, accuracy tasks more than speed tasks.', 'Arthur, Bennett, Stanush & McNelly (1998), Human Performance 11(1)', U.arthur, 1998, 'Meta-analysis', '53 studies, 178 effect sizes', 'd about -1.4 after 1 year', 'solid', 'partly', 'full paper', 'lesson:handsin'],
    ['casner2014', 'continuity', 'Airline pilots who fly mostly on automation kept hand-flying skills but made frequent, serious errors in navigation and failure diagnosis without it; more mind-wandering went with more errors.', 'Casner, Geven, Recker & Schooler (2014), Human Factors 56(8)', U.casner, 2014, 'Simulator study', '16', '1 of 16 navigated error-free', 'some', 'partly', 'full paper', 'lesson:handsin'],
    ['bainbridge1983', 'continuity', 'Ironies of automation: automating most of a job leaves people the rare, hard parts with less practice; they need more training, not less.', 'Bainbridge (1983), Automatica 19(6)', U.bainbridge, 1983, 'Theory, not tested', 'n/a', 'Argument', 'concept', 'partly', 'summary', 'lesson:handsin']
  ];

  // The lessons join the Basics lessons; Learn this on the two screens.
  const B = window.SSBasicsData;
  if (B){
    Object.entries(LESSONS).forEach(([k, l]) => { l.id = k; l.checked = CHECKED;
      l.deep.push({t:'The research and the rules behind it', list:l.ev.map(([f, who]) => f + ' (' + who + ')')});
      B.lessons[k] = l; });
    B.learnAt = B.learnAt || {};
    B.learnAt.binder = ['paperplan', 'access', 'emergplan'];
    B.learnAt.handson = ['handsin', 'paperplan'];
  }
  window.SSBinderData = {CHECKED, U, FAILS, AUTOMATIONS, DRILLS, FREED, STEADY_QUESTIONS, FORMS, LESSONS, ROWS};
})();

// Sitcom cold opens (sitcom.js), one per lesson, PENDING until drawn and checked (PURPOSE RULE: each shows the step).
(function(){
  const SC = window.SSSitcomData; if (!SC) return;
  const SCN = {
    'lesson:paperplan': {ep:'The Day the Wi-Fi Died', trope:'The blackout episode', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-paperplan-1',
        feel:{sam:'frozen in panic: holding the dark store tablet up like it\'s a dead fish, a customer waiting at the counter', walt:'calm: pulling a thick labelled binder from under the counter and flipping it open'},
        say:[['sam','Shopify\'s down! How do I sell a book?!', 28], ['walt','Page two. Paper sales log. Cash or check, and no card numbers.', 72]],
        numbers:{head:'What still works with no internet.', unit:'things',
          rows:[['good','Shopify POS offline: cash and custom payments still ring up',1],['bad','Things that wait for the internet: returns, gift cards, codes, customer lookup',4]],
          note:'Shopify Help Center, POS offline features and offline card payments (checked Dec 10 2026).',
          src:[['Shopify: offline features','https://help.shopify.com/en/manual/sell-in-person/shopify-pos/selling-offline/offline-features']]},
        learn:'Print the binder before you need it, because the day the system goes down is the day you can\'t look anything up.', step:4}]},
    'lesson:handsin': {ep:'Autopilot', trope:'The dad who forgot how to drive stick', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-handsin-1',
        feel:{walt:'stumped: pencil behind his ear, staring at a paper order form with a vendor\'s catalog open', augustus:'deadpan: in the wingback, swirling a drink, not helping'},
        say:[['walt','The app always picks the reorder. I forgot how many I sell.', 28], ['augustus','Then do it by hand once a month. Like push-ups. Less sweating.', 72]],
        numbers:{head:'Skills you stop using fade, thinking skills fastest.', unit:'d',
          rows:[['plain','Skill loss after a year unused (effect size, 53 studies)',1.4],['good','Minutes a month for one drill',20]],
          note:'Arthur et al. 1998 meta-analysis; Casner et al. 2014 (pilots on autopilot).',
          src:[['Arthur et al. 1998','https://doi.org/10.1207/s15327043hup1101_3']]},
        learn:'Do one drill a month by hand, then compare with the app, because the store needs someone who knows how it works underneath.', step:2}]}
  };
  Object.assign(SC.SCENES, SCN);
  Object.values(SCN).forEach(e => e.scenes.forEach(s => { if (!SC.ART.includes(s.art) && !SC.PENDING.includes(s.art)) SC.PENDING.push(s.art); }));
})();
