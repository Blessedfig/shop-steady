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
      'If a book is damaged, tap + damaged and take a photo, then set it aside. If a scanned book is a special order, the screen says whose, so it goes on the hold shelf instead of the shelf.'],
    steps:['Pick the delivery that matches the packing slip, or scan any item to find it.',
      'Scan every item as you take it out. Watch the big line for ✓, Extra or Not on the slip.',
      'Damaged? Tap + damaged on its line, take a photo, and put it in the back.',
      'Special order? Put it on the hold shelf with the customer\'s name.',
      'Tap Done checking in. A lead finishes the shipment and the claim.'],
    numbers:[['Faire','14 days after delivery to report a missing or damaged item, with a photo'],
      ['Penguin Random House','10 days'],['Most other vendors','5 days']],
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
      'Managers see the list on Home and when they order, with the customer-asked ones marked, because those sell first.'],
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
    now:'Your pay is figured from the clock, not from memory. A shift you forgot to clock is a shift someone has to fix by hand, and a fix is a guess.',
    tip:'Clock in before you start any work, even "just helping" a customer at the door, and clock out when you stop.',
    short:['The law asks the store to keep the hours you work each day and each week, accurately. The time clock is how it does that, and it\'s also your proof of every hour you worked.',
      'On your own phone it\'s one tap. On the store tablet you tap your PIN. Breaks are timed too: in Wisconsin a break under 30 minutes is paid.'],
    steps:['Open Clock in (or tap your PIN on the store tablet) the moment you arrive.',
      'Start work after you see "Clocked in".',
      'Taking a meal break of 30 minutes or more? Start the break, and end it when you\'re back.',
      'Clock out when you stop working, not when you leave the parking lot.',
      'Forgot? Tell a manager the same day. Only they can fix a punch.'],
    numbers:[['Hours the store must record','each day and each workweek'],
      ['Overtime','1.5x pay after 40 hours in a workweek'],
      ['Time cards kept','2 years (payroll records 3)']],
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
    short:['Most dropped balls in a shop happen between shifts: a call nobody returned, a box nobody knew was coming. Hospitals found the same thing and fixed it with a short, standard handoff.',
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
    'lesson:checkin': {exec:['Scan every item as it comes out.','Short, extra or not on the slip: show a lead.','Damaged: + damaged, photo, set aside.','Special orders go on the hold shelf.','Tap Done checking in.'],
      simple:[{t:'Find the packing slip in the box.'},{t:'Pick the delivery that matches it.'},{t:'Take out one book. Scan it.'},{t:'Do the same for every book.'},{t:'If a book is damaged, tap + damaged. Take a photo.'},{t:'If the screen says special order, put it on the hold shelf.'},{t:'Tap Done checking in.'}]},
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
        feel:{sam:'indignant: hand on his chest, the other hand holding the barcode scanner, coat still on', walt:'deadpan: behind the counter, reading glasses down, looking at the register tablet, mug in hand'},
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
        learn:'Margot\'s rule: a promise goes in the note before you leave, because the next shift can\'t keep a promise it never heard.', step:2}
    ]}
  });

  // Which screens offer which lessons: counter.js draws the optional "Learn this" strip from this (first = main lesson).
  B.learnAt = Object.assign(B.learnAt || {}, {checkin:['checkin','damage'], receiving:['checkin','allin'], out:['outlist','keepmin'],
    clock:['clockin'], timesheets:['clockin','schedule'], schedule:['schedule','handoff'], handoff:['handoff','checklist']});
  B.learnAt.receiving = ['checkin', 'shrink', 'allin'];

  // The "How business works" lessons on the screens where that job happens (Dec 5 coverage audit: these screens only
  // had a one-time tip). The folded Learn this card replaces the tip there, so the same lesson never shows twice.
  const ONSCREEN = {loans:['loans','cash'], expenses:['writeoffs','records'], books:['writeoffs','records'], equipment:['writeoffs'],
    taxlog:['theft','writeoffs'], yearend:['incometax','writeoffs'], ownerpay:['ownerpay','incometax'], payroll:['hiring'],
    payrollsetup:['hiring'], team:['hiring'], hire:['hiring'], count:['shrink'], week:['cash'], cashflow:['cash','bills'], safe:['cash','drawer'],
    bizinfo:['structure','licenses'], records:['records'], importrec:['records'], vendorsetup:['contracts'], opps:['help'], decide:['cash'],
    taxsum:['salestax','incometax']};
  Object.entries(ONSCREEN).forEach(([view, ids]) => { if (!B.learnAt[view]) B.learnAt[view] = ids; if (B.tipAt) delete B.tipAt[view]; });
})();
