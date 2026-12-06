// "Reading people": body-language lessons for the front desk and for meetings, in How business works (basics.js).
// Based mainly on Vanessa Van Edwards, *Cues: Master the Secret Language of Charismatic Communication* (Portfolio, 2022),
// plus the studies it cites, each checked on the linked page. Everything here is a summary in our own words, with the
// book's chapter named; never copy passages from the book into the app (Christian, Dec 4 2026).
// Same lesson fields and three layers as basics-data.js (tip, 30-second version + tick steps, folded go-deeper), plus:
//   ev    the research behind it: [[what was found, who/where, url, strength 'strong'|'some'|'thin']]. Say honestly how
//         far a finding carries: much body-language research is small lab studies, and some popular claims don't hold up.
// The cast's body-language baselines for the comic stills live in docs/ART-BIBLE.md ("Body language matches the feeling").
// Lessons planned (sample first, the rest after Christian's OK):
//   greet (front desk greeting)  warm-capable (warm AND capable at the counter)  upset (calming an upset customer)
//   voice (phone and voice)  staffmeet (meetings with your team)  vendormeet (vendor and rep meetings)  interview (interviews)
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
        'Read their pace. Browsers get a hello and some room. Someone who walks straight to the counter wants help now: step toward them.',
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
  };

  // the lead mentor's line, and an optional add-on (same shape as VOICE in basics-data.js)
  const VOICE = {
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
  if (SC)
    Object.assign(SC.SCENES, {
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
