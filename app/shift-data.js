// "Running the shift": short, optional lessons for the staff's everyday screens (Christian, Dec 5 2026: "I want those
// guides and tutorials throughout"). Same pattern as backroom-data.js: each lesson is tied to the screen where the job
// happens, and counter.js shows it as the folded "Learn this" strip under the title (Expert mode: one line).
// Screens: Check in a delivery, We're out of, Clock in or out, Schedule, Note for next shift.
// Same lesson fields as counter-data.js (tip, 30-second version + tick steps, folded go-deeper, ev = the research, each
// checked on the linked page with a strength). Every lesson is optional; nobody is ever made to read it.
(function(){
  const A = window.SSApp, B = window.SSBasicsData; if (!B) return;
  const CHECKED = '2026-12-05';
  B.chapters.push(['shift', 'Running the shift', 'Boxes, empty shelves, the time clock, the schedule and the note for the next person: the everyday jobs.']);

  const FAIRE = 'https://www.faire.com/support/articles/57206540169371';
  const FMI = 'https://www.fmi.org/newsroom/news-archive/view/2002/10/14/new-industry-study-explores-root-causes-of-global-out-of-stock-dilemma';
  const DOL21 = 'https://www.dol.gov/whd/regs/compliance/whdfs21.htm';
  const GAP = 'https://news.uchicago.edu/story/stable-scheduling-increases-sales-and-employee-productivity-study-finds';
  const TJC = 'https://www.healthcareitnews.com/news/joint-commission-confronts-deadly-miscommunications';

  const L = {
  checkin: {ch:'shift', ic:'📦', t:'Checking in a box: count it before you shelve it', min:2, who:'staff',
    now:'A box counted the day it comes catches a missing or damaged book while the vendor still pays for it. A box shelved without counting makes the shortage the store\'s.',
    tip:'Scan each item as it comes out of the box. A line that says short, extra or "not on the slip" is the one to show a lead.',
    short:['The packing slip says what should be in the box. Scanning each item tells you what really is. The screen does the comparing; you just scan.',
      'If a book is damaged, tap Mark 1 damaged and take a photo, then set it aside. If a scanned book is a special order, the screen says whose, so it goes on the hold shelf instead of the shelf.'],
    steps:['Pick the delivery that matches the packing slip, or scan any item to find it.',
      'Scan every item as you take it out. Watch the big line for ✓, Extra or Not on the slip.',
      'Damaged? Tap Mark 1 damaged on its line, take a photo, and put it in the back.',
      'Special order? Put it on the hold shelf with the customer\'s name.',
      'Tap Done checking in. A lead finishes the shipment and the claim.'],
    numbers:[['Faire','14 days after delivery to report a missing or damaged item, with a photo'],
      ['Penguin Random House','10 days'],['Other vendors','Check their terms; report it the day you find it']],
    roles:{staff:'Scan, mark damage, tap Done. You never see costs here.',
      lead:'Finish the shipment the same day and start any claim from Report damage.',
      manager:'Look at Orders all in? weekly so no box sits unchecked.',
      owner:'Uncounted boxes are where shrink hides. Counted ones show up as write-offs you can prove.'},
    deep:[
      {t:'Why "Everything on the slip is here" is the last resort', p:['It marks every line as complete in one tap. Use it only when you really did count, because a short box marked complete can\'t be claimed.']},
      {t:'Why counting protects you', p:['If a book is missing later, the check-in shows it never came. Without it, the gap looks like it walked out the door on your shift.']}],
    ev:[['Faire: you can report an issue with an order for up to 14 days after it\'s delivered, with a photo for damaged items.', 'Faire Help Center', FAIRE, 'strong'],
      ['65% of inventory records were inaccurate across 37 stores of one retailer, nearly 370,000 records.', 'DeHoratius & Raman, Management Science 2008', 'https://ideas.repec.org/a/inm/ormnsc/v54y2008i4p627-641.html', 'strong']],
    links:[['Check in a delivery','#/checkin'],['Report damage','#/damage']],
    sources:[FAIRE],
    unsure:['Each vendor\'s claim window can change; Report damage shows when each was last checked.']},

  outlist: {ch:'shift', ic:'🕳️', t:'"We\'re out of": tell the app, not just the customer', min:2, who:'staff',
    now:'An empty spot you notice is a sale the store can still make next time. Said out loud and not written down, it\'s forgotten by closing.',
    tip:'The moment you see a gap or a customer asks for something we\'re out of, scan it or type it here. Tick "A customer asked" if one did.',
    short:['Nearly half of empty shelves come from ordering, not from the warehouse: nobody told the person who orders. This screen is how you tell them, in two taps.',
      'Managers see the list on Today and when they order, with the customer-asked ones marked, because those sell first.'],
    steps:['Scan the item, or a neighbor of the gap, or type the title.',
      'Tick "A customer asked for it" if one did.',
      'Tap Out, or Running low if one or two are left.',
      'Tell the customer we can order it (Customer wants a book) if they\'d like it.'],
    numbers:[['Average share of items out of stock (worldwide study)','8.3%'],
      ['Out-of-stocks caused by store ordering and forecasting','47%'],
      ['Shoppers who buy it at another store instead','31%']],
    roles:{staff:'Two taps when you see it. Don\'t wait to remember it later.',
      lead:'Clear the list when you order, and check "Already on the list" before adding.',
      manager:'Customer-asked items first. A series that keeps showing up here needs a higher keep number.',
      owner:'This list plus Customer wants is the cheapest market research you\'ll ever get.'},
    deep:[
      {t:'Out or running low?', p:['Out means none on the shelf. Running low means one or two left of something that sells. Low is better: it gets ordered before anyone is turned away.']},
      {t:'Why "a customer asked" matters', p:['A real ask means real demand in this town. Those lines go to the top of the manager\'s list.']}],
    ev:[['Out-of-stocks averaged 8.3% worldwide; about 47% were caused by store ordering and forecasting; 31% of shoppers bought the item at another store and 9% didn\'t buy at all.', 'FMI, GMA and CIES study, 2002', FMI, 'strong']],
    links:[['We\'re out of','#/out'],['Keep in stock','#/keepstock']],
    sources:[FMI],
    unsure:['The study covers grocery and household goods; bookstores weren\'t measured, but the same "nobody told the buyer" cause applies.']},

  clockin: {ch:'shift', ic:'⏱️', t:'Clocking in: the record is your paycheck', min:2, who:'staff',
    now:'Your pay is figured from the clock, so a missed punch can make your check wrong. You must still be paid for every hour you worked: tell a manager and they fix it. A shift you forgot to clock is a shift someone has to fix by hand, and a fix is a guess.',
    tip:'Clock in before you start any work, even "just helping" a customer at the door, and clock out when you stop.',
    short:['The law asks the store to keep the hours you work each day and each week, accurately. The time clock is how it does that, and it\'s also your proof of every hour you worked.',
      'On your own phone it\'s one tap. On the store tablet you tap your PIN. Breaks are timed too: in Wisconsin a break under 30 minutes is paid.'],
    steps:['Open Clock in (or tap your PIN on the store tablet) the moment you arrive.',
      'Start work after you see "Clocked in".',
      'Taking a meal break of 30 minutes or more? Start the break, and end it when you\'re back. Under 18 in Wisconsin, you must get one if you work more than 6 hours in a row. Some states require breaks for adults too.',
      'Clock out when you stop working, not when you leave the parking lot.',
      'Forgot? Tell a manager the same day. Only they can fix a punch.'],
    numbers:[['Hours the store must record','each day and each workweek'],
      ['Overtime','1.5x pay after 40 hours in a workweek (some states, like California, also after 8 hours in a day)'],
      ['Time cards kept','at least 3 years in Wisconsin (New York: 6; check your state)']],
    roles:{staff:'Clock in before work, out after. Tell a manager the same day if you missed one.',
      manager:'Fix missed punches the same day, while everyone remembers, and note why.',
      owner:'Accurate punches are what protect you in a wage claim. Never ask anyone to work off the clock.'},
    deep:[
      {t:'Why the same day', p:['A missed punch fixed the next morning is a fact. Fixed at payday, it\'s a guess, and guesses are where pay disputes start.']},
      {t:'Why your own login', p:['Each punch is tied to your own login or PIN, so nobody can clock in for you and your hours are only ever yours.']}],
    ev:[['Employers must keep accurate records of hours worked each day and each workweek; time cards are kept 2 years and payroll records 3. "Any timekeeping plan is acceptable as long as it is complete and accurate."', 'U.S. Department of Labor, Fact Sheet #21', DOL21, 'strong']],
    links:[['Clock in or out','#/clock'],['Timesheets','#/timesheets']],
    sources:[DOL21],
    unsure:['State rules can add to federal ones. The break and overtime rules here are Wisconsin\'s and federal; another state may differ.']},

  schedule: {ch:'shift', ic:'📅', t:'A steady schedule: same shifts, posted early', min:3, who:'manager',
    now:'People who know their shifts ahead plan their lives around the store instead of around your texts. In one big test, steadier schedules sold more.',
    tip:'Keep each person\'s shifts the same week to week where you can, and post the week early. Use open shifts for the gaps instead of a group text.',
    tipStaff:'Your shifts show here. No shifts? Ask the owner or a manager.', // wave 3 (zv275): staff got the manager tip
    short:['Staff see their own shifts on their phones the moment you add them. The more the week looks like last week, the fewer swaps, no-shows and "I didn\'t know" you get.',
      'An open shift is one anyone can pick up. Post it once here, and it\'s on everyone\'s phone.'],
    steps:['Start from last week: keep the shifts that worked.',
      'Add shifts for each person. They see them on their phones right away.',
      'Post the week as early as you can, at least a week ahead.',
      'Can\'t fill one? Add it as an open shift.',
      'Check the hours so nobody goes over 40 by accident.'],
    numbers:[['Sales in stores with steadier schedules','+7% (median)'],
      ['Labor productivity','+5%'],['Stores in the test','28, 19 of them changed']],
    roles:{manager:'Same shifts week to week where you can; post early; open shifts for the gaps.',
      owner:'Stable hours cost almost nothing and keep good people. Watch overtime on Timesheets.',
      staff:'Check your shifts on your phone. Pick up open shifts if you want more hours.'},
    deep:[
      {t:'What changed in the test', p:['Managers gave more consistent daily and weekly schedules and were often allowed to add a few payroll hours. The stores that did it sold more, and their people got more done per hour.']},
      {t:'Small-store version', p:['You don\'t need software for this; you need a habit. Copy last week, change only what has to change, and post it.']}],
    ev:[['A randomized test in 28 stores of a national clothing retailer: the 19 stores given steadier schedules raised median sales 7% and labor productivity 5%.', 'University of Chicago / UC Hastings / UNC Stable Scheduling Study, 2018', GAP, 'strong']],
    links:[['Schedule','#/schedule'],['Timesheets','#/timesheets']],
    sources:[GAP],
    unsure:['The test was in large mall clothing stores. A small bookstore isn\'t the same, but the reasons (people can plan, fewer last-minute gaps) carry over.']},

  handoff: {ch:'shift', ic:'🔁', t:'The note for the next shift: one minute at closing', min:2, who:'staff',
    now:'Whatever you promised a customer, or half-finished, lives only in your head until you write it down. The next person can\'t keep a promise they never heard.',
    tip:'Before you leave, fill in only what applies: not finished, promised a customer, coming in, anything odd. The next shift sees it first thing on Today.',
    short:['A lot of dropped balls in a shop happen between shifts: a call nobody returned, a box nobody knew was coming. Hospitals found the same thing, and a short, standard handoff cut their errors by about a quarter.',
      'This screen is that handoff: four prompts, all optional. The next person taps Got it, so you know they saw it.'],
    steps:['At closing, open Note for next shift.',
      'Not finished: what\'s half done.',
      'Promised a customer: who, what, by when.',
      'Coming in: deliveries or pickups tomorrow.',
      'Anything odd: broken things, strange calls. Tap Pass it on.'],
    numbers:[['Hospital handoffs that left out what the next person needed','more than 1 in 3'],
      ['Fewer bad handoffs after a standard handoff','52%']],
    roles:{staff:'One minute at closing. At opening, read it and tap Got it.',
      manager:'Read the notes weekly: the same "anything odd" twice is a fix to make.',
      owner:'Good notes are how the store runs on your day off.'},
    deep:[
      {t:'Why the promises line comes first', p:['A forgotten promise costs a customer. A forgotten chore costs ten minutes. Write the promises even if you skip the rest.']},
      {t:'Why "Got it"', p:['It closes the loop: you can see the note was read, and nobody has to ask.']}],
    ev:[['In a Joint Commission project, hospitals found more than a third of handoffs were defective; those that used a standard handoff cut defective handoffs by an average of 52%.', 'Joint Commission Center for Transforming Healthcare, reported by Healthcare IT News', TJC, 'some']],
    links:[['Note for next shift','#/handoff']],
    sources:[TJC],
    unsure:['The research is from hospitals, where handoffs are life and death. A shop is lower stakes, but the cause (things said, not written) is the same.']}
  };

  // the lead mentor's line (same shape as VOICE in basics-data.js)
  const VOICE = {
    checkin:['margot','The packing slip is the vendor\'s story. The scan is yours. You only get paid back for yours.'],
    outlist:['augustus','An empty shelf doesn\'t complain. That\'s the trouble with it. Somebody has to complain on its behalf.'],
    clockin:['roscoe','Kid, a clock-in is a receipt. You\'d never hand a customer their change without one. Don\'t hand the store your hours without one either.'],
    schedule:['augustus','I ran a store for forty years with one rule: same shifts every week. People thought I was boring. My people stayed for twenty years.'],
    handoff:['margot','A promise that isn\'t written down belongs to whoever is standing there when the customer calls back.']
  };

  const S = {strong:'Strong evidence', some:'Some evidence', thin:'Thin evidence'};
  Object.entries(L).forEach(([k, l]) => {
    l.id = k; l.checked = l.checked || CHECKED;
    const v = VOICE[k]; if (v) l.mentor = {lead:v[0], say:v[1], add:null};
    if (l.ev && l.ev.length) l.deep.push({t:'The research behind it', list:l.ev.map(([f, who, , st]) => f+' ('+who+'; '+S[st].toLowerCase()+')')});
    B.lessons[k] = l;
  });

  // Simple steps + executive summary (learnkit.js; merged into SSLearnData by learn-data.js)
  window.SSShiftLearn = {
    'lesson:checkin': {exec:['Scan every item as it comes out.','Short, extra or not on the slip: show a lead.','Damaged: Mark 1 damaged, photo, set aside.','Special orders go on the hold shelf.','Tap Done checking in.'],
      simple:[{t:'Find the packing slip in the box.'},{t:'Pick the delivery that matches it.'},{t:'Take out one book. Scan it.'},{t:'Do the same for every book.'},{t:'If a book is damaged, tap Mark 1 damaged. Take a photo.'},{t:'If the screen says special order, put it on the hold shelf.'},{t:'Tap Done checking in.'}]},
    'lesson:outlist': {exec:['Write down every gap and every ask.','Tick "A customer asked" when one did.','Out = none; Running low = one or two left.','Managers order from this list.'],
      simple:[{t:'Scan the book, or type its name.'},{t:'If a customer asked for it, tick the box.'},{t:'Tap Out, or Running low.'},{t:'Tell the customer we can order it.'}]},
    'lesson:clockin': {exec:['Clock in before any work.','Time meal breaks of 30 minutes or more.','Clock out when you stop working.','Tell a manager the same day about a missed punch.'],
      simple:[{t:'Open Clock in.'},{t:'Tap Clock in. Or tap your PIN on the store tablet.'},{t:'Wait for "Clocked in".'},{t:'Start work.'},{t:'When you stop working, tap Clock out.'},{t:'If you forgot, tell a manager today.'}]},
    'lesson:schedule': {exec:['Copy last week; change only what must change.','Post at least a week ahead.','Use open shifts for gaps.','Watch the 40-hour line.'],
      simple:[{t:'Open Schedule.'},{t:'Look at last week.'},{t:'Add the same shifts for this week.'},{t:'Change only what has to change.'},{t:'If no one can work a shift, add an open shift.'},{t:'Check that no one is over 40 hours.'}]},
    'lesson:handoff': {exec:['Promises to customers first.','Then unfinished work, deliveries coming, anything odd.','Skip what doesn\'t apply.','Next shift taps Got it.'],
      simple:[{t:'Before you leave, open Note for next shift.'},{t:'Write any promise you made to a customer.'},{t:'Write what is not finished.'},{t:'Write what is coming tomorrow.'},{t:'Write anything strange.'},{t:'Tap Pass it on.'}]}
  };

  // Sitcom stills (sitcom.js): one cold open per lesson. Script card until the picture is in ART.
  const SC = window.SSSitcomData;
  if (SC) Object.assign(SC.SCENES, {
    'lesson:reviews': {ep:'One Star', trope:'Overreacting to a bad review', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-reviews-1',
        feel:{walt:'indignant: car keys held up in one hand, coat half on', june:'calm: tablet held out toward Walt, small patient smile'},
        say:[['walt','Somebody gave us one star. I\'m driving over there.', 28], ['june','Or answer it nicely, and ask happy people for reviews too.', 72]],
        numbers:{head:'A star is worth real money to an independent.', unit:'%', big:'+5% to 9%',
          rows:[['good','more sales for each extra Yelp star, at independent restaurants',9]],
          note:'Chains saw no change: people already know what they\'ll get. Luca 2016, Seattle restaurants.',
          src:[['HBS Working Knowledge: The Yelp factor','https://www.library.hbs.edu/working-knowledge/the-yelp-factor-are-consumer-reviews-good-for-business']]},
        learn:'June\'s rule: answer every review calmly and ask happy customers for one, because stars count most for independents.', step:4}]},
    'lesson:pivot': {ep:'The Puzzle Wall', trope:'Throwing good money after bad', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-pivot-1',
        feel:{sam:'stubborn: arms wrapped around a tall stack of puzzle boxes', augustus:'deadpan: leaning on his cane, eyebrows raised'},
        say:[['sam','We paid for all these puzzles. We have to keep them!', 30], ['augustus','The money\'s gone either way, son. The shelf isn\'t.', 70]],
        numbers:{head:'Most stores that close aren\'t failures.', unit:'%',
          rows:[['good','Retail stores still open 5 years after opening',58],['good','Closed businesses doing fine when they closed',33]],
          note:'BLS, stores opened in 2013; Headd 2003 (Census data).',
          src:[['BLS: establishment survival','https://www.bls.gov/opub/ted/2024/34-7-percent-of-business-establishments-born-in-2013-were-still-operating-in-2023.htm']]},
        learn:'Augustus\'s rule: money already spent shouldn\'t decide what you do next. Set a test and a date, then decide.', step:3}]},
    'lesson:checkin': {ep:'Eleven of Twelve', trope:'The mystery of the missing item', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-checkin-1',
        feel:{sam:'confident: about to set an unopened stack of books on the shelf, box tucked under his arm', june:'unhurried: holding a packing slip up beside the open box, counting the books on the table with her pencil'},
        say:[['sam','Box says twelve. I\'ll shelve all twelve.', 30], ['june','Box says twelve. Table says eleven.', 72], ['sam','...So it\'s a mystery novel.', 30]],
        numbers:{head:'One missing $18 book: claimed today, or lost for good.',
          rows:[['good','Counted the day it came: reported inside 14 days, credited',0],['bad','Shelved without counting: found weeks later, cost at 50% off',9]],
          note:'Example numbers: an $18 book bought at 50% off. Faire gives 14 days after delivery to report a missing item.',
          src:[['Faire Help Center: report an issue','https://www.faire.com/support/articles/57206540169371']]},
        learn:'The rule: scan every item before anything goes on a shelf, because the vendor only pays back what you counted inside their window.', step:2}
    ]},
    'lesson:outlist': {ep:'The Last Copy', trope:'Nobody told the boss', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-outlist-1',
        feel:{augustus:'customer, deadpan: holding his flat cap, eyebrows up at the empty spot on the table', sam:'helpful but empty-handed: shrugging, palms up, beside the gap on the new releases table', walt:'cheerful, oblivious: walking past with his mug, waving'},
        say:[['augustus','The new mystery. Third in the series?', 25], ['sam','We\'re out! I\'ll remember to tell Walt.', 55], ['walt','Morning, all! Big order going in today!', 80]],
        numbers:{head:'When the book isn\'t there, about 3 in 10 shoppers buy it somewhere else.', unit:'%',
          rows:[['bad','Buy it at another store',31],['bad','Don\'t buy at all',9],['good','Gaps caused by ordering: fixable by telling the buyer',47]],
          note:'Worldwide average from a 2002 study of grocery and household goods; out-of-stocks averaged 8.3%.',
          src:[['FMI, GMA and CIES out-of-stock study, 2002','https://www.fmi.org/newsroom/news-archive/view/2002/10/14/new-industry-study-explores-root-causes-of-global-out-of-stock-dilemma']]},
        learn:'Two taps on We\'re out of, right then, because "I\'ll remember to tell him" is how nearly half of empty shelves happen.', step:3}
    ]},
    'lesson:clockin': {ep:'Here Since Nine', trope:'The invisible man', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-clockin-1',
        feel:{sam:'indignant: at the back-room time clock, coat still on, blank time card held up, hand on his chest', walt:'deadpan: by the coat hooks, glasses down, mug in hand'},
        say:[['sam','I\'ve been here since nine!', 30], ['walt','The clock says you got here never.', 70], ['sam','...Can the clock say nine?', 30]],
        numbers:{head:'The time record is your paycheck.', unit:'hours',
          rows:[['good','Clocked in on arrival: hours paid for an 8-hour shift',8],['bad','Clocked in an hour late: hours on the record',7]],
          note:'Example numbers. A manager can fix a missed punch, but only from what people remember.',
          src:[['U.S. Department of Labor, Fact Sheet #21: recordkeeping','https://www.dol.gov/whd/regs/compliance/whdfs21.htm']]},
        learn:'Clock in before you start any work, because the store must keep your hours each day accurately and that record is what you\'re paid from.', step:1}
    ]},
    'lesson:schedule': {ep:'Same Time Next Week', trope:'The overcomplicated plan', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-schedule-1',
        feel:{walt:'frazzled: perched on wingback L, a paper calendar covered in sticky notes on his knees, phone in his other hand', augustus:'deadpan: in wingback R, glass in hand, not looking up'},
        say:[['walt','Sam can\'t Tuesday, June swapped Thursday, and I\'ve texted everyone twice.', 30], ['augustus','Same shifts every week. A big chain tried it. Sales went up seven percent.', 72], ['walt','Seven percent? I could\'ve been boring this whole time?', 30]],
        numbers:{head:'Steadier schedules, in a test of 28 stores.', unit:'%',
          rows:[['good','Median sales',7],['good','Labor productivity',5]],
          note:'19 of 28 stores got more consistent schedules (randomized), 2018.',
          src:[['University of Chicago news: stable scheduling study','https://news.uchicago.edu/story/stable-scheduling-increases-sales-and-employee-productivity-study-finds']]},
        learn:'Augustus\'s rule: same shifts every week, posted early, because people who can plan show up and sell more.', step:1}
    ]},
    'lesson:handoff': {ep:'Who Promised?', trope:'The forgotten promise', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-handoff-1',
        feel:{sam:'confused: holding the counter phone to his ear, covering the mouthpiece', june:'puzzled: behind the counter, tablet in hand, one eyebrow up at Sam', walt:'guilty: just coming in with his coat on and his mug, freezing mid-step'},
        say:[['sam','A lady says we promised to call her yesterday?', 30], ['june','Who promised?', 55], ['walt','...Me. I meant to write it down.', 80]],
        numbers:{head:'In hospitals, more than 1 in 3 handoffs left something out. A standard handoff cut that in half.', unit:'%',
          rows:[['good','Fewer bad handoffs after a standard handoff',52],['bad','Givers unhappy with their own handoff',21]],
          note:'Joint Commission project with 10 hospitals. A shop is lower stakes; the cause is the same.',
          src:[['Healthcare IT News: Joint Commission hand-off project','https://www.healthcareitnews.com/news/joint-commission-confronts-deadly-miscommunications']]},
        learn:'Veronica\'s rule: a promise goes in the note before you leave, because the next shift can\'t keep a promise it never heard.', step:2}
    ]}
  });

  // Which screens offer which lessons: counter.js draws the optional "Learn this" strip from this (first = main lesson).
  B.learnAt = Object.assign(B.learnAt || {}, {checkin:['checkin','damage'], receiving:['checkin','allin'], out:['outlist','keepmin'],
    clock:['clockin'], timesheets:['clockin','schedule'], payperiod:['clockin','hiring'], schedule:['schedule','handoff'], handoff:['handoff','checklist']});
  B.learnAt.receiving = ['checkin', 'shrink', 'allin'];
  // ---------- "Growing the store": rewards, team voice, events, skills (same fields) ----------
  B.chapters.push(['store', 'Growing the store', 'Regulars, your team\'s ideas, events and new skills: what keeps a small store alive for years.']);
  const SFDC = 'https://www.inc.com/melanie-curtin/employees-who-feel-heard-are-46x-more-likely-to-feel-empowered-to-do-their-best-work.html';
  const CIVIC = 'https://www.bookweb.org/node/25783';
  const LILR = 'https://www.cnbc.com/amp/2019/02/27/94percent-of-employees-would-stay-at-a-company-for-this-one-reason.html';
  const G = {
  rewards: {ch:'store', ic:'🎟️', t:'Store rewards: why regulars are worth more than ads', min:2, who:'staff',
    now:'A customer who comes back costs nothing to find. Rewards give them a reason to come back here instead of clicking "buy" somewhere else.',
    tip:'Ask every customer at checkout: "Are you in our rewards?" One sentence, every time.',
    short:['Rewards count visits and spending at checkout, and give something back. The point isn\'t the free book. It\'s that the customer thinks of this store first.',
      'Signing someone up takes their phone number or email, with their OK. Never sign anyone up without asking.'],
    steps:['At checkout, ask: "Are you in our rewards?"',
      'Yes: find them by phone or email so the visit counts.',
      'No: offer to sign them up. Ask before you type anything.',
      'Tell them how close they are to the next reward.'],
    numbers:[['Extra spending by members of a store loyalty program (average, Dutch supermarkets)','about 5%'],['Cost to sign someone up','one question']],
    roles:{staff:'Ask every time. Tell them how close they are.', manager:'Watch who stopped coming and invite them back.', owner:'Pick a reward you can afford on every customer, forever.'},
    deep:[{t:'Why ask every time', p:['People say yes when they\'re asked at the moment they\'re buying. A sign on the counter gets read by almost nobody.']}],
    ev:[['Supermarket loyalty programs raised members\' share of spending about 5.3% on average; a new program in a crowded market added about 1.7%.', 'Leenheer et al., Tilburg CentER, 2002', 'https://core.ac.uk/download/420778285.pdf', 'some']],
    links:[['Store rewards','#/rewards']], sources:['https://core.ac.uk/download/420778285.pdf'],
    unsure:['The often-quoted "5% more customers kept means 25% more profit" (Bain) has no published data behind it, so it is not used here. Program effects were measured in supermarkets, not bookstores.']},
  teamvoice: {ch:'store', ic:'📣', t:'Team voice: say what\'s broken, where the owner sees it', min:2, who:'staff',
    now:'A problem everyone mentions to each other and nobody tells the owner stays broken for months. Here it reaches the person who can fix it.',
    tip:'When something gets in the way of your job, write one line here: what happened and, if you have one, an idea.',
    short:['Team voice is for the things you notice every shift: a sticking door, a confusing step, a customer request that keeps coming up.',
      'The store manager and the owner read it and answer. You can leave your name off, or send it to the owner only.'],
    steps:['Open Team voice.','Say what happened, out loud or typed. Swearing is fine.','Add what would fix it, if you know.','Check what the app heard, then send it, or don\'t.','Check back: each one gets an answer with a reason. Say so if it doesn\'t settle it.'],
    numbers:[['Link between feeling safe to speak up and job performance (136 studies)','ρ = .43']],
    roles:{staff:'One line when something gets in your way.', manager:'Answer every one within a week, even if the answer is "not now, because...".', owner:'An answered idea is the cheapest raise you can give.'},
    deep:[{t:'Why answer even the no\'s', p:['People stop speaking up when ideas vanish. A clear "not now, because..." keeps them talking.']}],
    ev:[['Across 136 samples, feeling safe to speak up went with better task performance (ρ = .43), engagement and learning.', 'Frazier et al., Personnel Psychology, 2017', 'https://core.ac.uk/download/217291252.pdf', 'strong'],
      ['Employees who feel their voice is heard are 4.6 times more likely to feel empowered to do their best work (survey of over 1,500 professionals).', 'Salesforce Research, reported by Inc.', SFDC, 'some']],
    links:[['Team voice','#/teamvoice']], sources:[SFDC],
    unsure:['Mostly correlational: people who feel heard do better, but which causes which is hard to prove. The Salesforce figure is from office professionals, not shop staff.']},
  events: {ch:'store', ic:'🎉', t:'Events: why a small store hosts the town', min:3, who:'lead',
    now:'An online store can\'t host story hour. Events are the one thing a big seller can\'t copy, and they bring in people who then buy.',
    tip:'Put every event on the calendar with a date, a host and what to sell with it, then log who came for the impact report.',
    short:['Events (story hours, signings, clubs) bring people through the door who wouldn\'t come otherwise. Plan what to stock for each one, so the visit turns into sales.',
      'Each event you log also counts toward your community impact report, which helps with grants, local press and partners.'],
    steps:['Add the event: date, time, host.','Pick the books or items to have ready.','Tell customers (social post, sign, rewards message).','On the day: count who came.','Log it so it counts in the impact report.'],
    numbers:[['Revenue local independents recirculate locally','47.7%'],['Revenue chains recirculate locally','13.6%']],
    roles:{lead:'Run the day and count who came.', manager:'Plan the stock for each event.', owner:'Use the impact report when you talk to the city, the paper or a grant.'},
    deep:[{t:'Why count who came', p:['A number turns "we do lots for the town" into a sentence a grant committee can use.']},
      {t:'Running a book club or a signing (rough guide, not a study)', p:['These are common bookstore habits, not tested rules. Use what fits your store.',
        '1. Pick the date and the book 4 to 6 weeks ahead, so copies can arrive. Plan it under Events: the copies line says how many to order.',
        '2. Take names at the counter. A free sign-up is a soft yes, so some people won\'t come. A small ticket, or the book bought ahead, makes more of them show up.',
        '3. Two days before, text or email everyone the date, time and book. The app builds the message; you send it.',
        '4. On the day: books by the register, a sign-up sheet for the next one, and someone counting who came.',
        '5. Signings: ask the publisher or the author how many books to have and whether unsold ones can go back. Get it in writing.',
        '6. After: log how many came and what sold. The log fills in from the plan.']}],
    ev:[['Local independent retailers recirculated 47.7% of their revenue locally, chains 13.6% (survey 2011-2012).', 'Civic Economics with the American Booksellers Association', CIVIC, 'some']],
    links:[['Events','#/events'],['Community impact','#/impact']], sources:[CIVIC],
    unsure:['The study was commissioned by the booksellers\' association, and it measures local spending, not event sales.']},
  skills: {ch:'store', ic:'🧗', t:'What I can do: one new skill at a time', min:2, who:'staff',
    now:'Each job you can do alone makes your shifts easier and makes you harder to replace. A lead signs off each one, so it counts.',
    tip:'Pick the next skill on your list, do it with a lead watching once, and ask them to sign it off.',
    short:['What I can do lists the store\'s jobs, which ones you can do alone and which is next. It never compares you with anyone else.',
      'Learning on the job beats reading about it: do it once with a lead, then alone. Leads: when you sign off, name what they did right and the one thing to change about the task, never about the person. Feedback aimed at the person can make people worse.'],
    steps:['Open What I can do.','Look at your next skill.','Do it once with a lead watching.','Ask the lead to sign it off.'],
    numbers:[['Employees who say they\'d stay longer if the company invested in their learning','94%']],
    roles:{staff:'One new skill at a time. Ask for the sign-off.', lead:'Sign off only what you saw done right, alone.', owner:'More skills on the team means fewer calls to you.'},
    deep:[{t:'Why a sign-off', p:['It\'s proof for both of you: you can do it, and nobody wonders later.']}],
    ev:[['94% of employees said they would stay at a company longer if it invested in helping them learn.', 'LinkedIn Workplace Learning Report, reported by CNBC (2019)', LILR, 'some']],
    links:[['What I can do','#/skills']], sources:[LILR],
    unsure:['A survey answer, not measured quitting; still, it matches what small-store owners report.']},
  reviews: {ch:'store', ic:'⭐', t:'Reviews and your Google listing: the front window online', min:3, who:'manager',
    now:'People in town search "bookstore near me" before they ever walk in. Your Google listing and its reviews are the front window most of them see first.',
    tip:'When a customer thanks you, ask for a Google review right then. Answer every review, good or bad, within a week.',
    short:['Google ranks local results by how well you match the search, how close you are, and how well known you are, which includes how many reviews you have and your rating. A verified, complete listing with current hours and photos shows up more often. You can\'t pay for a better spot.',
      'Asking is allowed; buying is not. Ask every happy customer for an honest review. Never offer a discount or gift only for a good review, never write your own, and staff who review the store must say they work here. That is federal law since 2024.'],
    steps:['Claim and verify your Google Business Profile (business.google.com).',
      'Fill in everything: category, regular and holiday hours, and photos of the store and shelves.',
      'When a customer says thanks, ask: "Would you mind putting that in a Google review?"',
      'Answer every review within a week: thank the good ones; answer the bad ones calmly and offer to make it right.',
      'Never pay or reward anyone for a good review, and never post one yourself.'],
    numbers:[['Extra revenue per Yelp star (independent restaurants)','5% to 9%'],['Rating change after a business starts answering reviews (hotels)','+0.12 stars, 12% more reviews'],['Reviews before a rating settles down','about 20 to 30']],
    roles:{staff:'When someone says thanks, ask for a review. That\'s all.', manager:'Answer every review within a week, the bad ones first.', owner:'Keep the listing complete: hours, holiday hours, photos.'},
    deep:[{t:'Answering a bad review', p:['Thank them, say what you will do, and take it offline ("call me at the store"). People reading it judge your reply as much as the complaint. Never argue or threaten: using threats to get a review taken down is illegal under the FTC rule.']},
      {t:'Why it matters more for a small store', p:['In the Seattle study, stars moved revenue for independent restaurants but not chains, because people already know what a chain is like. A small store is the unknown one, so its reviews do more of the work.']}],
    ev:[['One more Yelp star raised revenue 5-9% for independent restaurants; chains were unaffected (Seattle, state tax data).', 'Luca, Harvard Business School, 2016', 'https://www.library.hbs.edu/working-knowledge/the-yelp-factor-are-consumer-reviews-good-for-business', 'strong'],
      ['Hotels that started answering reviews gained about 0.12 stars and 12% more reviews.', 'Proserpio & Zervas, Marketing Science, 2017', 'https://www.informs.org/News-Room/INFORMS-Releases/News-Releases/Want-to-improve-your-business-s-online-ratings-Make-sure-to-respond-to-reviews', 'strong']],
    links:[['Reviews: reply and mark it done','#/reviews'],['Social posts','#/social']], sources:['https://support.google.com/business/answer/7091?hl=en','https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials'],
    unsure:['The star-to-sales numbers come from restaurants and hotels. No study has measured it for bookstores.']},
  pivot: {ch:'store', ic:'🧭', t:'Keep going, fix it, or change course', min:4, who:'owner',
    now:'Every store hits a stretch where the numbers don\'t add up. Decide what would make you change course before you are tired and worried, not in the middle of it.',
    tip:'Write down today the number and the date that would make you change something big. Check it on that date.',
    short:['Most changes aren\'t all or nothing. A store can keep its core and change one part: a section, the hours, the online side, the events. Test the change small, with a deadline, and look at what happened.',
      'Money already spent is gone either way. Stock you paid for, a remodel or years of work shouldn\'t decide what you do next; only what happens from here counts. People find this hard: in one study, people who paid full price for season tickets kept going to plays they would otherwise have skipped.'],
    steps:[{t:'Look at How you compare: sales, margin and what the store pays you.', href:'#/compare'},
      'Name the one part that isn\'t working (a section, a day of the week, a channel).',
      'Write a test: what you will change, for how long, and the number that means it worked.',
      'Put the check date on the store calendar.',
      'On that date, keep it, fix it or drop it, and write down why.'],
    numbers:[['Retail stores still open 5 years after opening (2013 openings)','58%'],['Closed businesses that were doing fine when they closed','about 1 in 3']],
    roles:{owner:'Set the number and the date before you need them.', manager:'Bring the numbers to the check date.'},
    deep:[{t:'Why test before you leap', p:['In a randomized trial, startup founders taught to treat their plans as guesses to test (say it, test it, judge the result) earned more and were more willing to change course when the evidence said so. A small store can test one section or one evening at a time.']},
      {t:'Where big stores hurt, and where they don\'t', p:['Big stores hurt small ones mainly when they open close by and sell the same narrow line. In Iowa towns that got a Wal-Mart, specialty and service shops held up or grew. If you change course, move toward what the big stores don\'t do well.']}],
    ev:[['Startups trained to test their plans like scientists earned more revenue and pivoted more (randomized, about 100 startups).', 'Camuffo et al., Management Science, 2020', 'https://www.unibocconi.it/en/news/entrepreneurs-who-think-scientists-get-better-results', 'strong'],
      ['People randomly sold full-price season tickets attended more plays than those given discounts: money already spent pulls people to keep going.', 'Arkes & Blumer, 1985', 'https://cognition.aau.at/bg/BA/Arkes%20%26%20Blumer%201985.pdf', 'strong'],
      ['In Iowa towns that got a Wal-Mart, same-goods stores lost sales while specialty and service shops gained.', 'Stone & Artz, Iowa State, 2012', 'https://archive.news.iastate.edu/news/2012/may/WalMart', 'some']],
    links:[['How you compare','#/compare'],['Store calendar','#/calendar']], sources:['https://www.bls.gov/opub/ted/2024/34-7-percent-of-business-establishments-born-in-2013-were-still-operating-in-2023.htm'],
    unsure:['No study tells a small store exactly when to change course. This lesson teaches a way to decide, not the answer.']}
  };
  const GV = {rewards:['margot','Finding a new customer costs money. Keeping one costs a sentence: "Are you in our rewards?"'],
    teamvoice:['augustus','My best ideas came from the kid who swept the floor. I just had to ask him, and then do one.'],
    events:['augustus','A store that only sells things is a vending machine with rent. Give people a reason to come in.'],
    skills:['margot','Nobody learns ten jobs at once. Everybody can learn the next one.'],
    reviews:['margot','Ask when they\'re smiling, answer when they\'re not. Both take one minute.'],
    pivot:['augustus','Decide what would make you quit before you\'re tired. Tired people only see two choices.']};
  Object.entries(G).forEach(([k, l]) => { l.id = k; l.checked = CHECKED; const v = GV[k]; if (v) l.mentor = {lead:v[0], say:v[1], add:null};
    l.deep.push({t:'The research behind it', list:l.ev.map(([f, who, , st]) => f+' ('+who+'; '+S[st].toLowerCase()+')')}); B.lessons[k] = l; });
  Object.assign(window.SSShiftLearn, {
    'lesson:rewards': {exec:['Ask every customer at checkout.','Find them by phone or email.','Ask before signing anyone up.','Tell them how close the next reward is.'],
      simple:[{t:'Ask: "Are you in our rewards?"'},{t:'If yes, find them by phone or email.'},{t:'If no, ask if they want to join.'},{t:'Tell them how close they are to a reward.'}]},
    'lesson:teamvoice': {exec:['One line when something gets in the way.','Add an idea if you have one.','Every note gets an answer.'],
      simple:[{t:'Open Team voice.'},{t:'Write what happened.'},{t:'Write your idea, if you have one.'},{t:'Check back later for the answer.'}]},
    'lesson:events': {exec:['Date, host, and what to sell.','Tell customers.','Count who came.','Log it for the impact report.'],
      simple:[{t:'Add the event to the calendar.'},{t:'Pick the books to have ready.'},{t:'Tell customers about it.'},{t:'On the day, count the people.'},{t:'Write the number in the event.'}]},
    'lesson:skills': {exec:['One skill at a time.','Do it once with a lead.','Ask for the sign-off.'],
      simple:[{t:'Open What I can do.'},{t:'Look at your next skill.'},{t:'Do it with a lead watching.'},{t:'Ask the lead to sign it off.'}]}
,
    'lesson:reviews': {exec:['Verified, complete Google listing.','Ask happy customers for a review.','Answer every review within a week.','Never pay or reward for good reviews.'],
      simple:[{t:'Open your Google Business Profile.'},{t:'Check hours, holiday hours and photos.'},{t:'When someone thanks you, ask for a review.'},{t:'Answer each new review.'}]},
    'lesson:pivot': {exec:['Look at the numbers.','Pick the one part that isn\'t working.','Test a change with a deadline.','Decide on the date, and write down why.'],
      simple:[{t:'Open How you compare.'},{t:'Write the one part that isn\'t working.'},{t:'Write what you will try, and for how long.'},{t:'Put the check date on the calendar.'},{t:'On that date, keep it, fix it or drop it.'}]}
  });
  if (SC) Object.assign(SC.SCENES, {
    'lesson:rewards': {ep:'Forty Years', trope:'The unappreciated regular', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-rewards-1',
        feel:{augustus:'customer, deadpan: leaning on his cane at the counter', walt:'sentimental: hand on his heart, mug in the other hand', june:'practical: holding out a full stamp card and a wrapped free book'},
        say:[['augustus','Forty years I\'ve bought books here. What do I get?', 25], ['walt','Our deepest gratitude.', 55], ['june','And a free book. You\'re one visit away.', 80]],
        numbers:{head:'A rewards program nudges regulars to spend a little more here.', unit:'%',
          rows:[['good','Extra share of spending by program members (average)',5.3],['good','In a crowded market, a new program',1.7]],
          note:'Leenheer et al. 2002, Dutch supermarkets. Light and occasional buyers gained most (Liu 2007). Bookstores weren\'t measured.',
          src:[['Leenheer et al., Tilburg CentER (PDF)','https://core.ac.uk/download/420778285.pdf']]},
        learn:'Veronica\'s rule: ask every customer at checkout. Rewards help occasional customers come back most, and Store rewards counts the visit.', step:1}
    ]},
    'lesson:teamvoice': {ep:'The Sticky Door', trope:'Everybody knew but the boss', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-teamvoice-1',
        feel:{walt:'shocked: mug halfway to his mouth', sam:'matter-of-fact: pulling hard on the stuck back door handle with both hands'},
        say:[['sam','This door\'s stuck like this for a month.', 70], ['walt','A month? Why didn\'t anyone tell me?', 30], ['sam','Everyone did. To each other.', 70]],
        numbers:{head:'People who feel heard are 4.6 times more likely to feel able to do their best work.', unit:'x',
          rows:[['good','Feel heard: likely to feel able to do their best',4.6],['bad','Don\'t feel heard',1]],
          note:'Salesforce Research survey of over 1,500 professionals.',
          src:[['Inc.: employees who feel heard','https://www.inc.com/melanie-curtin/employees-who-feel-heard-are-46x-more-likely-to-feel-empowered-to-do-their-best-work.html']]},
        learn:'One line in Team voice, because a problem said only to each other never reaches the person who can fix it.', step:2}
    ]},
    'lesson:events': {ep:'Story Hour', trope:'The reluctant host', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-events-1',
        feel:{walt:'skeptical: arms crossed around his mug', june:'excited: picture books in one arm, showing the story-hour stools in the reading nook'},
        say:[['walt','An event? We\'ll lose a whole evening.', 30], ['june','Story hour brings twenty families through that door.', 70], ['walt','Twenty families... with wallets?', 30]],
        numbers:{head:'Money spent at local independents stays in town more.', unit:'%',
          rows:[['good','Revenue local independents recirculate locally',47.7],['bad','Revenue chains recirculate locally',13.6]],
          note:'Civic Economics with the American Booksellers Association, 2011-2012.',
          src:[['ABA: Indie Impact national summary','https://www.bookweb.org/node/25783']]},
        learn:'The rule: plan what to stock for each event and count who came, because events bring in buyers and the count goes in the impact report.', step:2}
    ]},
    'lesson:skills': {ep:'Almost Everything', trope:'Overconfidence', scenes:[
      {at:'now', title:'Cold open', art:'sitcom-skills-1',
        feel:{sam:'thumbs-up faltering at the open cash drawer at closing', june:'amused: tablet in hand, one eyebrow up'},
        say:[['sam','I can do everything in this store now!', 30], ['june','Can you count the drawer at closing?', 70], ['sam','...I can do almost everything.', 30]],
        numbers:{head:'People stay where they keep learning.', unit:'%',
          rows:[['good','Would stay longer if the company invested in their learning',94]],
          note:'LinkedIn Workplace Learning Report, 2019.',
          src:[['CNBC: 94% of employees would stay','https://www.cnbc.com/amp/2019/02/27/94percent-of-employees-would-stay-at-a-company-for-this-one-reason.html']]},
        learn:'Veronica\'s rule: one skill at a time, signed off by a lead, because a skill you did once with help isn\'t yet one you can do alone.', step:3}
    ]}
  });
  Object.assign(B.learnAt, {social:['reviews'], compare:['compare','pivot'],
    rewards:['rewards','regulars'], teamvoice:['teamvoice'], events:['events'], signups:['events'], calendar:['events'], impact:['events'],
    skills:['skills'], training:['skills','checklist'], quests:['skills'], myday:['skills']});
  // More existing lessons on their screens (coverage audit, second pass)
  Object.entries({mileage:['writeoffs','records'], buyhistory:['orderonce'], orders:['takeorder','allin'], customers:['regulars'], titles:['listorder'],
    pricing:['listorder'], vendors:['contracts','papers'], catalogs:['keepmin'], hr:['hiring','records'], safety:['disaster'], backups:['disaster','records'], logins:['disaster'],
    phone:['takeorder'], notes:['takeorder','findout'], inventory:['shrink','keepmin'], checkout:['drawer','shrink'], voicesum:['trends','outlist'],
    shipment:['checkin','damage'], hirecand:['hiring'], hrfile:['hiring','records'], purchases:['orderonce','writeoffs'], payrollpaid:['ownerpay','hiring'],
    kiosk:['clockin'], decision:['cash'], opp:['help']})
    .forEach(([view, ids]) => { if (!B.learnAt[view]) B.learnAt[view] = ids; if (B.tipAt) delete B.tipAt[view]; });


  // The "How business works" lessons on the screens where that job happens (Dec 5 coverage audit: these screens only
  // had a one-time tip). The folded Learn this card replaces the tip there, so the same lesson never shows twice.
  const ONSCREEN = {loans:['loans','cash'], expenses:['writeoffs','records'], books:['writeoffs','records'], equipment:['writeoffs'],
    taxlog:['theft','writeoffs'], yearend:['incometax','writeoffs'], ownerpay:['ownerpay','incometax'], household:['ownerpay','incometax'], payroll:['hiring'],
    payrollsetup:['hiring'], team:['hiring'], hire:['hiring'], count:['shrink'], week:['cash'], cashflow:['cash','bills'], moneymap:['cash','bills'], safe:['cash','drawer'],
    bizinfo:['structure','licenses'], records:['records'], importrec:['records'], vendorsetup:['contracts'], opps:['help'], decide:['cash'],
    taxsum:['salestax','incometax'], yearpack:['records','salestax','incometax']};
  Object.entries(ONSCREEN).forEach(([view, ids]) => { if (!B.learnAt[view]) B.learnAt[view] = ids; if (B.tipAt) delete B.tipAt[view]; });
})();
