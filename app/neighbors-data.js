// "Other local businesses, and how your town works" (Christian, Dec 24 2026: a small lesson on networking with other
// local businesses; the customs differ by place, so the owner has to learn their own town's). Same lesson fields as
// shift-data.js, plus `counter` and `firm` (counter-rules-data.js).
//   - This file holds what applies in any town. A region's part goes in region-data.js, laid over 'Your region' below.
//   - Customs are written as questions to ask, never as sayings or as facts about everyone in a place.
(function () {
  const B = window.SSBasicsData;
  if (!B) return;
  const GROUPS = 'https://www.nber.org/papers/w22951';
  const TOWNS = 'https://libjournals.mtsu.edu/index.php/jsbs/article/view/71';
  const ASK = 'https://news.stanford.edu/2022/09/08/asking-help-hard-people-want-help-realize/';
  const CLOSE =
    'https://www.kellogg.northwestern.edu/academics-research/research/detail/1997/social-structure-and-competition-in-interfirm-networks-the-paradox';
  const RULES = 'https://www.ox.ac.uk/news/2019-02-11-seven-moral-rules-found-all-around-world';
  const IOWA = 'https://ideas.repec.org/p/isu/genres/1643.html';
  const STATES = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4050535';
  const PEW =
    'https://www.pewresearch.org/social-trends/2018/05/22/how-urban-suburban-and-rural-residents-interact-with-their-neighbors/';
  const FTC =
    'https://www.ftc.gov/advice-guidance/competition-guidance/guide-antitrust-laws/dealings-competitors/price-fixing';
  const MIX = 'https://ideas.repec.org/a/eee/jbvent/v29y2014i1p152-173.html';
  const KEY = 'lesson:neighbors';

  // Files a lesson under its id, with its source list and "The research behind it" built from `ev`.
  const STRENGTH = {
    strong: 'strong evidence',
    some: 'some evidence',
    thin: 'thin evidence',
    official: 'official rule',
  };
  function add(lesson) {
    lesson.sources = lesson.ev.map(e => e[2]);
    lesson.deep.push({
      t: 'The research behind it',
      list: lesson.ev.map(([finding, who, , strength]) => `${finding} (${who}; ${STRENGTH[strength]})`),
    });
    B.lessons[lesson.id] = lesson;
  }

  add({
    id: 'neighbors',
    ch: 'store',
    ic: '🤝',
    t: 'Other local businesses, and how your town works',
    min: 5,
    who: 'manager',
    checked: '2026-12-24',
    gem: 'Visit one local owner a week, return favors small and soon, and learn how your own town does things.',
    now: 'Other owners can send you customers, lend you a hand truck, tell you which plumber shows up, and try your new idea first. They do it for people they know, and every town has its own way of getting known.',
    tip: 'This week, buy one thing you need anyway from a local shop, and tell the owner your name and your store.',
    short: [
      "You don't have to be good at small talk. Showing up, buying something and keeping your word does most of the work.",
      'Returning a favor counts as good nearly everywhere. How long you visit, how you ask and how people say no can change from town to town, so ask someone who grew up there.',
      'It can pay. In a study of more than 800 small businesses in 30 small Iowa towns, the best sign of a successful one was an owner who served the town and a town that supported the store back.',
      "Once people know you, you can ask them to try something new before you sell it. They'll find the problems while they're still cheap to fix.",
    ],
    steps: [
      'Write down five local owners whose customers might like your store too.',
      'This week, visit one. Buy something small, say one thing you like about the place, and go. Ten minutes is plenty.',
      'When someone does you a favor, return a small one within two weeks: send them a customer, or share their post.',
      "Next time you have something new, ask one of the five to try it first and tell you what's wrong with it.",
      'Ask one person who has lived there a long time: "What do new store owners here get wrong?"',
      {
        t: 'Write down what you learn about your town, so your staff and the next manager know it too.',
        href: '#/teach',
      },
    ],
    firm: 'Never agree with a competing store on prices, discounts or who gets which customers, not even in a friendly chat.',
    counter: [
      [
        'Your store is in a big city, or most customers are passing through.',
        'Spend less time on this. Know the owners on your block, and put the other hours into being found online.',
      ],
      [
        "You can't stand small talk, or you have no time.",
        'Skip the mixers. Run one errand a week at a local shop, say thanks and leave. That counts.',
      ],
      ['The favors only go one way.', 'Stay friendly and stop offering. Keep to clear, paid deals with that person.'],
      [
        'Someone wants you to take sides, or shares gossip.',
        'Say "I\'d rather stay out of that," and change the subject. Expect anything you say to be repeated.',
      ],
      [
        'The favor is big: a loan, a shared lease or weeks of work.',
        'Write down who does what, the amounts and the dates, just as you would with a stranger.',
      ],
    ],
    roles: {
      staff:
        "If we don't have it, name a local shop that might. Tell the manager when another shop sends someone to us.",
      lead: 'Write down who sent a customer our way, so the owner can thank them.',
      manager: 'Take some of the visits. Tell the owner what you promised, so it gets done.',
      owner: 'People want to know the owner, so make the first visit yourself. After that a manager can share them.',
    },
    pro: 'Talk to a lawyer before you sign a joint deal, share a lease, or make any arrangement with a store that sells the same things you do.',
    deep: [
      {
        t: 'What to trade besides money',
        list: [
          'Customers: "We don\'t carry that, but try the shop on the corner."',
          "Space: a few flyers or a small display in each other's store.",
          'Know-how: which repair person came on time, which supplier was slow.',
          'A shared event: two stores open late on the same night, each telling its own customers.',
          'A first try: they test your new product or service, and you test theirs. Ask for honest problems, not a public review.',
        ],
      },
      {
        t: 'What holds almost everywhere',
        p: [
          'Researchers read accounts of 60 societies around the world. Returning favors, helping your group and respecting what belongs to others came up again and again as good, and no society called them bad. What changed was which rule came first.',
          "So these are safe in any town: thank people, pay a favor back, do what you said you would do, and leave other people's business alone.",
        ],
      },
      {
        t: 'What changes from town to town',
        p: [
          'Nobody can hand you a list for your town. Watch how people do these things, or ask someone who grew up there:',
        ],
        list: [
          'Names and words: how do people say the name of the town, and which everyday words mean something else here?',
          'Visits: do people drop in, or call first? How long do they stay?',
          'Offers: does a first "no, thanks" mean no, or is it only polite?',
          'Asking: do people ask straight out, or hint and wait?',
          'Saying no: do they say it, or do they go quiet?',
          'Favors: how soon is one returned, and is money ever an insult?',
          'Money: do people like to tell you what a good deal they got? Is it bad manners to talk about what you own?',
          'Introductions: whose good word opens doors, and which club, church, team or committee do owners belong to?',
        ],
      },
      {
        t: 'Your region',
        p: [
          'States do differ. One study ranked all 50 by how strict their customs are, and more rural states tended to be stricter. The authors also say a strict state can hold easygoing towns.',
          'Use your region as a first guess and your own town as the answer. Two families on one street can do it differently.',
        ],
      },
      {
        t: 'If you find the whole thing fake',
        p: [
          "You don't have to act like someone else. Be brief, be honest, and do what you said you'd do.",
          'Buy or help before you ask for anything. After a few visits with no request in them, a plain question is less likely to sound pushy.',
          'Make the request small and clear: "Could I leave ten flyers by your register until Saturday?"',
          'Asking is usually less of a bother than it feels. In several experiments, people guessed too low about how willing others were to help them.',
        ],
      },
      {
        t: "Don't lean on one friend",
        p: [
          'A study of 23 companies found that close business ties helped up to a point. Past that point, they could cut a company off from outside news and leave it exposed when something changed. Across 61 samples of small firms, owners with a wide mix of contacts tended to do better. Know several owners in different lines of work, and keep a second supplier.',
        ],
      },
    ],
    ev: [
      [
        'Across more than 800 small businesses in 30 small Iowa towns, an owner serving the town, matched by the town supporting the store, was the strongest sign of success.',
        'Kilkenny, Nalbarte & Besser, 1999',
        IOWA,
        'some',
      ],
      [
        'In accounts of 60 societies, returning favors and six other ways of cooperating were never called bad. Societies ranked them differently.',
        'Curry, Mullins & Whitehouse, 2019 (University of Oxford)',
        RULES,
        'some',
      ],
      [
        'The 50 states differ in how strict their customs are, and more urban states tend to be looser. The study did not measure single towns.',
        'Harrington & Gelfand, PNAS, 2014',
        STATES,
        'some',
      ],
      [
        'In a trial with 2,800 young Chinese firms, monthly meetings in small groups of owners raised revenue by 8.1%.',
        'Cai & Szeidl, NBER working paper 22951',
        GROUPS,
        'strong',
      ],
      [
        '396 small-business owners in small towns in Iowa, Minnesota, Nebraska and Ohio, all in a business network, generally said it helped them. Information was the top-rated part.',
        'Miller, Besser & Riibe, Journal of Small Business Strategy, 2006',
        TOWNS,
        'some',
      ],
      [
        'People asking for help guessed too low about how willing others, even strangers, were to give it.',
        'Zhao & Epley, Psychological Science, 2022 (Stanford summary)',
        ASK,
        'some',
      ],
      [
        'Across 61 samples, owners with stronger networks tended to have better-performing small firms. The link was modest, and a wide mix of contacts mattered most.',
        'Stam, Arzlanian & Elfring, Journal of Business Venturing, 2014',
        MIX,
        'strong',
      ],
      [
        'Close ties between companies helped up to a point, then could cut them off from outside information.',
        'Uzzi, Administrative Science Quarterly, 1997',
        CLOSE,
        'some',
      ],
      [
        '40% of rural adults know all or most of their neighbors, against 24% of urban adults.',
        'Pew Research Center, 2018',
        PEW,
        'some',
      ],
      [
        'Competing businesses must set prices on their own. An agreement can be written, spoken or shown by what they do.',
        'Federal Trade Commission, guide to the antitrust laws',
        FTC,
        'strong',
      ],
    ],
    links: [
      ['Store calendar', '#/calendar'],
      ['Events', '#/events'],
      ['Teach your store', '#/teach'],
      ['The hard side of a small town', '#/lesson/circles'],
    ],
    unsure: [
      'We found no study that says which store customs are fixed and which belong to one town. The split above is our reading of studies on whole societies and whole states.',
      "The Iowa study shows that the two go together, not that one causes the other. It relied on owners' own view of their success, and it is from the 1990s.",
      'The 8.1% comes from young companies in China, not small-town shops here, so take the direction and not the size. The small-town survey only asked owners who had already joined a network.',
      'One visit a week, five owners and two weeks are our rules of thumb, not research.',
    ],
    mentor: { lead: 'augustus', say: 'I never once regretted being the first to say hello.', add: null },
  });
  B.learnAt = B.learnAt || {};
  ['events', 'social'].forEach(view => {
    B.learnAt[view] = [...(B.learnAt[view] || []), 'neighbors'];
  });

  // Quick tips and simple steps (learnkit.js; learn-data.js merges these in).
  window.SSShiftLearn = window.SSShiftLearn || {};
  window.SSShiftLearn[KEY] = {
    exec: [
      'Know five local owners.',
      'One short visit a week. Buy something.',
      'Return favors small and soon.',
      'Ask a local what new owners get wrong.',
      'Never talk prices with a competing store.',
    ],
    simple: [
      { t: 'Write the names of five local owners.' },
      { t: 'Visit one this week.' },
      { t: 'Buy one small thing. Say hello. Then go.' },
      { t: 'If someone helps you, help them back soon.' },
      { t: 'Ask one of them to try your next new thing.' },
      { t: 'Ask a person from the town: what do new store owners here get wrong?' },
      { t: 'Do not talk about prices with a store that sells the same things.' },
    ],
  };

  // "The hard side of a small town" (Christian, Dec 25 2026: the first version underplayed it). Behavior, never types of
  // people: no real person, shop or group, and nothing that could identify one. What owners report is kept apart from
  // what research shows.
  const NEWCOMERS = 'https://phys.org/news/2023-02-small-rural-communities-shun-newcomers.pdf';
  const GOSSIP = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8487731/';
  const SLOWANGER =
    'https://economics.mit.edu/research/publications/slow-anger-and-fast-forgive-cooperation-uncertain-world';
  const STATUS =
    'https://www.marketingcenter.de/sites/mcm/files/downloads/research/lmm/literature/wagner_et._al_2009_jm_does_customer_demotation_jeopardize_loyalty.pdf';
  const BADSTICKS =
    'https://www.chicagobooth.edu/media-relations-and-communications/press-releases/the-moral-tipping-point-why-its-hard-to-shake-a-bad-impression';
  const NEUTRAL =
    'https://www.kellogg.northwestern.edu/faculty/research/detail/2022/when-and-why-staying-out-of-it-backfires-in';
  const ONEVOICE = 'https://www.apa.org/news/press/releases/2006/05/popular-opinion';
  const RUMOR = 'https://time.com/archive/6932819/qa-how-to-combat-gossip/';
  const HIDING = 'https://www.hbs.edu/ris/Publication%20Files/27-011_c6254e6d-ceb1-45b3-a266-efec393d2f4d.pdf';
  const HIDDEN = 'https://www.howtogeek.com/841380/how-to-hide-a-comment-on-your-post-on-facebook/';
  const DELETING = 'https://ideas.repec.org/p/hal/journl/hal-04740675.html';
  const COMMENTRULE = 'https://eprints.whiterose.ac.uk/id/eprint/170127/3/Manuscript%20PandM.pdf';
  const NASTY =
    'https://www.niemanlab.org/2019/01/it-doesnt-take-a-ton-of-nasty-comments-to-sink-a-readers-perception-of-a-news-site/';
  const REVIEWRULE = 'https://www.law.cornell.edu/cfr/text/16/465.7';
  const SERVING =
    'https://closup.umich.edu/sites/closup/files/2026-04/MPPS%20Spring%202025%20Resident%20Recruitment%20Final_0.pdf';
  const CREDIT = 'https://sk.sagepub.com/ency/edvol/embed/processes/chpt/idiosyncrasy-credit';
  const LONGDRIVE = 'https://www.atu.edu/business/jbao/fall2005/EdwardsJBAOF2005.pdf';
  const STOCK =
    'https://experts.umn.edu/en/publications/small-town-consumers-disconfirmation-of-expectations-and-satisfac/';

  add({
    id: 'circles',
    ch: 'store',
    ic: '🌪️',
    t: 'The hard side of a small town: circles, rumors and your time',
    min: 8,
    who: 'manager',
    checked: '2026-12-25',
    gem: "Be warm, brief and the same with everyone, and never let the store depend on one group's approval.",
    now: 'A small town can be friendly to your face while a rival circle steers people away from your store. Owners in small towns say it can cost you sales. That makes sense, but we found no study that measured it.',
    tip: 'Decide today how many minutes you can chat on your worst day. That is your limit for everyone.',
    short: [
      'New owners get sized up. The early rush of attention is partly a test of your limits, your temper and whose side you will take. What you do in those months is what people expect later.',
      'Set limits on day one. Taking time away makes people angrier than never giving it. In one study, customers who lost a special status ended up less loyal than customers who never had it.',
      'You win the long game with a store that works. Stay out of feuds, keep good stock and good service, and let thousands of ordinary, civil visits speak for you.',
    ],
    steps: [
      'Before you join anything, go and listen: city and county meetings, business groups, public events. Learn who gets along, who people listen to, and what the town is proud of.',
      'Pick a chat length you can keep on your worst day. Five minutes of real attention is plenty. Everyone who works here uses the same limit.',
      'Say it warmly at the start: "I\'ve got five minutes before I get back to these boxes. How are you?"',
      'Pick one sentence for feuds and say the same words to both sides: "I like you both, and I don\'t carry stories."',
      "Get to know people in at least three circles that don't overlap, so no single one can shut you out.",
      'Post a short comment rule on your page, and check new comments every day. Answer complaints. Hide abuse.',
      'Think a rumor is hurting you? Compare your sales with the same weeks last year before you act.',
    ],
    firm: 'Never spread a story about anyone, at the counter or online, and never turn people against another shop.',
    counter: [
      [
        'You have already been giving some people hours.',
        "Change it once, for everyone. Say why, offer something fixed like a monthly coffee hour, and don't slide back.",
      ],
      [
        'A person who sends you lots of business wants more time.',
        'Set a time for it, like coffee before you open. Keep the counter limit the same for all.',
      ],
      [
        'Someone seems lonely or in trouble, not just chatty.',
        'Give them the time, or help them reach someone who can help. The limit is for small talk.',
      ],
      [
        'A false claim could do real harm, like "that place isn\'t clean."',
        'Answer fast and once, with proof, best of all from someone neutral. Never name who said it.',
      ],
      [
        'You need to join one group now, for a permit, a booth or a grant.',
        "Join, and say why out loud. Then go to the other group's next open event too, and be just as friendly.",
      ],
      [
        'A harsh comment is about your store, and part of it is true.',
        'Leave it up. Thank them, say what you will fix, and offer to talk in private. Taking it down can look like hiding it.',
      ],
      [
        'You really were in the wrong.',
        'Apologize once, in private, and keep it short. Then act better, and let time do the rest.',
      ],
    ],
    roles: {
      staff:
        "Same warm hello and same time limit for everyone. Don't repeat what one customer says about another person or shop.",
      lead: 'Step in when someone is stuck in a long chat: "Can I borrow you for a minute?"',
      manager:
        'Keep the same limit the owner keeps. If you give an hour and the owner gives five minutes, people will compare you.',
      owner: 'You set the limit and the tone. If you gossip, your staff will too.',
    },
    pro: 'If people are working together to spread false claims about your store, talk to a lawyer before you say anything about it. Laws differ by state, and it is hard to prove. Keep dated notes. People are free to shop somewhere else.',
    deep: [
      {
        t: 'The first months: being sized up',
        p: [
          'A researcher interviewed 89 people in two small Australian towns. Some newcomers were worn down by complaints, rumors and people who questioned every plan. One new catering business got fake bookings, reports to the council and rumors about its hygiene. It survived by finding customers outside the town.',
          'Bad impressions stick. People need more proof that someone has improved than that someone has gotten worse. So start steady:',
        ],
        list: [
          "Enjoy the attention, and don't count on it lasting. Plan your money for the drop after the opening rush.",
          'Hold off on big promises, instant best friends and private stories.',
        ],
      },
      {
        t: 'Listen before you join',
        p: [
          'You can go to nearly everything without belonging to any of it. Sit in on city and county meetings, business group meetings and public events, and mostly listen. Some owners do this for a year or more before they pick close friends or join a group.',
          "Joining can read as taking a side. If two groups in town don't get along, a seat at one table may look like a vote against the other. You often can't see that until you have watched for a while.",
        ],
        list: [
          "Find out what the town is proud of or lives on: a big employer, a founding family, a team, a festival. Don't joke about it or knock it. For many people it is their paycheck or their family.",
          'Asked to join early? "I\'m still learning my way around, so I\'m going to everything this year and joining nothing yet."',
          "When you do join, say what for, like the parade or the street lights. Keep going to the other group's open events.",
          "Don't turn your notes into stories. What you learn is for your own good judgment.",
        ],
      },
      {
        t: 'Why the room is half empty',
        p: [
          "An empty meeting doesn't prove nobody cares. In a 2025 survey of Michigan local governments, about half of the officials said residents don't have time to run or serve. A quarter said possible candidates worry about being harassed. In places that called themselves rural, it was 21%.",
          'So being short on time is the bigger reason, and fear of being punished for it is a real one too. Some people who care a lot will only tell you in private, so keep it private.',
        ],
      },
      {
        t: 'How circles work',
        p: [
          'Any group can do this: a club, a family, a team, a table of regulars. Judge what people do, not what kind of person you think they are.',
        ],
        list: [
          'Standing matters. People want to be known for the event they ran or the help they gave. Embarrass someone in public, or step on their event, and it can cost you more than a business mistake.',
          'Punishment is quiet. People just stop coming in.',
          "Stay off the sore spots: marriages, parenting, who wasn't invited and why someone left a group.",
          "Loud isn't the same as many. One person repeating an opinion can make it seem almost as common as if several people held it. Plenty of people stay out of all this and just want a good store.",
        ],
      },
      {
        t: 'Who carries the news in your town',
        p: [
          'A few people in every town keep everyone connected, through family, church, clubs, school, work or Facebook. Your name travels through them. Find out who people listen to in yours, whoever that is.',
        ],
        list: [
          'Give the connectors something true and easy to repeat, like a new event or a kind thing another shop did.',
          'Speak first. Post steadily and kindly about the store, so people meet you there before they hear about you from someone else.',
          'Many people never see your posts. Reach them with a good sign, posters, a game night, or texts and a Discord group they choose to join.',
        ],
      },
      {
        t: 'When "local" is not enough',
        p: [
          "Some people support the shops that support their cause, the way they support it. You can't back everything, so decide early, before anyone asks. Pick one or two causes that fit your store and set a yearly amount.",
        ],
        list: [
          'To the rest, the same kind no: "I pick two a year, and this year\'s are set. I\'d be glad to hang your poster."',
          'If a cause splits the town, read "How the town sees your business" before you take it on.',
        ],
      },
      {
        t: 'Staying neutral without looking sneaky',
        p: [
          'Neutral works when it is a rule people can see. In studies about public arguments, people who stayed out of it were trusted less when it looked like a strategy. So say your rule out loud, and treat both sides the same: one poster each, two weeks each.',
        ],
      },
      {
        t: 'If a circle turns on you',
        list: [
          'Check that it is real. Compare with the same month last year, and ask two other shops how theirs is going.',
          'Own your part.',
          'Talk to one calm person, face to face: "I heard I may have upset some people. I\'d like to put it right if I can." Don\'t ask who said what.',
          'Correct a false fact once, with proof. If it is only an opinion about you, let it go.',
          "Don't fight back in public. No names, no screenshots, no asking friends to pick a side.",
          'Bring in people from outside the circle: nearby towns, visitors, schools, online orders.',
          'Let the first slight go. If it happens again, say one small, calm thing, once. Then go straight back to friendly.',
        ],
      },
      {
        t: 'Comments on your posts',
        p: [
          'People judge a page partly by its comments. In tests on news sites, a page where three out of four comments were nasty made readers think less of the whole site, and putting polite comments first did not fix it. So look every day, and act the same day.',
          'Fast does not mean deleting everything. Ask one question: is this about the store, or is it an attack? A complaint gets an answer. Abuse gets hidden. In one draft study, hiding abusive comments on ads raised trust and sales, and the researchers did not count product complaints as abuse.',
          'Taking down a fair complaint can cost you more than the complaint. In four studies, people who saw someone ask "Why did you delete my comment?" were less willing to forgive the business. Giving a specific reason softened that.',
        ],
        list: [
          'Leave up and answer: a wrong price, a late order, a rude moment, "I didn\'t like it." Answer once, politely, then offer a private message or a call.',
          "Hide or remove: threats, slurs, cursing at people, someone's private details, spam, and attacks on a customer, a worker or another shop.",
          'On Facebook, a hidden comment can still be seen by the person who wrote it and their friends. In a small town that can be a lot of people, so remove a real threat or private details instead of hiding them.',
          'Save a screenshot before you hide or remove anything. Report a threat to the police.',
          'A rule you can post: "Complaints are welcome here and we\'ll answer. We remove threats, slurs, private details, spam and attacks on people."',
          "Reviews are different. If your own website shows reviews, a federal rule says you can't hold back the bad ones and let people think they are seeing them all.",
        ],
      },
      {
        t: 'Turning down a customer who is not worth it',
        p: [
          "You don't need every sale. If someone is rude or demanding again and again, and the order barely earns anything, you can say no to the next one. Finish what you already promised first, then be polite and final.",
        ],
        list: [
          'They show up long before you open: "Good morning! We open at 10. Your books that came in are set aside, and I\'ll have them ready then."',
          "They want another rush order: \"I can't promise that date, so I'm going to say no to this one. I don't want to let you down.\"",
          'Judge the behavior and the order, never who the person is. The law bars turning people away for things like race, religion or disability.',
          "Be sure it isn't your mistake. If you missed a date you promised, make it right first.",
        ],
      },
      {
        t: 'Words you can use',
        list: [
          'A visitor settles in to talk: "I love hearing this, but I have to get back to work. Can I find you something first?"',
          'You used to have more time: "I did, and I miss it. I\'m keeping it short with everyone now so the store gets done."',
          'A complaint in the comments: "I\'m sorry that happened. I\'d like to fix it. Can you message me or stop in?"',
          'Someone runs down another shop: "They\'ve always been good to me. How\'s your week been?"',
          'Whose side are you on? "Nobody\'s. I like you both."',
        ],
      },
      {
        t: 'The long game',
        p: [
          'There will be a new story next month. A store that is open, stocked and pleasant outlasts it. In a survey of three small Midwestern towns, selection and having things in stock were where local stores fell furthest short, so that is where you can win people no matter who is talking.',
          "Being the best choice nearby protects you, up to a point. Some people who don't like you will still come if the other choice is a long drive. It protects you less if it is a short drive or easy to buy online. In one small survey in Butte, Montana, 60 of 80 people shopped in other cities, mostly 90 miles or more away.",
          'Some people can speak bluntly or bend a small custom, and the town shrugs. They earned that first, by fitting in and being good at what they do. Earn trust first, spend it slowly, and remember it can run out.',
          'Goodwill still counts. In 30 small Iowa towns, serving the town and being supported back was the best sign of a successful store. It is not a guarantee, so earn it from many people and keep enough cash to ride out a bad season.',
        ],
      },
      {
        t: 'What owners say, and what research shows',
        p: [
          'For ten days, 309 Dutch adults reported the gossip they told and heard, 5,284 times. It was split about evenly between good, bad and neutral, and people mostly believed what they heard. So a good word about your store travels too.',
          'We found no study that measured what a quiet boycott costs a small-town store. Check your own numbers before you blame one.',
        ],
      },
    ],
    ev: [
      [
        'Interviews with 89 people in two small Queensland towns found some newcomers and their businesses undermined with rumors, complaints and fake bookings.',
        'Saleena Ham, 2023',
        NEWCOMERS,
        'some',
      ],
      [
        'Customers who lost a special status ended up less loyal than customers who never had it.',
        'Wagner and others, Journal of Marketing, 2009',
        STATUS,
        'some',
      ],
      [
        'People need more evidence to believe someone has improved than to believe they have gotten worse.',
        "Klein & O'Brien, Social Cognition, 2016 (Chicago Booth summary)",
        BADSTICKS,
        'some',
      ],
      [
        'People who stayed out of a public argument were trusted less when it looked like a strategy.',
        'Kellogg School research summary, 2022',
        NEUTRAL,
        'some',
      ],
      [
        'One person repeating an opinion can make it seem almost as common as if several people held it.',
        'American Psychological Association release on a set of experiments',
        ONEVOICE,
        'some',
      ],
      [
        'To fight a rumor, answer quickly with solid evidence, ideally from a trusted neutral person. "No comment" feeds it.',
        'Rumor researcher Nicholas DiFonzo, interview in TIME',
        RUMOR,
        'some',
      ],
      [
        'Hiding abusive comments on ads raised trust and buying. The gain reversed when the platform showed people that attacks on the brand had been hidden.',
        'Park & De Freitas, Harvard Business School working paper, 2026',
        HIDING,
        'some',
      ],
      [
        'Seeing that a business deleted a comment made onlookers less forgiving. A specific explanation softened it.',
        'Liao and others, Psychology & Marketing, 2024 (abstract)',
        DELETING,
        'some',
      ],
      [
        'People asked to follow a posted rule against abusive language wrote less angry complaints and forgave more.',
        'Christodoulides, Gerrath & Siamagka, Psychology & Marketing, 2021',
        COMMENTRULE,
        'some',
      ],
      [
        'When 75% of the comments were uncivil, readers thought less of a news site, even with civil comments first.',
        'Center for Media Engagement, reported by Nieman Lab, 2019',
        NASTY,
        'some',
      ],
      [
        'A hidden Facebook comment can still be seen by the person who wrote it and their friends.',
        'How-To Geek guide',
        HIDDEN,
        'some',
      ],
      [
        "Reviews shown on your own site can't be held back for being negative. Abusive, private, clearly false, fake or unrelated ones can, if the test is the same for all.",
        'Federal Trade Commission rule, 16 CFR 465.7',
        REVIEWRULE,
        'official',
      ],
      [
        "51% of Michigan local governments said residents don't have time to run or serve. 25% said possible candidates worry about harassment (21% in rural places).",
        'University of Michigan, Michigan Public Policy Survey, spring 2025',
        SERVING,
        'some',
      ],
      [
        'People who fit in with a group and show skill first are given more room to go against it later. The idea dates from 1958.',
        'Hollander, idiosyncrasy credit (SAGE encyclopedia entry)',
        CREDIT,
        'some',
      ],
      [
        'In a phone survey in Butte, Montana, 60 of 80 people shopped in other cities, most often Missoula and Bozeman. 40 of those 60 said they could have found the items at home.',
        'Edwards, 2005',
        LONGDRIVE,
        'thin',
      ],
      [
        'In three small Midwestern towns, local stores fell furthest short of what shoppers expected on selection and stock.',
        'University of Minnesota publication page',
        STOCK,
        'some',
      ],
      [
        'In 5,284 gossip reports from 309 Dutch adults, 36% were negative, 33% positive and 31% neutral. Listeners rated 63% of what they heard as definitely true.',
        'Dores Cruz and others, Philosophical Transactions of the Royal Society B, 2021',
        GOSSIP,
        'some',
      ],
      [
        'In a repeated game where moves could be misread, players who let a first bad move pass, and who forgave after answering one, did well.',
        'Fudenberg, Rand & Dreber (lab test, 384 volunteers)',
        SLOWANGER,
        'some',
      ],
      [
        'Across 30 small Iowa towns, serving the town and being supported back was the strongest sign of success.',
        'Kilkenny, Nalbarte & Besser, 1999',
        IOWA,
        'some',
      ],
    ],
    links: [
      ['Other local businesses, and how your town works', '#/lesson/neighbors'],
      ['Talkers and shoppers', '#/lesson/talkers'],
      ['Reviews', '#/lesson/reviews'],
      ['How the town sees your business', '#/lesson/townsees'],
      ['An upset customer', '#/lesson/upset'],
    ],
    unsure: [
      'The study of lost status was about loyalty programs, not chats at a counter. The Australian towns are a small sample, and the test about letting a slight go was a lab game, not a shop.',
      'The comment studies used ads, news sites and online tests, not small-town shops, where people may know who wrote the comment. We found no study that tested removing against answering in a town like that.',
      'The Michigan numbers are what officials think about running for office or serving on boards, not what residents said. Listening for a year, posting steadily and picking causes early are advice from owners, not research.',
      'Five minutes, three circles and "the same week" are our rules of thumb, not research.',
    ],
    mentor: { lead: 'roscoe', say: 'Never win a feud with a town. You still have to buy groceries there.', add: null },
  });
  ['customers', 'social'].forEach(view => {
    B.learnAt[view] = [...(B.learnAt[view] || []), 'circles'];
  });
  window.SSShiftLearn['lesson:circles'] = {
    exec: [
      'Same warm hello, same short time, for everyone.',
      "Don't carry stories or take sides.",
      'Know people in at least three circles.',
      'Go and listen before you join.',
      'Answer complaints. Hide abuse.',
      'Check your sales before you blame a rumor.',
      'Good stock and service outlast gossip.',
    ],
    simple: [
      { t: 'Go to town meetings and events. Listen first.' },
      { t: 'Wait before you join a group.' },
      { t: 'Pick how long you can chat. Five minutes is fine.' },
      { t: 'Use the same time for every person.' },
      { t: 'Do not repeat stories about people.' },
      { t: 'Do not take sides.' },
      { t: 'Read the comments on your posts every day.' },
      { t: 'Answer complaints. Hide threats and mean attacks on people.' },
      { t: 'If you upset someone, say sorry soon and in private.' },
      { t: 'If you hear a rumor, look at your sales before you act.' },
    ],
  };

  // The stills aren't drawn yet, so each lesson shows its script card until they are (prompts: art/guides/prompts.json).
  const SC = window.SSSitcomData;
  if (!SC) return;
  SC.PENDING.push('sitcom-neighbors-1', 'sitcom-circles-1');
  SC.SCENES[KEY] = {
    ep: 'The Ten-Minute Visit',
    trope: 'The reluctant guest',
    scenes: [
      {
        at: 'now',
        title: 'Cold open',
        art: 'sitcom-neighbors-1',
        feel: {
          walt: 'stubborn: arms folded behind the counter',
          augustus: 'calm: coat on, a small paper bag in one hand, already half turned to the door',
        },
        say: [
          ['walt', "I don't do small talk, Augustus.", 30],
          ['augustus', 'Then buy something, say thanks, and leave.', 70],
          ['walt', "...That's networking? I've been great at it for years.", 30],
        ],
        numbers: {
          head: 'Owners who met other owners every month brought in more.',
          unit: '%',
          rows: [['good', 'Extra revenue for owners placed in a monthly group', 8.1]],
          note: 'A one-year trial with 2,800 young companies in China. Take the direction, not the size.',
          src: [['Cai & Szeidl, NBER', GROUPS]],
        },
        learn:
          "Augustus's rule: one short visit a week where you buy something, because owners send customers to people they know.",
        step: 2,
      },
    ],
  };
  SC.SCENES['lesson:circles'] = {
    ep: 'Three Hours on Monday',
    trope: 'The favor that became a rule',
    scenes: [
      {
        at: 'now',
        title: 'Cold open',
        art: 'sitcom-circles-1',
        feel: {
          walt: 'worn out: leaning on the counter beside two empty mugs',
          june: 'sympathetic: a small box of stock under one arm, eyebrows up',
        },
        say: [
          ['walt', 'Monday I gave them three hours. Today I had ten minutes.', 30],
          ['june', 'So who got mad?', 70],
          ['walt', 'Everybody who got the three hours.', 30],
        ],
        numbers: {
          head: 'Taking something away costs more than never giving it.',
          unit: '%',
          rows: [['bad', 'Drop in spending by department store customers who lost a special status', 18]],
          note: 'About 18%, from a loyalty program study. A chat at the counter is different, so take the direction, not the size.',
          src: [['Wagner and others, 2009', STATUS]],
        },
        learn:
          "June's rule: give everyone the same few minutes from the first day, because time you take back feels like a snub.",
        step: 1,
      },
    ],
  };
})();
