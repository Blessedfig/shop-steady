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
  const KEY = 'lesson:neighbors';

  const lesson = {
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
          'A study of 23 companies found that close business ties helped up to a point. Past that point, they could cut a company off from outside news and leave it exposed when something changed. Know several owners, and keep a second supplier.',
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
    ],
    unsure: [
      'We found no study that says which store customs are fixed and which belong to one town. The split above is our reading of studies on whole societies and whole states.',
      "The Iowa study shows that the two go together, not that one causes the other. It relied on owners' own view of their success, and it is from the 1990s.",
      'The 8.1% comes from young companies in China, not small-town shops here, so take the direction and not the size. The small-town survey only asked owners who had already joined a network.',
      'One visit a week, five owners and two weeks are our rules of thumb, not research.',
    ],
    mentor: { lead: 'augustus', say: 'I never once regretted being the first to say hello.', add: null },
  };
  lesson.sources = lesson.ev.map(e => e[2]);
  const STRENGTH = { strong: 'strong evidence', some: 'some evidence' };
  lesson.deep.push({
    t: 'The research behind it',
    list: lesson.ev.map(([finding, who, , strength]) => `${finding} (${who}; ${STRENGTH[strength]})`),
  });
  B.lessons.neighbors = lesson;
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

  // The still isn't drawn yet, so the lesson shows the script card until it is (prompt: art/guides/prompts.json).
  const SC = window.SSSitcomData;
  if (!SC) return;
  SC.PENDING.push('sitcom-neighbors-1');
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
})();
