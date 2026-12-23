// "At the counter": short, evidence-backed lessons for the Front desk jobs (Christian, Dec 5 2026), each tied to the
// screen where the job happens: the cash drawer, the checklists, customer pickup, taking an order, and Ask.
// Same lesson fields and layers as basics-data.js and cues-data.js (tip, 30-second version + tick steps, folded
// go-deeper, ev = the research, each checked on the linked page with a strength), plus:
//   body   the body-language part for this job (from Van Edwards, Cues (2022), summarized in our own words; at work
//          we recommend no touch beyond a handshake)
//   get    for order-taking: the info to get, in order, [what, why]
// Every lesson is optional. Counter.js shows a "Learn this" strip on its screen; nobody is ever made to read it.
// Store rules that apply (Christian): special orders are NEW copies only unless the customer asks for used, and the
// price comes from the app or a lead (the owner's margin rule), never from a guess at the counter. Costs never show here.
(function () {
  const B = window.SSBasicsData;
  if (!B) return;
  const CHECKED = '2026-12-05';
  B.chapters.push([
    'counter',
    'At the counter',
    'The everyday front desk jobs, done the way that works: cash, checklists, pickups, taking an order, and helping someone find what they want.',
  ]);

  const L = {
    drawer: {
      ch: 'counter',
      ic: '💵',
      t: 'Cash at the counter: count it back',
      min: 4,
      who: 'staff',
      now: 'Your drawer count has your name on it. A few habits keep it right to the penny, and keep you out of the one trick that empties drawers.',
      tip: "Leave the customer's bill on top of the drawer until their change is in their hand. If anything gets confusing, close the drawer and start over.",
      short: [
        "Most drawer shortages aren't theft by staff. They're a quick count, a bill that went in the wrong slot, or a customer who talks fast and keeps changing what they want until the cashier loses track.",
        'So slow it down: say the amount out loud (or show it on the register screen the customer can see, or on paper), keep their bill on the ledge until the change is in their hand, count the change back into their hand, and never make change for anything but a sale. The moment it gets confusing, shut the drawer and start the sale again.',
      ],
      steps: [
        'Say the total and what they gave you out loud: "That\'s $14.50 out of twenty." Can\'t say it? Point to both on the register screen the customer can see, or write them down.',
        "Leave their bill on top of the drawer, not in a slot, until you've handed over the change.",
        'Count the change back into their hand, up from the total: "$14.50, fifteen, and five makes twenty."',
        'Big bills ($50 and $100): feel the paper, tilt it to see the number change color, hold it to the light for the face and the thread. Then it goes under the tray.',
        "Someone wants change for a bill, swaps what they're buying mid-count, or reaches toward the drawer? Close the drawer. Finish one thing at a time, or get a lead.",
        'Someone grabs cash or demands it? Step back and let them have it. Then lock the door, call 911 and tell the owner. No drawer is worth getting hurt.',
      ],
      body: [
        'Square up to the customer and keep both hands above the counter where they can see them. It reads as honest and calm.',
        'Look at the money while you count, then look up and smile as you hand it over. Speed is not the goal; being right is.',
        'Hand the change into their palm (bills, then coins on top). No touching beyond that.',
        "Feeling rushed by a fast talker? Slow your own voice and stop. Pausing is a cue that you're in charge of the pace.",
      ],
      numbers: [
        ['Feel, tilt, check', 'The three checks the U.S. Currency Education Program teaches cashiers for any bill'],
        [
          'Till tap',
          'Illinois State Police: there is no reason for a customer to reach into the till, except to take cash',
        ],
        ['Under the tray', "Where $50s and $100s go, so a grab or a quick-change can't reach them"],
      ],
      roles: {
        staff: 'Count back every time, even for regulars. It protects your count and your name.',
        lead: "Count a new hire's drawer with them for their first few shifts, out loud, the same way every time.",
        manager:
          'A small short now and then is a slip. A pattern on one person, or at the same hour, is worth a look and a kind talk.',
      },
      deep: [
        {
          t: 'The quick-change trick',
          p: [
            'It usually goes like this: someone pays with a big bill, then asks for different change, adds a bill, takes one back, and asks to swap again, talking the whole time. Each swap is small; by the end the drawer is $10 to $100 short and nobody can say how. Police departments warn about it every year.',
            "You don't need to spot it. You only need one rule: one thing at a time, and the drawer closes when it gets confusing. A real customer never minds.",
          ],
        },
        {
          t: 'Why count back out loud',
          p: [
            'Saying the numbers makes both of you check them at once. If you made a mistake, the customer catches it while it can still be fixed, and it ends any later "you gave me a ten, not a twenty."',
          ],
        },
        {
          t: 'If you think a bill is fake',
          list: [
            "Stay polite and keep the bill. Don't accuse anyone; the person may not know. If they get upset or you feel unsafe, hand it back and let them go: a bad bill is never worth a fight.",
            'Ask for another way to pay, and get a lead or the owner.',
            'Write down what you remember about the person. Your store\'s rule, and the uscurrency.gov "Report a Counterfeit" page, say who to call.',
          ],
        },
      ],
      ev: [
        [
          "To check a bill: feel the paper, tilt it (the number in the lower right changes color on $10 and up; the $100's blue ribbon moves), and hold it to the light for the watermark portrait and the security thread.",
          'U.S. Currency Education Program (Federal Reserve)',
          'https://www.uscurrency.gov/educational-materials/training-course/security',
          'strong',
        ],
        [
          "Till tap: a customer asks for change and reaches into the drawer for larger bills. Advice: don't make change at the register, close the drawer if a customer reaches in, keep large bills under the drawer.",
          'Illinois State Police, scams against businesses',
          'https://isp.illinois.gov/ScamFraud/CommercialScams',
          'some',
        ],
      ],
      links: [
        ['Cash drawer', '#/till'],
        ['Cash training', '#/cashtrain'],
      ],
      sources: [
        'https://www.uscurrency.gov/educational-materials/training-course/security',
        'https://isp.illinois.gov/ScamFraud/CommercialScams',
      ],
      unsure: [
        "We found no good study on how much small shops lose to quick-change tricks. The advice comes from police warnings and the Federal Reserve's cashier training, not from research.",
      ],
    },

    checklist: {
      ch: 'counter',
      ic: '✅',
      t: 'Why we use checklists (even when you know it)',
      min: 3,
      who: 'staff',
      now: 'The checklist is what lets you go home and stop thinking about whether you locked up. A ticked step is on the record as done by you.',
      tip: 'Tick each step as you do it, not all at the end. Can\'t do one? Tap "Report not done" and say why.',
      short: [
        "Checklists aren't for beginners. They're for busy people. When the store is slammed, anyone can forget the one step that matters: the back door, the deposit, the special-order shelf.",
        'Surgeons, pilots and nuclear plants use them for the same reason. A short list at the right moment catches the obvious thing a tired expert skips. It only works when it is short and fits how the store really runs: when hospitals were simply ordered to use one, nothing improved.',
      ],
      steps: [
        "Open the checklist at the start, not after you're done.",
        'Do the step, then tick it. One at a time, in order.',
        "Can't do a step? Tap \"Report not done\" and say why. That's not a failure; it's the list working.",
        "See a step that's always missing, or never needed? Tell the lead. The list should match the real store.",
      ],
      body: [
        'Handing over the store to the next shift? Face them, and say the open items out loud. Words plus a look stick better than a note left on the counter.',
      ],
      numbers: [
        [
          'Deaths after surgery',
          '1.5% before a 19-item checklist, 0.8% after, in 8 hospitals in 8 countries (Haynes et al., 2009)',
        ],
        ['Major complications', '11% before, 7% after (same study, 7,688 patients)'],
        [
          'Planning "when X, I do Y"',
          'A medium-to-large boost to actually doing it, across 94 tests (Gollwitzer & Sheeran, 2006)',
        ],
      ],
      roles: {
        staff: 'Tick as you go. Your ticks are your proof if anyone asks later.',
        lead: 'Keep the list short. If people skip a step, ask why before you add another one.',
        manager: 'Fix the list, not the person, when the same step keeps being missed.',
      },
      deep: [
        {
          t: 'Why it works on experts',
          p: [
            "Atul Gawande's team gave operating rooms a one-page list: confirm the patient, the site, the antibiotics, the count. These were experienced surgical teams who knew every step. Deaths still fell by about 40%, because the list catches what busy experts skip, not what they don't know.",
            'Store work is the same: the steps are easy, the day is busy, and the cost of the one missed step (an unlocked door, a drawer left out) is high.',
          ],
        },
        {
          t: '"When this happens, I do that"',
          p: [
            'Psychologists call a plan like "When I lock the front door, I check the back door" an implementation intention. Tying a step to a moment makes people much more likely to do it. Our checklists are built that way: each step sits at the moment it belongs to (opening, closing).',
          ],
        },
      ],
      ev: [
        [
          'A 19-item surgical safety checklist in 8 hospitals (Seattle, Toronto, London, Auckland, Amman, New Delhi, Manila, Ifakara): inpatient deaths after major operations fell from 1.5% to 0.8%, major complications from 11% to 7%, across 7,688 patients.',
          'Haynes et al., New England Journal of Medicine, 2009 (Harvard Gazette summary)',
          'https://news.harvard.edu/gazette/story/2009/01/surgical-safety-checklist-drops-deaths-and-complications-by-more-than-one-third/',
          'strong',
        ],
        [
          'If-then plans ("when X happens, I will do Y") had a medium-to-large effect on reaching goals (d = .65) across 94 independent tests.',
          'Gollwitzer & Sheeran, Advances in Experimental Social Psychology, 2006',
          'https://kops.uni-konstanz.de/entities/publication/2e749bfb-8533-437c-8203-7e788c910c5f',
          'strong',
        ],
      ],
      links: [
        ['Checklists', '#/checklists'],
        ['Opening and closing course', '#/course/openclose'],
      ],
      sources: [
        'https://news.harvard.edu/gazette/story/2009/01/surgical-safety-checklist-drops-deaths-and-complications-by-more-than-one-third/',
        'https://kops.uni-konstanz.de/entities/publication/2e749bfb-8533-437c-8203-7e788c910c5f',
      ],
      unsure: [
        "The surgery study was a before-and-after comparison, not a randomized trial, and operating rooms aren't bookstores. What carries over is the idea: busy experts skip obvious steps, and a short list catches them.",
      ],
    },

    pickup: {
      ch: 'counter',
      ic: '🛍️',
      t: 'Handing over a pickup: the last five seconds',
      min: 3,
      who: 'staff',
      now: 'A pickup is the end of a story that started weeks ago. The ending is what the customer remembers, and what they tell their friends.',
      tip: "Say their name, show them the book cover-out, and check it's the right one before you ring it up.",
      short: [
        'People don\'t remember a visit as an average. They remember the best moment and the last one. A special order that ends with "Is this the one?" and a smile is remembered as a great experience, even if it took three weeks.',
        "So the handover is worth thirty seconds: their name, the book in their hands, a quick check it's right, and one warm line to close.",
      ],
      steps: [
        'Find them in Customer pickup by name or the last digits of their phone.',
        'Get it from the hold shelf and hand it over cover-out, facing them: "Here\'s your book, Linda."',
        'Check it together: right title, right edition or volume, right format, no damage. Not right? Say so now; a lead fixes it.',
        'Ring it up on the register (any deposit comes off), then tap Picked up here.',
        'Thank them, then close warm: "Want me to tell you when the next one comes out?" A yes goes in the notify list.',
      ],
      body: [
        'Hold the book with both hands, cover toward them, at their chest height. It makes the moment feel like a gift, not a transaction.',
        'Say their name while you look at them. Being remembered feels like a compliment, and people buy more from someone who remembered them.',
        "Watch their face when they see it. A frown or a pause means something's off: ask before you ring it up.",
      ],
      numbers: [
        [
          'The ending counts',
          '682 colonoscopy patients: a gentler last minute made the whole thing remembered as less unpleasant, and more came back (Redelmeier et al., 2003)',
        ],
        [
          'Picked up = done',
          "Tapping Picked up keeps the hold list short, so the next shift sees only what's really waiting",
        ],
      ],
      roles: {
        staff:
          'Check it with them before you ring it up. Fixing it at the counter takes a minute; fixing it after they get home takes a week.',
        lead: 'Look over the hold shelf weekly. Anything waiting over two weeks gets a friendly reminder call or text.',
        manager: 'Ask pickups how the wait was. Long waits on one vendor are a reason to order from another.',
      },
      deep: [
        {
          t: 'Peak and end',
          p: [
            'Kahneman and Redelmeier found that people judge an experience mostly by its most intense moment and how it ended, and barely by how long it lasted. In a trial with 682 colonoscopy patients, adding a short, gentler stretch at the end made patients remember the whole procedure as less unpleasant, and they were more likely to come back for the next one.',
            "You can't make a book arrive faster, but you can make the ending good: name, cover-out, a check, a smile.",
          ],
        },
        {
          t: "When it's wrong",
          list: [
            'Say so right away: "This is the paperback; you wanted the hardcover. That\'s on us."',
            "Don't guess at a fix or a price. Get a lead, or note it and tell them when they'll hear back.",
            'Fix it fast and fully. People forgive a mistake fixed well, but it rarely leaves them happier than no mistake would have, so never count on it.',
          ],
        },
        {
          t: 'Say it your way',
          p: [
            'The lines here are starting points, not a script. In a hotel video study (465 adults), heavy scripts made no difference for routine check-in but got the lowest ratings when the guest wanted tailored help. Handing over a book someone waited for is tailored help, so say it in your own words.',
            'Two words worth keeping: thank you. A written "thank you" raised tips in a restaurant field test. Remembering someone\'s name works the same way: people take it as a compliment.',
          ],
        },
      ],
      ev: [
        [
          '682 colonoscopy patients, randomized: a short extra interval at the end lowered pain in the final moments (1.7 vs 2.5 of 10), the whole procedure was remembered as less unpleasant (4.4 vs 4.9), and patients were more likely to return for a repeat (odds ratio 1.41).',
          'Redelmeier, Katz & Kahneman, Pain, 2003',
          'https://yorkspace.library.yorku.ca/items/1237abd1-7e5a-4a48-bb27-c6e37bac1c34',
          'strong',
        ],
        [
          'In 700 memorable service moments (airlines, hotels, restaurants), what front-line employees did in the moment, especially how they handled requests and problems, decided whether customers remembered it as great or awful.',
          'Bitner, Booms & Tetreault, Journal of Marketing, 1990',
          'https://www.citedrive.com/en/discovery/the-service-encounter-diagnosing-favorable-and-unfavorable-incidents/',
          'some',
        ],
      ],
      links: [
        ['Customer pickup', '#/pickup'],
        ['Special orders course', '#/course/specialorders'],
      ],
      sources: [
        'https://yorkspace.library.yorku.ca/items/1237abd1-7e5a-4a48-bb27-c6e37bac1c34',
        'https://www.citedrive.com/en/discovery/the-service-encounter-diagnosing-favorable-and-unfavorable-incidents/',
      ],
      unsure: [
        'The peak-end studies are about pain and medical care, not shopping. We use the idea (endings shape memories), not the numbers.',
      ],
    },

    takeorder: {
      ch: 'counter',
      ic: '📝',
      t: 'Taking an order: what to get before they leave',
      min: 4,
      who: 'staff',
      now: 'An order with a missing phone number or the wrong edition turns into a book nobody can match to a person, and an awkward call that lands on you. Thirty seconds of the right questions saves all of it.',
      tip: 'Get the name, the best number, the exact book (edition, format, volume) and when they need it. Then read it back to them.',
      short: [
        'People ask for books in fragments: "the Death Note, the big one," "volumes 1 to 5 of that one," "the blue one from the radio." Your job is to turn the fragment into an exact item and a person you can reach.',
        'Get each piece below, write it while they watch, then read it all back. Prices come from the app or a lead, not a guess, and we only order new copies unless they ask for used.',
      ],
      get: [
        ['Their name', 'So anyone on any shift can find it on the hold shelf.'],
        [
          'Best phone number, and text or call',
          "So we can tell them it's here. A text when it arrives is the step that gets people back: in clinic studies, a text reminder cut no-shows by about a quarter.",
        ],
        [
          'The exact book: title and author',
          'Spell anything unusual. Scan or type the ISBN if they have it on their phone.',
        ],
        [
          'Edition, format and volume',
          'Hardcover or paperback, which volume, box set or single, large print, language. "The big one" means ask.',
        ],
        ['How many', 'One for them, one for a gift?'],
        ['New copy (our rule)', 'We order new. Used only if they ask for it.'],
        ['When they need it', 'A birthday or a class start date changes where we order from.'],
        [
          'Price and deposit',
          "The app or a lead gives the price. Follow the store's deposit rule; don't promise a price you haven't seen.",
        ],
        [
          'Read it back',
          '"So that\'s Death Note, the All-in-One edition, one new copy, for Linda, text 715-555-0134, by the 20th. Right?"',
        ],
      ],
      steps: [
        "Write as they talk. Put it straight into Customer wants a book (or the notes box) so it's never on a sticky note.",
        'Ask until you have every item on the list above. Fragments are fine; ask one more question for each.',
        'Several books, or they add one later? Keep it in one order with their name. A series goes on one line ("After God 1 to 10").',
        'Read the whole thing back, slowly, including the phone number. Fix anything they correct.',
        'Tell them what happens next: "We\'ll text you when it\'s in, usually within a week or two." A lead places the order.',
      ],
      body: [
        'Turn the screen or the pad so they can see what you wrote. People catch their own misspelled name or wrong number at a glance.',
        'Look up from the screen between questions. An order taken while staring at a screen feels like filling out a form.',
        'Slow nods while they describe the book tell them to keep going; that\'s where the clues are ("the one with the red cover, they made a show of it").',
      ],
      numbers: [
        [
          'Repeat the order back',
          'Servers who repeated orders word for word got bigger tips than those who said "OK" (van Baaren et al., 2003)',
        ],
        [
          'Write it, then read it back',
          'The standard for spoken orders in hospitals, to catch sound-alike mistakes (NCC MERP)',
        ],
        ['Spell what sounds alike', '"S as in Sam": the same rule hospitals use for names and numbers'],
        [
          'Give a date you can keep',
          'Breaking a promise costs goodwill; beating it earns almost nothing extra (Gneezy & Epley, 2014)',
        ],
        [
          'The longer the wait, the more orders fall through',
          'Kept orders fell from 74% for a 1 to 5 day wait to 54% past 40 days (Anderson et al., 2006)',
        ],
      ],
      roles: {
        staff:
          "Get every item on the list and read it back. If you can't find the exact book, write their words down exactly; a lead can work it out.",
        lead: 'Match each order to an ISBN the same day, check the margin in the app, and place it. Text them if anything changes.',
        manager: "Watch for orders missing a phone number or edition. That's a training gap, not a careless person.",
      },
      deep: [
        {
          t: 'Turning fragments into a book',
          list: [
            '"The big one" usually means an omnibus, box set or deluxe edition. Ask: "One thick book with all of it, or the separate volumes?"',
            'A series ask: get the first and last volume they want, and whether they already own any.',
            'Only a description? Write their words exactly, plus who it\'s for and where they heard of it. "Do we have it?" (on Customer wants) or a lead can find it.',
            'Several asks over a few minutes ("oh, and also...")? Same order, same name. Don\'t start a second slip.',
          ],
        },
        {
          t: 'Why reading it back works',
          p: [
            'In hospitals, spoken orders are written down and then read back for confirmation, because sound-alike words and numbers cause real mistakes. "Fifteen" and "fifty" sound the same across a counter, and so do a lot of names.',
            'It also feels good to the customer. In a restaurant study, servers who repeated orders back word for word earned bigger tips. Hearing your own words back says "I listened."',
          ],
        },
      ],
      ev: [
        [
          'Waitresses who repeated customers\' orders back word for word got larger tips than those who just said "OK."',
          'van Baaren et al., Journal of Experimental Social Psychology, 2003 (Nature news summary)',
          'https://www.nature.com/articles/news030630-8',
          'some',
        ],
        [
          'For spoken orders: write down the complete order, then read it back and get confirmation; spell sound-alike names ("S as in Sam") and say numbers two ways ("fifty... five zero").',
          'National Coordinating Council for Medication Error Reporting and Prevention (NCC MERP)',
          'https://www.nccmerp.org/recommendations-reduce-medication-errors-associated-verbal-medication-orders-and-prescriptions',
          'strong',
        ],
        [
          'When a helper promised to do a set amount, breaking the promise hurt how people judged them, but doing more than promised added nothing over simply keeping it.',
          'Gneezy & Epley, Social Psychological and Personality Science, 2014 (Chicago Booth Review)',
          'https://www.chicagobooth.edu/review/dont-bother-doing-more-than-you-promised',
          'some',
        ],
        [
          'In a catalog field experiment with 22,921 customers, orders for items on back-order were kept less often as the wait grew: 74% for a 1 to 5 day delay, 54% past 40 days.',
          'Anderson, Fitzsimons & Simester, Management Science, 2006',
          'https://ideas.repec.org/a/inm/ormnsc/v52y2006i11p1751-1763.html',
          'strong',
        ],
      ],
      links: [
        ['Customer wants a book', '#/jot'],
        ['Special orders course', '#/course/specialorders'],
      ],
      sources: [
        'https://www.nature.com/articles/news030630-8',
        'https://www.nccmerp.org/recommendations-reduce-medication-errors-associated-verbal-medication-orders-and-prescriptions',
        'https://www.chicagobooth.edu/review/dont-bother-doing-more-than-you-promised',
        'https://ideas.repec.org/a/inm/ormnsc/v52y2006i11p1751-1763.html',
      ],
      unsure: [
        'The read-back rule comes from hospital safety practice, the tipping study from a restaurant, the promise study from a lab, and the waiting study from a home-goods catalog. We found no study of bookstore special orders themselves.',
      ],
    },

    findout: {
      ch: 'counter',
      ic: '🔎',
      t: 'Ask one more question (and "let me find out")',
      min: 3,
      who: 'staff',
      now: 'Helping someone find the right book is the part of the job people remember. Two habits do most of it: one more question, and never guessing.',
      tip: 'Don\'t know? Say "Let me find out" and look it up: "Do we have it?" on Customer wants for stock, Ask for rules, or a lead. A guess you have to take back costs more than a minute.',
      short: [
        'When someone asks for "something like that one I loved," the first answer is rarely the right one. One follow-up question ("What did you love about it?") finds it faster than walking the whole store.',
        'And when you don\'t know a policy, a price or whether we have it, "Let me find out" is the professional answer. Customers trust the person who checks.',
      ],
      steps: [
        'Ask what they\'re after, then ask one follow-up: "What did you like about it?", "Who\'s it for?", "How old are they?"',
        'Walk them to the shelf and hand them a couple of choices.',
        'Not sure? Say "Let me find out," then check "Do we have it?" (stock), Ask (rules), or a lead. Don\'t guess at prices, dates or policies.',
        'Not in stock? Offer to order it (take the order the right way) and log it in A customer asked.',
      ],
      body: [
        'Face them and nod slowly while they describe it; the useful details come at the end.',
        'Point at shelves and books with an open hand, then walk them there instead of pointing across the room.',
        'Saying "Let me find out" with eye contact and a nod sounds confident. Said while looking away, it sounds like "no."',
      ],
      numbers: [
        [
          'Follow-up questions',
          'People who asked more of them were liked more, and speed daters who asked more got more second dates (Huang et al., 2017)',
        ],
        [
          '700 memorable moments',
          'How staff handled a request or a problem decided whether it was remembered as great or awful (Bitner et al., 1990)',
        ],
      ],
      roles: {
        staff: 'One more question, then walk them there. Never guess at a price or a policy.',
        lead: 'When a new hire comes to you with a question, answer it and show them where they could have found it.',
        manager: 'Questions staff ask over and over belong in the handbook or Store policies.',
      },
      deep: [
        {
          t: 'Why follow-up questions work',
          p: [
            "Harvard researchers recorded thousands of real conversations. People who asked more questions, especially follow-ups on what the other person just said, came across as more responsive and were liked more. Most people don't expect this; they think talking about themselves makes the better impression.",
            'At the counter, a follow-up does double work: the customer feels heard, and you get the clue that finds the book.',
          ],
        },
        {
          t: 'Using Ask well',
          list: [
            'Ask a whole question: "Do we have the next Wings of Fire, and when does the paperback come out?"',
            "It answers from the store's own records and can't change anything, so it's safe to try.",
            "If it isn't sure, it says so. Then ask a lead.",
          ],
        },
      ],
      ev: [
        [
          'In live conversations, people who asked more questions, especially follow-up questions, were liked more by their partners, through being seen as more responsive; speed daters who asked more follow-ups got more second dates. People did not predict this.',
          'Huang, Yeomans, Brooks, Minson & Gino, Journal of Personality and Social Psychology, 2017',
          'https://www.hks.harvard.edu/centers/cpl/publications/it-doesnt-hurt-ask-question-asking-increases-liking',
          'some',
        ],
        [
          'In 700 memorable service moments (airlines, hotels, restaurants), what front-line employees did in the moment, especially how they handled requests and problems, decided whether customers remembered it as great or awful.',
          'Bitner, Booms & Tetreault, Journal of Marketing, 1990',
          'https://www.citedrive.com/en/discovery/the-service-encounter-diagnosing-favorable-and-unfavorable-incidents/',
          'some',
        ],
      ],
      links: [
        ['Ask a question', '#/ask'],
        ['Customer service course', '#/course/service'],
      ],
      sources: [
        'https://www.hks.harvard.edu/centers/cpl/publications/it-doesnt-hurt-ask-question-asking-increases-liking',
        'https://www.citedrive.com/en/discovery/the-service-encounter-diagnosing-favorable-and-unfavorable-incidents/',
      ],
      unsure: [
        "The question studies are about getting to know someone, not about selling books. That asking leads to better recommendations is the owner's and booksellers' experience.",
      ],
    },
  };

  // the lead mentor's line (same shape as VOICE in basics-data.js)
  const VOICE = {
    drawer: [
      'augustus',
      'A man once paid me with a twenty, three questions and a magic trick. I gave him a bookmark and closed the drawer. Best sale I never made.',
      'margot',
      'Speed impresses nobody at a register. Being right to the penny does.',
    ],
    checklist: [
      'margot',
      "The list isn't there because you don't know the job. It's there because Tuesday at 6 p.m. doesn't care that you do.",
    ],
    pickup: [
      'augustus',
      "They'll forget the three weeks of waiting. They won't forget you saying their name and handing it over like it mattered. Because it did.",
    ],
    takeorder: ['margot', 'A phone number and an edition. Get those two and every other mistake is fixable.'],
    findout: [
      'augustus',
      'I\'ve sold more books by asking "what did you love about it?" than by any display I ever built. And I built a lot of displays.',
    ],
  };

  const S = { strong: 'Strong evidence', some: 'Some evidence', thin: 'Thin evidence' };
  Object.entries(L).forEach(([k, l]) => {
    l.id = k;
    l.checked = l.checked || CHECKED;
    const v = VOICE[k];
    if (v) l.mentor = { lead: v[0], say: v[1], add: v[2] ? { id: v[2], say: v[3] } : null };
    // body language and the info list become their own folded parts, ahead of the research
    if (l.get) l.deep.unshift({ t: 'What to get for an order, and why', list: l.get.map(([w, y]) => w + ': ' + y) });
    if (l.body && l.body.length) l.deep.unshift({ t: 'Body language for this job', list: l.body });
    if (l.ev && l.ev.length)
      l.deep.push({
        t: 'The research behind it',
        list: l.ev.map(([f, who, , st]) => f + ' (' + who + '; ' + S[st].toLowerCase() + ')'),
      });
    B.lessons[k] = l;
  });

  // Simple steps + executive summary (learnkit.js; merged into SSLearnData by learn-data.js)
  window.SSCounterLearn = {
    'lesson:drawer': {
      exec: [
        'Say the amount out loud, or show it (screen or paper).',
        'Leave their bill on the drawer until the change is in their hand.',
        'Count change back into their hand.',
        'Check big bills: feel, tilt, light. Then under the tray.',
        'Confusing? Close the drawer and start over.',
      ],
      simple: [
        { t: 'Say or show the total (screen or paper).' },
        { t: 'Say or show how much they gave you.' },
        { t: 'Put their bill on top of the drawer. Do not put it in a slot yet.' },
        { t: 'Count the change into their hand. Start from the total and count up.' },
        { t: 'Then put their bill in its slot.' },
        { t: 'If they ask for different change or reach toward the drawer, close the drawer.' },
        { t: 'Do one thing at a time. If you are unsure, ask a lead.' },
      ],
    },
    'lesson:checklist': {
      exec: [
        "Checklists catch what busy people skip, not what they don't know.",
        'Tick each step as you do it, in order.',
        "Can't do one? Report not done, and say why.",
        "Tell a lead if the list doesn't match the store.",
      ],
      simple: [
        { t: 'Open the checklist at the start.' },
        { t: 'Do one step.' },
        { t: 'Tick that step.' },
        { t: 'Do the next step.' },
        { t: 'If you cannot do a step, tap Report not done.' },
        { t: 'Write why you could not do it.' },
      ],
    },
    'lesson:pickup': {
      exec: [
        'The ending is what people remember.',
        'Say their name, hand it over cover-out.',
        'Check title, edition, format and condition together.',
        'Ring it up, tap Picked up, offer to tell them about the next one.',
      ],
      simple: [
        { t: 'Ask for their name.' },
        { t: 'Find them in Customer pickup.' },
        { t: 'Get the book from the hold shelf.' },
        { t: 'Hand it to them with the cover facing them. Say their name.' },
        { t: 'Ask: "Is this the right one?"' },
        { t: 'If it is wrong, tell a lead.' },
        { t: 'Ring it up on the register.' },
        { t: 'Tap Picked up.' },
      ],
    },
    'lesson:takeorder': {
      exec: [
        'Get: name, best number (text or call), exact book, edition/format/volume, how many, when needed.',
        'New copies only, unless they ask for used.',
        'Price comes from the app or a lead. Follow the deposit rule.',
        'Write it while they watch, then read it all back.',
      ],
      simple: [
        { t: 'Ask their name. Write it.' },
        { t: 'Ask their phone number. Ask: text or call? Write it.' },
        { t: 'Ask the title and author. Write it.' },
        { t: 'Ask: hardcover or paperback? Which volume? Write it.' },
        { t: 'Ask how many.' },
        { t: 'Ask when they need it.' },
        { t: 'Do not say a price unless the app shows one. Ask a lead.' },
        { t: 'Read everything back to them.' },
        { t: 'Say: "We will text you when it is here."' },
      ],
    },
    'lesson:findout': {
      exec: [
        'Ask one follow-up question: what did you love about it, who is it for?',
        'Walk them to the shelf; hand them a couple of choices.',
        'Don\'t know? "Let me find out," then check "Do we have it?" (stock), Ask (rules) or a lead.',
        'Not in stock? Offer to order it.',
      ],
      simple: [
        { t: 'Ask what they want.' },
        { t: 'Ask one more question about it.' },
        { t: 'Walk them to the shelf.' },
        { t: 'If you do not know, say "Let me find out."' },
        { t: 'Look it up in Ask or ask a lead.' },
        { t: 'If we do not have it, offer to order it.' },
      ],
    },
  };

  // Which screens offer which lessons: counter.js draws the optional "Learn this" strip from this (first = main lesson).
  // Not added to tipAt on purpose: the strip already carries the tip, so a screen never shows it twice.
  B.learnAt = Object.assign(B.learnAt || {}, {
    cashtrain: ['drawer'],
    till: ['drawer', 'shrink'],
    ringup: ['drawer'],
    posguide: ['drawer', 'findout'],
    needowner: ['findout'],
    checklists: ['checklist'],
    pickup: ['pickup', 'greet'],
    jot: ['takeorder', 'findout'],
    custvoice: ['takeorder', 'findout'],
    wants: ['takeorder'],
    ask: ['findout', 'greet'],
  });
  B.learnCourse = Object.assign(B.learnCourse || {}, {
    checklists: 'openclose',
    pickup: 'specialorders',
    jot: 'specialorders',
    custvoice: 'service',
    wants: 'specialorders',
    ask: 'service',
  });

  // Sitcom stills (sitcom.js): one cold open per lesson. Script card until the picture is in ART.
  const SC = window.SSSitcomData;
  if (SC)
    Object.assign(SC.SCENES, {
      'lesson:drawer': {
        ep: 'The Magician',
        trope: 'The con artist comes to town',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-drawer-1',
            feel: {
              roscoe:
                'demonstrating, delighted: leaning on the counter, one hand fanning bills, the other pointing at the open drawer',
              sam: 'lost: drawer open, a bill in each hand, eyes darting',
              june: 'brisk, amused: stepping in, one hand pushing the drawer shut',
            },
            say: [
              ['roscoe', 'Twenty for two tens. No, a ten and two fives. Add this five back!', 22],
              ['sam', 'I have... more money than when we started?', 48],
              ['june', 'Drawer closed. Roscoe, your client did eighteen months for this.', 78],
            ],
            numbers: {
              head: 'One quick-change can take $100 to $700. Closing the drawer costs nothing.',
              rows: [
                ['good', 'Close the drawer and start the sale over', 0],
                ['bad', 'Quick-change at a Saline, Michigan store (police report)', 100],
                ['bad', 'Two people at a San Antonio grocery store (police report)', 700],
              ],
              note: 'Real cases from local police reports. Your drawer count carries your name, so the loss shows up as your short.',
              src: [
                [
                  'AnnArbor.com: Saline police, quick-change scam',
                  'https://www.annarbor.com/news/saline/saline-police-say-quick-change-artist-scammed-cashier-out-of-100',
                ],
                [
                  'KSAT: H-E-B cashier conned out of $700',
                  'https://www.ksat.com/news/2019/04/19/two-women-con-h-e-b-cashier-out-of-700-reward-offered-for-information/',
                ],
              ],
            },
            learn:
              'The rule: when change gets confusing, close the drawer and start over, and count it back. Your Cash drawer count stays right, because their bill stays on top until the change is in their hand.',
            step: 5,
          },
        ],
      },
      'lesson:checklist': {
        ep: 'Twenty-Two Years',
        trope: "The expert who doesn't need help",
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-checklist-1',
            feel: {
              walt: 'proud, then caught: chest out, mug raised, eyes going to the keys',
              margot: 'warm, unbothered: holding up a key ring between two fingers, eyebrow raised',
              june: 'sly: tablet with the checklist held against her hip, closed smile',
            },
            say: [
              ['walt', "Twenty-two years. I don't need a checklist.", 25],
              ['margot', 'These were in the front door. All night.', 70],
              ['june', 'Step nine, Walt. Keys.', 50],
            ],
            numbers: {
              head: 'A one-page list cut surgical complications from 11% to 7%, in teams of experts.',
              unit: '%',
              rows: [
                ['bad', 'Major complications before the checklist', 11],
                ['good', 'After the checklist', 7],
              ],
              note: "7,688 patients in 8 hospitals (Haynes et al., 2009). The steps weren't new to anyone; the list caught the ones busy people skip.",
              src: [
                [
                  'Harvard Gazette: surgical checklist study',
                  'https://news.harvard.edu/gazette/story/2009/01/surgical-safety-checklist-drops-deaths-and-complications-by-more-than-one-third/',
                ],
              ],
            },
            learn:
              'Checklists catch what busy experts skip, because busy beats knowing. Tick each step in the Checklists screen as you do it.',
            step: 2,
          },
        ],
      },
      'lesson:pickup': {
        ep: 'Three Weeks',
        trope: 'The big finish',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-pickup-1',
            feel: {
              augustus: 'customer, quietly moved: cane hooked on the counter, both hands reaching',
              sam: 'proud and careful: holding a hardcover with both hands, cover toward Augustus',
              walt: 'watching from the register, mug lowered, soft smile',
            },
            say: [
              ['sam', 'Your book, Mr. Harlan. Large print, hardcover. Is this the one?', 62],
              ['augustus', 'Three weeks, I waited. You just made it worth every day.', 30],
            ],
            numbers: {
              head: 'A good handover turns one special order into a regular.',
              rows: [
                ['good', 'The special order: one $25 hardcover', 25],
                ['good', 'That customer as a regular for a year, one $18 book a month', 216],
              ],
              note: 'Example numbers: a typical hardcover and paperback price, one visit a month. The ending is what they remember, so it is what brings them back.',
            },
            learn:
              "Say their name, hand it over cover-out, and check it's the right one before you ring it up. Then tap Picked up in Customer pickup.",
            step: 3,
          },
        ],
      },
      'lesson:takeorder': {
        ep: 'The Blue One',
        trope: 'The game of telephone',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-takeorder-1',
            feel: {
              walt: "baffled: holding a crumpled sticky note at arm's length, reading glasses down his nose",
              sam: 'hopeful: leaning in, pointing at the note',
              june: 'deadpan: arms not crossed, holding the tablet open to the order form, eyebrow raised',
            },
            say: [
              ['walt', '"Death book. Big. Blue?" Who ordered this?', 28],
              ['sam', "A nice lady! She'll be back. Sometime.", 55],
              ['june', "No name, no number. That's a mystery novel, Sam.", 80],
            ],
            numbers: {
              head: 'The same $30 book: a sale, or stuck on the hold shelf.',
              rows: [
                ['good', 'Name, number and edition, read back: picked up and paid', 30],
                ['bad', 'No name, no number: nobody to call', 0],
              ],
              note: "Example numbers. A special order is bought for one person; if we can't reach them, the store has paid for a book nobody came for.",
            },
            learn:
              "Get the name, best number, exact edition and when they need it, then read it back, because a fragment on a sticky note can't be matched to anyone. Type it into Customer wants a book.",
            step: 1,
          },
        ],
      },
      'lesson:findout': {
        ep: 'The One From the Radio',
        trope: 'Twenty questions',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-findout-1',
            feel: {
              margot: 'customer, patient and amused: purse on her arm, gesturing a book shape with her hands',
              sam: 'guessing too fast: already pulling a thick book off the shelf',
              june: 'coaching from behind the counter: open palm toward Margot, eyebrow raise',
            },
            say: [
              ['margot', 'It was on the radio. The cover was blue.', 25],
              ['sam', "Moby-Dick! It's blue. Sort of.", 55],
              ['june', 'Ask her one more question, Sam.', 80],
            ],
            numbers: {
              head: 'One more question: an $18 sale today, and a regular after.',
              rows: [
                ['bad', 'Guess wrong, they leave empty-handed', 0],
                ['good', 'Ask, find the right book: one sale', 18],
                ['good', 'They come back because you found it: a year of one book a month', 216],
              ],
              note: 'Example numbers: a typical paperback price and one visit a month.',
            },
            learn:
              'One follow-up question ("What was it about? Who\'s it for?") finds the book faster than guessing. Not sure? "Let me find out," then use "Do we have it?" on Customer wants, or Ask.',
            step: 1,
          },
        ],
      },
    });
})();
