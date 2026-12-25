// "Reading people": body-language lessons for the front desk and for meetings, in How business works (basics.js).
// Based mainly on Vanessa Van Edwards, *Cues: Master the Secret Language of Charismatic Communication* (Portfolio, 2022),
// plus the studies it cites, each checked on the linked page. Everything here is a summary in our own words, with the
// book's chapter named; never copy passages from the book into the app (Christian, Dec 4 2026).
// Same lesson fields and three layers as basics-data.js (tip, 30-second version + tick steps, folded go-deeper), plus:
//   ev    the research behind it: [[what was found, who/where, url, strength 'strong'|'some'|'thin']]. Say honestly how
//         far a finding carries: much body-language research is small lab studies, and some popular claims don't hold up.
// The cast's body-language baselines for the comic stills live in docs/ART-BIBLE.md ("Body language matches the feeling").
// Lessons: greet, talkers (Dec 4) and approach, upset, warmcap, voice, staffmeet, vendormeet, interview (Dec 7), built on
// research round 23 (evidence/23-counter-engagement.md; records topic 'counter' in evidence-data.js), plus oneboss, disclose,
// turndown (Dec 7, round 24: evidence/24-hiring-and-team.md, topic 'staff').
(function () {
  const B = window.SSBasicsData;
  if (!B) return;
  const CHECKED = '2026-12-04';
  const BOOK = 'Van Edwards, Cues (2022)';
  B.chapters.push([
    'people',
    'Reading people',
    'Body language for the front desk and for meetings: how to come across warm and capable, and how to read the person in front of you.',
  ]);

  const L = {
    greet: {
      ch: 'people',
      ic: '👋',
      t: 'The first five seconds: greeting a customer',
      min: 4,
      who: 'staff',
      now: "People decide in seconds whether you're safe to ask. A good hello means they ask you sooner, they're nicer to you, and your shift goes easier.",
      tip: 'Someone just walked in? Look up, turn toward them, and give a quick eyebrow raise and a real smile. Three seconds, no words needed yet.',
      short: [
        "Everyone you meet checks two things about you, fast: are you friendly (warmth), and do you know what you're doing (competence). Warmth gets checked first. If they can't tell you're friendly, they don't trust what you know (Cues, ch. 1).",
        'At the counter that means: warm first, then useful. Look up and turn your body toward the person, give a quick eyebrow raise and a real smile, and match their pace. Then show you can help: walk them to the shelf and point at the book, not at them.',
      ],
      steps: [
        'When the door opens, look up within a few seconds and turn your head and shoulders toward the person. Busy with someone else? A nod and "I\'ll be right with you" still counts.',
        'Greet with a quick eyebrow raise and a real smile (the kind that reaches your eyes). Hands where they can see them; set the phone or scanner down.',
        "Read their pace. Browsers get a hello and some room (don't follow or watch them; see Step in or leave them be). Someone who walks straight to the counter wants help now: step toward them.",
        'When they ask for something, face them fully, nod slowly while they talk, then lead them to it. Point at the shelf or the book with an open hand, never at the person.',
        'End the way you started: eye contact, a smile, and one warm line ("Come tell me how you like it").',
      ],
      numbers: [
        ['Warmth and competence', 'The two things people judge first about anyone (Fiske, Cuddy & Glick, 2007)'],
        [
          'An eyebrow flash',
          'About a fifth of a second; seen as a greeting in every culture studied (Grammer et al., 1988)',
        ],
        [
          'Smiling faces and names',
          'Remembered together better: 59% vs 47% for neutral faces, in a small brain-scan study of 18 people (Tsukiura & Cabeza, 2008)',
        ],
        ['Comfortable distance with a stranger', 'About 4 to 12 feet; closer than 4 feet feels personal (Hall)'],
      ],
      roles: {
        staff: "Greet every person who comes in, even when you're busy. A look and a nod is enough until you're free.",
        lead: 'Greet first yourself; new people copy what the lead does, not what the training says.',
        manager:
          'Watch one shift a month just for greetings. Praise the good ones out loud; it spreads faster than a rule.',
      },
      deep: [
        {
          t: 'Warm first, then capable (Cues, ch. 1)',
          p: [
            "Van Edwards builds the whole book on one idea from social psychology: people size each other up on warmth and competence. Someone high in both feels like a safe pair of hands. Someone who shows little of either gets overlooked, even if they're great at the job.",
            'Most of us lean one way. Very warm people get liked but sometimes not taken seriously; very capable people get respected but can seem cold. At the front desk you need both, and the order matters: friendly first, then show you know the store.',
          ],
        },
        {
          t: 'The warmth cues that work at a counter (Cues, ch. 4)',
          list: [
            'Eyebrow raise: a quick lift says "I see you, I\'m glad you\'re here." Quick is the point; held too long you just look surprised.',
            "A real smile: it reaches the eyes and takes a moment to arrive. A flat, pasted-on smile reads as fake. You don't need to smile all day, just be ready to when someone comes in and when they leave.",
            'Slow nods while they talk invite them to keep going. Fast nods say "hurry up."',
            'A small head tilt while listening says "tell me more." Skip it when you need to wrap up a long talker.',
            'Matching their energy: calm for the stressed parent, upbeat for the excited one. Van Edwards tells of a 4 a.m. hotel clerk whose huge cheer felt like too much. Meet people where they are.',
          ],
        },
        {
          t: 'Face them, give them room (Cues, ch. 3)',
          p: [
            "Where your head, chest and feet point shows where your attention is. Turning toward someone, even just your head and shoulders when you're busy, tells them they matter. Talking to a customer while your body stays turned to the screen tells them the screen matters more.",
            'Distance matters too. With strangers most people are comfortable around 4 to 12 feet. Walking right up to a browser feels pushy; a hello from a few steps away, then closer when they ask, feels just right. Handing them the book is a friendly way to close the gap.',
          ],
        },
        {
          t: 'What to avoid (Cues, ch. 6)',
          list: [
            'Blocking: arms folded, or the scanner or a mug held in front of your chest. It reads as "keep away," even when you\'re just cold.',
            "Turning or stepping away while they're still talking.",
            'Your resting face. Some faces look annoyed or sad at rest. Check yours in your phone camera; if it looks grumpy, lift your eyebrows a little when someone walks in.',
            'Pointing a finger at a person. Point at things; use an open hand for people.',
            'Calling "Welcome!" from across the room without looking up. In one count of 401 coffee-shop visits, a direct hello nearby with eye contact was returned more than twice as often.',
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            'Solid: that warmth and competence are the two big things people judge (decades of studies, many countries). That the eyebrow flash is a greeting across cultures (filmed in villages on three continents). That a smiling face is easier to remember.',
            'Some: most of the specific cue studies are small lab experiments, and Cues is a popular book that sometimes describes studies more boldly than the papers do. Treat these as good habits, not magic tricks. And no single cue tells you what someone is thinking: look for several together.',
            'Myths you will hear: "words are only 7% of a message" (Mehrabian says it only applies to talk about feelings), "power poses change your hormones" (a 200-person replication found no effect), "you can spot a liar by their eyes" (people get it right 54% of the time, barely better than a coin flip, and experts do no better), and "a fake smile can\'t crinkle the eyes" (most people can do it on request). What does hold: customers respond to friendliness that is real, not to how much you smile.',
          ],
        },
      ],
      ev: [
        [
          'People judge others on two dimensions first: warmth (friend or foe) and competence (able to act on it). Warm-and-capable earns consistently positive feelings and behavior.',
          'Fiske, Cuddy & Glick, Trends in Cognitive Sciences, 2007',
          'https://collaborate.princeton.edu/en/publications/universal-dimensions-of-social-cognition-warmth-and-competence/',
          'strong',
        ],
        [
          'The eyebrow flash, about a fifth of a second long, was filmed as a greeting signal in about 67 hours of everyday life in three cultures (New Guinea, Papua New Guinea and the Upper Orinoco).',
          'Grammer, Schiefenhövel, Schleidt & Eibl-Eibesfeldt, Ethology, 1988',
          'https://doi.org/10.1111/j.1439-0310.1988.tb00211.x',
          'some',
        ],
        [
          "In a small brain-scan study (18 people), faces seen smiling were remembered with their names more often than neutral ones (59% vs 47%), with more activity in the brain's reward area.",
          'Tsukiura & Cabeza, Neuropsychologia, 2008',
          'https://pmc.ncbi.nlm.nih.gov/articles/PMC2517599',
          'some',
        ],
        [
          'Waitresses who repeated customers\' orders back word for word got bigger tips than those who just said "OK."',
          'van Baaren et al., Journal of Experimental Social Psychology, 2003 (Nature news summary)',
          'https://www.nature.com/articles/news030630-8',
          'some',
        ],
        [
          'Primary-care doctors who were never sued told patients what would happen, checked they understood, laughed more and invited questions; their visits ran about 3 minutes longer. (Cues tells this as a warmth finding; the study measured talk, not body language. The same link was not found for surgeons.)',
          'Levinson et al., JAMA, 1997 (University of Chicago summary)',
          'https://www.uchicagomedicine.org/forefront/news/1997/february/communication-skills-diminish-malpractice-risk',
          'some',
        ],
      ],
      links: [
        ['Front desk', '#/frontdesk'],
        ['Training', '#/training'],
      ],
      sources: [
        'https://collaborate.princeton.edu/en/publications/universal-dimensions-of-social-cognition-warmth-and-competence/',
        'https://doi.org/10.1111/j.1439-0310.1988.tb00211.x',
        'https://pmc.ncbi.nlm.nih.gov/articles/PMC2517599',
        'https://www.nature.com/articles/news030630-8',
        'https://www.uchicagomedicine.org/forefront/news/1997/february/communication-skills-diminish-malpractice-risk',
      ],
      unsure: [
        "Cues says warmth and competence make up 82% of first impressions (from Malone & Fiske's book The Human Brand). We could not find that number in a research paper, so we don't use it.",
        "Distances are averages from Edward T. Hall's 1960s work with Americans; people and cultures differ. Watch for someone stepping back.",
      ],
    },

    talkers: {
      ch: 'people',
      ic: '⏳',
      t: 'Talkers and shoppers: where your time goes',
      min: 5,
      who: 'staff',
      now: "Your time at the counter is the store's most limited stock. Spending it well means fewer hours stuck in a chat while the line waits, and more on the people who keep the store open.",
      tip: 'Stuck in a long chat while someone waits? Turn your shoulders toward the waiting customer, stop nodding, and say "I\'ve loved this, let me help this person."',
      owner: {
        by: 'From the bookstore owner who built this app',
        say: [
          'A new shop gets a big rush of people trying out the new thing, but keeping them is hard, and some will come to talk more than to shop.',
          'Knowing which people are worth the time, and why, usually takes years to learn, because a small town has a lot of talkers. Use your time sparingly, and give it to the people who want your success and actively bring business in. A good neighbor is good, but one who gives back for your time or your services is ideal. The store has to make money.',
        ],
      },
      short: [
        "Every chat costs time you could spend helping a buyer, shelving or ordering. That doesn't make talkers bad: friendly chats bring people back, and regulars are the store. It means you choose, kindly, how much time each person gets.",
        'Spend the most on people who give back: they buy, they bring friends, they send others your way, they show up to events. Give everyone a warm hello, and give the long talks to the people who reciprocate. When a chat has run long, your body can wrap it up before your words have to (Cues, ch. 3 to 5).',
      ],
      steps: [
        'Learn who gives back. Watch for buying, bringing a friend, "my sister sent me," coming to events, posting about the store, or helping out. Tell the owner, or a manager adds them in Customers.',
        "Give every person a warm hello and a minute. The first chat is how you find out who's who.",
        'When a chat runs long, wrap up with your body first: stop nodding, straighten your head, turn your shoulders toward the counter or the next customer, and pick up a book or the scanner.',
        'Then say it kindly and give a next step: "I\'ve loved this. I\'ve got to get these shelved. Come to book club Thursday and tell everyone!"',
        'If a customer is waiting, they come first. Turn to them with an open hand: "Let me help this person, I\'ll be right back."',
      ],
      numbers: [
        [
          'Referred customers (German bank study)',
          '16% to 25% more valuable over time, and about 18% more likely to stay (Schmitt, Skiera & Van den Bulte, 2011)',
        ],
        [
          'A friendly minute with a stranger',
          'People who chatted briefly with a barista felt better and more like they belonged than people who kept it efficient (Sandstrom & Dunn, 2014)',
        ],
      ],
      roles: {
        staff:
          'Greet every talker warmly, keep it to a few minutes when the store is busy, and use the wrap-up steps. Customers who are waiting always come first. Tell the owner about anyone who keeps sending people in.',
        lead: 'Step in for a new hire who\'s stuck: "Can I borrow Sam for a second?" is a kind rescue.',
        manager:
          "Know your givers: the people who refer, host, post and buy. Invite them first to events and thank them by name. That's where your extra time goes.",
      },
      deep: [
        {
          t: 'Givers, regulars and talkers',
          p: [
            "Think of three kinds of people. Givers buy, bring friends and send business your way. Regulars buy steadily. Talkers come mostly for company. All three get a warm hello. Givers and regulars get your extra time, because they're the ones keeping the doors open.",
            "Talkers aren't wasted time. Some turn into regulars or givers once they feel at home, and a friendly store full of familiar faces is part of what brings everyone back. The skill is noticing who gives back over time, not judging anyone on day one.",
          ],
        },
        {
          t: 'Wrapping up with your body (Cues, ch. 3 to 5)',
          list: [
            'Stop fronting: turn your shoulders, and then your feet, a little toward the counter, the shelf or the next customer. People notice it without knowing why.',
            'Take back the warmth cues. Stop nodding, keep your head straight (no tilt) and your eyebrows relaxed. Those cues invite more talking.',
            'The bookmark: lift an open hand slightly, palm toward them, when you need a turn to speak. Then use that turn to say goodbye.',
            "Open your mouth slightly, as if you're about to speak. Most people pause for it.",
            'Pick something up (a stack of books, the scanner). It shows you have work waiting, without a word.',
            'End warm: a smile, eye contact, and a reason to come back. A wrap-up that ends kindly keeps the goodwill.',
          ],
        },
        {
          t: 'What not to do',
          list: [
            'Don\'t fake a phone call or ignore someone. People can tell, and it costs more goodwill than an honest "I\'ve got to get back to work."',
            "Don't touch someone to cut them off. Cues suggests a light touch, but at work just use words and body cues.",
            "Don't keep a customer waiting for a chat. That's the one rule with no exceptions.",
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            "Some: the referral study used real bank records for about 10,000 customers, but it was a bank in Germany, not a store. The barista study shows a friendly chat helps the customer feel good, which is why the hello is never wasted. The wrap-up cues are Van Edwards's practice advice, not tested in studies, so treat them as polite habits.",
          ],
        },
      ],
      ev: [
        [
          'At a German bank, customers who came in through a referral were worth 16% to 25% more over time and were about 18% more likely to stay than customers won by ads.',
          'Schmitt, Skiera & Van den Bulte, Journal of Marketing, 2011 (Wharton summary)',
          'https://knowledge.wharton.upenn.edu/article/turning-social-capital-into-economic-capital-straight-talk-about-word-of-mouth-marketing/',
          'some',
        ],
        [
          'People told to have a brief, friendly exchange with a barista (smile, eye contact, a short chat) felt better and more like they belonged than people told to be efficient.',
          'Sandstrom & Dunn, Social Psychological and Personality Science, 2014',
          'https://repository.essex.ac.uk/15301/',
          'some',
        ],
      ],
      links: [
        ['Store calendar', '#/calendar'],
        ['Greeting a customer', '#/lesson/greet'],
      ],
      sources: [
        'https://knowledge.wharton.upenn.edu/article/turning-social-capital-into-economic-capital-straight-talk-about-word-of-mouth-marketing/',
        'https://repository.essex.ac.uk/15301/',
      ],
      unsure: [
        "We found no study on how much time small shops should give talkers. The giver/regular/talker split is the owner's experience, not research.",
      ],
    },

    approach: {
      ch: 'people',
      ic: '🧭',
      t: 'Step in or leave them be: helping browsers',
      min: 4,
      who: 'staff',
      now: 'Most people want to browse in peace, but almost nobody forgives being ignored. Getting this right means more people ask you for help, and asking is what goes with buying.',
      tip: 'Someone just came in? Say hello right away, then give them room. Go back when they look around, pick something up and put it down, or stand still at a shelf.',
      short: [
        'Two mistakes cost a store customers. The big one is ignoring people: in a survey of 1,000 shoppers, a quarter got no hello, smile or eye contact, and that was the story they told others most (Wharton, 2006). The other is hovering: shoppers who feel watched leave that part of the store and buy less (Esmark, 2017).',
        'So do both halves: a quick, direct hello as they come in, then room to browse. Come back when they give you a signal, and open with one question: "Looking for something specific, or just looking?" Then match them: quick facts for seekers, a favorite or a story for browsers (Kim & McFarland, 2024).',
      ],
      steps: [
        'Say hello within a few seconds of them coming in, close enough to be heard without calling across the room. Busy? A nod and "Be right with you."',
        "Then step back to your work, somewhere they can see you. Don't follow them or watch from the end of the aisle.",
        'Watch for signals they want help: looking around the room, looking from shelf to you, picking a book up and putting it back, standing still a while, walking toward the counter.',
        'On a signal, walk over (not too close, about an arm and a half away) and ask: "Looking for something specific, or just looking?"',
        'Seeker: get them to it fast and give the facts (edition, price, in stock or order date). Browser: share one favorite or a short "people who liked that loved this," then leave them be again.',
        'Private or awkward items (health, money, some manga): give extra room and let them come to you.',
      ],
      numbers: [
        [
          'Ignored with no hello',
          'About 1 in 4 shoppers in a 1,000-person survey; the complaint they passed on most (Wharton, 2006)',
        ],
        [
          'Want to be left alone',
          '95% in an industry survey of about 2,900 shoppers (HRC, 2018). Read it as "no pressure," not "no hello."',
        ],
        [
          'Direct hello vs "welcome" from afar',
          "Returned more than twice as often when said nearby with eye contact (one consultant's count of 401 visits, 2017)",
        ],
        ['Adapting to the person', 'Linked to better sales on every measure across 155 samples (Franke & Park, 2006)'],
      ],
      roles: {
        staff:
          'Hello to everyone, then room. Come back on a signal with the one question, and match facts or story to their answer.',
        lead: "If you see a new hire trailing a browser, call them over for a task. Hovering is a habit people don't notice in themselves.",
        manager:
          "Make sure there's always somewhere useful to stand that sees the floor (shelving near the door, a cart). Staff with nothing to do end up hovering.",
      },
      deep: [
        {
          t: 'Why both halves matter',
          p: [
            'These studies look like they disagree, but they fit. Surveys say almost everyone wants to be left alone; store videos say more contact goes with more buying (Underhill). People want help on their own terms. A hello says "help is here"; space says "no pressure."',
            'The cost of hovering is real even when you mean well. In four studies, shoppers who felt watched felt their freedom was being taken, moved away and bought less, most of all when the item was a bit embarrassing (Esmark, Noble & Breazeale, 2017). More distance lowers that pushback (Balducci & Kim, 2025).',
          ],
        },
        {
          t: 'The one question, and what to do with the answer',
          list: [
            '"Looking for something specific, or just looking?" tells you which kind of help they want, and lets them say no without awkwardness.',
            'Seekers want speed and facts: walk them there, say what you have, the price, or how fast you can order it.',
            'Browsers want discovery: one favorite, a staff pick, a "this just came in." Then leave.',
            'In the study, matching the pitch to the answer raised buying; a fact-pitch to a browser or a story to a seeker did worse (Kim & McFarland, 2024).',
          ],
        },
        {
          t: 'Reading the signals',
          p: [
            'People who read others well do better socially and get better deals (Hall, 2009; Elfenbein, 2007), but no single cue tells you what someone is thinking. Look for two or three together: looking around plus standing still, or a glance at you plus a step toward the counter.',
            "Don't try to read whether someone is lying or about to steal from their looks. People guess lies at about coin-flip rates; watch what people do (see the theft lesson), never who they are.",
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            'Some: the watching studies and the "specific or just looking" study are real experiments, including in stores. The adaptive-selling finding is a large meta-analysis (solid), but of salespeople in many industries, not bookstores. The 95% and 1-in-4 numbers are surveys (industry grade): good for direction, rough for size.',
          ],
        },
      ],
      ev: [
        [
          'Shoppers who felt watched by staff left the area and bought less, most of all for embarrassing items.',
          'Esmark, Noble & Breazeale, Journal of Retailing, 2017',
          'https://ideas.repec.org/a/eee/jouret/v93y2017i3p336-349.html',
          'some',
        ],
        [
          'A quarter of shoppers were ignored with no greeting, smile or eye contact; it was the complaint most passed on. Shoppers forgive busy staff, not staff who see them and keep working.',
          'Wharton Baker Retail Initiative and Verde Group, 2006 (survey of 1,000)',
          'https://knowledge.wharton.upenn.edu/?p=6306',
          'thin',
        ],
        [
          'Asking whether a shopper is looking for something specific, then giving facts to seekers and a story to browsers, raised buying.',
          'Kim & McFarland, Journal of the Academy of Marketing Science, 2024',
          'https://link.springer.com/article/10.1007/s11747-024-01015-y',
          'some',
        ],
        [
          'Adapting how you sell to the person went with better performance on self, manager and objective measures.',
          'Franke & Park, Journal of Marketing Research, 2006 (meta-analysis of 155 samples)',
          'https://doi.org/10.1509/jmkr.43.4.693',
          'strong',
        ],
        [
          'Shoppers who are unsure or like the staff consult them, and consulting is what goes with spending more.',
          'Haas & Kenning, Journal of Retailing, 2014 (425 shoppers)',
          'https://econpapers.repec.org/RePEc:eee:jouret:v:90:y:2014:i:3:p:428-441',
          'some',
        ],
      ],
      links: [
        ['Greeting a customer', '#/lesson/greet'],
        ['Front desk', '#/frontdesk'],
      ],
      sources: [
        'https://ideas.repec.org/a/eee/jouret/v93y2017i3p336-349.html',
        'https://knowledge.wharton.upenn.edu/?p=6306',
        'https://link.springer.com/article/10.1007/s11747-024-01015-y',
        'https://doi.org/10.1509/jmkr.43.4.693',
        'https://econpapers.repec.org/RePEc:eee:jouret:v:90:y:2014:i:3:p:428-441',
      ],
      unsure: [
        '"An arm and a half away" is a rule of thumb from the personal-space research, not a tested distance for stores.',
        'No study we found says how long to wait before going back to a browser. Go by signals, not a timer.',
      ],
    },

    upset: {
      ch: 'people',
      ic: '🧯',
      t: 'When it goes wrong: an upset customer',
      min: 5,
      who: 'staff',
      now: 'A complaint handled well keeps the customer and stops a bad story spreading. And it protects you: even mild rudeness makes anyone forget things and make mistakes, so a plan keeps your head clear.',
      tip: 'Upset customer? Say sorry first and mean it, lower your own energy, and ask "What would make this right?" Fixing it comes before explaining it.',
      short: [
        'Across 87 studies, two things decide how a complaint ends: did they get it made right (the book, the refund, the fix), and were they treated with courtesy and given a straight explanation. Being quick and easy about it counts too (Gelbrich & Roschk, 2011). An apology works best early and with real empathy; a late one can make it worse (Roschk & Kaiser, 2013).',
        "Stay calm, not cheerful. Matching a customer's energy helps when things go well, but after a mistake it backfires (Lim, Lee & Foo, 2017). And know your limits: rudeness really does cloud your thinking (Rafaeli et al., 2012), so hand off or take a breather when you need to.",
      ],
      steps: [
        "Stop what you're doing, face them, and let them finish. Don't interrupt, even to fix it.",
        'Say sorry early and specifically: "I\'m sorry, you came in for it and it\'s not here. That\'s frustrating." Say what you see, not what they "should" feel.',
        'Keep your voice lower and slower than theirs. No big smile, no jokes.',
        'Make it right first: "What would make this right?" Offer what you\'re allowed to (order it, hold it, refund, a call when it lands). If you can\'t, say who can and when.',
        'Explain what happened in one or two plain sentences, without blaming a coworker or the customer.',
        'Write it down in the app (what happened, what you promised) and do what you promised.',
        "If they shout, threaten or won't stop: stay behind the counter, say \"I want to help, and I can't while we're shouting,\" and call the owner or lead. Your safety comes before the sale.",
        'Afterward, take two minutes before the next customer. Your memory and accuracy are worse right after a bad one.',
      ],
      numbers: [
        [
          'Making it right',
          'The biggest driver of satisfaction with the complaint (beta .54 across 87 studies, Gelbrich & Roschk, 2011)',
        ],
        [
          'Courtesy and explanation',
          'A slightly bigger driver of overall satisfaction than the fix itself (.41 vs .31, same study)',
        ],
        [
          'Verbal attacks at a call center',
          'About 10 a day; staff who saw them as threats were more exhausted and absent (Grandey et al., 2004)',
        ],
      ],
      roles: {
        staff:
          "Sorry early, calm voice, make it right, explain, write it down. Hand off when it gets to be too much; that's the plan working, not you failing.",
        lead: 'Step in early with "Let me help here." Afterward, give the staffer a few minutes off the counter.',
        manager:
          'Decide ahead what staff can offer without asking (hold, order, refund up to an amount) so they can fix it on the spot. Read the written complaints weekly for patterns.',
      },
      deep: [
        {
          t: 'Fix first, then fair treatment (two meta-analyses)',
          p: [
            'Gelbrich & Roschk (87 studies) and Orsingher and colleagues (60 studies) agree: a fair outcome matters most for how that complaint ends, and courteous treatment with an explanation matters a great deal for how people feel about the store after. The formal process (forms, policies) matters least.',
            "That's why staff need to know what they can offer without asking. A fix that takes three days and a callback is a weaker fix.",
          ],
        },
        {
          t: 'How to say sorry',
          list: [
            'Early. A late apology lowered satisfaction in the study (Roschk & Kaiser, 2013).',
            'With empathy: "That\'s frustrating, I\'d be upset too." Empathy was the strongest part of an apology.',
            'Specific: name what went wrong.',
            'For rude or slow service, a real apology worked about as well as money back. For a missing or wrong item, they still need the item.',
          ],
        },
        {
          t: 'What the calming advice rests on',
          p: [
            'Popular advice says to "label their emotion" (Chris Voss). The study behind it scanned the brains of 30 people putting a word to the feeling in a photo; it did calm the alarm response, but it was not a person saying it to an upset customer. We teach "say what you see" as plain courtesy, not a brain trick.',
            'De-escalation training is common in hospitals. Reviews find it raises staff confidence and role-play skill, but there are no high-quality trials showing it cuts real incidents (Price et al., 2015 and 2024). The steps here (keep safe, find and fix the concern, respect, help them calm) are the common core, not a proven script.',
          ],
        },
        {
          t: 'Looking after yourself',
          p: [
            "Even mild rudeness from a customer lowered staff memory and task quality in four experiments; trying to see the customer's side softened the hit (Rafaeli et al., 2012). That's why you take a pause after a bad one, and why writing down the promise matters: you may not remember it.",
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            'Strong for "fix it and be fair" (two meta-analyses). Some for how to apologize and for the cost to staff (experiments). Thin for calming scripts and de-escalation training. The "a recovered customer is more loyal than one who never had a problem" idea is disputed; we don\'t rely on it.',
          ],
        },
      ],
      ev: [
        [
          'After a complaint, making it right drives satisfaction with the complaint most; courtesy with an explanation drives overall satisfaction slightly more; speed and ease count too.',
          'Gelbrich & Roschk, Journal of Service Research, 2011 (meta-analysis, 87 studies)',
          'https://core.ac.uk/download/224752101.pdf',
          'strong',
        ],
        [
          'A fair outcome comes first, then fair treatment; the formal procedure matters little.',
          'Orsingher, Valentini & de Angelis, Journal of the Academy of Marketing Science, 2010 (meta-analysis, 60 studies)',
          'https://core.ac.uk/display/54547660',
          'strong',
        ],
        [
          'How you apologize matters more than whether: empathy works best; a late apology hurts.',
          'Roschk & Kaiser, Marketing Letters, 2013',
          'https://econpapers.repec.org/RePEc:kap:mktlet:v:24:y:2013:i:3:p:293-309',
          'some',
        ],
        [
          "Matching a customer's energy raises satisfaction when things go well, but after a mistake makes them complain less to you and more to others.",
          'Lim, Lee & Foo, Journal of the Academy of Marketing Science, 2017',
          'https://link.springer.com/article/10.1007/s11747-016-0479-4',
          'some',
        ],
        [
          'Even mild customer rudeness cut staff memory and task quality; taking their perspective softened it.',
          'Rafaeli et al., Journal of Applied Psychology, 2012',
          'https://cris.bgu.ac.il/en/publications/when-customers-exhibit-verbal-aggression-employees-pay-cognitive/',
          'some',
        ],
        [
          'De-escalation training improves confidence and role-play, with no firm proof it cuts real incidents.',
          'Price et al., British Journal of Psychiatry, 2015; Health Technology Assessment, 2024',
          'https://pmc.ncbi.nlm.nih.gov/articles/PMC11017147',
          'thin',
        ],
      ],
      links: [
        ['Front desk', '#/frontdesk'],
        ['Customers', '#/customers'],
      ],
      sources: [
        'https://core.ac.uk/download/224752101.pdf',
        'https://core.ac.uk/display/54547660',
        'https://econpapers.repec.org/RePEc:kap:mktlet:v:24:y:2013:i:3:p:293-309',
        'https://link.springer.com/article/10.1007/s11747-016-0479-4',
        'https://cris.bgu.ac.il/en/publications/when-customers-exhibit-verbal-aggression-employees-pay-cognitive/',
        'https://eprints.whiterose.ac.uk/83735/',
        'https://pmc.ncbi.nlm.nih.gov/articles/PMC11017147',
      ],
      unsure: [
        'The studies are mostly hotels, banks, airlines and call centers, not small bookstores.',
        '"Two minutes" after a bad one is our rule of thumb; the studies show the dip, not how long it lasts.',
      ],
    },

    warmcap: {
      ch: 'people',
      ic: '🤝',
      t: 'Warm and capable: which one, when',
      min: 4,
      who: 'staff',
      now: 'Warmth is why people like coming in; competence is why they buy here instead of online. Showing the right one at the right moment earns both the regular and the sale.',
      tip: 'Big special order or pricey gift? Calm smile, and say one fact that shows you know your stuff ("That edition ships in about a week from the publisher").',
      short: [
        'People size up a store and its staff on two things: friendly (warmth) and able (competence). In a study of over 3,700 customers, warmth made people attached to a business, but competence is what made them spend more of their money there (Güntürkün et al., 2020). A business seen as warm but not capable sells less, and one small sign of know-how closes the gap (Aaker et al., 2010).',
        'Even your smile tips the balance. A big smile reads warmer but a little less capable: it helped for low-risk buys and hurt for risky ones (Wang et al., 2017). So: bright and friendly for a sticker or a gift card, calm and steady with one capable fact for a $90 order or a gift that has to be right.',
      ],
      steps: [
        'Start warm with everyone: hello, eye contact, a real smile.',
        'Size up the stakes: is this a quick, cheap buy, or a big or worrying one (a gift that must be right, an order, a pricey set)?',
        'Low stakes: stay bright and chatty.',
        'High stakes: soften to a calm smile, slow down, and give one specific fact (edition, delivery date, what the series is, your margin-safe price).',
        'If you don\'t know, say how you\'ll find out and when. "Let me check the publisher, two minutes" is capable too.',
        'Close warm: thank them and give a next step ("I\'ll text you the day it lands").',
      ],
      numbers: [
        ['Warmth', 'Drives attachment and feeling part of the place (over 3,700 customers, Güntürkün et al., 2020)'],
        ['Competence', 'Drives share of wallet: how much of their buying comes to you (same study)'],
        [
          'Big smile on a risky buy',
          '17.9% signed up vs 31.8% with a slight smile; the reverse for low-risk buys (Wang et al., 2017)',
        ],
      ],
      roles: {
        staff: 'Warm with everyone; add one capable fact whenever the purchase matters to them.',
        lead: 'Teach new hires three facts they can say about the store (how fast orders come, what you carry, who to ask). It gives them competence on day one.',
        manager:
          'Put credibility where shoppers can see it: staff picks with a reason, "we can order any book in print," order times on a sign.',
      },
      deep: [
        {
          t: 'Two judgments, two payoffs',
          p: [
            'Warmth and competence are the two big things people judge about anyone (Fiske, Cuddy & Glick, 2007; see the greeting lesson). In stores they pay off differently: warmth builds loyalty and identity ("my bookstore"), competence earns the bigger purchases (Güntürkün et al., 2020). Satisfaction needs both equally.',
            "Most people lean one way. If you're naturally warm, practice saying the useful fact. If you're naturally efficient, practice the hello and the thank-you.",
          ],
        },
        {
          t: 'Your smile and the stakes',
          p: [
            "In five studies and real Kickstarter data, a broad smile made people seem warmer and less capable. When a purchase felt risky, the slight smile won; when it felt safe, the broad smile won (Wang et al., 2017). This isn't about faking: it's matching your energy to how much is riding on it for them.",
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            'Strong that warmth and competence both matter and do different jobs (a large field study plus experiments). Some for the smile-size effect (five studies, mostly online). Neither was tested in a bookstore.',
          ],
        },
      ],
      ev: [
        [
          'Warmth makes customers attached to a business; competence makes them spend more of their money there; satisfaction needs both.',
          'Güntürkün, Haumann & Mikolon, Journal of Service Research, 2020 (over 3,700 customers)',
          'https://spiral.imperial.ac.uk/bitstream/10044/1/79370/12/1094670520920354.pdf',
          'strong',
        ],
        [
          'A business seen as warm but not capable sells less; a small credibility cue closes the gap.',
          'Aaker, Vohs & Mogilner, Journal of Consumer Research, 2010',
          'https://ideas.repec.org/a/oup/jconrs/v37y2010i2p224-237.html',
          'some',
        ],
        [
          'A big smile reads warmer but less capable; it lowered sign-ups for risky purchases and raised them for low-risk ones.',
          'Wang, Mao, Li & Liu, Journal of Consumer Research, 2017',
          'https://business.ucf.edu/wp-content/uploads/2017/09/Wang-et-al.-2017-Smile-Big-or-Not-Effects-of-Smile-Intensity-on-Perceptions-of-Warmth-and-Competence.pdf',
          'some',
        ],
      ],
      links: [
        ['Greeting a customer', '#/lesson/greet'],
        ['Order a book', '#/wantbook'],
      ],
      sources: [
        'https://spiral.imperial.ac.uk/bitstream/10044/1/79370/12/1094670520920354.pdf',
        'https://ideas.repec.org/a/oup/jconrs/v37y2010i2p224-237.html',
        'https://business.ucf.edu/wp-content/uploads/2017/09/Wang-et-al.-2017-Smile-Big-or-Not-Effects-of-Smile-Intensity-on-Perceptions-of-Warmth-and-Competence.pdf',
      ],
      unsure: ['Which purchases feel "risky" differs by person. Ask yourself: would they be upset if this went wrong?'],
    },

    voice: {
      ch: 'people',
      ic: '📞',
      t: 'How you sound: phone calls and voice',
      min: 4,
      who: 'staff',
      now: 'On the phone your voice is all they get. A warm, steady voice is trusted more, and a call makes you sound more capable than the same words in a text.',
      tip: 'Answering the phone? Smile before you pick up, say the store name, and let your sentences end low, not up like a question.',
      short: [
        'A warmer, more positive voice is trusted more, and short, brisk sentences are trusted more than long, slow ones (Schirmer et al., 2020). Statements that end on a falling note, at a steady volume, sound confident; ending everything like a question sounds unsure (Guyer et al., 2021).',
        'Tone can hurt too: surgeons whose voices sounded dominant in two 10-second clips were more likely to have been sued (Ambady et al., 2002). And hearing someone makes them seem smarter than reading the same words (Schroeder & Epley, 2015). So call for anything that matters: a late order, a mistake, a big special order.',
      ],
      steps: [
        'Before you answer, smile and take a breath. People can hear the smile.',
        'Answer: "Thanks for calling [store], this is [name]."',
        'Speak in short sentences. Let statements end low: "It\'s in stock." not "It\'s in stock?"',
        'Keep it warm, not bossy: no talking down, no sighing, no "like I said."',
        'For anything that matters (late order, a mix-up, a big order), call instead of texting. Text the details after.',
        'End with the next step and their name: "I\'ll call you Thursday when it lands, Pat."',
      ],
      numbers: [
        [
          'Warm voice',
          'About 1.9 times the odds of being trusted for each step up in positivity (Schirmer et al., 2020; small lab study)',
        ],
        ['Dominant tone', '2.7 times the odds of a past malpractice claim among surgeons (Ambady et al., 2002)'],
        [
          'Heard vs read',
          'Hearing the same pitch made the speaker seem notably smarter and more hireable (Schroeder & Epley, 2015)',
        ],
      ],
      roles: {
        staff: 'Smile, store name, short sentences ending low. Call for anything that matters.',
        lead: 'Listen to a new hire take a call and give one tip, not five.',
        manager:
          'Decide which messages are calls, not texts (late orders, mistakes, anything over a set amount) and put it in the checklist.',
      },
      deep: [
        {
          t: 'What a confident voice is',
          list: [
            'Falling endings on statements; save the rising note for real questions.',
            'Steady, slightly louder volume rather than trailing off.',
            'A bit brisk, not rushed.',
            'A confident voice makes a strong point stronger and a weak point weaker (Guyer et al., 2021), so be sure of the facts before you sound sure.',
          ],
        },
        {
          t: 'Warm, not dominant',
          p: [
            'The surgeon study is small and correlational, but it fits the rest: a warm, concerned tone earns trust, a dominant one costs it. Pitch made little difference in the trust study; warmth and briskness did.',
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            'Some: these are small lab studies and one small field study; they agree with each other. Chris Voss\'s calm "late-night radio" voice fits this, but it is his experience, not a tested method.',
          ],
        },
      ],
      ev: [
        [
          'A warm, positive voice was trusted more, and short, brisk sentences were trusted more; pitch mattered little.',
          'Schirmer et al., PLoS ONE, 2020',
          'https://pmc.ncbi.nlm.nih.gov/articles/PMC7197804/',
          'some',
        ],
        [
          'Louder, a bit faster, lower and falling endings read as confident; confidence helps strong points and hurts weak ones.',
          'Guyer et al., Journal of Nonverbal Behavior, 2021 (review)',
          'https://pmc.ncbi.nlm.nih.gov/articles/PMC8553728',
          'some',
        ],
        [
          'Surgeons whose voices sounded dominant in short clips were more likely to have past malpractice claims.',
          'Ambady et al., Surgery, 2002',
          'https://pubmed.ncbi.nlm.nih.gov/12110787/',
          'some',
        ],
        [
          'Hearing a pitch made the speaker seem smarter and more hireable than reading the same words.',
          'Schroeder & Epley, Psychological Science, 2015',
          'https://static1.squarespace.com/static/5c171ac1710699e060ed3d94/t/5c7b005d8165f5e18075f621/1551564894483/the-sound-of-intellect.pdf',
          'some',
        ],
      ],
      links: [
        ['Phone line', '#/phone'],
        ['Front desk', '#/frontdesk'],
      ],
      sources: [
        'https://pmc.ncbi.nlm.nih.gov/articles/PMC7197804/',
        'https://pmc.ncbi.nlm.nih.gov/articles/PMC8553728',
        'https://pubmed.ncbi.nlm.nih.gov/12110787/',
        'https://static1.squarespace.com/static/5c171ac1710699e060ed3d94/t/5c7b005d8165f5e18075f621/1551564894483/the-sound-of-intellect.pdf',
      ],
      unsure: [
        '"People can hear a smile" is widely taught; the trust study measured warm-sounding voices, not smiles directly.',
      ],
    },

    staffmeet: {
      ch: 'people',
      ic: '🗓️',
      t: 'Short staff meetings that get things done',
      min: 4,
      who: 'manager',
      now: "A bad meeting costs everyone's hour; a good one saves a week of mix-ups. Keep them short, rare and ending in written decisions.",
      tip: "Before calling a meeting, ask: is there something to solve, decide or talk through? If it's just updates, put them in the shift note instead.",
      short: [
        "A review of about 200 studies on meetings (Mroz et al., 2018) boils down to: meet only to solve, decide or discuss, not to read updates; send a short agenda ahead; invite only who's needed; get everyone talking, not just the boss; stop complaint loops early; and end with who does what by when, written down.",
        'In a small store that means a 15-minute huddle, a few times a month, with the decisions saved where everyone can see them.',
      ],
      steps: [
        'Pick the reason: one or two things to solve or decide. Updates go in the shift note.',
        'Send the agenda a day ahead, as questions: "How do we stop special orders sitting on the shelf?"',
        'Keep it to 15 minutes, standing, before open or after close.',
        "Ask the newest or quietest person first, so the boss's view doesn't set the answer.",
        'If it turns into complaining, steer it: "OK, what\'s one thing we could try?"',
        'End by reading back each decision with a name and a date. Save it in the app.',
      ],
      numbers: [['Hours in meetings', 'Employees average about 6 a week, managers about 23 (Mroz et al., 2018)']],
      roles: {
        staff: "Come with one idea, and say it. Your view of the floor is something the owner doesn't have.",
        lead: 'Keep time and write the decisions down.',
        manager: 'Ask, then listen; speak last. Follow up on each decision at the next huddle.',
      },
      deep: [
        {
          t: 'Why "speak last"',
          p: [
            "When the boss speaks first, others tend to agree. Asking the quietest person first gets the ideas you'd otherwise miss; it fits the staff-voice research in round 15 (psychological safety).",
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            'Some: the review covers many studies, mostly in offices and larger teams. The 15-minute huddle is our fit for a small shop, not a tested length.',
          ],
        },
      ],
      ev: [
        [
          'Good meetings solve, decide or discuss; agenda ahead, the right people, everyone talking, complaint loops cut short, written decisions with who and when.',
          'Mroz, Allen, Verhoeven & Shuffler, Current Directions in Psychological Science, 2018 (review of about 200 studies)',
          'https://www.psychologicalscience.org/news/releases/psychological-science-can-make-your-meetings-better.html',
          'some',
        ],
      ],
      links: [
        ['Checklists', '#/checklists'],
        ['Team', '#/team'],
      ],
      sources: [
        'https://www.psychologicalscience.org/news/releases/psychological-science-can-make-your-meetings-better.html',
      ],
      unsure: ['Studied mostly in offices; small stores with 2 to 5 people were not.'],
    },

    vendormeet: {
      ch: 'people',
      ic: '💼',
      t: 'Meeting a vendor rep: naming your number',
      min: 4,
      who: 'manager',
      now: 'Terms, discounts and minimums are where margin is won or lost. The first number on the table pulls the whole deal toward it, so it should be yours, and fair enough that the rep still wants to work with you next season.',
      tip: 'Know your walk-away before the call, then say your number first: "We need 50% on books to make this work."',
      short: [
        'Across studies, the first number named tracks the final deal closely (Orr & Guthrie, 2006), and a preregistered review of 90 studies found that making the first offer, and an ambitious one, gets better deals (Petrowsky et al., 2025).',
        'The catch: very ambitious first offers bring more walk-aways and leave the other side feeling worse. You\'ll need this rep every season, so aim high but defensible, and give a reason ("our 50% rule on books").',
      ],
      steps: [
        "Before the meeting, write three numbers: what you want, what you'd accept, and your walk-away. Check the app's margin and order history.",
        'Open warm: thank them, ask how their season is going.',
        'Say your number first, with a reason: "We need 50% to carry this line."',
        'Then stop talking and listen. Watch their face and tone for what matters to them (minimums, timing, display space).',
        'Trade, don\'t cave: "We can do a bigger opening order if you can do 50%."',
        'Write down what was agreed and send a short thank-you email with the terms.',
      ],
      numbers: [
        [
          'First number and the final deal',
          'r .50 across 19 effects (Orr & Guthrie, 2006); weaker with experienced reps (.37)',
        ],
        [
          'First-offer advantage',
          'Found across 90 studies and 16,334 people, with more impasses for very ambitious offers (Petrowsky et al., 2025)',
        ],
      ],
      roles: {
        staff: "If a rep drops by, take their card and say the owner will call. Don't agree to terms.",
        lead: 'Keep a list of reps and what they last offered.',
        manager: 'Set your numbers before every meeting and log the outcome in Vendors.',
      },
      deep: [
        {
          t: 'Why go first',
          p: [
            'Numbers anchor people. Once one is said, the conversation moves around it. Experienced reps who know the market are less pulled by your number, so a reason matters more than a big number.',
          ],
        },
        {
          t: 'Reading the rep',
          p: [
            'Sellers who read emotions well got better deals for both sides (Elfenbein et al., 2007). Listen for what they need: a minimum, a quarter-end, a new line to place. Those are what you trade with.',
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            'Strong that first offers anchor and help (two meta-analyses). Most studies are simulated negotiations, often with students. Book terms are often fixed by the publisher; this matters most for gifts, sidelines, games and local makers.',
          ],
        },
      ],
      ev: [
        [
          'The first number named tracks the final deal closely, less so with experienced negotiators.',
          'Orr & Guthrie, Ohio State Journal on Dispute Resolution, 2006 (meta-analysis)',
          'https://kb.osu.edu/server/api/core/bitstreams/ee61725c-61eb-5807-9696-137b45a113ec/content',
          'strong',
        ],
        [
          'Making the first offer, and an ambitious one, gets better deals, but ambitious offers bring more walk-aways and anger.',
          'Petrowsky et al., Organizational Behavior and Human Decision Processes, 2025 (preregistered meta-analysis)',
          'https://www.insead.edu/faculty-research/publications/journal-articles/power-and-peril-first-offers-negotiations-a',
          'strong',
        ],
        [
          'Sellers who read facial emotions better got better deals for both sides.',
          'Elfenbein et al., Journal of Nonverbal Behavior, 2007',
          'https://link.springer.com/doi/10.1007/s10919-007-0033-7',
          'some',
        ],
      ],
      links: [['Vendors', '#/vendors']],
      sources: [
        'https://kb.osu.edu/server/api/core/bitstreams/ee61725c-61eb-5807-9696-137b45a113ec/content',
        'https://www.insead.edu/faculty-research/publications/journal-articles/power-and-peril-first-offers-negotiations-a',
        'https://link.springer.com/doi/10.1007/s10919-007-0033-7',
      ],
      unsure: [
        'Big publishers often have set discount schedules; there may be little to negotiate except terms and minimums.',
      ],
    },

    interview: {
      ch: 'people',
      ic: '🪑',
      t: 'Interviews: same questions, scored the same way',
      min: 3,
      who: 'manager',
      now: 'An interview is a guess about months of work. Asking every person the same questions and scoring them the same way makes that guess much better than a friendly chat.',
      tip: 'Before the interview, write 5 questions and what a great answer sounds like. Ask everyone the same ones, and score right after.',
      short: [
        'Structured interviews (same questions, same scoring) predict job performance better than any other common hiring tool (Sackett et al., 2022). "What would you do if..." questions work about as well as "Tell me about a time..." ones (Ingold et al., 2015).',
        'Body language matters less than you think here: a warm handshake and good eye contact make someone likable, not reliable. Score the answers. The full steps are on Hiring you can trust.',
      ],
      steps: [
        'Write 5 questions from the real job ("A customer says the book they ordered is wrong. What do you do?").',
        'Write what a great, OK and poor answer sounds like for each.',
        'Ask every candidate the same questions in the same order.',
        'Score each answer 1 to 5 right after, before talking it over.',
        'Then check references and, if you can, a paid trial shift.',
      ],
      numbers: [
        ['Structured interview', 'r .42 with job performance, the top of the list (Sackett et al., 2022)'],
        ['Work sample or trial', 'r .33 (same review)'],
      ],
      roles: {
        staff: 'If you sit in, score on your own before you compare notes.',
        lead: 'Keep the question list current with the real job.',
        manager:
          "Don't override the scores because you liked someone; in service firms, managers who overrode tests got hires who quit sooner (Hoffman et al., 2018).",
      },
      deep: [
        {
          t: 'Why not just chat',
          p: [
            'A friendly chat mostly measures how much you like someone. The same questions and a written score cut that bias and let you compare people fairly. It also keeps you on the right side of the law: ask only about the job.',
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            'Strong: decades of studies, recently re-analyzed. Mostly bigger employers; the method scales down fine.',
          ],
        },
      ],
      ev: [
        [
          'Structured interviews predict job performance best (r = .42), then job-knowledge tests and work samples.',
          'Sackett et al., 2022 (SIOP summary)',
          'https://www.siop.org/tip-article/is-cognitive-ability-the-best-predictor-of-job-performance',
          'strong',
        ],
        [
          '"What would you do if" and past-behavior questions both work well.',
          'Ingold et al., Journal of Business and Psychology, 2015',
          'https://doc.rero.ch/record/332970/files/10869_2014_Article_9368.pdf',
          'some',
        ],
      ],
      links: [['Hiring you can trust', '#/hire']],
      sources: [
        'https://www.siop.org/tip-article/is-cognitive-ability-the-best-predictor-of-job-performance',
        'https://doc.rero.ch/record/332970/files/10869_2014_Article_9368.pdf',
      ],
      unsure: ['The studies are of bigger employers and many jobs; none are bookstores.'],
    },

    oneboss: {
      ch: 'people',
      ic: '🧭',
      t: 'One voice: leading a small team fairly',
      min: 5,
      who: 'manager',
      now: 'Staff can only do it your way if "your way" is one way. Clear, consistent answers make people calmer and keep them longer, and they keep the store\'s decisions about the work, not about who\'s charming that day.',
      tip: 'Two owners or a lead and an owner? Before answering a staff question you haven\'t settled, say "Let me check our rule" and look it up in the app, instead of giving a new answer on the spot.',
      owner: {
        by: 'From the bookstore owner who built this app',
        say: [
          'When two of us ran the store, staff learned to ask whichever owner would say yes, and we gave different answers. It was confusing for everyone, and I ended up being the strict one.',
          "People you like, and who know how to make you feel good, can be the hardest to judge. Being kind to someone's hard situation is good; keeping a job open that the store can't afford isn't kindness to anyone in the long run.",
        ],
      },
      short: [
        'Across 96 studies, staff who get conflicting instructions or unclear roles are much less satisfied, more tense and more likely to want to leave (Jackson & Schuler, 1985). A boss who avoids decisions causes the same thing (Barling & Frone, 2017). So the first job of a small-store leader is one set of rules, written down, that every owner and lead gives the same way.',
        'The second is judging the work, not the warmth. Flattery and favors raise how much a boss likes someone far more than how good their work is (Gordon, 1996), and friendships at work make honest feedback harder (Pillemer & Rothbard, 2018). Clear written criteria protect both you and them.',
      ],
      steps: [
        'Write the house rules once (hours, breaks, phones, discounts, who decides what) and keep them in the app where everyone can see them.',
        "Co-owners: agree who decides which areas. When a staffer asks one of you about the other's area, send them to the other.",
        'When something new comes up, don\'t decide it alone in the moment. "Let me check and get back to you today," then decide together and add it to the rules.',
        'Judge work by a short list you set ahead (on time, tasks done, customers helped, mistakes fixed), not by how a shift felt.',
        'Cross-train so no one person is the only one who can do a job. Then a weak performer is a choice you can make, not a hostage situation.',
        "Keep humor warm and never at someone's expense. Joke with the team, then be clear and plain when it's about the work.",
        "If someone's life is hard, help in ways that don't depend on the job staying the same: flexible hours if the work allows, a reference, a warm goodbye if it can't.",
      ],
      numbers: [
        [
          'Conflicting instructions',
          'Strongly tied to lower satisfaction (-.48), more tension (.43) and wanting to quit (.34) across 96 studies (Jackson & Schuler, 1985)',
        ],
        [
          'Flattery',
          "Raises a boss's performance ratings (r .23) much more than pay or promotion (.09) (Higgins et al., 2003)",
        ],
        [
          'Agreeableness and leading',
          'Barely related (r .08); extraversion .31, conscientiousness .28 (Judge et al., 2002)',
        ],
      ],
      roles: {
        staff: 'If two bosses tell you different things, say so kindly and ask which one to follow. That helps them.',
        lead: "When you don't know the rule, check the app or ask; don't make one up for the shift.",
        manager:
          'Hold a short monthly check of the rules list with the other owner. Add every new decision the same day.',
      },
      deep: [
        {
          t: 'Why one voice matters so much',
          p: [
            'Unclear and conflicting roles are among the most studied stressors at work. The effects on how people feel are large; the effects on rated performance are small. In a tiny store that still matters: tense people quit, and every quit costs weeks of training.',
            'Couples who run a business together report more conflict over work and family decisions than other owners (Lee et al., 2024), so a written split of who decides what helps the marriage as much as the staff.',
          ],
        },
        {
          t: 'Liking vs the work',
          p: [
            "Ingratiation works: across studies it raises how much a boss likes someone a lot, and their ratings somewhat. It works less when it's obvious. This isn't about suspecting people of manipulation; most charm is just friendliness. It's about deciding on a list you wrote before the shift.",
          ],
        },
        {
          t: 'The over-agreeable manager',
          p: [
            "Being agreeable is a lovely trait at the counter and a hard one in a manager's chair: it is barely related to leading well (Judge et al., 2002). Nice managers do best with written rules and set check-ins, so the hard conversations happen on a schedule instead of only when things blow up.",
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            "Strong for the cost of conflicting instructions and for how flattery sways bosses (meta-analyses). Some for cross-training and humor. Very little research is on 2-to-5-person shops or couples; the owner's experience above fits the research but is one store.",
          ],
        },
      ],
      ev: [
        [
          'Unclear roles and conflicting instructions go with much lower satisfaction, more tension and more wanting to quit.',
          'Jackson & Schuler, 1985 (meta-analysis, 96 articles)',
          'https://www.smlr.rutgers.edu/sites/default/files/Documents/Faculty-Staff-Docs/AMetaAnalysisandConceptualCritique.pdf',
          'strong',
        ],
        [
          'A boss who avoids decisions leaves staff with unclear and conflicting roles and more fatigue.',
          'Barling & Frone, Stress and Health, 2017 (2,467 U.S. workers)',
          'https://pmc.ncbi.nlm.nih.gov/articles/PMC5791740',
          'some',
        ],
        [
          'Flattery and favors raise liking a lot more than performance ratings, and work less when obvious.',
          'Gordon, Journal of Personality and Social Psychology, 1996 (meta-analysis)',
          'https://experts.umn.edu/en/publications/impact-of-ingratiation-on-judgments-and-evaluations-a-meta-analyt/',
          'strong',
        ],
        [
          'Work friendships make honest criticism harder and can look like favoritism; written decision criteria help.',
          'Pillemer & Rothbard, Academy of Management Review, 2018 (Wharton summary)',
          'https://knowledge.wharton.upenn.edu/article/managing-the-dark-side-of-workplace-friendships/',
          'thin',
        ],
        [
          'Cross-training improved coordination and team results.',
          'Marks et al., Journal of Applied Psychology, 2002',
          'https://academicnewsletter.sufe.edu.cn/info/372606',
          'some',
        ],
      ],
      links: [
        ['Checklists', '#/checklists'],
        ['Team', '#/team'],
        ['Handbook', '#/handbook'],
      ],
      sources: [
        'https://www.smlr.rutgers.edu/sites/default/files/Documents/Faculty-Staff-Docs/AMetaAnalysisandConceptualCritique.pdf',
        'https://pmc.ncbi.nlm.nih.gov/articles/PMC5791740',
        'https://experts.umn.edu/en/publications/impact-of-ingratiation-on-judgments-and-evaluations-a-meta-analyt/',
        'https://knowledge.wharton.upenn.edu/article/managing-the-dark-side-of-workplace-friendships/',
        'https://academicnewsletter.sufe.edu.cn/info/372606',
      ],
      unsure: ['Most studies are in bigger workplaces; we found almost none on co-owned shops of 2 to 5 people.'],
    },

    disclose: {
      ch: 'people',
      ic: '🫱',
      t: 'When someone tells you about a disability or mental illness',
      min: 4,
      who: 'manager',
      now: 'Handled kindly and by the rules, this conversation keeps a good worker, protects the store legally, and makes your workplace one people trust. No HR department needed; just a few steps.',
      tip: 'Someone tells you about autism, anxiety, depression or another condition? Thank them, ask "What would help you do the job well?", and keep what they said private.',
      short: [
        "In Wisconsin, disability law covers any employer with even one employee (Wis. Stat. 111.32), not just the 15+ that federal ADA law covers. If someone asks for a change at work for a health reason, in any words, you talk it through together and make a reasonable change unless it's a real hardship for a business your size (Wisconsin DWD; EEOC).",
        "Most fixes are small: different lighting, written instead of spoken instructions, a quieter task, a set break. You can ask what would help; you don't need a diagnosis, and you shouldn't ask for one unless the need isn't clear. People often fear telling an employer, so how you respond matters (Brohan et al., 2012).",
      ],
      steps: [
        'Thank them for telling you. Keep your face and voice calm and warm.',
        'Ask about the job, not the condition: "What would help you do the job well?" Don\'t guess what they need from what you\'ve read.',
        'Talk options through together. Try their idea if it works for the store; if not, offer another that does.',
        "If the need isn't obvious, you may ask for a short note from their doctor saying they need a change at work. Only what's needed, never their whole record.",
        'Write down the change and the date, and keep any medical note in a separate private file, not with their regular papers.',
        'Tell coworkers only what they need to know to make the change work ("Pat starts with the written list"), never why.',
        'Check back in a couple of weeks: is it working? Adjust together.',
        "Unsure what's required? The Job Accommodation Network (askjan.org) gives free advice, and the owner can call a lawyer.",
      ],
      numbers: [
        ["Who Wisconsin's law covers", 'Employers with 1 or more employees (federal ADA: 15 or more)'],
        [
          'Before a job offer',
          "Ask only whether they can do the job's essential duties, with or without changes; no health questions",
        ],
      ],
      roles: {
        staff:
          "If you tell a boss about a condition, you can say it in plain words and ask for what helps. You don't have to share a diagnosis to start.",
        lead: "If someone tells you, thank them and pass it to the owner privately. Don't share it with the team.",
        manager:
          'Follow the steps, keep the note private, and decide within days, not weeks. A delay can itself break the rules.',
      },
      deep: [
        {
          t: "What you can and can't ask",
          list: [
            'Before an offer: only whether they can do the essential parts of the job.',
            "After they ask for a change: questions about what would help and, if it isn't obvious, a short note showing the need.",
            'Never: their full medical history, or questions to coworkers about them.',
            "You choose among changes that work; their preference counts, but the store doesn't have to pick the most expensive one.",
          ],
        },
        {
          t: "If the change doesn't work",
          list: [
            "Say what part of the job still isn't getting done, and ask what else might help. Federal guidance says to look at another change before giving up.",
            "You can hold everyone to the same standard. The store doesn't have to drop an essential part of the job or lower a standard that applies to everyone.",
            "If nothing works in this job, look at an open job they could do. That's the last resort under the federal rules.",
            'Write down what you tried, the dates and how it went. Stick to the work, not the condition.',
            "Before you end someone's job over this, call a lawyer. Wisconsin's law covers small stores the federal one doesn't, and we haven't confirmed how it treats each of these steps.",
          ],
        },
        {
          t: 'Why kindness here is also good business',
          p: [
            'People often hide conditions at work for fear of being treated differently, and hiding is draining (Brohan et al., 2012). An employee who feels safe telling you is one who stays, and the fix is often free.',
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            'The rules are official federal and Wisconsin law, re-checked each January. How people feel about disclosing comes from a review of 48 studies. This is general information, not legal advice for a specific case.',
          ],
        },
      ],
      ev: [
        [
          "Wisconsin's Fair Employment Act covers any employer with at least one employee.",
          'Wisconsin Statutes 111.32(6)(a)',
          'https://docs.legis.wisconsin.gov/document/statutes/111.31(3)',
          'strong',
        ],
        [
          'Employers must make a reasonable accommodation unless it is a hardship for a business of that size; the employer picks among options that work.',
          'Wisconsin Department of Workforce Development',
          'https://dwd.wisconsin.gov/er/civilrights/discrimination/disability.htm',
          'strong',
        ],
        [
          "A request can be in plain words; the employer talks it through, may ask for limited documentation if the need isn't obvious, and should act promptly.",
          'EEOC, Enforcement Guidance on Reasonable Accommodation',
          'https://www.eeoc.gov/node/130111',
          'strong',
        ],
        [
          'Keep medical information confidential in a separate file; no disability questions before a job offer.',
          'EEOC, ADA guide for small businesses',
          'https://www.eeoc.gov/laws/guidance/ada-primer-small-business',
          'strong',
        ],
        [
          'People fear disclosing mental illness at work; employers who know the law and have contact with people with mental illness respond better.',
          'Brohan et al., BMC Psychiatry, 2012 (review of 48 studies)',
          'https://pmc.ncbi.nlm.nih.gov/articles/PMC3298486',
          'some',
        ],
      ],
      links: [
        ['HR files', '#/hr'],
        ['Team', '#/team'],
      ],
      sources: [
        'https://docs.legis.wisconsin.gov/document/statutes/111.31(3)',
        'https://dwd.wisconsin.gov/er/civilrights/discrimination/disability.htm',
        'https://www.eeoc.gov/node/130111',
        'https://www.eeoc.gov/laws/guidance/ada-primer-small-business',
        'https://pmc.ncbi.nlm.nih.gov/articles/PMC3298486',
      ],
      unsure: [
        'Rules differ by state; these are federal and Wisconsin. For a hard case, call the Job Accommodation Network or a lawyer.',
      ],
    },

    turndown: {
      ch: 'people',
      ic: '✉️',
      t: 'Turning applicants down kindly',
      min: 3,
      who: 'manager',
      now: "In a small town, every applicant is also a customer, a neighbor and someone's cousin. A kind, quick no keeps them as all three.",
      tip: 'Decided against someone? Tell them within a few days, thank them by name, and give one honest, kind reason if you can.',
      owner: {
        by: 'From the bookstore owner who built this app',
        say: [
          "We lost customers over how we handled people we didn't hire: some heard nothing back, and a hiring post made it worse. In a small town that gets around.",
        ],
      },
      short: [
        'Explaining your process and your decision makes applicants feel treated fairly and think better of the business, even when the answer is no (Truxillo et al., 2009, 26 studies). Applicants also see interviews and work tryouts as fairer than personality quizzes (Hausknecht et al., 2004).',
        'Industry surveys add that rejected candidates with a good experience are more likely to apply again, send friends and keep shopping, and about half share a bad experience with others (Talent Board, 2020). Ghosting is the one sure way to lose them.',
      ],
      steps: [
        'Tell everyone who applied what happens next and by when, and keep to it.',
        'Say no within a few days of deciding. A short call for anyone you interviewed; a note for the rest.',
        'Thank them by name, and give one honest, kind reason if you can ("We needed someone for weekday mornings").',
        "Never compare them to who you picked, and don't post about the hire in a way that singles anyone out.",
        'If they were close, say so, and ask if you can keep them in mind.',
        'Welcome them back as a customer: "We\'d love to keep seeing you in the store."',
      ],
      numbers: [
        [
          'Explanations',
          "Raised applicants' sense of fairness across 26 samples and 3,481 people (Truxillo et al., 2009)",
        ],
        ['Sharing a bad experience', 'About 52% of North American candidates (Talent Board, 2020; industry survey)'],
      ],
      roles: {
        staff: "If a friend applied and didn't get it, let the owner tell them. Don't share hiring talk.",
        lead: 'Keep the applicant list and make sure everyone hears back.',
        manager: 'Put "everyone hears back within a week" in your hiring policy.',
      },
      deep: [
        {
          t: 'What to say',
          list: [
            '"Thank you for coming in, Jamie. We\'ve decided to go with someone whose hours fit what we need right now."',
            '"You were a close second. Can I keep your name for the next opening?"',
            '"We\'d love to keep seeing you in the store."',
          ],
        },
        {
          t: 'How strong is the evidence?',
          p: [
            'Strong that explanations raise fairness (meta-analysis of experiments and field studies). The customer-loss numbers are industry surveys from bigger employers; no study we found looked at small towns, where the effect is likely bigger, not smaller.',
          ],
        },
      ],
      ev: [
        [
          "Explaining the process and the decision raised applicants' sense of fairness and their view of the employer.",
          'Truxillo et al., International Journal of Selection and Assessment, 2009 (meta-analysis)',
          'https://pure.ul.ie/en/publications/effects-of-explanations-on-applicant-reactions-a-meta-analytic-re/',
          'strong',
        ],
        [
          'Applicants see interviews and work samples as the fairest hiring steps; fairness goes with liking and recommending the employer.',
          'Hausknecht, Day & Thomas, Personnel Psychology, 2004 (meta-analysis)',
          'https://web.pdx.edu/~mccunee/quant_621/Outlines/Hausknecht%202004%20Applicant%20Reactions.doc',
          'some',
        ],
        [
          'Rejected candidates with a good experience are more likely to reapply, refer and buy; about half share bad experiences.',
          'Talent Board CandE research, 2020',
          'https://www.recruitingnewsnetwork.com/posts/cande-research-takeaway-10-the-business-impact-of-the-candidate-experience',
          'thin',
        ],
      ],
      links: [['Hiring you can trust', '#/hire']],
      sources: [
        'https://pure.ul.ie/en/publications/effects-of-explanations-on-applicant-reactions-a-meta-analytic-re/',
        'https://web.pdx.edu/~mccunee/quant_621/Outlines/Hausknecht%202004%20Applicant%20Reactions.doc',
        'https://www.recruitingnewsnetwork.com/posts/cande-research-takeaway-10-the-business-impact-of-the-candidate-experience',
      ],
      unsure: [
        '"A few days" and "within a week" are our rules of thumb; studies show that explaining helps, not the best timing.',
      ],
    },
  };

  // the lead mentor's line, and an optional add-on (same shape as VOICE in basics-data.js)
  const VOICE = {
    oneboss: [
      'margot',
      "Write it down once, and both of you say it the same way. Staff can't follow two maps.",
      'augustus',
      "I liked everyone who laughed at my jokes. That's why I stopped grading on laughter.",
    ],
    disclose: [
      'margot',
      "Thank them, ask what helps, keep it private. That's the whole policy, and it's the law.",
      'roscoe',
      "Easy one. Kind, quick, written down, and nobody else's business. You're already doing it right.",
    ],
    turndown: [
      'augustus',
      "In a town this size, the fellow you didn't hire is buying your books next week. Tell him no like you'd want to be told.",
    ],
    approach: [
      'augustus',
      'My wife browsed a hardware store for an hour once. Nobody bothered her. She bought a hammer to make a point. Say hello, then let them wander.',
      'margot',
      'Ignoring a customer and hovering over one cost you the same sale. The hello is the fix for the first; distance is the fix for the second.',
    ],
    upset: [
      'margot',
      'Fix it, then explain it. In that order, every time.',
      'augustus',
      'A man once yelled at me about a book for ten minutes. I said sorry in the first one. The other nine were for him.',
    ],
    warmcap: [
      'margot',
      'Friendly gets them in the door. Knowing the answer is what gets the order.',
      'augustus',
      'I smiled less when I sold the expensive ones. Not because I was sad. Because they were.',
    ],
    voice: [
      'augustus',
      "On the phone they can't see your face, so put it in your voice. And end your sentences like you mean them.",
      'roscoe',
      'I never text bad news. Text gets screenshotted. A calm voice gets forgiven.',
    ],
    staffmeet: [
      'margot',
      'If it could have been a note, make it a note. If it needs a decision, make one before anybody sits down.',
    ],
    vendormeet: [
      'roscoe',
      "Whoever says the number first decides what 'reasonable' means. Make it you. Just leave them a reason to call you back next season.",
      'margot',
      "Write down your walk-away before the meeting. It's much harder to find during one.",
    ],
    interview: [
      'margot',
      'Same questions, same scoring, every candidate. Your gut gets a vote after the scores are in.',
    ],
    talkers: [
      'augustus',
      "I once spent forty minutes hearing about a man's gutters. He bought a bookmark. He also sent me his whole church. So listen, but keep count.",
      'margot',
      'Time is inventory. Spend it where it comes back, and be kind about the rest.',
    ],
    greet: [
      'augustus',
      'Sixty years behind a counter, and the best thing I ever sold was "Hello." Costs nothing, and they come back for it.',
      'margot',
      'Look up before you speak. The customer has already decided whether to ask you by the time you say a word.',
    ],
  };

  // the research behind each lesson, as a folded "Why this works" part at the end of Go deeper
  const S = { strong: 'Strong evidence', some: 'Some evidence', thin: 'Thin evidence' };
  Object.entries(L).forEach(([k, l]) => {
    l.id = k;
    l.checked = l.checked || CHECKED;
    l.book = BOOK;
    const v = VOICE[k];
    if (v) l.mentor = { lead: v[0], say: v[1], add: v[2] ? { id: v[2], say: v[3] } : null };
    if (l.ev && l.ev.length)
      l.deep.push({
        t: 'The research behind it',
        list: l.ev.map(([f, who, , st]) => f + ' (' + who + '; ' + S[st].toLowerCase() + ')'),
      });
    B.lessons[k] = l;
  });
  // one-line tip the first time someone opens the Front desk
  B.tipAt.frontdesk = 'greet';

  // Simple steps + executive summary (learnkit.js; merged into SSLearnData by learn-data.js)
  window.SSCuesLearn = {
    'lesson:oneboss': {
      exec: [
        'Conflicting instructions and an avoidant boss are strongly tied to tense, unhappy staff who quit (meta-analysis, strong).',
        'One written set of rules; co-owners split who decides what and send staff to the right one.',
        'Judge work on a list set ahead; flattery sways liking more than ratings (strong). Cross-train so no one is irreplaceable (some).',
        'Owner evidence: two owners giving different answers led staff to play one against the other.',
      ],
      simple: [
        { t: 'Write the house rules in the app.' },
        { t: 'Agree with the other owner who decides what.' },
        { t: 'If a rule is missing, say "Let me check," then decide together.' },
        { t: 'Judge work on a short list, not on feelings.' },
        { t: 'Teach each job to at least two people.' },
        { t: 'Joke kindly, then be clear about the work.' },
      ],
    },
    'lesson:disclose': {
      exec: [
        'Wisconsin disability law covers employers with even one employee (official).',
        'Thank them, ask what helps, talk it through, make a reasonable change, act within days (official).',
        "Ask for a short doctor's note only if the need isn't clear; keep it in a private separate file.",
        'People often fear disclosing (review of 48 studies); a kind response keeps good workers.',
      ],
      simple: [
        { t: 'Say thank you.' },
        { t: 'Ask: "What would help you do the job well?"' },
        { t: 'Agree on a change together.' },
        { t: 'Write it down. Keep any medical note in a private file.' },
        { t: 'Tell coworkers only what they need, never why.' },
        { t: 'Check back in two weeks.' },
      ],
    },
    'lesson:turndown': {
      exec: [
        'Explaining your process and decision makes applicants feel fairly treated (meta-analysis, strong).',
        'In a small town, a rejected applicant is still a customer; ghosting loses them (industry surveys).',
        'Say no within days, by name, with one kind reason; never compare them to who you picked.',
      ],
      simple: [
        { t: 'Tell applicants when they will hear back.' },
        { t: 'Say no within a few days.' },
        { t: 'Thank them by name.' },
        { t: 'Give one kind reason if you can.' },
        { t: 'Invite them to keep shopping with you.' },
      ],
    },
    'lesson:approach': {
      exec: [
        'Never ignore anyone: a quick, direct hello within seconds (the most-told complaint is being ignored).',
        'Then give room. Shoppers who feel watched leave the area and buy less.',
        'Go back on a signal (looking around, picking up and putting down, standing still) and ask "Looking for something specific, or just looking?"',
        'Seekers get facts and speed; browsers get one favorite. Agree: experiments and a large meta-analysis. Conflict: surveys say "leave me alone," store videos say contact sells; both fit "help on their terms." Strength: some.',
      ],
      simple: [
        { t: 'Say hello to every person who comes in.' },
        { t: 'Then go back to your work where they can see you.' },
        { t: 'Do not follow or watch them.' },
        { t: 'If they look around, or at you, walk over.' },
        { t: 'Ask: "Looking for something specific, or just looking?"' },
        { t: 'If specific: take them to it and tell them the facts.' },
        { t: 'If just looking: tell them one favorite, then leave them be.' },
      ],
    },
    'lesson:upset': {
      exec: [
        'Fix the outcome first, then treat them with courtesy and a short explanation; be quick (two meta-analyses, strong).',
        'Apologize early and with empathy; a late apology hurts (some).',
        'Lower your energy; matching an upset customer backfires (some).',
        "Calming scripts and de-escalation training have thin evidence; hand off and take a breather after a bad one, because rudeness clouds anyone's thinking.",
      ],
      simple: [
        { t: 'Stop and listen until they finish.' },
        { t: 'Say sorry and name the problem.' },
        { t: 'Speak slower and quieter than them.' },
        { t: 'Ask: "What would make this right?"' },
        { t: 'Do what you are allowed to, or say who can and when.' },
        { t: 'Write down what you promised in the app.' },
        { t: 'If they shout or threaten, stay back and call the owner or lead.' },
        { t: 'Take two minutes before the next customer.' },
      ],
    },
    'lesson:warmcap': {
      exec: [
        'Warmth makes people attached to the store; competence makes them spend more here (large study, strong).',
        'Warm but not capable sells less; one capable fact fixes it (some).',
        'Big smile for easy buys, calm smile plus a fact for big or risky ones (some).',
      ],
      simple: [
        { t: 'Smile and say hello to everyone.' },
        { t: 'Ask yourself: is this a big or worrying purchase for them?' },
        { t: 'If small: stay cheerful.' },
        { t: 'If big: smile calmly and tell them one useful fact.' },
        { t: 'If you do not know, say how and when you will find out.' },
      ],
    },
    'lesson:voice': {
      exec: [
        'A warm, positive voice is trusted more; short, brisk sentences too (some).',
        'Let statements end low; a dominant tone costs trust (some).',
        "Call, don't only text, when it matters: a heard voice seems more capable (some).",
      ],
      simple: [
        { t: 'Smile before you answer the phone.' },
        { t: 'Say the store name and your name.' },
        { t: 'Use short sentences.' },
        { t: 'End sentences low, not like a question.' },
        { t: 'For late orders or mistakes, call. Then text the details.' },
        { t: 'End with the next step and their name.' },
      ],
    },
    'lesson:staffmeet': {
      exec: [
        'Meet only to solve, decide or discuss; updates go in the shift note.',
        'Agenda ahead, 15 minutes, quietest person first, boss speaks last.',
        'End with who does what by when, saved in the app. Strength: some (review of about 200 studies, mostly offices).',
      ],
      simple: [
        { t: 'Write one or two questions to decide.' },
        { t: 'Send them the day before.' },
        { t: 'Meet for 15 minutes.' },
        { t: 'Ask the quietest person first.' },
        { t: 'Write down each decision with a name and a date.' },
      ],
    },
    'lesson:vendormeet': {
      exec: [
        'The first number anchors the deal; making the first offer helps (two meta-analyses, strong).',
        'Very ambitious offers bring walk-aways and bad feelings; you need this rep every season.',
        'Know your walk-away, give a reason, trade instead of caving, write it down.',
      ],
      simple: [
        { t: 'Before: write what you want, what you would accept, and your walk-away.' },
        { t: 'Thank them and ask about their season.' },
        { t: 'Say your number first, with a reason.' },
        { t: 'Stop and listen.' },
        { t: 'Trade: give something to get something.' },
        { t: 'Email the agreed terms after.' },
      ],
    },
    'lesson:interview': {
      exec: [
        'Structured interviews (same questions, same scoring) predict job performance best (strong).',
        "Score right after, before talking it over; don't override the scores because you liked someone.",
      ],
      simple: [
        { t: 'Write 5 questions from the real job.' },
        { t: 'Write what a great answer sounds like.' },
        { t: 'Ask everyone the same questions.' },
        { t: 'Score each answer 1 to 5 right away.' },
        { t: 'Then check references.' },
      ],
    },
    'lesson:talkers': {
      exec: [
        'Your time is limited. Give everyone a warm hello; give long talks to people who give back.',
        'Givers buy, bring friends, refer others, come to events. Notice them and thank them.',
        'Wrap up long chats with your body first: stop nodding, turn your shoulders away, pick something up.',
        'Then say it kindly with a next step. A waiting customer always comes first.',
      ],
      simple: [
        { t: 'Say hello to everyone who comes in.' },
        { t: 'Notice who buys, who brings friends, and who sends people to the store.' },
        { t: 'If a chat is long and you have work, stop nodding.' },
        { t: 'Turn your shoulders toward your work or the counter.' },
        { t: 'Pick up a book or the scanner.' },
        { t: 'Say: "I\'ve loved this. I need to get back to work. Come back soon."' },
        { t: 'If a customer is waiting, help them first. Say: "Let me help this person."' },
      ],
    },
    'lesson:greet': {
      exec: [
        'People judge warmth first, then competence. Show both, in that order.',
        'Look up and turn toward everyone who walks in, within a few seconds.',
        'Quick eyebrow raise, a real smile, hands visible, nothing held in front of you.',
        'Match their pace; point at books, never at people; end with eye contact and a smile.',
      ],
      simple: [
        { t: 'When the door opens, stop what you are doing for a moment.' },
        { t: 'Look at the person. Turn your head and shoulders toward them.' },
        { t: 'Raise your eyebrows quickly and smile.' },
        { t: 'Say hello. If you are busy, say "I\'ll be right with you."' },
        { t: 'Put down your phone or scanner. Keep your arms uncrossed.' },
        { t: 'If they want help, face them and listen. Nod slowly.' },
        { t: 'Walk them to what they want. Point at the book, not at the person.' },
        { t: 'When they leave, look at them, smile and say goodbye.' },
      ],
    },
  };

  // Sitcom slot (sitcom.js). Script card until the comic-world thread draws the stills (ids sitcom-greet-<n>);
  // bodies follow the cast baselines in docs/ART-BIBLE.md.
  const SC = window.SSSitcomData;
  // Round 23-24 lessons (Dec 7): stills drawn on locked sets and QA'd (qa.json).
  if (SC)
    Object.assign(SC.SCENES, {
      'lesson:oneboss': {
        ep: 'Two Bosses',
        trope: 'Asking the other parent',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-oneboss-1',
            feel: {
              sam: 'sly: leaning on the counter, grinning, having just gotten a yes',
              walt: 'easygoing: shrugging, palms up',
              june: 'arms folded, eyebrow raised: she already said no',
            },
            say: [
              ['june', 'I said no phone breaks on Saturdays.', 22],
              ['sam', 'Walt said yes!', 50],
              ['walt', 'Did I? I might have. Is there a rule?', 80],
            ],
            numbers: {
              head: 'Two answers to one question cost more than an awkward talk.',
              rows: [
                ['bad', 'A good staffer who quits over mixed messages: 20 hours of training at $15', 300],
                ['good', 'Ten minutes writing the rule in the app', 3],
              ],
              note: 'Example numbers. Conflicting instructions are strongly tied to tense staff who quit.',
            },
            learn: 'One written set of rules, said the same way by every boss. New question? "Let me check our rule."',
            step: 3,
          },
        ],
      },
      'lesson:disclose': {
        ep: 'The Lights',
        trope: 'The heart-to-heart in the back room',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-disclose-1',
            feel: {
              sam: 'nervous but brave: hands in pockets, eyes half up, telling something hard',
              walt: "warm and calm: sitting at Sam's level, nodding, open hands",
            },
            say: [
              ['sam', 'The buzzing lights in here... they make it really hard for me.', 25],
              ['walt', 'Thanks for telling me. What would help you do the job well?', 72],
            ],
            numbers: {
              head: 'Most changes that keep a good worker are small.',
              rows: [
                ['bad', 'Replacing a good worker who quietly leaves', 300],
                ['good', 'A different bulb or task', 8],
              ],
              note: 'Example numbers. In Wisconsin, disability law covers employers with even one employee.',
            },
            learn: 'Thank them, ask what helps, agree on a change, keep it private.',
            step: 2,
          },
        ],
      },
      'lesson:turndown': {
        ep: 'The Cousin',
        trope: 'The small-town grapevine',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-turndown-1',
            feel: {
              walt: 'kind and direct: on the phone at the counter, soft smile',
              june: 'approving: thumbs-up from the shelf',
            },
            say: [
              ['walt', 'You were a close second, Jamie. Can I keep your name?', 25],
              ['june', "And now Jamie's mom still buys her mysteries here.", 75],
            ],
            numbers: {
              head: 'In a small town, the applicant you turn down is still a customer.',
              rows: [
                ['bad', 'A family that stops shopping after being ghosted, a year', 432],
                ['good', 'A two-minute kind call', 0],
              ],
              note: 'Example numbers: two family members, one $18 book a month. Explaining your decision makes people feel fairly treated.',
            },
            learn: 'Say no within days, by name, with one kind reason; never compare them to who you picked.',
            step: 3,
          },
        ],
      },
      'lesson:approach': {
        ep: 'The Shadow',
        trope: 'The overeager new hire',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-approach-1',
            feel: {
              sam: 'over-eager: one step behind a browsing customer, leaning in, hands clasped, big hopeful grin',
              june: 'amused, firm: by the display table, open palm calling Sam back, eyebrow raised',
            },
            say: [
              ['sam', 'Can I help you find anything? How about now? Now?', 25],
              ['june', 'Sam. Hello, then space. Go back when she looks up.', 72],
            ],
            numbers: {
              head: 'Shoppers who feel watched leave the aisle and buy less. A browser who asks when ready buys.',
              rows: [
                ['bad', 'A browser who left the aisle, book not bought', 0],
                ['good', 'A browser who asked when ready: one $18 book', 18],
                ['good', 'The same browser back once a month for a year', 216],
              ],
              note: 'Example numbers: a typical paperback price and one visit a month. The point: say hello, give room, and come back on a signal.',
            },
            learn:
              'Say hello right away, then give room. Hovering makes people leave; a signal tells you when to go back.',
            step: 2,
          },
        ],
      },
      'lesson:upset': {
        ep: 'The Wrong Edition',
        trope: 'The customer from the front office',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-upset-1',
            feel: {
              margot: 'upset customer: holding up the wrong paperback, brows down, lips pressed',
              sam: 'mirroring her anger: arms thrown up, outraged face (the wrong move)',
              walt: 'calm and sorry: hand on chest, lower and slower, open palm toward Margot',
            },
            say: [
              ['margot', "I ordered the hardcover. It's a gift. For tomorrow.", 22],
              ['sam', "That's OUTRAGEOUS! I'm outraged too!", 52],
              ['walt', "I'm sorry, that's on us. What would make this right?", 80],
            ],
            numbers: {
              head: 'A complaint fixed fast keeps the customer. One handled badly loses a regular and starts a story.',
              rows: [
                ['bad', 'A regular lost over it (one $18 book a month, a year)', 216],
                ['good', 'Cost to rush the right edition', 12],
              ],
              note: 'Example numbers. The point: say sorry early, stay calm, and fix the outcome first.',
            },
            learn: 'Sorry early, calm voice, make it right first. Matching their anger makes it worse.',
            step: 4,
          },
        ],
      },
      'lesson:warmcap': {
        ep: 'The Box Set',
        trope: 'The grinning salesman',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-warmcap-1',
            feel: {
              sam: 'too bright: huge grin, holding the manga box set up like a game-show prize',
              june: 'coaching: beside him, calm closed smile, small palm-down settle gesture',
            },
            say: [
              ['sam', 'This box set is SO fun! Ninety dollars of fun!', 25],
              ['june', "Calm smile. Tell her it's the whole series and it ships Tuesday.", 72],
            ],
            numbers: {
              head: 'On a big or worrying buy, one capable fact earns the sale.',
              rows: [
                ['bad', 'A nervous gift buyer who walks out', 0],
                ['good', 'The box set sold with one clear fact', 90],
              ],
              note: 'Example numbers. A big grin reads less capable on a risky purchase; calm plus one fact wins it.',
            },
            learn: 'Big smile for easy buys; for big ones, a calm smile and one useful fact.',
            step: 4,
          },
        ],
      },
      'lesson:voice': {
        ep: 'Is It In?',
        trope: 'The nervous phone call',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-voice-1',
            feel: {
              sam: 'unsure: phone to ear, shoulders up, wincing, voice going up at the end',
              june: 'coaching: across the counter, flat palm moving down (end it low), encouraging smile',
            },
            say: [
              ['sam', "Hi? It's the bookstore? Your order is... in? I think?", 25],
              ['june', "Say it like it's true, Sam. It IS in.", 72],
            ],
            numbers: {
              head: 'A call (not a text) for a late order usually keeps the order.',
              rows: [
                ['bad', 'Texted "delayed" and the customer cancels a $40 order', 0],
                ['good', 'Called, explained calmly, kept the order', 40],
              ],
              note: 'Example numbers. Hearing a calm, warm voice makes you seem more capable than the same words in a text.',
            },
            learn: 'Short sentences, end them low, warm not bossy. Call for anything that matters.',
            step: 3,
          },
        ],
      },
      'lesson:staffmeet': {
        ep: 'Item Fourteen',
        trope: 'The endless staff meeting',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-staffmeet-1',
            feel: {
              walt: 'droning: reading a long list off a clipboard, glasses down his nose',
              sam: 'asleep standing up against the shelf, mouth open',
              june: 'brisk: tapping her tablet, eyebrow raised at Walt',
            },
            say: [
              ['walt', 'Item fourteen: the mop.', 22],
              ['june', "Walt, that's a note. What are we deciding today?", 72],
            ],
            numbers: {
              head: 'A weekly hour of updates for three people adds up.',
              rows: [
                ['bad', 'One hour a week, 3 people at $15, for a year', 2340],
                ['good', 'A 15-minute huddle to decide things instead', 585],
              ],
              note: 'Example numbers at $15 an hour. Updates go in the shift note; meet only to solve or decide.',
            },
            learn: 'Meet only to solve, decide or talk something through. Updates go in a note.',
            step: 1,
          },
        ],
      },
      'lesson:vendormeet': {
        ep: 'First Offer',
        trope: "The mentor's fireside lesson",
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-vendormeet-1',
            feel: {
              walt: 'agreeable: perched on the edge of his wingback, hands open, eager to be polite',
              augustus: 'deadpan: in his wingback by the globe, drink in hand, one finger raised',
            },
            say: [
              ['walt', "I'll let the rep name a price first. Seems polite.", 25],
              ['augustus', 'Polite just cost you ten points. Say yours first.', 72],
            ],
            numbers: {
              head: 'The first number on the table pulls the deal toward it.',
              rows: [
                ['bad', "$2,000 gift order at the rep's 40%", 800],
                ['good', 'Same order at your 50%, said first with a reason', 1000],
              ],
              note: 'Example numbers. Aim high but fair, with a reason; you need this rep next season.',
            },
            learn: 'Know your walk-away, say your number first with a reason, then listen and trade.',
            step: 3,
          },
        ],
      },
      'lesson:interview': {
        ep: 'The Charmer',
        trope: 'The too-good-to-be-true candidate',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-interview-1',
            feel: {
              walt: 'charmed: mid-handshake, beaming, already reaching for the keys',
              margot: 'by the book: holding up a score sheet with five questions, eyebrows raised over her glasses',
            },
            say: [
              ['walt', "Great handshake. You're hired!", 25],
              ['margot', 'Score the answers, Walt. Same five questions for everyone.', 72],
            ],
            numbers: {
              head: 'A bad hire costs more than an hour of prep.',
              rows: [
                ['bad', 'A hire who quits in a month: 20 training hours at $15', 300],
                ['good', 'An hour writing five questions and what good answers sound like', 15],
              ],
              note: 'Example numbers. Structured interviews predict job performance best.',
            },
            learn: 'Same questions, scored the same way, right after. Liking someone is not a score.',
            step: 3,
          },
        ],
      },
      'lesson:talkers': {
        ep: 'The Gutter Case',
        trope: "The guest who won't leave",
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-talkers-1',
            feel: {
              roscoe: 'delighted storyteller: over-leaning on the counter, both hands mid-gesture, oblivious',
              walt: 'trapped but polite: head tilted, nodding, mug gripped, torso still fronting Roscoe',
              june: 'brisk: steps in beside Walt, eyebrow raise, closed smile, open palm toward the two customers waiting with books',
            },
            say: [
              ['roscoe', 'And that was gutter number one! Now, gutter number two.', 25],
              ['june', "Walt. Stop nodding. You're feeding him.", 75],
            ],
            numbers: {
              head: "A long chat while the line waits can cost a sale. A giver's referrals pay it back many times.",
              rows: [
                ['bad', 'Two customers who give up waiting, $18 each', 36],
                ['good', "One giver's referrals in a month: four new customers at $18", 72],
                ['good', 'Those four as regulars for a year, one book a month', 864],
              ],
              note: 'Example numbers: a typical paperback price and one visit a month. The point: guard the line, and save your long talks for the people who send business back.',
            },
            learn:
              'Nods and head tilts invite more talking. To wrap up, stop the warmth cues and turn toward the customer who is waiting.',
            step: 3,
          },
          {
            at: 'steps',
            title: 'Act one: the kind exit',
            art: 'sitcom-talkers-2',
            feel: {
              walt: 'warm but done: shoulders and feet turned toward the register, a stack of books in hand, smiling at Roscoe over his shoulder',
              roscoe: 'gets it, good-natured: hands up, stepping back, grinning',
            },
            say: [
              ['walt', "Roscoe, I've loved this. Book club Thursday, tell me the rest then.", 30],
              ['roscoe', "Say no more. I'll send my cousin in for that cookbook.", 72],
            ],
            learn: 'End warm, with a next step. The people who give back get your time, at a time that works.',
            step: 4,
          },
        ],
      },
      'lesson:greet': {
        ep: 'The Inspector',
        trope: 'The surprise inspection',
        scenes: [
          {
            at: 'now',
            title: 'Cold open',
            art: 'sitcom-greet-1',
            feel: {
              walt: 'nervous excitement: leaning in, mug gripped (his money-scare tell)',
              sam: 'over-eager: rigid, too close to the door, hand up in a stiff wave',
              june: 'amused: eyebrow raise, closed smile, turned toward Sam',
            },
            say: [
              ['walt', 'A shop inspector may come in today. Nobody knows who.', 25],
              ['sam', "Then I'll treat EVERYONE like the inspector!", 55],
              ['june', 'Sam, you just bowed to the mailman.', 80],
            ],
            numbers: {
              head: 'One regular who comes back for the hello: about $1,000 over five years.',
              rows: [
                ['bad', 'A browser nobody noticed, who never comes back', 0],
                ['good', 'A regular, one $18 book a month, for a year', 216],
                ['good', 'The same regular over five years', 1080],
              ],
              note: 'Example numbers: a typical paperback price and one visit a month. The point is the shape: a greeting costs nothing, and a regular pays every month.',
            },
            learn: "A great greeting isn't a big show. It's noticing someone fast and meeting them at their pace.",
            step: 3,
          },
          {
            at: 'steps',
            title: 'Act one: three seconds',
            art: 'sitcom-greet-2',
            feel: {
              june: 'coaching: beside Sam, open palm toward the door, warm',
              sam: 'trying it: looks up from the scanner, shoulders turning, eyebrows up, real smile',
            },
            say: [
              ['june', "Look up. Turn. Eyebrows. Smile. That's the whole trick.", 30],
              ['sam', "That's it? I practiced a speech.", 70],
            ],
            learn: 'Look up, turn toward them, quick eyebrow raise, real smile. The words can wait three seconds.',
            step: 2,
          },
        ],
      },
    });
})();
